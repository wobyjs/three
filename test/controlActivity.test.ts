import './setup'
import './registry-seeds'
import { $, $$, context as withContext, useRoot, tick } from 'woby'
import { ThreeContext } from '../code/lib/hooks/useThree'
import { deepEqual, equal, ok } from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'

type Event = 'start' | 'end' | 'change'
type Control = {
    enabled?: boolean
    autoRotate?: boolean
    update(): unknown
    addEventListener(type: Event, listener: () => void): void
    removeEventListener(type: Event, listener: () => void): void
}
type Context = { invalidate?: () => void, beginActivity?: () => () => void }
type Handle = { update(): unknown, syncActivity(): void, dispose(): void }
type Factory = (control: Control, ctx?: Context, booleanSettling?: boolean) => Handle
const modulePath = '../code/lib/hooks/controlActivity'
let createControlActivity: Factory | undefined
const tests: Array<[string, () => void | Promise<void>]> = []
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn])

class TestControl implements Control {
    enabled = true
    autoRotate = false
    result: unknown = false
    updates = 0
    changeOnUpdate = false
    readonly listeners = new Map<Event, Set<() => void>>()
    readonly removed: Array<[Event, () => void]> = []
    update() {
        this.updates++
        if (this.changeOnUpdate) this.emit('change')
        return this.result
    }
    addEventListener(type: Event, listener: () => void) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set())
        this.listeners.get(type)!.add(listener)
    }
    removeEventListener(type: Event, listener: () => void) {
        this.removed.push([type, listener])
        this.listeners.get(type)?.delete(listener)
    }
    emit(type: Event) { for (const listener of [...this.listeners.get(type) ?? []]) listener() }
}
function context() {
    const state = { invalidations: 0, starts: 0, releases: 0, live: 0 }
    const ctx = {
        invalidate() { state.invalidations++ },
        beginActivity() {
            state.starts++; state.live++
            return () => { state.releases++; state.live-- }
        },
    }
    return { ctx, state }
}
function attach(control: Control, ctx?: Context, booleanSettling = false) {
    equal(typeof createControlActivity, 'function', 'missing createControlActivity helper')
    return createControlActivity!(control, ctx, booleanSettling)
}

// Minimal DOM surface for actual three controls, not a browser/driver.
function domElement() {
    const root = { addEventListener() {}, removeEventListener() {} }
    return { style: {}, addEventListener() {}, removeEventListener() {}, getRootNode: () => root } as unknown as HTMLElement
}

test('exports createControlActivity', () => equal(typeof createControlActivity, 'function', 'missing createControlActivity helper'))
test('passive attach, sync and unchanged updates do not invalidate', () => {
    const control = new TestControl(), { ctx, state } = context()
    const activity = attach(control, ctx, true)
    activity.syncActivity(); activity.update(); activity.update()
    equal(control.updates, 2)
    equal(state.invalidations, 0); equal(state.starts, 0)
    activity.dispose()
})
test('change invalidates only its captured canvas', () => {
    const control = new TestControl(), a = context(), b = context()
    const activity = attach(control, a.ctx)
    control.emit('change')
    equal(a.state.invalidations, 1); equal(b.state.invalidations, 0)
    activity.dispose()
})
test('repeated start and end own an idempotent interaction lease', () => {
    const control = new TestControl(), { ctx, state } = context()
    const activity = attach(control, ctx)
    control.emit('start'); control.emit('start')
    equal(state.starts, 1); equal(state.live, 1)
    control.emit('end'); control.emit('end')
    equal(state.releases, 1); equal(state.live, 0)
    control.emit('start'); equal(state.starts, 2)
    activity.dispose(); equal(state.releases, 2)
})
test('enabled autoRotate owns a separate lease across interaction end', () => {
    const control = new TestControl(), { ctx, state } = context()
    control.autoRotate = true
    const activity = attach(control, ctx)
    equal(state.live, 1)
    activity.syncActivity(); equal(state.starts, 1)
    control.emit('start'); equal(state.live, 2)
    control.emit('end'); equal(state.live, 1)
    control.autoRotate = false; activity.syncActivity(); activity.syncActivity()
    equal(state.live, 0); equal(state.releases, 2)
    activity.dispose(); equal(state.releases, 2)
})
test('reactive-style enabled/autoRotate synchronization releases and reacquires leases', () => {
    const control = new TestControl(), { ctx, state } = context()
    const activity = attach(control, ctx)
    control.autoRotate = true; activity.syncActivity(); equal(state.live, 1)
    control.emit('start'); equal(state.live, 2)
    control.enabled = false; activity.syncActivity(); equal(state.live, 0)
    control.emit('start'); equal(state.starts, 2)
    control.enabled = true; activity.syncActivity(); equal(state.live, 1)
    control.emit('end'); equal(state.live, 1)
    activity.dispose(); equal(state.live, 0)
})
test('verified boolean true schedules another frame until update returns false', () => {
    const control = new TestControl(), { ctx, state } = context()
    const activity = attach(control, ctx, true)
    control.result = true
    equal(activity.update(), true); equal(state.invalidations, 1)
    equal(activity.update(), true); equal(state.invalidations, 2)
    control.result = false
    equal(activity.update(), false); equal(state.invalidations, 2)
    activity.dispose()
})
test('unverified generic update true and truthy non-booleans never schedule settling', () => {
    const control = new TestControl(), { ctx, state } = context()
    const generic = attach(control, ctx)
    control.result = true; generic.update(); equal(state.invalidations, 0)
    generic.dispose()
    const verified = attach(control, ctx, true)
    for (const result of [1, {}, undefined, null]) { control.result = result; verified.update() }
    equal(state.invalidations, 0)
    verified.dispose()
})
test('disabled updates preserve calls without driving demand; external change still invalidates', () => {
    const control = new TestControl(), { ctx, state } = context()
    control.autoRotate = true
    const activity = attach(control, ctx, true)
    control.enabled = false; activity.syncActivity()
    control.result = true; control.changeOnUpdate = true
    activity.update(); activity.update()
    equal(control.updates, 2); equal(state.invalidations, 0); equal(state.live, 0)
    control.emit('change'); equal(state.invalidations, 1)
    activity.dispose()
})
test('dispose removes exact stable listeners, releases both leases and rejects stale callbacks', () => {
    const control = new TestControl(), { ctx, state } = context()
    control.autoRotate = true
    const activity = attach(control, ctx, true)
    control.emit('start')
    const listeners = [...control.listeners].map(([type, values]) => [type, [...values][0]] as [Event, () => void])
    activity.dispose(); activity.dispose()
    deepEqual(control.removed, listeners)
    for (const values of control.listeners.values()) equal(values.size, 0)
    equal(state.releases, 2); equal(state.live, 0)
    const before = { ...state }
    for (const [, listener] of listeners) listener()
    activity.syncActivity(); activity.update(); control.emit('change')
    deepEqual(state, before); equal(control.updates, 0)
})
test('missing optional scheduler APIs remain compatible', () => {
    for (const ctx of [undefined, {}, { invalidate() {} }, { beginActivity: () => () => {} }]) {
        const control = new TestControl(); control.autoRotate = true
        const activity = attach(control, ctx, true)
        control.emit('start'); control.emit('change'); activity.update(); control.emit('end'); activity.dispose()
        equal(control.updates, 1)
    }
})
for (const [name, Constructor] of [['Orbit', OrbitControls], ['Map', MapControls]] as const) {
    test(`${name} actual update returns true for movement and false after damping settles`, () => {
        const camera = new PerspectiveCamera(); camera.position.set(0, 0, 10)
        const control = new Constructor(camera, domElement()), { ctx, state } = context()
        const activity = attach(control, ctx, true)
        equal(activity.update(), false); equal(state.invalidations, 0)
        control.enableDamping = true
        ;(control as any)._sphericalDelta.theta = 0.2
        equal(activity.update(), true); ok(state.invalidations > 0)
        let result: unknown = true, count = 0
        while (result === true && count++ < 1000) result = activity.update()
        equal(result, false); ok(count < 1000)
        // EPS-threshold returns can alternate while a tiny residual accumulates;
        // run the remaining decay before asserting a permanently idle update.
        for (let i = 0; i < 1000; i++) activity.update()
        const before = state.invalidations
        equal(activity.update(), false); equal(state.invalidations, before)
        activity.dispose(); control.dispose()
    })
}

