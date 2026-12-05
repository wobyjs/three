#!/usr/bin/env node
// Stage first; applying is a separate, explicit command. Never clean public trees.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFile, writeFile, mkdir, mkdtemp, readdir, lstat, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2).filter(arg => arg !== '--')
const command = args[0] ?? 'stage'
const suppliedStage = args[1]
if (!['stage', 'check', 'apply'].includes(command) || args.length > 2 || (command !== 'stage' && !suppliedStage)) {
    throw new Error('Usage: node tools/sync-public-artifacts.mjs stage | check <stage-directory> | apply <stage-directory>')
}
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const slash = value => value.split(path.sep).join('/')
const safePath = (base, relative) => {
    if (typeof relative !== 'string' || relative.includes('\\') || path.isAbsolute(relative) || relative.split('/').some(p => !p || p === '.' || p === '..')) throw new Error(`Unsafe artifact path: ${relative}`)
    const resolved = path.resolve(base, relative)
    if (!resolved.startsWith(base + path.sep)) throw new Error(`Path escapes its directory: ${relative}`)
    return resolved
}
const existing = async file => {
    try { return await readFile(file) } catch (error) { if (error.code === 'ENOENT') return null; throw error }
}
const filesIn = async directory => {
    const result = []
    const walk = async current => {
        for (const entry of (await readdir(current, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
            const file = path.join(current, entry.name)
            if (entry.isSymbolicLink()) throw new Error(`Unexpected symlink in artifact input: ${file}`)
            if (entry.isDirectory()) await walk(file)
            else if (entry.isFile()) result.push(file)
        }
    }
    await walk(directory)
    return result
}
const run = args => {
    console.log(`pnpm exec ${args.join(' ')}`)
    // Reuse the package manager which launched this script. A shadowing workspace
    // pnpm.cmd can otherwise resolve a different (or missing) pnpm installation.
    const manager = process.env.npm_execpath
    const executable = manager ? process.execPath : (process.platform === 'win32' ? 'cmd.exe' : 'pnpm')
    const childArgs = manager ? [manager, 'exec', ...args] : (process.platform === 'win32' ? ['/d', '/s', '/c', 'pnpm', 'exec', ...args] : ['exec', ...args])
    const result = spawnSync(executable, childArgs, { cwd: root, stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0) throw new Error(`Command failed (${result.status}): pnpm exec ${args.join(' ')}`)
}
const inputPaths = async () => [
    'package.json', 'tsconfig.json', 'tsconfig.runtime.json', 'tsconfig.declarations.json', 'tsconfig.public-api.json',
    'vite.config.mts', 'vite.config.umd.mts', 'tools/sync-public-artifacts.mjs', 'test/public-api.types.tsx',
    ...((await filesIn(path.join(root, 'code'))).map(file => slash(path.relative(root, file))))
].sort()
const snapshotInputs = async () => Promise.all((await inputPaths()).map(async relative => ({ path: relative, hash: hash(await readFile(safePath(root, relative))) })))
const checkInputs = async expected => {
    const current = await snapshotInputs()
    if (JSON.stringify(current) !== JSON.stringify(expected)) throw new Error('Source/configuration changed since staging; stage again before applying.')
}
const publicPath = relative => {
    // tsc preserves code/ layout. Public lib/ is code/lib/, NOT lib/lib/.
    if (relative.startsWith('lib/') || relative.startsWith('src/') || relative.startsWith('examples/jsm/')) return relative
    if (/^three-types\.(js|ts|d\.ts|d\.ts\.map)$/.test(relative)) return relative
    if (/^jsx-(dev-)?runtime\.(js|ts|tsx|d\.ts|d\.ts\.map)$/.test(relative)) return relative
    throw new Error(`Compiler emitted an unexpected public module: ${relative}`)
}
const allowedTarget = relative => /^(lib\/|src\/|examples\/jsm\/).+\.(js|js\.map|ts|tsx|d\.ts|d\.ts\.map)$/.test(relative) || /^dist\/.+\.(js|js\.map)$/.test(relative) || /^(three-types|jsx-runtime|jsx-dev-runtime)\.(js|ts|tsx|d\.ts|d\.ts\.map)$/.test(relative)
const checkNoSymlink = async (base, relative) => {
    let current = base
    for (const segment of relative.split('/')) {
        current = path.join(current, segment)
        try { if ((await lstat(current)).isSymbolicLink()) throw new Error(`Refusing symlink target: ${current}`) }
        catch (error) { if (error.code !== 'ENOENT') throw error }
    }
}

if (command === 'stage') {
    if (suppliedStage) throw new Error('stage creates a fresh temporary directory; it does not overwrite a supplied directory.')
    const stage = await mkdtemp(path.join(tmpdir(), 'woby-three-public-'))
    console.log(`Stage directory: ${stage}`)
    const inputs = await snapshotInputs()
    const runtime = path.join(stage, 'runtime')
    const declarations = path.join(stage, 'declarations')
    const output = path.join(stage, 'public')
    await mkdir(output, { recursive: true })
    run(['tsc', '-p', 'tsconfig.runtime.json', '--outDir', runtime, '--pretty', 'false'])
    run(['tsc', '-p', 'tsconfig.declarations.json', '--outDir', declarations, '--pretty', 'false'])
    const records = new Map()
    const add = async (relative, bytes) => {
        if (!allowedTarget(relative) || records.has(relative)) throw new Error(`Unexpected or duplicate target: ${relative}`)
        const destination = safePath(output, relative)
        await mkdir(path.dirname(destination), { recursive: true })
        await writeFile(destination, bytes)
        // Inspect each current target before proposing its replacement.
        await checkNoSymlink(root, relative)
        const previous = await existing(safePath(root, relative))
        records.set(relative, { path: relative, hash: hash(bytes), previousHash: previous === null ? null : hash(previous) })
    }
    for (const directory of [runtime, declarations]) {
        for (const file of await filesIn(directory)) {
            const relative = slash(path.relative(directory, file))
            const target = publicPath(relative)
            let bytes = await readFile(file)
            if (relative.endsWith('.d.ts.map')) {
                const map = JSON.parse(bytes)
                map.sources = map.sources.map(source => {
                    const canonical = source.startsWith('file:') ? fileURLToPath(source) : path.resolve(path.dirname(file), map.sourceRoot ?? '', source)
                    return slash(path.relative(path.dirname(safePath(root, target)), canonical))
                })
                map.sourceRoot = ''
                bytes = Buffer.from(JSON.stringify(map) + '\n')
            }
            await add(target, bytes)
        }
    }
    // Root and JSX exports must resolve the same canonical runtime declarations.
    await add('lib/jsx-runtime.d.ts', Buffer.from("export * from './jsx/jsx-runtime';\n"))
    await add('lib/jsx-dev-runtime.d.ts', Buffer.from("export * from './jsx/jsx-dev-runtime';\n"))
    run(['vite', 'build', '--outDir', path.join(stage, 'bundles'), '--emptyOutDir', 'false'])
    run(['vite', 'build', '--config', 'vite.config.umd.mts', '--outDir', path.join(stage, 'bundles'), '--emptyOutDir', 'false'])
    for (const file of await filesIn(path.join(stage, 'bundles'))) {
        const target = `dist/${slash(path.relative(path.join(stage, 'bundles'), file))}`
        let bytes = await readFile(file)
        if (file.endsWith('.map')) {
            const map = JSON.parse(bytes)
            map.sources = map.sources.map(source => {
                const canonical = source.startsWith('file:') ? fileURLToPath(source) : path.resolve(path.dirname(file), map.sourceRoot ?? '', source)
                return slash(path.relative(path.dirname(safePath(root, target)), canonical))
            })
            map.sourceRoot = ''
            bytes = Buffer.from(JSON.stringify(map) + '\n')
        }
        await add(target, bytes)
    }
    for (const required of ['lib/index.d.ts', 'lib/components/Canvas3D.d.ts', 'lib/hooks/useThree.d.ts', 'lib/jsx-runtime.d.ts', 'lib/jsx-dev-runtime.d.ts', 'three-types.d.ts', 'dist/index.es.js', 'dist/jsx-runtime.es.js', 'dist/jsx-dev-runtime.es.js', 'dist/woby3.umd.js']) {
        if (!records.has(required)) throw new Error(`Missing required public artifact: ${required}`)
    }
    // Validate actual package self-exports in the staged package, without source aliases.
    for (const relative of ['package.json', 'tsconfig.json', 'tsconfig.runtime.json', 'tsconfig.public-api.json', 'code/global.d.ts', 'code/process.d.ts', 'test/public-api.types.tsx']) {
        const destination = safePath(output, relative)
        await mkdir(path.dirname(destination), { recursive: true })
        await writeFile(destination, await readFile(safePath(root, relative)))
    }
    await symlink(path.join(root, 'node_modules'), path.join(output, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
    console.log('Checking declaration-only public exports')
    run(['tsc', '-p', path.join(output, 'tsconfig.public-api.json'), '--pretty', 'false'])
    // Existing public .ts/.tsx counterparts shadow .d.ts during TS extension
    // substitution. Synchronize only sources belonging to emitted modules.
    for (const file of await filesIn(runtime)) {
        const relative = slash(path.relative(runtime, file))
        if (!relative.endsWith('.js')) continue
        const stem = relative.slice(0, -3)
        let found = false
        for (const extension of ['.ts', '.tsx']) {
            const source = await existing(safePath(path.join(root, 'code'), stem + extension))
            if (source === null) continue
            await add(publicPath(stem + extension), source)
            found = true
            break
        }
        if (!found) throw new Error(`No canonical source counterpart for ${relative}`)
    }
    console.log('Checking mixed source/declaration public exports')
    run(['tsc', '-p', path.join(output, 'tsconfig.public-api.json'), '--pretty', 'false'])
    await checkInputs(inputs)
    const manifest = { format: 1, root, inputs, artifacts: [...records.values()].sort((a, b) => a.path.localeCompare(b.path, 'en')) }
    await writeFile(path.join(stage, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
    console.log(`Staged ${records.size} artifacts. No public files changed.\nReview: node tools/sync-public-artifacts.mjs check "${stage}"\nApply after approval: node tools/sync-public-artifacts.mjs apply "${stage}"`)
} else {
    const stage = path.resolve(suppliedStage)
    const manifest = JSON.parse(await readFile(path.join(stage, 'manifest.json'), 'utf8'))
    if (manifest.format !== 1 || manifest.root !== root || !Array.isArray(manifest.artifacts) || manifest.artifacts.length === 0) throw new Error('Invalid or foreign stage manifest.')
    await checkInputs(manifest.inputs)
    const seen = new Set()
    const updates = []
    for (const artifact of manifest.artifacts) {
        if (!allowedTarget(artifact.path) || seen.has(artifact.path)) throw new Error(`Invalid target: ${artifact.path}`)
        seen.add(artifact.path)
        const target = safePath(root, artifact.path)
        await checkNoSymlink(root, artifact.path)
        const bytes = await readFile(safePath(path.join(stage, 'public'), artifact.path))
        const previous = await existing(target)
        if (hash(bytes) !== artifact.hash) throw new Error(`Staged artifact changed: ${artifact.path}`)
        if ((previous === null ? null : hash(previous)) !== artifact.previousHash) throw new Error(`Public target changed since staging: ${artifact.path}`)
        if (artifact.hash !== artifact.previousHash) updates.push({ target, bytes, path: artifact.path })
    }
    for (const update of updates) console.log(`${command === 'apply' ? 'WRITE' : 'CHANGE'} ${update.path}`)
    if (command === 'apply') {
        // All preconditions checked before any write. Unrelated and obsolete files are preserved.
        for (const update of updates) {
            await mkdir(path.dirname(update.target), { recursive: true })
            await writeFile(update.target, update.bytes)
        }
    }
    console.log(`${command === 'apply' ? 'Applied' : 'Verified'} ${updates.length} changed artifacts; no deletions, version bumps or package publication.`)
}
