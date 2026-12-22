// The relief canvas is the fallback for uncalibrated areas and demos.
import type { RaidMap } from './maps.ts'
export type FloorLayer = { map: RaidMap; image: HTMLImageElement }
type Theme = 'hyjal' | 'onyxia' | 'deep' | 'neutral'
const maps = new Map<Theme, HTMLCanvasElement>()
export function terrain(theme: Theme) {
  const relief = maps.get(theme)
  if (relief) return relief
  const c = document.createElement('canvas')
  const w = (c.width = 1220),
    h = (c.height = 656)
  const ctx = c.getContext('2d')!
  const image = ctx.createImageData(w, h),
    rgba = image.data
  let state = 8337
  const random = () => ((state = Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const values = Float32Array.from({ length: 65536 }, () => random() - 0.5)
  const smooth = (a: number) => a * a * (3 - 2 * a)
  function noise(x: number, y: number) {
    const ix = Math.floor(x),
      iy = Math.floor(y)
    const ax = smooth(x - ix),
      ay = smooth(y - iy)
    const i = ((iy & 255) << 8) + (ix & 255)
    return (
      ((1 - ax) * values[i] + ax * values[(i + 1) & 65535]) * (1 - ay) +
      ((1 - ax) * values[(i + 256) & 65535] + ax * values[(i + 257) & 65535]) * ay
    )
  }
  const [base, tone, accent] = {
    hyjal: [
      [8, 16, 20],
      [24, 53, 48],
      [125, 192, 140],
    ],
    onyxia: [
      [19, 12, 13],
      [66, 31, 24],
      [255, 112, 37],
    ],
    deep: [
      [9, 12, 24],
      [31, 41, 73],
      [162, 124, 238],
    ],
    neutral: [
      [10, 18, 23],
      [22, 44, 51],
      [144, 191, 195],
    ],
  }[theme]
  const z = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (x - w * 0.49) / w,
        dy = (y - h * 0.5) / h,
        r = Math.sqrt(dx * dx + dy * dy * 0.72)
      let u = x * 0.006 + 3.64,
        v = y * 0.006 - 4.92
      u += noise(u * 0.98, v) * 0.5
      v += noise(u, v) * 0.5
      let a = 0.43,
        f = 0
      for (let i = 0; i < 6; i++) {
        f += noise(u, v) * a
        const t = u
        u = u * 1.59 + v * 1.22
        v = v * 1.59 - t * 1.22
        a *= 0.45
      }
      z[y * w + x] = r + f * 0.58
    }
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const v = z[i]
      const slope = v - (z[i - w - 1] || v),
        grad = Math.abs(v - (z[i - 1] || v)) + Math.abs(v - (z[i - w] || v))
      const n = v * 43,
        edge = Math.abs(n - Math.round(n))
      const line = Math.max(0, 1 - edge / (0.016 + Math.min(0.3, grad * 32)))
      const r = Math.hypot(x / w - 0.5, y / h - 0.5)
      const shadow = Math.min(1, Math.max(0, (v - 0.19) * 3.45))
      const highlight = Math.min(1, Math.max(-1, slope * 145)) * shadow
      const light =
        (0.65 + noise(x / 290, y / 290) * 0.65 + highlight * 0.49 - r * 0.48) * (1 - 0.56 * shadow)
      const detail =
        line * (Math.round(n) % 5 === 0 ? 20 : 12) * (0.18 + shadow) + (random() - 0.5) * 6
      const natural = (noise(x / 68, y / 76) + 0.4) * 0.55
      const precipice = Math.max(0.005, Math.min(0.28, (r - 0.27) * 1.2))
      const fault =
        theme === 'onyxia' ? Math.pow(Math.max(0, 1 - edge * 24), 2) * precipice * natural * 4 : 0
      for (let n = 0; n < 3; n++) {
        rgba[i * 4 + n] =
          base[n] +
          tone[n] * light +
          detail * 0.82 +
          accent[n] * (natural * precipice * 0.4 + fault)
      }
      rgba[i * 4 + 3] = 255
    }
  ctx.putImageData(image, 0, 0)
  function shard(x: number, y: number, length: number, width: number, rotation: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rotation)
    const shape = (p: number[][], fill: string) => {
      ctx.beginPath()
      for (const [a, b] of p) ctx.lineTo(a * width, b * length)
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
      ctx.strokeStyle = '#e0dcff33'
      ctx.lineWidth = 0.6
      ctx.stroke()
    }
    shape(
      [
        [0, 0],
        [-0.47, -0.64],
        [-0.05, -1],
        [0.43, -0.73],
        [0.4, 0],
      ],
      '#28234f',
    )
    shape(
      [
        [-0.47, -0.64],
        [-0.05, -1],
        [0.05, -0.63],
      ],
      '#a697ec',
    )
    shape(
      [
        [0.43, -0.73],
        [-0.05, -1],
        [0.05, -0.63],
      ],
      '#7363bb',
    )
    shape(
      [
        [0.43, -0.73],
        [0.05, -0.63],
        [0.05, -0.02],
        [0.4, 0],
      ],
      '#58478f',
    )
    shape(
      [
        [-0.47, -0.64],
        [0.05, -0.63],
        [0.05, 0],
        [0, 0],
      ],
      '#44387d',
    )
    ctx.restore()
  }
  function branch(x: number, y: number, length: number, rotation: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rotation)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(-10, -length * 0.4, 5, -length)
    ctx.strokeStyle = '#79965d'
    ctx.lineWidth = 1
    ctx.stroke()
    for (let i = 0; i < 12; i++) {
      const size = length * 0.27 * (1 - i / 15)
      for (const side of [-1, 1]) {
        ctx.save()
        ctx.translate(8 * Math.pow(i / 11, 2) - 4, -(i / 12) * length)
        ctx.rotate(side * (1.4 - i * 0.09))
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.quadraticCurveTo(size * 0.32, -size * 0.45, 0, -size)
        ctx.quadraticCurveTo(-size * 0.25, -size * 0.35, 0, 0)
        ctx.fillStyle = i % 2 ? '#417356' : '#72914f'
        ctx.fill()
        ctx.restore()
      }
    }
    ctx.restore()
  }
  for (const side of [0, 1]) {
    ctx.save()
    if (side) {
      ctx.translate(w, h)
      ctx.rotate(Math.PI)
    }
    for (let k = 0; k < 10; k++) {
      const x = random() * w * 0.26,
        y = h + random() * 28
      const size = 30 + random() * 120 * (1 - x / (w * 0.33))
      ctx.globalAlpha = 0.45
      if (theme === 'deep') shard(x, y, size, size * 0.31, 0.25 + random() * 0.65)
      if (theme === 'hyjal') branch(x, y, size, 0.1 + random() * 1.1)
    }
    for (let k = 0; k < 9; k++) {
      const length = 38 + random() * 105
      const x = -16,
        y = random() * h
      ctx.globalAlpha = 0.28 + random() * 0.22
      if (theme === 'deep') shard(x, y, length, length * 0.35, 1.0 + random() * 0.9)
      if (theme === 'hyjal') branch(x, y, length, 0.4 + random() * 2.4)
    }
    ctx.restore()
  }
  for (let i = 0; i < 170; i++) {
    const x = random() * w,
      y = random() * h,
      d = Math.hypot(x / w - 0.5, y / h - 0.5)
    if (d < 0.35) continue
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.45)
    ctx.globalAlpha = random() * 0.72
    ctx.shadowBlur = 7
    ctx.shadowColor = ctx.fillStyle = 'rgb(' + accent.join(',') + ')'
    ctx.fillRect(0, 0, random() * 2 + 1, theme === 'onyxia' ? random() * 8 : 2)
    ctx.restore()
  }
  const rim = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.26, w * 0.5, h * 0.5, w * 0.6)
  rim.addColorStop(0, '#06070b00')
  rim.addColorStop(0.76, '#06070b18')
  rim.addColorStop(1, '#06070b9b')
  ctx.fillStyle = rim
  ctx.fillRect(0, 0, w, h)
  maps.set(theme, c)
  return c
}
export function fieldBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ox: number,
  oy: number,
  scale: number,
  theme: Theme,
  layer?: FloorLayer,
  rect?: { x: number; y: number; w: number; h: number },
) {
  if (layer && rect && layer.image.complete && layer.image.naturalWidth) {
    const { image, map } = layer
    ctx.fillStyle = '#0b121c'
    ctx.fillRect(0, 0, w, h)
    // Crop the source to the visible world rectangle. A zoomed-out region and a
    // close-up use exactly the same transform, without a giant temporary bitmap.
    const x = Math.max(0, rect.x),
      y = Math.max(0, rect.y)
    const dw = Math.min(w, rect.x + rect.w) - x,
      dh = Math.min(h, rect.y + rect.h) - y
    if (dw > 0 && dh > 0) {
      ctx.save()
      ctx.imageSmoothingQuality = dw * 2 < image.naturalWidth ? 'high' : 'low'
      ctx.drawImage(
        image,
        ((x - rect.x) * image.naturalWidth) / rect.w,
        ((y - rect.y) * image.naturalHeight) / rect.h,
        (dw * image.naturalWidth) / rect.w,
        (dh * image.naturalHeight) / rect.h,
        x,
        y,
        dw,
        dh,
      )
      ctx.fillStyle = map.kind === 'minimap' ? '#040b184f' : '#070c1c75'
      ctx.fillRect(x, y, dw, dh)
      ctx.restore()
    }
  } else ctx.drawImage(terrain(theme), 0, 0, w, h)
  const step = Math.max(12, scale * (scale > 5 ? 5 : scale > 2 ? 10 : 20))
  ctx.beginPath()
  for (let x = ox % step; x < w; x += step) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
  }
  for (let y = oy % step; y < h; y += step) {
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
  }
  ctx.strokeStyle = layer ? 'rgba(202,228,235,.057)' : 'rgba(153,198,210,.085)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = 'rgba(180,217,227,.18)'
  for (let x = ox % step; x < w; x += step)
    for (let y = oy % step; y < h; y += step) ctx.fillRect(x - 0.9, y - 0.9, 1.8, 1.8)
  const fade = ctx.createLinearGradient(0, 0, 0, h)
  fade.addColorStop(0, 'rgba(8,13,18,.68)')
  fade.addColorStop(0.24, 'rgba(9,12,16,0)')
  fade.addColorStop(0.74, 'rgba(9,12,16,0)')
  fade.addColorStop(1, 'rgba(7,10,15,.65)')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, w, h)
}
