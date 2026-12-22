// A pinned Lanczos atlas makes the same high-quality portraits available
// on build machines without FFmpeg. Rebuild it only when the sources change.
import './addon-art.mjs'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { catalog } from './src/catalog.ts'

const bosses = catalog.filter((b) => b.raid)
const file = 'addon/ForeverLens/RaidFaces.tga'
const source = 'art/raid-faces.tga'
const tile = 64,
  columns = 8,
  width = tile * columns,
  height = tile * 4
if (bosses.length > 32) throw Error('Expand the atlas and Panel.lua together')
const atlas = Buffer.alloc(18 + width * height * 4)
atlas[2] = 2
atlas.writeUInt16LE(width, 12)
atlas.writeUInt16LE(height, 14)
atlas[16] = 32
atlas[17] = 0x28
if (!process.argv.includes('--rebuild-atlas')) {
  const pixels = await readFile(source)
  if (pixels.length !== atlas.length || !pixels.subarray(0, 18).equals(atlas.subarray(0, 18))) {
    throw new Error('Invalid game portrait atlas in ' + source)
  }
  await writeFile(file, pixels)
} else {
  for (const [i, boss] of bosses.entries()) {
    const pixels = execFileSync(
          'ffmpeg',
          [
            '-v',
            'error',
            '-i',
            'art/boss/' + boss.encounter + '.jpg',
            '-vf',
            'scale=64:64:flags=lanczos',
            '-frames:v',
            '1',
            '-f',
            'rawvideo',
            '-pix_fmt',
            'bgra',
            'pipe:1',
          ],
          { windowsHide: true },
        )
    if (pixels.length !== tile * tile * 4) throw Error('Bad portrait ' + boss.encounter)
    for (let y = 0; y < tile; y++) {
      const base = (Math.floor(i / columns) * tile + y) * width + (i % columns) * tile
      pixels.copy(atlas, 18 + 4 * base, y * tile * 4, (y + 1) * tile * 4)
    }
  }
  await writeFile(source, atlas)
  await writeFile(file, atlas)
}
