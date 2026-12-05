import './setup'
import './registry-seeds'
import '../code/examples/jsm/controls/OrbitControls'
import '../code/examples/jsm/controls/MapControls'
import { deepEqual, equal, ok } from 'node:assert/strict'
import { $, $$, callStack, context, useRoot, tick } from 'woby'
import { PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import { Three } from '../code/lib/3/three'
import { ThreeContext } from '../code/lib/hooks/useThree'
import { getInstance } from '../code/lib/three/getInstance'
import { createElement } from '../code/lib/three/createElement'

type Listener = (...args: any[]) => void
function domElement() {
    const listeners = new Map<string, Set<Listener>>()
    const rootListeners = new Map<string, Set<Listener>>()
    const add = (map: Map<string, Set<Listener>>, type: string, fn: Listener) => {
        if (!map.has(type)) map.set(type, new Set())
        map.get(type)!.add(fn)
    }
    const root = {
        addEventListener: (type: string, fn: Listener) => add(rootListeners, type, fn),
        removeEventListener: (type: string, fn: Listener) => rootListeners.get(type)?.delete(fn),
    }
    const element = {
        style: {},
        addEventListener: (type: string, fn: Listener) => add(listeners, type, fn),
        removeEventListener: (type: string, fn: Listener) => listeners.get(type)?.delete(fn),
        getRootNode: () => root,
    } as unknown as HTMLElement
    return { element, listeners, rootListeners }
}
function makeContext() {
    const state = { invalidations: 0, starts: 0, releases: 0, live: 0 }
    const ctx = {
        frames: [] as Array<() => void>, cameras: [] as any[], renderers: [] as any[], scenes: [], update: $(0),
        invalidate() { state.invalidations++ },
        beginActivity() {
            state.starts++; state.live++
            return () => { state.releases++; state.live-- }
        },
    }
    return { ctx, state }
}
const withCtx = (ctx: any, fn: () => void) => context({ [(ThreeContext as any).symbol]: ctx }, fn)
const tests: Array<[string, () => Promise<void>]> = []
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn])
const camera = () => { const c = new PerspectiveCamera(); c.position.set(0, 0, 10); return c }

