/** @jsxImportSource @woby/three */
// Compile only: resolve the real package exports, never source aliases.
import { $, Canvas3D, useFrame, useThree, type Canvas3DProps, type ThreeContextType } from '@woby/three'
import { Canvas3D as DeepCanvas3D } from '@woby/three/lib/components/Canvas3D.js'
import { useThree as deepUseThree } from '@woby/three/lib/hooks/useThree.js'
import { jsx } from '@woby/three/jsx-runtime'
import { jsxDEV } from '@woby/three/jsx-dev-runtime'

const mode = $<'always' | 'demand'>('demand')
const props: Canvas3DProps = { frameloop: mode }
const staticProps: Canvas3DProps = { frameloop: 'always' }
const deepCanvas: typeof Canvas3D = DeepCanvas3D
const deepContext: typeof useThree = deepUseThree
const callableProps: Parameters<typeof Canvas3D>[0] = props
const callableStaticProps: Parameters<typeof Canvas3D>[0] = staticProps
const rendered = Canvas3D(props)
const renderedStatic = Canvas3D(staticProps)
const context: ThreeContextType = { update: $(0) }
context.invalidate?.()
const endActivity: (() => void) | undefined = context.beginActivity?.()
endActivity?.()

const onFrame = () => {
    useThree().invalidate?.()
    useThree('invalidate')?.()
}
const component = <Canvas3D {...props} />
const staticComponent = <Canvas3D {...staticProps} />
const deepComponent = <DeepCanvas3D frameloop="demand" />
const dispose: () => void = useFrame(onFrame)

// @ts-expect-error Only the documented modes are supported.
const invalidProps: Canvas3DProps = { frameloop: 'manual' }
// @ts-expect-error The component's declared props must reject unsupported modes too.
const invalidComponent = Canvas3D({ frameloop: 'manual' })

void [deepCanvas, deepContext, component, staticComponent, deepComponent, dispose, jsx, jsxDEV, invalidProps, invalidComponent]
