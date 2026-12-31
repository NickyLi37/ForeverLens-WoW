import {
  density, glyphs, pieces, weights, type Brand, type Mark, type Picture, type Ruler,
} from './pictureKit.ts'

const context = () => {
  const pen = document.createElement('canvas').getContext('2d')
  if (!pen) throw Error('No canvas')
  return pen
}
let measuring: CanvasRenderingContext2D | undefined
let family = ''
/** The typeface of the pages. A canvas takes the names, not the variable. */
function face() {
  family ||= getComputedStyle(document.documentElement).getPropertyValue('--numeric').trim() || 'sans-serif'
  return family
}
const widths = new Map<string, number>()
export const canvasRuler: Ruler = (text, size, weight) => {
  const key = weight + '|' + size + '|' + text
  let w = widths.get(key)
  if (w === undefined) {
    measuring ??= context()
    measuring.font = weight + ' ' + size + 'px ' + face()
    widths.set(key, (w = measuring.measureText(text).width))
  }
  return w
}

/** The colours of the theme that is on. The variables hold two each, so the page has to say
 * which of them it is now, and what a mixture comes to. */
function palette() {
  const probe = document.createElement('i')
  probe.hidden = true
  document.body.append(probe)
  const known = new Map<string, string>()
  return {
    colour(css: string) {
      let value = known.get(css)
      if (!value) {
        probe.style.color = ''
        probe.style.color = css
        known.set(css, (value = getComputedStyle(probe).color))
      }
      return value
    },
    done: () => probe.remove(),
  }
}

async function artwork(marks: Mark[]) {
  const loaded = new Map<string, HTMLImageElement>()
  await Promise.all(
    [...new Set(marks.flatMap((m) => (m.kind === 'image' ? m.url : [])))].map(async (url) => {
      const image = new Image()
      image.src = url
      // One picture of the game that cannot be read leaves its place empty.
      await image.decode().then(() => loaded.set(url, image), () => {})
    }),
  )
  return loaded
}

function draw(pen: CanvasRenderingContext2D, m: Mark, colour: (css: string) => string, images: Map<string, HTMLImageElement>) {
  if (m.kind === 'text') {
    const { size, weight = weights.regular, ink = 'var(--text)' } = m.font
    pen.font = weight + ' ' + size + 'px ' + face()
    pen.fillStyle = colour(ink)
    const { list, w } = pieces(m.text, m.font, canvasRuler)
    const x = m.align === 'right' ? m.x - w : m.align === 'center' ? m.x - w / 2 : m.x
    // `y` is the middle of the line. A Chinese character reaches this far above its base line.
    for (const part of list) pen.fillText(part.text, x + part.x, m.y + size * 0.36)
  } else if (m.kind === 'box') {
    pen.beginPath()
    // The edge lies inside the box, as the inset shadows of the pages do.
    if (m.fill) {
      pen.roundRect(m.x, m.y, m.w, m.h, m.round)
      pen.fillStyle = colour(m.fill)
      pen.fill()
    }
    if (m.edge) {
      pen.beginPath()
      pen.roundRect(m.x + 1, m.y + 1, m.w - 2, m.h - 2, Math.max(0, m.round - 1))
      pen.lineWidth = 2
      pen.strokeStyle = colour(m.edge)
      pen.stroke()
    }
  } else if (m.kind === 'image') {
    const image = images.get(m.url)
    if (!image) return
    pen.save()
    pen.globalAlpha = m.fade ?? 1
    if (m.round) {
      pen.beginPath()
      pen.roundRect(m.x, m.y, m.w, m.h, m.round)
      pen.clip()
    }
    pen.drawImage(image, m.x, m.y, m.w, m.h)
    pen.restore()
  } else if (m.kind === 'glyph') {
    pen.save()
    pen.translate(m.x, m.y)
    pen.scale(m.size / 24, m.size / 24)
    pen.lineWidth = 2.2
    pen.lineCap = pen.lineJoin = 'round'
    pen.strokeStyle = colour(m.ink)
    for (const path of glyphs[m.name]) pen.stroke(new Path2D(path))
    pen.restore()
  } else {
    pen.save()
    pen.beginPath()
    for (const [i, [x, y]] of m.points.entries()) i ? pen.lineTo(x, y) : pen.moveTo(x, y)
    if (m.fill) {
      pen.fillStyle = colour(m.fill)
      pen.fill()
    }
    if (m.stroke) {
      pen.lineWidth = m.width
      pen.lineJoin = 'round'
      pen.setLineDash(m.dash ?? [])
      pen.strokeStyle = colour(m.stroke)
      pen.stroke()
    }
    pen.restore()
  }
}

/** Draws a picture in the colours of the theme that is on. */
export async function paint(picture: Picture): Promise<Blob> {
  const images = await artwork(picture.marks)
  const pen = context()
  const { canvas } = pen
  canvas.width = picture.width * density
  canvas.height = picture.height * density
  pen.scale(density, density)
  pen.imageSmoothingQuality = 'high'
  const { colour, done } = palette()
  try {
    pen.fillStyle = colour('var(--ground)')
    pen.fillRect(0, 0, picture.width, picture.height)
    for (const mark of picture.marks) draw(pen, mark, colour, images)
  } finally {
    done()
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob((file) => (file ? resolve(file) : reject(Error('No picture'))), 'image/png'),
  )
}

declare const BRAND_URL: string
declare const DAY_BRAND_URL: string
export const brandOf = (light: boolean, program: string): Brand => ({
  url: light ? DAY_BRAND_URL : BRAND_URL,
  name: program + ' ' + __APP_VERSION__,
})
