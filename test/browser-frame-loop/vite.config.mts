import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
    root: fileURLToPath(new URL('.', import.meta.url)),
    server: { host: '127.0.0.1', port: 5188, strictPort: true },
    resolve: { dedupe: ['woby', 'three'] },
    // Only internal source TSX receives its matching source JSX runtime. Public
    // fixture imports and bundled modules use untouched package exports.
    plugins: [{
        name: 'source-internal-jsx',
        resolveId(id, importer) {
            if (id === '@woby/three/jsx-runtime' && importer?.replaceAll('\\', '/').includes('/three/code/'))
                return fileURLToPath(new URL('../../code/lib/jsx/runtime.tsx', import.meta.url))
            return undefined
        },
    }],
    optimizeDeps: { exclude: ['@woby/three', '@woby/three/jsx-runtime'] },
    esbuild: { jsx: 'automatic', jsxImportSource: 'woby' },
})
