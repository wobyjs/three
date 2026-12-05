import { Canvas3D } from '../../code/lib/components/Canvas3D'
import { useThree } from '../../code/lib/hooks/useThree'
import { jsx, render } from '../../code/lib/jsx/jsx-runtime'
import { startFixture } from './fixture'

startFixture({ Canvas3D, useThree, jsx, render, leg: 'source', boundary: 'code/lib/components/Canvas3D + code/lib/jsx/jsx-runtime.tsx' })
