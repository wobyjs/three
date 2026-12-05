/* IMPORT */
import { $, $$, untrack, useEffect, useCleanup, createElement as ce, type JSX, callStack, SYMBOL_CLONE, } from "woby"
import { isFunction, isPromise, isPromiseR, toUpper, awaitAll, woby3Child, isObservableR, isNullR, isFunctionR } from "../utils"
import { Three } from "../3/three"
import { extractProps2constructor, resolveConstructorDefaults } from "./extractProps2constructor"
import { getInstance } from "./getInstance"
import { track } from "./track"
import { type consParams } from "../3/consParams"
import { type defaults } from "../3/defaults"
import { type objProps } from "../3/objProps"

const html = {
    a: true,
    abbr: true,
    address: true,
    area: true,
    article: true,
    aside: true,
    audio: true,
    b: true,
    base: true,
    bdi: true,
    bdo: true,
    big: true,
    blockquote: true,
    body: true,
    br: true,
    button: true,
    canvas: true,
    caption: true,
    cite: true,
    code: true,
    col: true,
    colgroup: true,
    data: true,
    datalist: true,
    dd: true,
    del: true,
    details: true,
    dfn: true,
    dialog: true,
    div: true,
    dl: true,
    dt: true,
    em: true,
    embed: true,
    fieldset: true,
    figcaption: true,
    figure: true,
    footer: true,
    form: true,
    h1: true,
    h2: true,
    h3: true,
    h4: true,
    h5: true,
    h6: true,
    head: true,
    header: true,
    hgroup: true,
    hr: true,
    html: true,
    i: true,
    iframe: true,
    img: true,
    input: true,
    ins: true,
    kbd: true,
    keygen: true,
    label: true,
    legend: true,
    li: true,
    link: true,
    main: true,
    map: true,
    mark: true,
    menu: true,
    menuitem: true,
    meta: true,
    meter: true,
    nav: true,
    noindex: true,
    noscript: true,
    object: true,
    ol: true,
    optgroup: true,
    option: true,
    output: true,
    p: true,
    param: true,
    picture: true,
    pre: true,
    progress: true,
    q: true,
    rp: true,
    rt: true,
    ruby: true,
    s: true,
    samp: true,
    slot: true,
    script: true,
    section: true,
    select: true,
    small: true,
    source: true,
    span: true,
    strong: true,
    style: true,
    sub: true,
    summary: true,
    sup: true,
    table: true,
    template: true,
    tbody: true,
    td: true,
    textarea: true,
    tfoot: true,
    th: true,
    thead: true,
    time: true,
    title: true,
    tr: true,
    track: true,
    u: true,
    ul: true,
    var: true,
    video: true,
    wbr: true,
    webview: true,
    svg: true,
    animate: true,
    circle: true,
    animateTransform: true,
    clipPath: true,
    defs: true,
    desc: true,
    ellipse: true,
    feBlend: true,
    feColorMatrix: true,
    feComponentTransfer: true,
    feComposite: true,
    feConvolveMatrix: true,
    feDiffuseLighting: true,
    feDisplacementMap: true,
    feDropShadow: true,
    feFlood: true,
    feFuncA: true,
    feFuncB: true,
    feFuncG: true,
    feFuncR: true,
    feGaussianBlur: true,
    feImage: true,
    feMerge: true,
    feMergeNode: true,
    feMorphology: true,
    feOffset: true,
    feSpecularLighting: true,
    feTile: true,
    feTurbulence: true,
    filter: true,
    foreignObject: true,
    g: true,
    image: true,
    line: true,
    linearGradient: true,
    marker: true,
    mask: true,
    path: true,
    pattern: true,
    polygon: true,
    polyline: true,
    radialGradient: true,
    rect: true,
    stop: true,
    symbol: true,
    text: true,
    tspan: true,
    use: true,
}

// Helper to check if a function is a Three.js class constructor
const isThreeClass = (fn: any): boolean => {
    if (typeof fn !== 'function') return false
    // Only match by reference — name-based matching causes false positives
    // when user components share a name with a registered Three.js class (e.g. "Plane")
    for (const key in Three) {
        if ((Three as any)[key] === fn) return true
    }
    return false
}

