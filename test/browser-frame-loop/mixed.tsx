import { Canvas3D } from '@woby/three/lib/components/Canvas3D.js'
import { useThree } from '@woby/three/lib/hooks/useThree.js'
import { jsx, render } from '@woby/three/jsx-runtime'
import { startFixture } from './fixture'

// Deliberately mixes the real public deep JS graph with bundled public JSX.
// No source alias: duplicate runtime/context faults must remain observable.
startFixture({ Canvas3D, useThree, jsx, render, leg: 'mixed', boundary: '@woby/three/lib/components/Canvas3D.js + lib/hooks/useThree.js + bundled @woby/three/jsx-runtime' })
