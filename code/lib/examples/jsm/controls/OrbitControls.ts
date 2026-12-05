import { useEffect, $$, Observable, ObservableMaybe } from 'woby'
import { checkCamera, checkRenderer, useCameras, useFrame, useRenderers, useThree } from '../../../hooks'
import { OrbitControls as orbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { OrbitControlsProps } from '../../../../examples/jsm/controls/OrbitControls'
import { fixReactiveProps } from '../../../three/fixReactiveProps'
import '../../../../examples/jsm/controls/OrbitControls'
// import { /* customElement, defaults as wobyDefaults, */ $ } from 'woby'
import { Three } from '../../../3/three'
import { createControlActivity } from '../../../hooks/controlActivity'

// Register in Three object
Three['orbit-controls'] = orbitControls

// // Define default props for the custom element
// const def = () => ({
//     enableDamping: $(false, { type: 'boolean' } as const),
// })

// // Create the Woby component with defaults
// const ThreeOrbitControls = wobyDefaults(def, (props: any) => {
//     return null
// })

// // Register custom element with proper defaults
// customElement('three-orbit-controls', ThreeOrbitControls)

// declare module 'woby' {
//     namespace JSX {
//         interface IntrinsicElements {
//             'three-webgl-renderer': OrbitControlsProps,
//             'webglRenderer': OrbitControlsProps,
//         }
//     }
// }


export function OrbitControls({ camera, domElement, enableDamping, enabled, autoRotate, ...props }: OrbitControlsProps) {
    useEffect((stack) => {
        const ctx = useThree()
        $$(ctx.update)

        const renderers = useRenderers()
        const cams = $$(camera) ? [$$(camera)] : useCameras()
        const dom = $$(domElement) as ObservableMaybe<HTMLCanvasElement> ?? renderers[0]?.domElement

        if (!$$(cams)[0]) return () => { }
        if (!$$(dom)) return () => { }

        checkRenderer('(domElement). Please use <orbitControl camera={cameraRef} domElement={domRef} />, default useRenderers()[0]')
        checkCamera('Please use <orbitControl camera={cameraRef} domElement={domRef} />, default useCameras()[0]')

        const cameraControls = new orbitControls($$(cams)[0], $$(dom))

        fixReactiveProps('orbitControls', props, cameraControls as any, stack)

        cameraControls.enableDamping = $$(enableDamping)

        const activity = createControlActivity(cameraControls, ctx, true)
        useEffect(() => {
            cameraControls.enabled = $$(enabled) ?? true
            cameraControls.autoRotate = $$(autoRotate) ?? false
            activity.syncActivity()
        })

        // Keep this callback after property/user callback registration. Its
        // identity is stable even when autoRotate wakes an otherwise idle canvas.
        useFrame(() => {
            if (cameraControls.enableDamping || cameraControls.autoRotate) activity.update()
        })
        if (cameraControls.enableDamping != true) activity.update()

        return () => {
            activity.dispose()
            cameraControls.dispose()
        }
    })
    return null
}
