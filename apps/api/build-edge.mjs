import { build } from 'esbuild'
import { builtinModules } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

// Bundles workspace code into one file for Supabase Edge (Deno); third-party
// packages stay external as pinned `npm:` specifiers that Deno resolves itself.
function versionOf(name, fromDir) {
  for (let dir = fromDir; dir !== dirname(dir); dir = dirname(dir)) {
    const pkg = join(dir, 'node_modules', name, 'package.json')
    if (existsSync(pkg)) return JSON.parse(readFileSync(pkg, 'utf8')).version
  }
  throw new Error(`cannot resolve version of ${name}`)
}

await build({
  entryPoints: ['src/edge.ts'],
  outfile: 'dist/edge/index.js',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  plugins: [{
    name: 'npm-specifiers',
    setup(b) {
      b.onResolve({ filter: /^[^./]/ }, ({ path, resolveDir }) => {
        if (path.startsWith('@sabha/')) return
        if (path.startsWith('node:') || builtinModules.includes(path)) return { path: path.startsWith('node:') ? path : `node:${path}`, external: true }
        const parts = path.split('/')
        const name = path.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
        return { path: `npm:${name}@${versionOf(name, resolveDir)}${path.slice(name.length)}`, external: true }
      })
    },
  }],
})
