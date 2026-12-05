import { deepEqual, equal, ok } from 'node:assert/strict'

// A variable import keeps the first RED an assertion about the missing feature,
// rather than a loader/transform error about a module that does not exist yet.
const modulePath = '../code/lib/hooks/frameLoop'
type Callback = () => void | Promise<unknown>
type Handle = {
    invalidate(): void
    beginActivity(): () => void
    setMode(mode: 'always' | 'demand'): void
    addRenderer(renderer: object): () => void
    dispose(): void
}
type Options = {
    mode?: 'always' | 'demand'
    requestFrame?: (callback: () => void) => number
    cancelFrame?: (id: number) => void
    onError?: (error: unknown) => void
}
type Factory = (frames: Callback[], options?: Options) => Handle

class Clock {
    private next = 0
    readonly pending = new Map<number, () => void>()
    readonly cancelled: number[] = []
    request = (callback: () => void) => {
        const id = ++this.next
        this.pending.set(id, callback)
        return id
    }
    cancel = (id: number) => {
        this.cancelled.push(id)
        this.pending.delete(id)
    }
    step() {
        const callbacks = [...this.pending.values()]
        this.pending.clear()
        callbacks.forEach(callback => callback())
    }
}

class XR {
    isPresenting = false
    readonly listeners = new Map<string, Set<() => void>>()
    addEventListener = (type: string, callback: () => void) => {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set())
        this.listeners.get(type)!.add(callback)
    }
    removeEventListener = (type: string, callback: () => void) => {
        this.listeners.get(type)?.delete(callback)
    }
    emit(type: 'sessionstart' | 'sessionend') {
        this.isPresenting = type === 'sessionstart'
        for (const callback of [...this.listeners.get(type) ?? []]) callback()
    }
}

class Renderer {
    readonly xr = new XR()
    callback: (() => void) | null = null
    readonly changes: Array<(() => void) | null> = []
    setAnimationLoop(callback: (() => void) | null) {
        this.changes.push(callback)
        this.callback = callback
    }
    step() { this.callback?.() }
}

function deferred() {
    let resolve!: (value?: unknown) => void
    let reject!: (error: unknown) => void
    const promise = new Promise<unknown>((yes, no) => { resolve = yes; reject = no })
    return { promise, resolve, reject }
}
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve() }
const tests: Array<[string, () => void | Promise<void>]> = []
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn])
let createFrameLoop: Factory | undefined
function setup(frames: Callback[] = [], mode: 'always' | 'demand' = 'demand', onError?: Options['onError']) {
    equal(typeof createFrameLoop, 'function', 'missing createFrameLoop scheduler feature')
    const clock = new Clock()
    const loop = createFrameLoop!(frames, { mode, requestFrame: clock.request, cancelFrame: clock.cancel, onError })
    return { clock, loop }
}

test('exports createFrameLoop', () => equal(typeof createFrameLoop, 'function', 'missing createFrameLoop scheduler feature'))

