import './addon-catalog.mjs'
import { portraitMarkup } from './scripts/portraits.mjs'
import { fittingMarkup } from './scripts/fitting.mjs'
import './addon-icon.mjs'
import './icon.mjs'
import './addon-faces.mjs'
import { profile } from './art/profile.mjs'
import { mark, dayMark, tile, svgURL } from './desktop/identity.mjs'
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { packedBattle } from './demo.mjs'

const options = {
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
  legalComments: 'inline',
  define: { 'process.env.NODE_ENV': '"production"' },
}
const compile = async (entry, extra = {}) =>
  (await build({ ...options, entryPoints: [entry], ...extra })).outputFiles[0].text

const worker = await compile('src/worker.ts')
const banners = JSON.parse(await readFile('art/banners/index.json', 'utf8'))
async function loadLibrary() {
  const { urls, spells, textures, portraits, fallback } = JSON.parse(
    await readFile('art/manifest.json', 'utf8'),
  )
  const artwork = async (file) => {
    const mime = path.extname(file).slice(1).replace('jpg', 'jpeg')
    return 'data:image/' + mime + ';base64,' + (await readFile(file)).toString('base64')
  }
  const pictures = Object.fromEntries(
    await Promise.all(
      Object.keys(urls).map(async (key) => {
        if (key.startsWith('zones/')) {
          const name = key.slice(6)
          if (!banners[name]) throw Error('Missing instance scene ' + name)
          return [key, await artwork('art/banners/' + name + '.webp')]
        }
        if (textures[key] || portraits[key]) return [key, await artwork('art/' + key + '.webp')]
        const png = 'art/' + key + '.png'
        const url = await artwork(png).catch((e) => {
          if (e.code !== 'ENOENT') throw e
          return artwork('art/' + key + '.jpg')
        })
        return [key, url]
      }),
    ),
  )
  for (const id of [3052, 2981, 249]) {
    pictures['raid/' + id] = await artwork('art/raids/' + id + '.jpg')
  }
  for (const [name, scene] of Object.entries(banners)) {
    if (scene.width <= 1024) pictures['wide/' + name] = await artwork('art/banners/wide/' + name + '.webp')
  }
  const floors = JSON.parse(await readFile('art/maps/sources.json', 'utf8')).files
  const maps = Object.fromEntries(await Promise.all(
    floors.map(async ({ file }) => ['map/' + path.parse(file).name, await artwork('art/maps/' + file)]),
  ))
  return { pictures, spells, fallback, maps }
}
const { pictures, spells, fallback, maps } = await loadLibrary()
console.log(
  'Artwork:',
  profile,
  Object.keys(pictures).length,
  'images,',
  Object.keys(maps).length,
  'map files',
)
const BRAND_URL = JSON.stringify(svgURL(mark))
const DAY_BRAND_URL = JSON.stringify(svgURL(dayMark))
const appIcon = svgURL(tile())
const tables = { icons: { spells, fallback } }
const app = await compile('src/index.tsx', {
  jsx: 'automatic',
  jsxImportSource: '@foreverlens',
  plugins: [
    {
      name: 'tables',
      setup(ctx) {
        ctx.onLoad({ filter: /\.json$/ }, async (file) => {
          const id = path.relative('.', file.path).replaceAll('\\', '/')
          tables[id] = JSON.parse(await readFile(file.path, 'utf8'))
          return { contents: 'export default JSON.parse(document.getElementById("' + id + '").textContent)' }
        })
      },
    },
    {
      name: 'app-language',
      setup(ctx) {
        ctx.onResolve({ filter: /^@foreverlens$/ }, () => ({
          path: path.resolve('node_modules/react/index.js'),
        }))
        ctx.onResolve({ filter: /^@foreverlens\/jsx-runtime$/ }, () => ({
          path: path.resolve('src/localized-jsx.mjs'),
        }))
      },
    },
  ],
  define: {
    ...options.define,
    __APP_VERSION__: JSON.stringify(JSON.parse(await readFile('package.json', 'utf8')).version),
    BRAND_URL,
    DAY_BRAND_URL,
    WORKER_JS: JSON.stringify(worker),
  },
})
// V8 parses the app's script again for the errors that React creates while it loads.
// Pictures and tables stay outside it, as text that nothing executes.
const library = [
  fittingMarkup(),
  portraitMarkup(),
  ...Object.entries({ ...pictures, ...maps }).map(
    ([key, url]) => '<script id="art/' + key + '" type="text/plain">' + url + '</script>',
  ),
  ...Object.keys(tables)
    .sort()
    .map((id) => {
      const text = JSON.stringify(tables[id]).replaceAll('<', '\\u003c')
      return '<script id="' + id + '" type="application/json">' + text + '</script>'
    }),
].join('')
// Offline copies can be opened in older Edge builds. They accept the custom
// properties but discard every color that resolves to an unknown light-dark().
// Generate both fallback palettes from the same tokens as the desktop app.
const tokens = await compile('src/tokens.css')
const pairs = [...tokens.matchAll(/(--[\w-]+):\s*light-dark\((#[\da-f]+),\s*(#[\da-f]+)\)/gi)]
const palette = (index) => pairs.map((match) => match[1] + ':' + match[index]).join(';')
const paletteFallback = '@supports not (color:light-dark(white,black)){:root{' + palette(3) +
  '}html[data-theme=light]{' + palette(2) + '}}'
const css =
  tokens + paletteFallback +
  (await compile('src/replay.css')) +
  (await compile('src/playerReport.css')) +
  (await compile('src/insights.css')) +
  (await compile('src/attempts.css')) +
  (await compile('src/base.css')) +
  (await compile('src/timeline.css')) +
  (await compile('src/lens.css')) +
  (await compile('src/finder.css')) +
  (await compile('src/assistant.css')) +
  (await compile('src/raid.css')) +
  (await compile('src/journal.css')) +
  (await compile('src/modern.css')) +
  (await compile('src/desktop.css')) +
  (await compile('src/review.css')) +
  (await compile('src/controls.css')) +
  (await compile('src/auras.css')) +
  (await compile('src/directory.css')) +
  (await compile('src/legibility.css')) +
  (await compile('src/home.css')) +
  (await compile('src/supplies.css')) +
  (await compile('src/resources.css')) +
  (await compile('src/loadout.css')) +
  (await compile('src/best.css')) +
  (await compile('src/plans.css')) +
  (await compile('src/fitting.css')) +
  (await compile('src/coaching.css')) +
  (await compile('src/strategy.css')) +
  (await compile('src/sonya.css')) +
  (await compile('src/night.css')) +
  (await compile('src/workspace.css'))
// Only a generated test encounter is included in the distributable.
const seed = packedBattle()
const licenses = await Promise.all(
  ['react', 'react-dom', 'scheduler', 'lucide-react'].map(
    async (name) => name + '\n' + (await readFile('node_modules/' + name + '/LICENSE', 'utf8')),
  ),
)
licenses.push(await readFile('licenses/WoWSims-MIT', 'utf8'))
licenses.push(await readFile('LICENSE', 'utf8'))
licenses.push(await readFile('licenses/ASSETS.md', 'utf8'))
const html = `<!doctype html>
<html lang="zh-CN" data-art-profile="${profile}"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; worker-src blob:; img-src data: blob:; base-uri 'none'; form-action 'none'">
<title>无限战纪 · ForeverLens</title>
<script>try{document.documentElement.dataset.theme=localStorage.getItem('foreverlens.theme')==='light'?'light':'dark'}catch{}</script>
<link rel="icon" type="image/svg+xml" href="${svgURL(tile(true))}">
<style>${css}</style>
</head><body>
<div id="app">正在读取本地战斗数据…</div>
<script id="seed" type="application/octet-stream" data-mode="demo">${seed}</script>
${library}
<script id="bundle">${app.replace(/<\/script/gi, '<\\/script')}</script>
<!-- ${licenses.join('\n').replaceAll('--', '- -')} -->
</body></html>`
await mkdir('dist', { recursive: true })
await writeFile('dist/ForeverLens.html', html)
console.log('dist/ForeverLens.html · ' + Math.ceil(Buffer.byteLength(html) / 1024) + ' KiB')

await build({
  bundle: true,
  platform: 'node',
  target: 'node22',
  entryPoints: ['desktop/watcher.ts'],
  outfile: 'dist/watcher.cjs',
  format: 'cjs',
})
// Keep the quick window independent. Only the zone key travels over IPC.
const BRIEF_SCENES = JSON.stringify(
  Object.fromEntries(
    Object.entries(banners).map(([key, v]) => [
      key,
      { src: pictures['zones/' + key], focus: v.focus },
    ]),
  ),
)
const quick = await compile('src/Brief.tsx', {
  jsx: 'automatic',
  define: { ...options.define, BRAND_URL: JSON.stringify(appIcon), BRIEF_SCENES },
})
const pocket =
  '<html lang="zh-CN"><head><meta charset="utf-8">' +
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'\">" +
  '<title>无限战纪</title><style>' +
  (await compile('src/brief.css')) +
  '</style></head>' +
  '<body><div id="brief"></div><script>' +
  quick.replaceAll('</script', '<\\/script') +
  '</script><!-- ' +
  licenses.join('\n').replaceAll('--', '- -') +
  ' --></body></html>'
await writeFile('dist/Brief.html', '<!doctype html>' + pocket)
