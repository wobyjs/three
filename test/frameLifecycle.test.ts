import './setup'
import './registry-seeds'
import '../code/src/scenes/Scene'
import '../code/src/objects/Mesh'
import { strictEqual, ok } from 'node:assert/strict'
import { $, context, useRoot, tick } from 'woby'
import { ThreeContext } from '../code/lib/hooks/useThree'
import { useFrame } from '../code/lib/hooks/useFrame'
import { createElement } from '../code/lib/three/createElement'

const makeCtx = () => ({ frames: [] as Function[], scenes: [], cameras: [], renderers: [], update: $(0), invalidate: () => {} })
const withCtx = (ctx: any, fn: () => void) => context({ [(ThreeContext as any).symbol]: ctx }, fn)
const failures: unknown[] = []
const test = async (name: string, fn: () => Promise<void>) => {
    try { await fn(); console.log(`PASS ${name}`) }
    catch (err) { failures.push(err); console.error(`FAIL ${name}`, err) }
}

async function main() {
    await test('useFrame is removed when its owner disposes', async () => {
        const ctx = makeCtx()
        let dispose: () => void
        useRoot(d => { dispose = d; withCtx(ctx, () => { useFrame(() => {}) }) })
        strictEqual(ctx.frames.length, 1)
        dispose!()
        strictEqual(ctx.frames.length, 0)
    })
    await test('onFrame retains exact callback identity for cleanup', async () => {
        const ctx = makeCtx()
        let dispose: () => void
        useRoot(d => { dispose = d; withCtx(ctx, () => {
            ;(createElement('mesh' as any, { onFrame: () => {} } as any) as Function)()
        }) })
        await tick()
        strictEqual(ctx.frames.length, 1)
        dispose!()
        strictEqual(ctx.frames.length, 0)
    })
    await test('completed reactive property writes invalidate their captured canvas', async () => {
        const ctx = makeCtx(), x = $(1)
        let invalidations = 0, dispose: () => void, mesh: any
        ctx.invalidate = () => { invalidations++ }
        useRoot(d => { dispose = d; withCtx(ctx, () => {
            mesh = (createElement('mesh' as any, { 'position-x': x } as any) as Function)()
        }) })
        await tick()
        const before = invalidations
        x(4)
        await tick()
        strictEqual(mesh.position.x, 4)
        ok(invalidations > before)
        dispose!()
    })
    await test('scene registration removes its array entry on disposal', async () => {
        const ctx = makeCtx()
        let dispose: () => void
        useRoot(d => { dispose = d; withCtx(ctx, () => {
            ;(createElement('scene' as any, {} as any) as Function)()
        }) })
        await tick()
        strictEqual(ctx.scenes.length, 1)
        dispose!()
        strictEqual(ctx.scenes.length, 0)
    })
    await test('onFrame observable replacement removes only the previous callback', async () => {
        const ctx = makeCtx(), calls: string[] = []
        const callback = $<Function>(() => { calls.push('first') })
        let dispose: () => void
        useRoot(d => { dispose = d; withCtx(ctx, () => {
            ;(createElement('mesh' as any, { onFrame: callback } as any) as Function)()
        }) })
        await tick()
        callback(() => () => { calls.push('second') })
        await tick()
        strictEqual(ctx.frames.length, 1)
        ctx.frames[0]()
        strictEqual(calls.join(','), 'second')
        dispose!()
        strictEqual(ctx.frames.length, 0)
    })
    await test('reactive child attachment and detachment invalidate the owning scene', async () => {
        const { Object3D } = await import('three')
        const ctx = makeCtx(), child = $<any>(new Object3D())
        let invalidations = 0, dispose: () => void, scene: any
        ctx.invalidate = () => { invalidations++ }
        useRoot(d => { dispose = d; withCtx(ctx, () => {
            scene = (createElement('scene' as any, { children: child } as any) as Function)()
        }) })
        await tick()
        const before = invalidations
        const replacement = new Object3D()
        child(replacement)
        await tick()
        strictEqual(scene.children.length, 1)
        strictEqual(scene.children[0], replacement)
        ok(invalidations > before)
        const attached = invalidations
        dispose!()
        strictEqual(scene.children.length, 0)
        ok(invalidations > attached)
    })
    await test('delayed child resolution after disposal never attaches', async () => {
        const { Object3D } = await import('three')
        let resolve: (child: any) => void, dispose: () => void, scene: any
        const child = new Promise<any>(r => { resolve = r })
        useRoot(d => { dispose = d; withCtx(makeCtx(), () => {
            scene = (createElement('scene' as any, { children: child } as any) as Function)()
        }) })
        await tick()
        dispose!()
        resolve!(new Object3D())
        await Promise.resolve()
        await tick()
        strictEqual(scene.children.length, 0)
    })
    await test('delayed child resolution attaches and invalidates while owner lives', async () => {
        const { Object3D } = await import('three')
        const ctx = makeCtx()
        let resolve: (child: any) => void, dispose: () => void, scene: any, invalidations = 0
        ctx.invalidate = () => { invalidations++ }
        const child = new Promise<any>(r => { resolve = r })
        useRoot(d => { dispose = d; withCtx(ctx, () => {
            scene = (createElement('scene' as any, { children: child } as any) as Function)()
        }) })
        await tick()
        const before = invalidations
        resolve!(new Object3D())
        await Promise.resolve()
        await tick()
        strictEqual(scene.children.length, 1)
        ok(invalidations > before)
        dispose!()
    })
    if (failures.length) process.exitCode = 1
}
main().catch(err => { console.error(err); process.exitCode = 1 })