for (const [name, Constructor, component] of [
    ['Orbit', OrbitControls, 'orbitControls'],
    ['Map', MapControls, 'mapControls'],
] as const) {
    test(`${name} explicit observable refs wake deferred construction without readiness polling`, async () => {
        const { ctx } = makeContext(), dom = domElement()
        const cameraRef = $(undefined as any), domRef = $(undefined as any), ref = $(undefined as any)
        let dispose!: () => void, handle: any
        useRoot(d => {
            dispose = d
            withCtx(ctx, () => {
                handle = getInstance(component as any, {
                    [name === 'Map' ? 'object' : 'camera']: cameraRef,
                    domElement: domRef, ref,
                } as any, [], callStack('intrinsic-controls-test'))
            })
        })
        try {
            await tick()
            equal(handle.instance, null); equal(ctx.frames.length, 0)
            const c = camera()
            cameraRef(c); await tick()
            equal(handle.instance, null)
            domRef(dom.element); await tick()
            ok(handle.instance instanceof Constructor)
            equal($$(ref), handle.instance)
            equal(handle.instance.object, c); equal(handle.instance.domElement, dom.element)
            equal(ctx.frames.length, 1)
        } finally { dispose() }
        equal(handle.instance, null); equal(handle.fn, null); equal(ctx.frames.length, 0)
    })
    test(`${name} captured context readiness constructs against owning canvas only`, async () => {
        const owner = makeContext(), other = makeContext(), dom = domElement()
        const ref = $(undefined as any)
        let dispose!: () => void, handle: any
        useRoot(d => {
            dispose = d
            withCtx(owner.ctx, () => {
                handle = getInstance(component as any, { ref } as any, [], callStack('intrinsic-readiness-test'))
            })
        })
        const previous = (window as any).__canvas3dCtx
        try {
            await tick(); equal(handle.instance, null)
            ;(window as any).__canvas3dCtx = other.ctx
            owner.ctx.cameras.push(camera())
            owner.ctx.update(1); await tick()
            equal(handle.instance, null)
            owner.ctx.renderers.push({ domElement: dom.element })
            owner.ctx.update(2); await tick()
            ok(handle.instance instanceof Constructor)
            equal(handle.instance.object, owner.ctx.cameras[0])
            equal(owner.ctx.frames.length, 1); equal(other.ctx.frames.length, 0)
            const before = owner.state.invalidations
            handle.instance.dispatchEvent({ type: 'change' })
            equal(owner.state.invalidations, before + 1); equal(other.state.invalidations, 0)
        } finally {
            dispose()
            ;(window as any).__canvas3dCtx = previous
        }
    })
    test(`${name} reactive enabled/autoRotate retain instance and exact callback until teardown`, async () => {
        const { ctx, state } = makeContext(), dom = domElement()
        const enabled = $(true), autoRotate = $(false), ref = $(undefined as any)
        const beforeFrame = () => {}, afterFrame = () => {}
        ctx.frames.push(beforeFrame)
        let dispose!: () => void, handle: any
        useRoot(d => {
            dispose = d
            withCtx(ctx, () => {
                handle = getInstance(component as any, {
                    camera: camera(), domElement: dom.element, enabled, autoRotate, ref,
                } as any, [], callStack('intrinsic-reactive-test'))
            })
        })
        await tick()
        const control = handle.instance as OrbitControls
        const updateFrame = handle.fn
        ok(control instanceof Constructor)
        let disposed = 0
        const originalDispose = control.dispose.bind(control)
        control.dispose = () => { disposed++; originalDispose() }
        const helperListeners = ['start', 'end', 'change'].map(type => {
            const listeners = (control as any)._listeners?.[type] as Listener[]
            equal(listeners?.length, 1)
            return [type, listeners[0]] as const
        })
        ctx.frames.push(afterFrame)
        try {
            const passive = state.invalidations
            updateFrame(); equal(state.invalidations, passive)
            autoRotate(true); await tick()
            equal(handle.instance, control); equal($$(ref), control)
            equal(control.autoRotate, true); equal(state.live, 1)
            equal(handle.fn, updateFrame)
            updateFrame(); ok(state.invalidations > passive)
            control.dispatchEvent({ type: 'start' }); control.dispatchEvent({ type: 'start' })
            equal(state.live, 2)
            control.dispatchEvent({ type: 'end' }); equal(state.live, 1)
            enabled(false); await tick()
            equal(control.enabled, false); equal(state.live, 0)
            const disabled = state.invalidations
            updateFrame(); equal(state.invalidations, disabled)
            enabled(true); await tick(); equal(state.live, 1)
            autoRotate(false); await tick(); equal(state.live, 0)
            equal(handle.instance, control)
            deepEqual(ctx.frames, [beforeFrame, updateFrame, afterFrame])
            control.dispatchEvent({ type: 'start' }); equal(state.live, 1)
        } finally { dispose() }
        dispose()
        equal(disposed, 1); equal(state.live, 0)
        equal(handle.instance, null); equal(handle.fn, null)
        deepEqual(ctx.frames, [beforeFrame, afterFrame])
        for (const [type] of helperListeners) equal((control as any)._listeners[type].length, 0)
        for (const values of dom.listeners.values()) equal(values.size, 0)
        for (const values of dom.rootListeners.values()) equal(values.size, 0)
        const ended = { ...state }
        for (const [, fn] of helperListeners) fn()
        updateFrame(); control.dispatchEvent({ type: 'change' })
        enabled(false); autoRotate(true); ctx.update(1); await tick()
        deepEqual(state, ended)
        deepEqual(ctx.frames, [beforeFrame, afterFrame])
    })
    test(`${name} readiness and explicit ref writes after disposal never construct`, async () => {
        const { ctx, state } = makeContext(), dom = domElement()
        const cameraRef = $(undefined as any), domRef = $(undefined as any), ref = $(undefined as any)
        let dispose!: () => void, handle: any, constructions = 0
        const key = name === 'Orbit' ? 'OrbitControls' : 'MapControls'
        const Original = Three[key]
        ;(Three as any)[key] = class extends Constructor {
            constructor(...args: ConstructorParameters<typeof OrbitControls>) {
                super(...args); constructions++
            }
        }
        try {
            useRoot(d => {
                dispose = d
                withCtx(ctx, () => {
                    handle = getInstance(component as any, { camera: cameraRef, domElement: domRef, ref } as any, [], callStack('intrinsic-disposed-test'))
                })
            })
            await tick(); dispose()
            cameraRef(camera()); domRef(dom.element)
            ctx.cameras.push(camera()); ctx.renderers.push({ domElement: dom.element }); ctx.update(1)
            await tick()
            equal(constructions, 0); equal(handle.instance, null); equal($$(ref), undefined)
            equal(ctx.frames.length, 0); equal(state.starts, 0); equal(state.invalidations, 0)
        } finally { dispose?.(); (Three as any)[key] = Original }
    })
    test(`${name} intrinsic createElement path constructs and disposes actual control`, async () => {
        const { ctx } = makeContext(), dom = domElement(), ref = $(undefined as any)
        let dispose!: () => void
        useRoot(d => {
            dispose = d
            withCtx(ctx, () => {
                const element = createElement(component as any, {
                    [name === 'Map' ? 'object' : 'camera']: camera(), domElement: dom.element, ref,
                } as any)
                if (typeof element === 'function') element()
            })
        })
        try {
            await tick()
            ok($$(ref) instanceof Constructor)
            equal(ctx.frames.length, 1)
        } finally { dispose() }
        equal(ctx.frames.length, 0)
        for (const values of dom.listeners.values()) equal(values.size, 0)
    })
}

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
