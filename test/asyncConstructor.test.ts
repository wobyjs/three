import './setup'
import './registry-seeds'
import '../code/src/scenes/Scene'
import '../code/src/geometries/BoxGeometry'
import { equal, ok } from 'node:assert/strict'
import { Scene } from 'three'
import { BoxGeometry } from 'three/src/geometries/BoxGeometry.js'
import { $, $$, context, useRoot } from 'woby'
import { Three } from '../code/lib/3/three'
import { consParams, objProps, defaults } from '../code/lib/3/index'
import { ThreeContext } from '../code/lib/hooks/useThree'
import { createElement } from '../code/lib/three/createElement'

let constructions = 0
class AsyncScene extends Scene {
    constructor(readonly label: string) { super(); constructions++ }
}
;(Three as any).AsyncScene = AsyncScene
;(consParams as any).asyncScene = ['label']
;(objProps as any).asyncScene = [...(objProps as any).scene]
;(defaults as any).asyncScene = {}
const makeCtx = () => ({ frames: [], scenes: [], cameras: [], renderers: [], update: $(0) })
const symbol = (ThreeContext as any).symbol
useRoot(() => ThreeContext.Provider({ value: makeCtx(), children: null }))
function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>(yes => { resolve = yes })
    return { promise, resolve }
}
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0)) }
const instanceOf = (result: unknown) => $$($$(result as any))
const tests: Array<[string, () => Promise<void>]> = []
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn])

test('Promise args construct a real BoxGeometry with resolved dimensions', async () => {
    const width = deferred<number>()
    let dispose!: () => void
    const result = useRoot(d => {
        dispose = d
        return createElement('boxGeometry' as any, { args: [width.promise, 3, 4] } as any)
    })
    $$(result); await settle()
    width.resolve(2); await settle()
    const geometry = instanceOf(result) as unknown as BoxGeometry
    ok(geometry instanceof BoxGeometry)
    equal(geometry.parameters.width, 2)
    equal(geometry.parameters.height, 3)
    equal(geometry.parameters.depth, 4)
    dispose()
})

test('resolved constructor registers in captured context, not late ambient canvas', async () => {
    const label = deferred<string>(); const ctx = makeCtx(); const other = makeCtx()
    let dispose!: () => void
    const result = useRoot(d => {
        dispose = d
        return context({ [symbol]: ctx }, () => createElement('asyncScene' as any, { args: [label.promise] } as any))
    })
    $$(result); await settle()
    const prior = (window as any).__canvas3dCtx
    ;(window as any).__canvas3dCtx = other
    try {
        label.resolve('owned'); await settle()
        const scene = instanceOf(result) as unknown as AsyncScene
        ok(scene instanceof AsyncScene)
        equal(scene.label, 'owned')
        equal(ctx.scenes.length, 1, 'scene must register in its captured owning context')
        equal(ctx.scenes[0], scene)
        equal(other.scenes.length, 0, 'late ambient context must not receive the scene')
        dispose(); await settle()
        equal(ctx.scenes.length, 0, 'owned registration cleans up with root')
    } finally { dispose(); (window as any).__canvas3dCtx = prior }
})

test('disposing before Promise resolution never constructs, publishes, or registers', async () => {
    const label = deferred<string>(); const ctx = makeCtx(); const before = constructions
    let dispose!: () => void
    const result = useRoot(d => {
        dispose = d
        return context({ [symbol]: ctx }, () => createElement('asyncScene' as any, { args: [label.promise] } as any))
    })
    $$(result); await settle(); dispose()
    label.resolve('too late'); await settle()
    equal(constructions, before, 'disposed async constructor must not run')
    equal(instanceOf(result), undefined, 'disposed result must not be published')
    equal(ctx.scenes.length, 0)
})

test('late resolved instance reactive props remain owned and stop after disposal', async () => {
    const label = deferred<string>(); const name = $('initial'); const ctx = makeCtx()
    let dispose!: () => void
    const result = useRoot(d => {
        dispose = d
        return context({ [symbol]: ctx }, () => createElement('asyncScene' as any, { args: [label.promise], name } as any))
    })
    $$(result); await settle(); label.resolve('reactive'); await settle()
    const scene = instanceOf(result) as unknown as AsyncScene
    ok(scene instanceof AsyncScene)
    name('updated'); await settle()
    equal(scene.name, 'updated')
    dispose(); name('after disposal'); await settle()
    equal(scene.name, 'updated', 'late reactive hooks must be disposed with constructor owner')
    equal(ctx.scenes.length, 0)
})

async function main() {
    let failed = 0
    for (const [name, fn] of tests) {
        try { await fn(); console.log(`PASS ${name}`) }
        catch (error) { failed++; console.error(`FAIL ${name}:`, error) }
    }
    console.log(`\n${tests.length} tests: ${tests.length - failed} passed, ${failed} failed`)
    if (failed) process.exitCode = 1
}
main().catch(error => { console.error(error); process.exitCode = 1 })
