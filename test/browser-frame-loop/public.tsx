import { Canvas3D, useThree } from '@woby/three'
import { jsx, render } from '@woby/three/jsx-runtime'
import { startFixture } from './fixture'

// These are actual package exports, never a source alias. Rebuild the package
// externally before using this leg to verify newly changed bundled behavior.
startFixture({ Canvas3D, useThree, jsx, render, leg: 'public', boundary: '@woby/three + @woby/three/jsx-runtime package exports' })