test('waits for a registered renderer even after invalidation and activity', () => {
    const { clock, loop } = setup()
    loop.invalidate()
    const release = loop.beginActivity()
    equal(clock.pending.size, 0)
    release()
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('demand draws an initial frame then remains idle', () => {
    let calls = 0
    const { clock, loop } = setup([() => { calls++ }])
    loop.addRenderer({})
    equal(clock.pending.size, 1)
    clock.step()
    equal(calls, 1)
    equal(clock.pending.size, 0)
    clock.step()
    equal(calls, 1)
    loop.dispose()
})

test('coalesces invalidations and renderer registrations into one RAF', () => {
    let calls = 0
    const { clock, loop } = setup([() => { calls++ }])
    loop.addRenderer({})
    loop.addRenderer(new Renderer())
    loop.invalidate(); loop.invalidate(); loop.invalidate()
    equal(clock.pending.size, 1)
    clock.step()
    equal(calls, 1)
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('clears dirty before callbacks so in-frame invalidation is retained', () => {
    let calls = 0
    const { clock, loop } = setup([() => { if (++calls === 1) loop.invalidate() }])
    loop.addRenderer({})
    clock.step()
    equal(clock.pending.size, 1)
    clock.step()
    equal(calls, 2)
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('preserves insertion order, snapshots additions, skips removed callbacks, and passes no args', () => {
    const calls: string[] = []
    const frames: Callback[] = []
    const second = () => { calls.push('second') }
    const third = () => { calls.push('third') }
    frames.push(function () {
        equal(arguments.length, 0)
        calls.push('first')
        frames.splice(frames.indexOf(second), 1)
        frames.push(third)
    }, second, () => { calls.push('last') })
    const { clock, loop } = setup(frames)
    loop.addRenderer({})
    clock.step()
    deepEqual(calls, ['first', 'last'])
    frames.splice(0, 1)
    loop.invalidate(); clock.step()
    deepEqual(calls, ['first', 'last', 'last', 'third'])
    loop.dispose()
})

test('activity leases draw continuously and final release requests one final frame', () => {
    let calls = 0
    const { clock, loop } = setup([() => { calls++ }])
    loop.addRenderer({}); clock.step()
    const releaseA = loop.beginActivity()
    const releaseB = loop.beginActivity()
    equal(clock.pending.size, 1)
    clock.step(); clock.step()
    releaseA(); releaseA()
    clock.step()
    equal(clock.pending.size, 1)
    releaseB(); releaseB()
    clock.step()
    equal(calls, 5)
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('release during a callback retains the final frame', () => {
    let release = () => {}
    let calls = 0
    const { clock, loop } = setup([() => { calls++; release() }])
    loop.addRenderer({})
    release = loop.beginActivity()
    clock.step()
    equal(clock.pending.size, 1)
    clock.step()
    equal(calls, 2)
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('always selects the first animation-loop renderer and avoids parallel RAF', () => {
    let calls = 0
    const { clock, loop } = setup([() => { calls++ }], 'always')
    const a = new Renderer(); const b = new Renderer()
    loop.addRenderer(a); loop.addRenderer(b)
    ok(a.callback)
    equal(b.callback, null)
    equal(clock.pending.size, 0)
    a.step(); a.step()
    equal(calls, 2)
    loop.dispose()
    equal(a.callback, null)
})

test('CSS-only always uses one RAF and upgrades when a renderer registers', () => {
    let calls = 0
    const { clock, loop } = setup([() => { calls++ }], 'always')
    loop.addRenderer({})
    clock.step()
    equal(calls, 1)
    equal(clock.pending.size, 1)
    const renderer = new Renderer()
    loop.addRenderer(renderer)
    equal(clock.pending.size, 0)
    ok(renderer.callback)
    renderer.step()
    equal(calls, 2)
    loop.dispose()
})

test('defaults to always and binds renderer methods to their receiver', () => {
    equal(typeof createFrameLoop, 'function', 'missing createFrameLoop scheduler feature')
    const clock = new Clock(); const renderer = new Renderer()
    const loop = createFrameLoop!([], { requestFrame: clock.request, cancelFrame: clock.cancel })
    loop.addRenderer(renderer)
    ok(renderer.callback)
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('mode changes keep exactly one driver and draw a fresh demand frame', () => {
    const { clock, loop } = setup([], 'always')
    const renderer = new Renderer(); loop.addRenderer(renderer)
    const stale = renderer.callback!
    loop.setMode('always')
    equal(renderer.changes.length, 1)
    loop.setMode('demand')
    equal(renderer.callback, null)
    equal(clock.pending.size, 1)
    stale()
    equal(clock.pending.size, 1)
    clock.step()
    equal(clock.pending.size, 0)
    loop.setMode('always')
    ok(renderer.callback)
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('demand-to-always cancels an outstanding RAF and ignores its stale callback', () => {
    let calls = 0
    const { clock, loop } = setup([() => { calls++ }])
    const renderer = new Renderer(); loop.addRenderer(renderer)
    const stale = [...clock.pending.values()][0]
    loop.setMode('always')
    equal(clock.pending.size, 0)
    stale()
    equal(calls, 0)
    renderer.step()
    equal(calls, 1)
    loop.dispose()
})

test('owner removal transfers animation loop and removal is idempotent', () => {
    const { clock, loop } = setup([], 'always')
    const a = new Renderer(); const b = new Renderer()
    const removeA = loop.addRenderer(a); const removeB = loop.addRenderer(b)
    removeA(); removeA()
    equal(a.callback, null)
    ok(b.callback)
    equal(clock.pending.size, 0)
    removeB()
    equal(b.callback, null)
    equal(clock.pending.size, 0)
    equal(a.xr.listeners.get('sessionstart')!.size, 0)
    equal(b.xr.listeners.get('sessionend')!.size, 0)
    loop.dispose()
})

test('non-owner removal leaves the owner installed', () => {
    const { loop } = setup([], 'always')
    const a = new Renderer(); const b = new Renderer()
    loop.addRenderer(a); const removeB = loop.addRenderer(b)
    removeB()
    equal(a.changes.length, 1)
    ok(a.callback)
    loop.dispose()
})

test('removing the animation owner falls back to CSS RAF', () => {
    const { clock, loop } = setup([], 'always')
    const renderer = new Renderer()
    loop.addRenderer({}); const remove = loop.addRenderer(renderer)
    remove()
    equal(renderer.callback, null)
    equal(clock.pending.size, 1)
    loop.dispose()
})

test('removing the last demand renderer cancels RAF and re-registration redraws', () => {
    let calls = 0
    const { clock, loop } = setup([() => { calls++ }])
    const remove = loop.addRenderer({})
    remove()
    equal(clock.pending.size, 0)
    loop.addRenderer({})
    clock.step()
    equal(calls, 1)
    loop.dispose()
})

test('canvas schedulers have independent drivers, dirty state, and disposal', () => {
    let aCalls = 0; let bCalls = 0
    const a = setup([() => { aCalls++ }]); const b = setup([() => { bCalls++ }])
    a.loop.addRenderer({}); b.loop.addRenderer({})
    a.clock.step(); b.clock.step()
    a.loop.invalidate()
    equal(a.clock.pending.size, 1)
    equal(b.clock.pending.size, 0)
    a.loop.dispose(); b.loop.invalidate(); b.clock.step()
    equal(aCalls, 1); equal(bCalls, 2)
    b.loop.dispose()
})

test('disposal is terminal, cancels RAF, and rejects stale callbacks and later APIs', () => {
    let calls = 0
    const { clock, loop } = setup([() => { calls++ }])
    const remove = loop.addRenderer({})
    const stale = [...clock.pending.values()][0]
    const release = loop.beginActivity()
    loop.dispose(); loop.dispose(); stale(); remove(); release(); release()
    loop.invalidate(); loop.setMode('always')
    const renderer = new Renderer(); loop.addRenderer(renderer)()
    loop.beginActivity()()
    clock.step()
    equal(calls, 0)
    equal(clock.pending.size, 0)
    equal(renderer.changes.length, 0)
    equal(renderer.xr.listeners.size, 0)
})

test('disposal during a frame skips the remaining callbacks', () => {
    const calls: string[] = []
    const { clock, loop } = setup([() => { calls.push('first'); loop.dispose() }, () => { calls.push('second') }])
    loop.addRenderer({}); clock.step()
    deepEqual(calls, ['first'])
    equal(clock.pending.size, 0)
})

test('XR start uses the presenting renderer and XR end restores demand RAF without overlap', () => {
    let calls = 0
    const { clock, loop } = setup([() => { calls++ }])
    const a = new Renderer(); const b = new Renderer()
    loop.addRenderer(a); loop.addRenderer(b)
    b.xr.emit('sessionstart')
    equal(clock.pending.size, 0)
    equal(a.callback, null)
    ok(b.callback)
    b.step(); b.step()
    equal(calls, 2)
    loop.setMode('always')
    equal(b.changes.length, 1)
    loop.setMode('demand')
    equal(b.changes.length, 1)
    b.xr.emit('sessionend')
    equal(b.callback, null)
    equal(clock.pending.size, 1)
    clock.step()
    equal(calls, 3)
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('XR preemption transfers always owner then restores it on session end', () => {
    const { clock, loop } = setup([], 'always')
    const a = new Renderer(); const b = new Renderer()
    loop.addRenderer(a); loop.addRenderer(b)
    const stale = a.callback!
    b.xr.emit('sessionstart')
    equal(a.callback, null); ok(b.callback)
    stale()
    b.xr.emit('sessionend')
    equal(b.callback, null); ok(a.callback)
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('already-presenting registration selects XR immediately and removal restores demand', () => {
    const { clock, loop } = setup()
    loop.addRenderer({})
    const renderer = new Renderer(); renderer.xr.isPresenting = true
    const remove = loop.addRenderer(renderer)
    equal(clock.pending.size, 0); ok(renderer.callback)
    remove()
    equal(renderer.callback, null)
    equal(clock.pending.size, 1)
    renderer.xr.emit('sessionstart')
    equal(renderer.callback, null)
    loop.dispose()
})

test('XR removal transfers to another presenting renderer before considering RAF', () => {
    const { clock, loop } = setup()
    const a = new Renderer(); const b = new Renderer()
    a.xr.isPresenting = true; b.xr.isPresenting = true
    const removeA = loop.addRenderer(a); loop.addRenderer(b)
    removeA()
    equal(a.callback, null); ok(b.callback)
    equal(clock.pending.size, 0)
    loop.dispose()
    equal(b.callback, null)
    equal(b.xr.listeners.get('sessionstart')!.size, 0)
})

test('async RAF rendering waits for every promise and retains inflight invalidations', async () => {
    const first = deferred(); const second = deferred()
    let calls = 0
    const { clock, loop } = setup([() => { calls++; return calls === 1 ? first.promise : undefined }, () => second.promise])
    loop.addRenderer({}); clock.step()
    loop.invalidate(); loop.invalidate()
    equal(clock.pending.size, 0)
    clock.step(); equal(calls, 1)
    first.resolve(); await flush()
    equal(clock.pending.size, 0)
    second.resolve(); await flush()
    equal(clock.pending.size, 1)
    clock.step(); await flush()
    equal(calls, 2)
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('always RAF does not schedule its next tick until async work finishes', async () => {
    const pending = deferred()
    const { clock, loop } = setup([() => pending.promise], 'always')
    loop.addRenderer({}); clock.step()
    equal(clock.pending.size, 0)
    pending.resolve(); await flush()
    equal(clock.pending.size, 1)
    loop.dispose()
})

test('animation-loop renderer cannot overlap async frames, including XR ticks', async () => {
    const pending = deferred(); let calls = 0
    const { clock, loop } = setup([() => { calls++; return calls === 1 ? pending.promise : undefined }])
    const renderer = new Renderer(); loop.addRenderer(renderer); renderer.xr.emit('sessionstart')
    renderer.step(); renderer.step(); renderer.step()
    equal(calls, 1)
    equal(clock.pending.size, 0)
    pending.resolve(); await flush()
    renderer.step()
    equal(calls, 2)
    loop.dispose()
})

test('mode and owner changes during async work still cannot overlap', async () => {
    const pending = deferred(); let calls = 0
    const { clock, loop } = setup([() => { calls++; return calls === 1 ? pending.promise : undefined }])
    const a = new Renderer(); const b = new Renderer()
    const removeA = loop.addRenderer(a); loop.addRenderer(b)
    clock.step(); loop.setMode('always'); removeA(); b.step()
    equal(calls, 1); equal(clock.pending.size, 0)
    pending.resolve(); await flush(); b.step()
    equal(calls, 2)
    loop.setMode('demand'); clock.step()
    equal(calls, 3)
    loop.dispose()
})

test('async rejection reports onError, consumes rejection, and permits retained next frame', async () => {
    const pending = deferred(); const error = new Error('render failed')
    const errors: unknown[] = []; let calls = 0
    const { clock, loop } = setup([() => { calls++; return calls === 1 ? pending.promise : undefined }], 'demand', err => errors.push(err))
    loop.addRenderer({}); clock.step(); loop.invalidate()
    pending.reject(error); await flush()
    deepEqual(errors, [error])
    equal(clock.pending.size, 1)
    clock.step(); equal(calls, 2)
    loop.dispose()
})

test('sync errors report once and do not prevent later callbacks', () => {
    const error = new Error('callback failed'); const errors: unknown[] = []; let calls = 0
    const { clock, loop } = setup([() => { throw error }, () => { calls++ }], 'demand', err => errors.push(err))
    loop.addRenderer({}); clock.step()
    deepEqual(errors, [error]); equal(calls, 1)
    equal(clock.pending.size, 0)
    loop.dispose()
})

test('errors without onError use console.error and throwing error handlers cannot leak rejections', async () => {
    const original = console.error; const reports: unknown[][] = []
    console.error = (...args: unknown[]) => { reports.push(args) }
    try {
        const pending = deferred(); const error = new Error('async failed')
        const a = setup([() => pending.promise])
        a.loop.addRenderer({}); a.clock.step(); pending.reject(error); await flush()
        ok(reports.some(args => args.includes(error)))
        a.loop.dispose()
        const pendingB = deferred(); const handlerError = new Error('handler failed')
        const b = setup([() => pendingB.promise], 'demand', () => { throw handlerError })
        b.loop.addRenderer({}); b.clock.step(); pendingB.reject(error); await flush()
        ok(reports.some(args => args.includes(handlerError)))
        b.loop.dispose()
    } finally { console.error = original }
})

test('disposal during async rendering never restarts a driver after settlement', async () => {
    const pending = deferred(); const errors: unknown[] = []
    const { clock, loop } = setup([() => pending.promise], 'always', error => errors.push(error))
    const renderer = new Renderer(); loop.addRenderer(renderer); renderer.step()
    loop.invalidate(); loop.dispose()
    equal(renderer.callback, null)
    const error = new Error('late render rejection')
    pending.reject(error); await flush()
    deepEqual(errors, [error])
    equal(clock.pending.size, 0)
    equal(renderer.changes.length, 2)
})

async function main() {
    try {
        const namespace = await import(modulePath)
        createFrameLoop = namespace.createFrameLoop
    } catch (error) {
        // Only absence of this new module is an expected pre-implementation state.
        const missing = error as { code?: string, message?: string }
        if (missing.code !== 'ERR_MODULE_NOT_FOUND' || !missing.message?.includes('frameLoop')) throw error
    }
    let failed = 0
    for (const [name, fn] of tests) {
        try { await fn(); console.log(`PASS ${name}`) }
        catch (error) { failed++; console.error(`FAIL ${name}:`, error) }
    }
    console.log(`\n${tests.length} tests: ${tests.length - failed} passed, ${failed} failed`)
    if (failed) process.exitCode = 1
}
main().catch(error => { console.error(error); process.exitCode = 1 })