for (const name of ['Orbit', 'Map'] as const) {
    test(`${name} wrapper wakes idle autoRotate through reactive props and cleans up`, async () => {
        const path = name === 'Orbit'
            ? '../code/lib/examples/jsm/controls/OrbitControls'
            : '../code/lib/examples/jsm/controls/MapControls'
        const Wrapper = (await import(path))[`${name}Controls`]
        const frames: Array<() => void> = []
        const { ctx: scheduler, state } = context()
        const camera = new PerspectiveCamera(); camera.position.set(0, 0, 10)
        const ctx = { ...scheduler, frames, renderers: [], scenes: [], cameras: [camera], update: $(0) }
        const enabled = $(true), autoRotate = $(false), ref = $(undefined as any)
        let dispose!: () => void
        useRoot(d => {
            dispose = d
            withContext({ [(ThreeContext as any).symbol]: ctx }, () => {
                Wrapper({ camera, domElement: domElement(), enableDamping: false, enabled, autoRotate, ref } as any)
            })
        })
        await tick()
        const control = $$(ref) as OrbitControls
        ok(control)
        equal(frames.length, 1, 'one stable frame callback remains in the wrapper callback position')
        const callback = frames[0]
        const before = state.invalidations
        callback(); equal(state.invalidations, before, 'passive updates stay idle')
        autoRotate(true); await tick()
        equal($$(ref), control, 'prop changes must not reconstruct the control')
        equal(control.autoRotate, true); equal(state.live, 1)
        equal(frames[0], callback, 'reactive activity preserves callback identity')
        callback(); ok(state.invalidations > before)
        enabled(false); await tick()
        equal(control.enabled, false); equal(state.live, 0)
        const disabled = state.invalidations
        callback(); equal(state.invalidations, disabled)
        enabled(true); await tick(); equal(state.live, 1)
        autoRotate(false); await tick(); equal(state.live, 0)
        control.dispatchEvent({ type: 'start' }); equal(state.live, 1)
        dispose()
        equal(state.live, 0)
        const disposed = state.invalidations
        control.dispatchEvent({ type: 'change' }); control.dispatchEvent({ type: 'start' })
        equal(state.invalidations, disposed); equal(state.live, 0)
    })
}

async function main() {
    try { createControlActivity = (await import(modulePath)).createControlActivity }
    catch (error) {
        const missing = error as { code?: string, message?: string }
        if (missing.code !== 'ERR_MODULE_NOT_FOUND' || !missing.message?.includes('controlActivity')) throw error
    }
    let failed = 0
    for (const [name, fn] of tests) {
        try { await fn(); console.log(`PASS ${name}`) }
        catch (error) { failed++; console.error(`FAIL ${name}`, error) }
    }
    console.log(`${tests.length} tests: ${tests.length - failed} passed, ${failed} failed`)
    if (failed) process.exitCode = 1
}
main().catch(error => { console.error(error); process.exitCode = 1 })