export const createElement = <K extends (keyof JSX.IntrinsicElements & keyof consParams & keyof objProps & keyof defaults), P extends JSX.IntrinsicElements & { children?: JSX.Child[], ref: JSX.Refs<JSX.IntrinsicElements[K]>, args?: [] | {} }>
    (component: K, props: P, key?: string) => {
    const stack = callStack('createElement')

    if ((component as any).name === 'Fragment')
        return woby3Child(() => props.children)
    else if (isFunction(component) && !isThreeClass(component)) // Regular function component (not a Three.js class)
        return woby3Child(() => untrack(() => component.call(component, props as P)))
    else {// String or THREE.Class based (including Three.js classes passed as functions)
        // <primitive object={threeJsInstance}> attaches a pre-created Three.js object to the scene graph
        if ((component as string) === 'primitive') {
            return (props as any).object ?? null
        }

        // Strip 'three-' prefix from custom elements and convert to camelCase
        // (registry keys — consParams/objProps/getInstance — are camelCase; cname below re-uppercases for Three[])
        let componentName = component as string
        if (typeof component === 'string' && component.startsWith('three-')) {
            // Convert kebab-case to camelCase: three-mesh-standard-material -> meshStandardMaterial
            componentName = componentName.slice(6)
                .split('-')
                .map((part, i) => i === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1))
                .join('')
        } else if (isFunction(component)) {
            // If component is a Three.js class function, use its name
            componentName = (component as any).name || ''
        }
        const cname = toUpper(componentName)
        if (!Three[cname] && !html[component as string])
            console.error(`Three.${cname} not register`)

        if (!Three[cname])
            return ce(component, props)

        const cp = track(extractProps2constructor(componentName, props as any))
        // const rcp = $$$$(cp)
        if (isObservableR(cp) || isFunctionR(cp)) {
            const r = $()
            r[SYMBOL_CLONE] = { Component: component, props }
            useEffect(() => {
                const rcp = $$(cp)
                // console.log(rcp)

                resolveConstructorDefaults<K, P>(componentName, rcp)

                if (isNullR(rcp)) return undefined

                // const rcp = $$$$(cp)
                // if (checkNull && isNullR(rcp)) return undefined
                r(getInstance(componentName as K, props, rcp, stack))
                // return getContextualInstance(component, props, cp)
            })
            return r
        }
        else if (isPromiseR(cp)) {
            const r = $()
            const resolved = $<{ params: any, props: any }>()
            let cancelled = false
            r[SYMBOL_CLONE] = { Component: component, props }
            useCleanup(() => { cancelled = true })
            // Registered synchronously in the constructor's owner/context. Late
            // Promise continuations only write data, never call ambient hooks.
            useEffect(() => {
                const value = $$(resolved)
                if (cancelled || !value) return
                if (!Three[cname]) {
                    console.error(`Three['${cname}'] not found, please register it`)
                    return
                }
                untrack(() => {
                    resolveConstructorDefaults<K, P>(componentName, value.params)
                    // Constructor-only props must no longer contain the original
                    // Promise: fixReactiveProps would otherwise write it back.
                    const resolvedProps = { ...props }
                    // Argument extraction has already copied named args into props.
                    // Resolve their Promise values without mutating caller props.
                    for (const key of Object.keys(resolvedProps)) {
                        if (key in value.props) resolvedProps[key] = value.props[key]
                    }
                    r(getInstance(componentName as K, resolvedProps, value.params, stack))
                })
            })
            // awaitAll traverses enumerable prototype helpers on arrays. Resolve
            // a plain indexed copy, then restore the constructor's array shape.
            const isArray = Array.isArray(cp)
            const input = Object.assign({}, cp)
            const promiseProps = Object.fromEntries(Object.keys(props)
                .filter(key => isPromise(props[key]))
                .map(key => [key, props[key]]))
            void Promise.all([awaitAll(input), awaitAll(promiseProps)]).then(([params, resolvedProps]) => {
                if (cancelled) return
                resolved({ params: isArray ? Array.from({ length: (cp as any[]).length }, (_, i) => params[i]) : params, props: resolvedProps })
            }).catch(error => { if (!cancelled) console.error(error) })
            return r
            // })), SYMBOL_UNTRACKED_UNWRAPPED, HAS_PROMISE)
        }

        else {
            const fn = woby3Child(() => {
                // resolve constructor params 1 time,
                // reactive constructor params but also set-able in obj instance, done in fixReactiveProps
                resolveConstructorDefaults<K, P>(componentName, cp)
                return untrack(getInstance(componentName as K, props, cp, stack))
            })
            fn[SYMBOL_CLONE] = { Component: component, props }
            return fn
        }
    }
}

