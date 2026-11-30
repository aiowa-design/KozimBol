// Запасная сборка без Vite: esbuild + Tailwind.
import * as esbuild from 'esbuild'
import { compile } from 'tailwindcss'
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = join(root, 'dist')
const require = createRequire(import.meta.url)

await rm(dist, { recursive: true, force: true })
await mkdir(dist, { recursive: true })
await cp(join(root, 'public'), dist, { recursive: true })

await esbuild.build({
  entryPoints: [join(root, 'src/main.tsx')],
  bundle: true,
  minify: true,
  format: 'esm',
  jsx: 'automatic',
  outfile: join(dist, 'app.js'),
  loader: { '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"' },
  nodePaths: process.env.NODE_PATH ? process.env.NODE_PATH.split(':') : [],
})

const files = (await readdir(join(root, 'src'), { recursive: true })).filter((f) => f.endsWith('.tsx'))
const source = (await Promise.all(files.map((f) => readFile(join(root, 'src', f), 'utf8')))).join('\n')
const candidates = [...new Set(source.split(/[\s"'`{}<>=;]+/).filter(Boolean))]

const compiler = await compile(await readFile(join(root, 'src/index.css'), 'utf8'), {
  base: root,
  async loadStylesheet(id) {
    const path = require.resolve(id === 'tailwindcss' ? 'tailwindcss/index.css' : id)
    return { base: dirname(path), content: await readFile(path, 'utf8') }
  },
})
const css = await esbuild.transform(compiler.build(candidates), { loader: 'css', minify: true })
await writeFile(join(dist, 'app.css'), css.code)

const html = (await readFile(join(root, 'index.html'), 'utf8'))
  .replace('<script type="module" src="/src/main.tsx"></script>', '<script type="module" src="/app.js"></script>')
  .replace('</head>', '  <link rel="stylesheet" href="/app.css" />\n  </head>')
await writeFile(join(dist, 'index.html'), html)
console.log('Готово: dist/')
