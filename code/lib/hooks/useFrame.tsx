import { $$, useContext, useEffect, useCleanup } from "woby"
import { useThree, ThreeContext, canvasCtxVersion } from "./useThree"

export const useFrames = () => useThree('frames')

export const useFrame = (fn: (state?: { gl?: any, scene?: any, camera?: any }) => void) => {
    let disposed = false
    let remove: (() => void) | undefined
    const register = (ctx: any) => {
        if (disposed || !ctx?.frames) return
        const frames = ctx.frames
        const wrappedFn = () => fn({ gl: ctx.renderers?.[0], scene: ctx.scenes?.[0], camera: ctx.cameras?.[0] })
        frames.push(wrappedFn)
        ctx.invalidate?.()
        remove = () => {
            const index = frames.indexOf(wrappedFn)
            if (index > -1) frames.splice(index, 1)
            ctx.invalidate?.()
        }
    }
    const dispose = () => {
        if (disposed) return
        disposed = true
        remove?.()
        remove = undefined
    }
    useCleanup(dispose)

    // Prefer the provider; the global context remains a legacy fallback only.
    const ctx = $$(useContext(ThreeContext) as any)
    if (ctx?.frames) register(ctx)
    else useEffect(() => {
        $$(canvasCtxVersion)
        remove?.()
        remove = undefined
        register((window as any).__canvas3dCtx)
        return () => { remove?.(); remove = undefined }
    })

    return dispose
}
