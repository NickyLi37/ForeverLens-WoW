// 32-bit top-left, uncompressed TGA. The badge already has straight alpha.
import { writeFile } from 'node:fs/promises'
import { emblem } from './desktop/emblem.mjs'
const { width, height, data } = emblem(128)
const tga = Buffer.alloc(18 + data.length)
tga[2] = 2
tga.writeUInt16LE(width, 12)
tga.writeUInt16LE(height, 14)
tga[16] = 32
tga[17] = 0x28
for (let i = 0; i < data.length; i += 4) {
  tga[i + 18] = data[i + 2]
  tga[i + 19] = data[i + 1]
  tga[i + 20] = data[i]
  tga[i + 21] = data[i + 3]
}
await writeFile('addon/ForeverLens/Mark.tga', tga)
