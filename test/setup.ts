// Must be the first import in any test file.
// Sets up globals before woby/three modules load (they read window at module init time).

;(globalThis as any).isDeno = true
;(globalThis as any).window = globalThis

if (!globalThis.location)
    Object.defineProperty(globalThis, 'location', {
        value: { href: 'http://localhost', origin: 'http://localhost' },
        writable: true,
        configurable: true,
    })

// Timing shims required by woby effects
;(globalThis as any).requestAnimationFrame ??= (cb: Function) => setTimeout(cb, 0)
;(globalThis as any).cancelAnimationFrame ??= clearTimeout
;(globalThis as any).dispatchEvent ??= () => true

// woby DOM code calls window.getSelection() during render — provide a no-op stub
;(globalThis as any).getSelection ??= () => ({
    rangeCount: 0,
    removeAllRanges: () => {},
    addRange: () => {},
    getRangeAt: () => null,
})

// woby/@woby/use register window event listeners — provide no-op stubs
;(globalThis as any).addEventListener ??= () => {}
;(globalThis as any).removeEventListener ??= () => {}

// @woby/use hooks window.history (router) on import — provide a minimal stub
;(globalThis as any).history ??= {
    pushState: () => {},
    replaceState: () => {},
    go: () => {},
    back: () => {},
    forward: () => {},
    state: null,
}

// Three.js source files check instanceof HTMLElement — provide a minimal stub
if (typeof HTMLElement === 'undefined')
    (globalThis as any).HTMLElement = class HTMLElement {}
