import { readFile } from 'node:fs/promises'
import { PNG } from 'pngjs'

// The launcher, minimap and store all use one transparent badge. Area averaging
// keeps the silver rim and gold band intact even at the smallest tray size.
// Average premultiplied colours to keep transparent pixels out of the edges.
const source = PNG.sync.read(await readFile(new URL('./emblem.png', import.meta.url)))
export function emblem(size, inset = 0) {
  const width = size - inset * 2
  const { width: w, height: h, data } = source
  if (w !== h || width < 1 || width > w) throw Error('Invalid emblem size')
  const out = new PNG({ width: size, height: size, fill: true })
  const step = w / width
  for (let y = 0; y < width; y++) {
    const top = step * y, bottom = Math.min(w, step * (y + 1))
    for (let x = 0; x < width; x++) {
      const left = step * x, right = Math.min(w, step * (x + 1))
      let r = 0, g = 0, b = 0, a = 0
      for (let j = Math.floor(top); j < bottom; j++) {
        const dy = Math.min(bottom, j + 1) - Math.max(top, j)
        for (let i = Math.floor(left); i < right; i++) {
          const p = (j * w + i) * 4
          const weight = (Math.min(right, i + 1) - Math.max(left, i)) * dy * data[p + 3]
          r += data[p] * weight
          g += data[p + 1] * weight
          b += data[p + 2] * weight
          a += weight
        }
      }
      if (!a) continue
      const q = ((y + inset) * size + x + inset) * 4
      out.data[q] = Math.round(r / a)
      out.data[q + 1] = Math.round(g / a)
      out.data[q + 2] = Math.round(b / a)
      out.data[q + 3] = Math.round(a / (step * step))
    }
  }
  return out
}
export const badge = (size, inset) => PNG.sync.write(emblem(size, inset))
