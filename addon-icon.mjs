// Rasterize the project's SVG mark into a 32-bit, top-left true-color TGA for WoW.
import { Resvg } from '@resvg/resvg-js'
import { writeFile } from 'node:fs/promises'
import { tile } from './desktop/identity.mjs'
const rendered = new Resvg(tile(), {
  font: { loadSystemFonts: false },
  fitTo: { mode: 'width', value: 128 },
}).render()
const { width, height, pixels } = rendered
const tga = Buffer.alloc(18 + pixels.length)
tga[2] = 2
tga.writeUInt16LE(width, 12)
tga.writeUInt16LE(height, 14)
tga[16] = 32
tga[17] = 0x28
for (let i = 0; i < pixels.length; i += 4) {
  const alpha = pixels[i + 3]
  for (let c = 0; c < 3; c++) {
    tga[18 + i + c] = alpha ? Math.min(255, Math.round((pixels[i + 2 - c] * 255) / alpha)) : 0
  }
  tga[18 + i + 3] = alpha
}
await writeFile('addon/ForeverLens/Mark.tga', tga)
