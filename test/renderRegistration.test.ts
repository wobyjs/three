import './setup'
import './registry-seeds'
import '../code/src/scenes/Scene'
import '../code/src/cameras/PerspectiveCamera'
import { strictEqual, deepEqual, ok } from 'node:assert/strict'
import { $, context, useRoot, tick } from 'woby'
import { ThreeContext } from '../code/lib/hooks/useThree'
import { Three } from '../code/lib/3/three'
import { getInstance } from '../code/lib/three/getInstance'
import { createFrameLoop } from '../code/lib/hooks/frameLoop'

// Only the GPU/animation boundary is replaced; registration and reconciliation are real.
class TestRenderer {
    domElement = {}
    loop: (() => void) | null = null
    calls: any[][] = []
    setAnimationLoop(fn: (() => void) | null) { this.loop = fn }
    render(scene: any, camera: any) { this.calls.push([scene, camera]) }
}
;(Three as any).TestRenderer = TestRenderer
const makeCtx = () => ({ frames: [] as (() => void)[], scenes: [] as any[], cameras: [] as any[], renderers: [] as any[], update: $(0), invalidate: () => {} })
const mount = (ctx: any, component: string) => {
    let dispose!: () => void
    useRoot(d => {
        dispose = d!
        context({ [(ThreeContext as any).symbol]: ctx }, () => { getInstance(component as any, {} as any, [], undefined) })
    })
    return dispose
}
const tests: [string, () => Promise<void>][] = []
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn])

test('all renderer-scene-camera combinations run once in retained callback order', async () => {
    const ctx = makeCtx(), calls: string[] = []
    const before = () => { calls.push('before') }
    ctx.frames.push(before)
    const disposers = ['testRenderer', 'testRenderer', 'scene', 'scene', 'perspectiveCamera', 'perspectiveCamera'].map(name => mount(ctx, name))
    await tick()
    strictEqual(ctx.frames.length, 9)
    const surviving = ctx.frames.slice()
    ctx.frames.forEach(fn => fn())
    strictEqual(calls.length, 1)
    ctx.renderers.forEach(renderer => strictEqual(renderer.calls.length, 4))
    disposers[3]()
    strictEqual(ctx.frames.length, 5)
    ok(ctx.frames.every(fn => surviving.includes(fn)))
    strictEqual(ctx.frames[0], before)
    disposers.forEach(dispose => dispose())
    deepEqual(ctx.renderers, []); deepEqual(ctx.scenes, []); deepEqual(ctx.cameras, [])
    deepEqual(ctx.frames, [before])
})

test('captured canvases never reconcile or clean up another canvas', async () => {
    const first = makeCtx(), second = makeCtx()
    const a = ['testRenderer', 'scene', 'perspectiveCamera'].map(name => mount(first, name))
    const b = ['testRenderer', 'scene', 'perspectiveCamera'].map(name => mount(second, name))
    await tick()
    strictEqual(first.frames.length, 1); strictEqual(second.frames.length, 1)
    const secondFrame = second.frames[0]
    ;(window as any).__canvas3dCtx = second
    a.forEach(dispose => dispose())
    strictEqual(first.frames.length, 0)
    deepEqual(second.frames, [secondFrame])
    b.forEach(dispose => dispose())
    delete (window as any).__canvas3dCtx
})

test('renderer registration drives demand readiness and removal cancels pending work', async () => {
    const ctx = makeCtx(), pending = new Map<number, () => void>()
    let next = 0
    const loop = createFrameLoop(ctx.frames, {
        mode: 'demand', requestFrame: fn => { pending.set(++next, fn); return next },
        cancelFrame: id => { pending.delete(id) }
    })
    const owned = { ...ctx, frameLoop: loop, invalidate: loop.invalidate, beginActivity: loop.beginActivity }
    const scene = mount(owned, 'scene'), camera = mount(owned, 'perspectiveCamera')
    await tick()
    strictEqual(pending.size, 0)
    const renderer = mount(owned, 'testRenderer')
    await tick()
    strictEqual(pending.size, 1)
    const callback = [...pending.values()][0]; pending.clear(); callback()
    strictEqual(owned.renderers[0].calls.length, 1)
    strictEqual(pending.size, 0)
    loop.invalidate(); strictEqual(pending.size, 1)
    renderer(); strictEqual(pending.size, 0)
    strictEqual(owned.frames.length, 0)
    scene(); camera(); loop.dispose()
})

async function main() {
    let failed = 0
    for (const [name, fn] of tests) {
        try { await fn(); console.log(`PASS ${name}`) }
        catch (error) { failed++; console.error(`FAIL ${name}`, error) }
    }
    console.log(`${tests.length} tests: ${tests.length - failed} passed, ${failed} failed`)
    if (failed) process.exitCode = 1
}
main().catch(error => { console.error(error); process.exitCode = 1 })
