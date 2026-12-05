import { $$, context, useCleanup, useEffect, useRoot } from 'woby'
import { Mesh } from 'three/src/objects/Mesh.js'
import { MeshBasicMaterial } from 'three/src/materials/MeshBasicMaterial.js'

export function mountDelayed(api: { jsx: any }, owner: any, width: Promise<number>) {
    const material = new MeshBasicMaterial({ color: 0x86efac, wireframe: true })
    const symbol = (window as any).threeContext.symbol
    // Register BoxGeometry on this leg's own globals without importing any source
    // library module. This path exercises the real async constructor installation.
    useRoot(dispose => {
        owner.childDisposers.push(dispose)
        context({ [symbol]: owner.ctx }, () => {
            const result = api.jsx('fixtureBoxGeometry', { args: [width, 0.6, 0.6] }, undefined)
            useEffect(() => {
                const geometry = $$($$(result)) as any
                if (!geometry || !owner.alive) return undefined
                const mesh = new Mesh(geometry, material)
                mesh.position.set(-1.5, -0.8, 0)
                owner.scene.add(mesh)
                owner.ctx.invalidate?.()
                return () => { owner.scene.remove(mesh); geometry.dispose(); owner.ctx.invalidate?.() }
            })
            useCleanup(() => material.dispose())
        })
    })
}
