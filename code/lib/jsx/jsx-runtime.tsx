import { useRoot, getSetters, type JSX } from "woby"
import { jsx } from "../three/jsx"
import { FragmentUtils } from "woby"

const render = (children: JSX.Child, parent: JSX.Child) => {
    const { setChild } = getSetters()

    if (!parent || !(parent instanceof HTMLElement)) throw new Error('Invalid parent node')

    parent.textContent = ''
    return useRoot((dispose?: (stack?: Error) => void) => {

        setChild(parent, children, FragmentUtils.make(), undefined)

        return (): void => {

            dispose?.(undefined)

            parent.textContent = ''

        }

    })
}

export const Fragment = ({ children }: { children: [] }) => Array.isArray(children) ? [...children] : [children]

export { jsx, jsx as jsxs, jsx as jsxDEV, render }

export * from 'woby'
