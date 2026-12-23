// Bake just the materials needed to render a small head and shoulders view.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const cache = process.argv[2]
if (!cache) throw Error('Pass the local input directory for scripts/portraits.py')
const dest = process.argv[3] || 'art/portraits'
const { scenes, surfaces, rigs, mounts, textures } = JSON.parse(await readFile(join(cache, 'portraits.json'), 'utf8'))
await mkdir(dest, { recursive: true })
const files = {}
let size = 0, group = []
async function finish() {
  if (!group.length) return
  const name = 'scene-' + String(Object.keys(files).length).padStart(2, '0') + '.portrait'
  const block = Buffer.concat(group)
  files[name] = createHash('sha256').update(block).digest('hex')
  await writeFile(join(dest, name), block)
  group = []
  size = 0
}
async function append(bytes) {
  assert.ok(bytes.length && bytes.length < 1024 * 1024)
  if (size + bytes.length + 4 > 1024 * 1024) await finish()
  const prefix = Buffer.alloc(4)
  prefix.writeUInt32LE(bytes.length)
  group.push(prefix, bytes)
  size += 4 + bytes.length
}
for (const encoded of surfaces) await append(Buffer.from(encoded, 'base64'))
for (const rig of Object.values(rigs)) {
  await append(Buffer.from(rig.data, 'base64'))
  delete rig.data
}
const browser = await chromium.launch({
  channel: process.env.FOREVERLENS_BROWSER || 'msedge', headless: true,
  args: ['--disable-background-networking'],
})
try {
  const page = await browser.newPage({ offline: true })
  const entries = Object.entries(textures)
  for (let i = 0; i < entries.length; i += 24) {
    const result = await page.evaluate(async (items) => {
      const out = []
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      for (const [, base64] of items) {
        const img = new Image()
        img.src = 'data:image/webp;base64,' + base64
        await img.decode()
        const scale = Math.min(1, 256 / Math.max(img.width, img.height))
        canvas.width = Math.max(1, img.width * scale)
        canvas.height = Math.max(1, img.height * scale)
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        out.push(canvas.toDataURL('image/webp', .87).split(',')[1])
      }
      return out
    }, entries.slice(i, i + 24))
    for (const encoded of result) {
      const bytes = Buffer.from(encoded, 'base64')
      // The offline renderer only uses pixels. Do not store colour profiles.
      if (bytes.toString('ascii', 12, 16) === 'VP8X' && bytes[20] & 32) {
        assert.equal(bytes.toString('ascii', 30, 34), 'ICCP')
        const n = bytes.readUInt32LE(34)
        const clean = Buffer.concat([bytes.subarray(0, 30), bytes.subarray(38 + n + n % 2)])
        clean.writeUInt32LE(clean.length - 8, 4)
        clean[20] &= ~32
        await append(clean)
      } else await append(bytes)
    }
  }
} finally {
  await browser.close()
}
await finish()
const index = { scenes, count: surfaces.length, rigs, mounts, tiles: Object.keys(textures).map(Number), files }
await writeFile(join(dest, 'index.json'), JSON.stringify(index) + '\n')
console.log(Object.keys(scenes).length, 'displays ·', Object.keys(files).length, 'packs')
