import { $, $$, useCleanup, useEffect, type Observable } from 'woby'
// Match the wrappers' public Three source modules: add2parent checks the
// parent's Object3D constructor identity, not only its isObject3D flag.
import { BoxGeometry } from 'three/src/geometries/BoxGeometry.js'
import { Mesh } from 'three/src/objects/Mesh.js'
import { MeshBasicMaterial } from 'three/src/materials/MeshBasicMaterial.js'
import { PerspectiveCamera } from 'three/src/cameras/PerspectiveCamera.js'
import { Scene } from 'three/src/scenes/Scene.js'
import { WebGLRenderer } from 'three/src/renderers/WebGLRenderer.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

type Boundary = { Canvas3D: any, useThree: () => any, jsx: any, render: any, leg: string, boundary: string }
type Mode = 'always' | 'demand'
type RecordState = {
    id: string, generation: number, alive: boolean, frames: number, renders: number,
    controlsUpdates: number, constructors: number, disposedResources: number,
    renderer?: WebGLRenderer, scene?: Scene, mesh?: Mesh, camera?: PerspectiveCamera,
    controls?: OrbitControls, ctx?: any, releaseChild?: () => void, childDisposers: Array<() => void>,
}

export function startFixture(api: Boundary) {
    const records: RecordState[] = []
    const errors: string[] = []
    window.addEventListener('error', event => errors.push(event.message))
    window.addEventListener('unhandledrejection', event => errors.push(String(event.reason)))
    const h = (type: any, props: any = {}) => api.jsx(type, props, undefined)
    const registry = window as any
    const constructors = registry.__$$Three$$__
    const params = registry.__$$consParams$$__
    const props = registry.__$$objProps$$__
    const defaults = registry.__$$defaults$$__
    if (!constructors || !params || !props || !defaults) throw new Error('Package registries not initialized')

    // Register genuine Three constructors locally, without importing source wrapper
    // modules into the public leg. Only the fixture's own type names are changed.
    function register(name: string, constructor: any, args: string[], keys: string[]) {
        constructors[name[0].toUpperCase() + name.slice(1)] = constructor
        params[name] = args
        props[name] = keys
        defaults[name] = {}
    }
    register('fixtureBoxGeometry', BoxGeometry, ['width', 'height', 'depth'], [])
    register('fixtureMesh', Mesh, ['geometry', 'material'], ['name', 'position', 'rotation', 'visible'])
    register('fixtureCamera', PerspectiveCamera, ['fov', 'aspect', 'near', 'far'], ['position', 'aspect'])
    register('fixtureScene', Scene, [], ['background'])
    register('fixtureRenderer', WebGLRenderer, ['parameters'], [])
    register('orbitControls', OrbitControls, ['object', 'domElement'], ['enabled', 'enableDamping', 'dampingFactor', 'autoRotate', 'autoRotateSpeed'])

    const panels = new Map<string, ReturnType<typeof panel>>()
    function panel(id: string, initialMode: Mode, omitDefault: boolean) {
        const section = document.createElement('section'); section.className = 'panel'
        const title = document.createElement('h2'); title.textContent = `${id}: ${omitDefault ? 'default always (prop omitted)' : initialMode}`
        const actions = document.createElement('div'); actions.className = 'actions'
        const viewport = document.createElement('div'); viewport.className = 'viewport'; viewport.id = `${id}-viewport`
        const capture = document.createElement('div'); capture.className = 'capture'
        section.append(title, viewport, actions, capture)
        document.querySelector('#canvases')!.append(section)
        let disposeMount: (() => void) | undefined
        let state: RecordState
        let x: Observable<number>
        let autoRotate: Observable<boolean>
        let enabled: Observable<boolean>
        let mode: Observable<Mode>
        let generation = 0
        let compact = false

        function mount() {
            if (disposeMount) return
            x = $(0); autoRotate = $(false); enabled = $(true); mode = $(initialMode)
            state = { id, generation: ++generation, alive: true, frames: 0, renders: 0, controlsUpdates: 0, constructors: 0, disposedResources: 0, childDisposers: [] }
            records.push(state)
            const current = state
            const geometry = new BoxGeometry(1.3, 1.3, 1.3)
            const material = new MeshBasicMaterial({ color: id === 'demand' ? 0x38bdf8 : 0xfb923c, wireframe: true })
            function Tree() {
                // This plain component is mounted once, not from a reactive provider gate.
                const ctx = api.useThree(); current.ctx = ctx
                useEffect(() => {
                    const frame = () => { current.frames++ }
                    ctx.frames.push(frame)
                    return () => { const index = ctx.frames.indexOf(frame); if (index >= 0) ctx.frames.splice(index, 1) }
                })
                useCleanup(() => { geometry.dispose(); material.dispose(); current.disposedResources += 2 })
                return [
                    h('fixtureRenderer', {
                        args: [{ antialias: true, preserveDrawingBuffer: true }],
                        ref: (renderer: WebGLRenderer) => {
                            current.renderer = renderer; current.constructors++
                            renderer.setClearColor(0x18263c)
                            const original = renderer.render.bind(renderer)
                            renderer.render = (scene, camera) => { current.renders++; return original(scene, camera) }
                        },
                    }),
                    h('fixtureCamera', {
                        args: [50, 1, 0.1, 100], 'position-z': 5,
                        ref: (camera: PerspectiveCamera) => { current.camera = camera; current.constructors++ },
                    }),
                    h('fixtureScene', {
                        ref: (scene: Scene) => { current.scene = scene; current.constructors++ },
                        children: h('fixtureMesh', {
                            geometry, material, 'position-x': x, 'rotation-y': 0.45,
                            ref: (mesh: Mesh) => { current.mesh = mesh; current.constructors++ },
                        }),
                    }),
                    h('orbitControls', {
                        enableDamping: true, dampingFactor: 0.12, autoRotate, autoRotateSpeed: 4, enabled,
                        ref: (controls: OrbitControls) => {
                            current.controls = controls; current.constructors++
                            const original = controls.update.bind(controls)
                            controls.update = delta => { current.controlsUpdates++; return original(delta) }
                        },
                    }),
                ]
            }
            const canvasProps: any = { children: h(Tree) }
            // Always leg intentionally exercises the default without an explicit prop.
            if (!omitDefault) canvasProps.frameloop = mode
            disposeMount = api.render(h(api.Canvas3D, canvasProps), viewport)
        }
        function teardown() {
            if (!disposeMount) return
            const cleanup = disposeMount; disposeMount = undefined
            current().alive = false
            state.childDisposers.splice(0).forEach(dispose => dispose())
            cleanup()
            // WebGLRenderer GPU resources are fixture-owned, not scheduler-owned.
            state.renderer?.dispose()
            state.disposedResources++
            viewport.replaceChildren()
        }
        const current = () => state
        function move() { if (state.alive) x($$(x) === 0 ? 1.25 : 0) }
        function rotate() { if (state.alive) autoRotate(!$$(autoRotate)) }
        function toggleEnabled() { if (state.alive) enabled(!$$(enabled)) }
        function resize() { compact = !compact; viewport.style.height = compact ? '220px' : '300px'; viewport.style.width = compact ? '78%' : '100%' }
        function setMode(next: Mode) {
            if (!state.alive) return
            // Default-always canvas has no frameloop prop by design; its public
            // context scheduler handle exercises runtime switching directly.
            if (omitDefault) state.ctx?.frameLoop?.setMode(next)
            else mode(next)
        }
        function delayChild() {
            if (!state.alive || !state.scene || !state.ctx) return
            const owner = state
            // The delayed child is mounted in a disposable captured-context root.
            // The Promise resolves via its explicit button, so teardown-before-
            // resolution can be tested deterministically (no hidden timeout).
            let resolve!: (value: number) => void
            const width = new Promise<number>(yes => { resolve = yes })
            owner.releaseChild = () => resolve(0.6)
            // See delayed.tsx: use genuine Promise constructor args and attachment.
            mountDelayed(api, owner, width)
        }
        function captureFrame() {
            if (!state.alive || !state.renderer || !state.scene || !state.camera) throw new Error('Canvas is not ready')
            // Capture explicitly renders using the renderer's existing API, with
            // preserveDrawingBuffer. It does not start a second animation driver.
            state.renderer.render(state.scene, state.camera)
            const data = state.renderer.domElement.toDataURL('image/png')
            const image = new Image(); image.alt = `${id} captured frame`; image.src = data
            capture.replaceChildren(image)
            return data
        }
        function button(label: string, action: () => void) {
            const button = document.createElement('button'); button.textContent = label
            button.dataset.action = `${id}-${label.toLowerCase().replaceAll(' ', '-')}`
            button.onclick = action; actions.append(button)
        }
        button('Move cube', move); button('Auto rotate', rotate); button('Enable controls', toggleEnabled)
        button('Resize', resize); button('Demand mode', () => setMode('demand')); button('Always mode', () => setMode('always'))
        button('Delayed child', delayChild); button('Resolve child', () => state.releaseChild?.())
        button('Capture', () => { captureFrame() }); button('Teardown', teardown); button('Remount', mount)
        mount()
        return { current, move, rotate, toggleEnabled, resize, setMode, delayChild, resolveChild: () => state.releaseChild?.(), capture: captureFrame, teardown, remount: mount }
    }

    panels.set('demand', panel('demand', 'demand', false))
    panels.set('always', panel('always', 'always', true))
    const snapshot = () => records.map(state => ({
        id: state.id, generation: state.generation, alive: state.alive,
        frames: state.frames, renders: state.renders, controlsUpdates: state.controlsUpdates,
        constructors: state.constructors, disposedResources: state.disposedResources,
        callbacks: state.ctx?.frames?.length ?? 0, scenes: state.ctx?.scenes?.length ?? 0,
        cameras: state.ctx?.cameras?.length ?? 0, renderers: state.ctx?.renderers?.length ?? 0,
        meshX: state.mesh?.position.x, children: state.scene?.children.length,
        autoRotate: state.controls?.autoRotate, controlsEnabled: state.controls?.enabled,
        size: state.renderer ? [state.renderer.domElement.width, state.renderer.domElement.height] : [],
    }))
    ;(window as any).__frameLoopFixture = {
        leg: api.leg, boundary: api.boundary, panels: Object.fromEntries(panels), records, errors, snapshot,
        measure: async (milliseconds = 600) => {
            const before = snapshot()
            await new Promise(resolve => setTimeout(resolve, milliseconds))
            return { before, after: snapshot(), errors: [...errors] }
        },
        dispose: () => { panels.forEach(panel => panel.teardown()); clearInterval(probeTimer) },
    }
    document.querySelector('#status')!.textContent = `Loaded ${api.leg} leg: ${api.boundary}. Ready is scenes/cameras/renderers = 1 each; compare settled render deltas via window.__frameLoopFixture.measure().`
    const probeTimer = setInterval(() => {
        document.querySelector('#probes')!.textContent = JSON.stringify({ leg: api.leg, canvases: snapshot(), errors }, null, 2)
    }, 250)
}

import { mountDelayed } from './delayed'
