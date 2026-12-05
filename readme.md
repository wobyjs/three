# @woby/three

[![npm version](https://img.shields.io/npm/v/@woby/three)](https://www.npmjs.com/package/@woby/three)
[![Three.js](https://img.shields.io/badge/Three.js-r173-green)](https://threejs.org/)

[@woby/three](https://github.com/wobyjs/three) is a powerful library for creating 3D graphics using [Three.js](https://threejs.org/) in [Woby](https://github.com/wobyjs/woby) applications. It aims to provide a seamless integration of Three.js with Woby, enabling declarative 3D scenes in a reactive and component-based architecture.

## Status

**Stable** — v1.0.0 release. The JSX API is production-ready and has been validated against **711+ ported Three.js examples** covering the full API surface. Compatible with Three.js r173.

## Features

- **Declarative 3D:** Write declarative code to create and manage complex 3D scenes using Woby's reactive components.
- **Efficient Rendering:** Leveraging Woby's reactive system, @woby/three ensures efficient updates and re-renders only when necessary.
- **Component-Based:** Use Woby's component system to create reusable 3D elements and manage state easily.
- **Three.js Integration:** Access the full power of Three.js within your Woby application, with all the features and capabilities of the Three.js library.
- **Production-Ready:** 711+ ported examples serve as a validation suite, covering the full Three.js API surface.

## Getting Started

### Installation

Install `@woby/three` and its peer dependencies:

```sh
npm install @woby/three three
```

## Basic Usage (Three.js vs @woby/three)

```ts
const box = new THREE.BoxGeometry( 1, 1, 1 )
const boxDom = <boxGeometry args={[1, 1, 1]} />


const light = new THREE.PointLight( 0xff0000, 1, 100 );
const lightDom = <pointLight position={[0, 5, 0]} intensity={10} castShadow shadow-camera-far={333} shadow-camera-near={0.1} />

//shadow-camera-far={333}
light.shadow.camera.far = 333 // inline property assignment equivalence 


const renderer = new THREE.WebGLRenderer( { antialias: true } );
renderer.setPixelRatio( window.devicePixelRatio );
renderer.setSize( window.innerWidth, window.innerHeight );
renderer.setClearColor( 0x000000, 0.0 );

const renderer = <webGLRenderer antialias setPixelRatio={[window.devicePixelRatio]} setSize={[window.innerWidth, window.innerHeight]} setClearColor={[0x000000, 0.0]} />
//setPixelRatio, setSize & setClearColor direct function call in element's attribute

```


## Examples
Explore the [@woby/three-demo](https://github.com/wobyjs/three-demo) repository for practical examples and [demos](https://three-demo.web.app/) of what you can build with @woby/three. These examples showcase various use cases, from basic scenes with basic interactive.

```tsx
/** @jsxImportSource @woby/three */

import { useFrame, MeshProps } from '@woby/three'


## Sample Code

React-three-fiber example ported

```ts
/** @jsxImportSource @woby/three */

import { $, $$ } from "woby"
import { useFrame, MeshProps } from '@woby/three'
import { AmbientLight, Mesh, SpotLight, TextureLoader } from "three"

const Box = (props: MeshProps) => {
    const ref = $<Mesh>()
    const texture = new TextureLoader().load('../textures/usedSteel.png')
    const hovered = $(false)
    const clicked = $(false)

    // Subscribe this component to the render-loop, rotate the mesh every frame

    useFrame(() => ($$(ref)?.rotateX(0.03)))

    // Return the view, these are regular Threejs elements expressed in JSX
    return <mesh
        {...props}
        ref={ref}
        scale={() => $$(clicked) ? [1.5, 1.5, 1.5] : [1, 1, 1]}
        // onClick={(event) => clicked(!clicked())}
        onPointerOver={() => hovered(true)}
        onPointerOut={() => hovered(false)}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={() => $$(hovered) ? 'hotpink' : 'orange'} map={texture} />
    </mesh>
}

export const Box3 = () => {
    const visible = $(false)
    const box = <Box position={[0, 1, 0]} />
    const ambientRef = $<AmbientLight>()
    const spotRef = $<SpotLight>()
    return (
        <canvas3D background='white'>
            <ambientLight intensity={1} ref={ambientRef} />
            <spotLight position={[0, 1, 0]} angle={10} penumbra={1} ref={spotRef} />
            <pointLight position={[0, 1, 0]} />
            <orbitControls enableDamping />
            <Box position={[-1.2, 0, 0]} onClick={() => { visible(!$$(visible)); console.log($$(visible)) }} />
            {/* <Box position={[0, 1, 0]} visible={() => $$(visible) ? true : false} /> */}
            {() => $$(visible) ? box : null}
            <Box position={[1.2, 0, 0]} />
        </canvas3D>
    )
}
```

Ported from threejs.org [Fat Lines](https://threejs.org/examples/?q=line#webgl_lines_fat)

``` ts
/** @jsxImportSource @woby/three */

import * as three from 'three'
import { Three, consParams, objProps, defaults, LineProps, useThree, useFrame, useRenderer, useCamera } from '@woby/three'
import { $, $$, useEffect, } from "woby"
import * as GeometryUtils from 'three/examples/jsm/utils/GeometryUtils'
import { Line2 } from 'three/examples/jsm/lines/Line2' //'three/addons/lines/Line2.js';
import { GUI } from 'three/examples/jsm/libs/lil-gui.module.min' //'three/addons/lines/Line2.js';
import './TextGeometry'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial'
import Stats from 'three/examples/jsm//libs/stats.module';
import { GPUStatsPanel } from 'three/examples/jsm/utils/GPUStatsPanel';

import { Line } from 'three'
import { Camera } from 'three'

//https://threejs.org/examples/?q=line#webgl_lines_fat


//@ts-ignore
Three.GUI = GUI

//@ts-ignore
Three.Line22 = Line2
//@ts-ignore
consParams.line22 = consParams.line2
//@ts-ignore
objProps.line22 = objProps.line2
//@ts-ignore
defaults.line22 = defaults.line

declare global {
    namespace JSX {
        interface IntrinsicElements {
            line22: LineProps
        }
    }
}

const Panel = () => {
    const { scene } = useThree()
    const camera = useCamera<three.PerspectiveCamera>()
    const renderer = useRenderer<three.WebGLRenderer>()

    // $$(renderer).setPixelRatio(window.devicePixelRatio)
    // $$(renderer).setSize(window.innerWidth, window.innerHeight)
    // $$(renderer).setClearColor(0x000000, 0.0)

    const camera2 = new three.PerspectiveCamera(40, 1, 1, 1000)

    const stats = new Stats()
    document.body.appendChild(stats.dom)

    let gpuPanel
    let insetWidth
    let insetHeight

    useEffect(() => {
        const r = $$(renderer)
        if (!r) return null
        if (!$$(camera)) return null

        camera2.position.copy($$(camera).position)

        gpuPanel = new GPUStatsPanel(r.getContext())
        stats.addPanel(gpuPanel)
        stats.showPanel(0)

        function onWindowResize() {
            $$(camera).aspect = window.innerWidth / window.innerHeight;
            $$(camera).updateProjectionMatrix();

            r.setSize(window.innerWidth, window.innerHeight);

            insetWidth = window.innerHeight / 4; // square
            insetHeight = window.innerHeight / 4;

            camera2.aspect = insetWidth / insetHeight;
            camera2.updateProjectionMatrix();

        }

        window.addEventListener('resize', onWindowResize);
        onWindowResize()

        return () => window.removeEventListener('resize', onWindowResize)
    })


    useFrame(() => {
        const r = $$(renderer)
        if (!r) return
        if (!$$(scene)) return
        if (!$$(camera)) return

        r.setClearColor(0x000000, 0)
        r.setViewport(0, 0, window.innerWidth, window.innerHeight)

        gpuPanel?.startQuery()
        r.render($$(scene), $$(camera))
        gpuPanel?.endQuery()

        r.setClearColor(0x222222, 1)

        r.clearDepth() // important!

        r.setScissorTest(true)

        r.setScissor(20, 20, insetWidth, insetHeight)

        r.setViewport(20, 20, insetWidth, insetHeight)

        camera2.position.copy($$(camera).position)
        camera2.quaternion.copy($$(camera).quaternion)

        r.render($$(scene) as any, camera2)

        r.setScissorTest(false)

        stats.update()
    })

}


export const FatLines = () => {
    const positions = [];
    const colors = [];

    const points = GeometryUtils.hilbert3D(new three.Vector3(0, 0, 0), 20.0, 1, 0, 1, 2, 3, 4, 5, 6, 7)

    const spline = new three.CatmullRomCurve3(points)
    const divisions = Math.round(12 * points.length)
    const point = new three.Vector3()
    const color = new three.Color()

    const isLineGeometry = $(true)

    for (let i = 0, l = divisions; i < l; i++) {

        const t = i / l;

        spline.getPoint(t, point)
        positions.push(point.x, point.y, point.z)

        color.setHSL(t, 1.0, 0.5, three.SRGBColorSpace)
        colors.push(color.r, color.g, color.b)

    }

    const bf = $<three.BufferGeometry<three.NormalBufferAttributes>>()
    const l2 = $<Line2>()
    const matLine = $<LineMaterial>()
    const g = $<GUI>()
    const l1 = $<Line>()


    useEffect(() => {
        if (!$$(g)) return

        const param = {
            'line type': 0,
            'world units': false,
            'width': 5,
            'alphaToCoverage': false,
            'dashed': false,
            // 'dash scale': 1,
            // 'dash / gap': 1
        };
        const gui = $$(g)

        gui.add(param, 'line type', { 'LineGeometry': 0, 'gl.LINE': 1 }).onChange(val => {

            switch (val) {

                case 0:
                    isLineGeometry(true)
                    break;

                case 1:
                    isLineGeometry(false)
                    break;

            }

        })

        gui.add(param, 'world units').onChange(val => {
            $$(matLine).worldUnits = val
            $$(matLine).needsUpdate = true
        })

        gui.add(param, 'width', 1, 10).onChange(val => $$(matLine).linewidth = val)

        gui.add(param, 'alphaToCoverage').onChange(val => $$(matLine).alphaToCoverage = val)
    })
    useEffect(() => {
        if (!$$(bf)) return

        $$(bf).setAttribute('position', new three.Float32BufferAttribute(positions, 3))
        $$(bf).setAttribute('color', new three.Float32BufferAttribute(colors, 3))
    })


    return <canvas3D noRender background={0x222222} /* camera={new PerspectiveCamera(40, window.innerWidth / window.innerHeight, 1, 1000)} */
    // renderer={new three.WebGLRenderer({ antialias: true })}
    >
        <gui ref={g} />
        <webGLRenderer antialias setPixelRatio={[window.devicePixelRatio]} setSize={[window.innerWidth, window.innerHeight]} setClearColor={[0x000000, 0.0]} />
        <perspectiveCamera fov={40} aspect={window.innerWidth / window.innerHeight} near={1} far={1000} position={[-40, 0, 60]} />
        <Panel />
        <ambientLight intensity={0.5} />
        <orbitControls minDistance={10} maxDistance={500} enableDamping />

        <line22 ref={l2} scale={[1, 1, 1]}
            visible={isLineGeometry}
        // onClick={() => console.log('canvas clicked')}
        >
            <lineGeometry setPositions={[positions]} setColors={[colors]} />
            {/* line.computeLineDistances() */}
            <lineMaterial ref={matLine} color={0xffffff}
                linewidth={10} // in world units with size attenuation, pixels otherwise
                vertexColors={true}
                dashed={false}
                alphaToCoverage={false} />
        </line22>

        {/* matLineDashed = new THREE.LineDashedMaterial( {vertexColors: true, scale: 2, dashSize: 1, gapSize: 1 } ) */}

        <line ref={l1} visibility={() => !$$(isLineGeometry) as any}>
            <bufferGeometry ref={bf} /* points={new three.Float32BufferAttribute(positions, 3) as any} */ />
            {/* <bufferGeometry ref={bf} points={positions} /> */}
            <lineBasicMaterial vertexColors={true} />
        </line>
    </canvas3D >
}

```


## API Reference

The JSX API mirrors Three.js class properties directly. For component props, refer to the [Three.js documentation](https://threejs.org/docs/):

| JSX Element | Three.js Class | Docs |
|---|---|---|
| `<mesh>` | `THREE.Mesh` | [Mesh](https://threejs.org/docs/#api/en/objects/Mesh) |
| `<boxGeometry>` | `THREE.BoxGeometry` | [BoxGeometry](https://threejs.org/docs/#api/en/geometries/BoxGeometry) |
| `<meshStandardMaterial>` | `THREE.MeshStandardMaterial` | [MeshStandardMaterial](https://threejs.org/docs/#api/en/materials/MeshStandardMaterial) |
| `<perspectiveCamera>` | `THREE.PerspectiveCamera` | [PerspectiveCamera](https://threejs.org/docs/#api/en/cameras/PerspectiveCamera) |
| `<ambientLight>` | `THREE.AmbientLight` | [AmbientLight](https://threejs.org/docs/#api/en/lights/AmbientLight) |
| `<canvas3D>` | Root wrapper | See examples below |

### JSX-Specific Behavior

- **Reactive props:** Observable values update automatically — no manual re-rendering
- **Kebab-case props:** `shadow-camera-far={333}` maps to `light.shadow.camera.far = 333`
- **Function-call props:** `setPixelRatio={[window.devicePixelRatio]}` calls the method with the array as arguments
- **Frame loop:** `useFrame(fn)` subscribes to the render loop
- **Event handlers:** `onClick`, `onPointerOver`, `onPointerOut` etc. work as in Three.js

For JSX-specific patterns, see the [examples below](#basic-usage-threejs-vs-wobythree) and the [demo repository](https://github.com/wobyjs/three-demo).

## Frame-loop scheduling

`Canvas3D` accepts `frameloop?: ObservableMaybe<'always' | 'demand'>`.
The default is `'always'`, preserving continuous rendering. In `'demand'`
mode the canvas renders only when invalidated or while work remains active.
The mode can be a Woby observable and changed without recreating the canvas.

```tsx
import { $, Canvas3D, useThree } from '@woby/three'

const mode = $<'always' | 'demand'>('demand')

function SceneActions() {
    // Capture the owning canvas during component setup, not inside a later event.
    const ctx = useThree()
    const onAssetReady = () => {
        // After changing a Three.js object imperatively, request another frame.
        ctx.invalidate?.()
    }
    // Pass onAssetReady to an external asset loader or event handler.
    return null
}

const view = <Canvas3D frameloop={mode}><SceneActions /></Canvas3D>
```

`ctx.beginActivity?.()` returns an idempotent end-activity function. Capture
`ctx` during component setup, acquire a lease while animation or other
continuous work is active, and release it when that work finishes or its
owner disposes. `useFrame` subscribes a callback, but **does not itself keep
demand mode awake**. A callback which needs continuous animation must pair
its work with an activity lease or explicitly invalidate subsequent frames.
The context fields are optional for legacy manually constructed contexts.

OrbitControls and MapControls invalidate on changes, remain active during
interaction or enabled auto-rotation, and continue damping frames only
while their verified `update()` result reports movement. Once settled,
demand mode returns to idle. External asset completion, direct Three.js
mutations, and screenshot/capture preparation should call the captured
`ctx.invalidate?.()`; not every external mutation is observable. Demand
mode reduces idle frame work, not the cost of an actively rendering scene.
A capture must wait for the requested frame/asset completion; scheduling
invalidation is not a synchronous draw or a capture-ready guarantee.
There is no `advance`, `useInvalidate`, or `noRender` API in this contract.

## Maintainer build and public exports

Canonical runtime sources are `code/lib/index.tsx` and
`code/lib/jsx/{jsx-runtime,jsx-dev-runtime}.tsx`, not the legacy
`code/index.ts`. `tsconfig.runtime.json` starts from those runtime roots and
includes their transitive imports, the browser ambient declarations, and
MapControls as an explicit public control-wrapper root.
`tsconfig.declarations.json` uses exactly that graph for declaration emit.
It does not compile unrelated demos or unreferenced addon files. TypeScript
errors stop emit and must be fixed, not ignored.

Use the explicit **no-version-bump, stage-first** workflow from this package:

```sh
pnpm typecheck:runtime
pnpm test
pnpm build:stage
# Use the temporary stage directory printed by build:stage:
pnpm build:check -- "<stage-directory>"
# Review the proposed artifact paths before applying:
pnpm build:apply -- "<stage-directory>"
pnpm typecheck:public
```

`build:stage` compiles runtime JavaScript and declarations, creates ES and
UMD bundles in a fresh OS temporary directory, then type-checks a consumer
fixture through the staged package's real exports, first with declarations
alone and then with matching public source counterparts. It does not replace
`dist/`, `lib/`, `src/`, or `examples/`. A failed stage has no valid manifest
and cannot be applied. `declaration` alone also writes only staging output
under `.public-stage/declarations`; it does not synchronize public files.

The sync script maps emitted `code/lib/` modules to public `lib/` (including
`lib/components/`, `lib/hooks/`, and **`lib/index.d.ts`**), `code/src/` to
`src/`, and imported `code/examples/jsm/` wrappers to `examples/jsm/`.
Shared `three-types` declarations remain at the package root so relative
imports retain their meaning. Declaration maps are rebased to canonical
sources. Matching `.ts`/`.tsx` counterparts are synchronized only for emitted
modules because TypeScript resolves existing source before `.d.ts` files for
JavaScript deep imports. JSX type exports point to forwarding declarations
in `lib/` which reference the same canonical `lib/jsx/` modules used by the
bundles.

Before proposing replacements, the script reads each current public target.
`build:check` verifies staged hashes, current target hashes, and the source
and configuration snapshot. `build:apply` repeats those checks before any
write and replaces only manifest-listed files. Changed source or target
files require a new stage. Unrelated files, older chunks, and unreferenced
public modules are preserved; there is no broad tree cleanup or deletion.
Stage output ordering is deterministic for unchanged inputs.

The consumer fixture `test/public-api.types.tsx` verifies root and deep
`Canvas3D`/`useThree` imports, both JSX runtime exports, reactive frame-loop
props, and rejection of unsupported modes. `typecheck:public` checks the
current public files; it may fail until a reviewed stage has been applied
if those files are stale.

Do **not** use the legacy aggregate `pnpm build` for a no-bump sync: that
script still cleans `dist/` and increments the package version. The
stage/check/apply workflow neither bumps nor publishes the package.

## Support This Project
If you find this project valuable and would like to support its development, please consider sponsoring. Your support will enable me to dedicate more time to improving and maintaining this project.

Contact: [github user name]@gmail.com


## Acknowledgements / Inspired by
[Three.js](https://threejs.org/)

[Voby](https://github.com/wobyjs/voby)

[react-three-fiber](https://github.com/pmndrs/react-three-fiber)
