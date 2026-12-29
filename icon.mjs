import { badge } from './desktop/emblem.mjs'
import pngToIco from 'png-to-ico'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
const images = [16, 24, 32, 48, 64, 128, 256].map((width) => badge(width))
await writeFile('desktop/brand.ico', await pngToIco(images))

// macOS draws a program’s icon inside a clear margin: 824 of
// 1024 pixels. iconutil ships with macOS and packs the sizes the Dock asks for.
export async function macIcon(file = 'desktop/brand.icns') {
  const temp = await mkdtemp(path.join(tmpdir(), 'foreverlens-icon-'))
  try {
    const set = path.join(temp, 'brand.iconset')
    await mkdir(set)
    for (const points of [16, 32, 128, 256, 512])
      for (const scale of [1, 2]) {
        const width = points * scale
        const inset = Math.round(width * 100 / 1024)
        const name = 'icon_' + points + 'x' + points + (scale === 2 ? '@2x' : '') + '.png'
        await writeFile(path.join(set, name), badge(width, inset))
      }
    execFileSync('iconutil', ['--convert', 'icns', '--output', path.resolve(file), set])
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
  return file
}
