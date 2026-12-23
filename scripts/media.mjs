// Run after a deliberate art update, then review the individual digest changes.
// No network access. The paths in this file are the versioned source images.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { artFile, checkImage, checkLibrary } from './artwork.mjs'
import assert from 'node:assert/strict'
import { fittingFile, readFitting } from './fitting.mjs'

readFitting()
const target = 'art/checksums.json'
const files = new Map()
for (const name of readdirSync('art', { recursive: true }).map((s) => s.replaceAll('\\', '/')).sort()) {
  const path = 'art/' + name
  if (!/\.(?:webp|png|jpe?g|tga)$/i.test(path)) continue
  if (fittingFile.test(path)) continue // checked against the fitting room index
  assert.ok(artFile.test(path), 'Unknown image ' + path)
  files.set(path, checkImage(path, readFileSync(path)))
}
const output = JSON.stringify(Object.fromEntries(files), null, 2) + '\n'
const refresh = process.argv.includes('--write')
files.set(target, refresh ? output : readFileSync(target, 'utf8'))
for (const name of ['manifest.json', 'maps/sources.json', 'banners/index.json', 'banners/prompts.json'])
  files.set('art/' + name, readFileSync('art/' + name, 'utf8'))
const count = checkLibrary(files)
if (refresh) writeFileSync(target, output)
console.log('Verified', count, 'source images and atlas, content digests, file formats and source references')
