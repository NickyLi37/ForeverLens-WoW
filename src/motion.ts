import type { Surface } from './fitting.ts'

type Clip = [milliseconds: number, frames: number, scale: number, offset: number]
export type Rig = {
  shapes: Record<number, number>
  mounts: Record<number, number>
  joints: number
  clips: Record<number, Clip>
}

export async function inflate(data: string) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))
  return new Response(stream).arrayBuffer()
}

// Skin from an immutable rest pose every frame. This prevents cumulative
// distortion while rotating a preview or switching between the two stances.
export function animate(parts: Surface[], rig: Rig, buffer: ArrayBuffer) {
  const weights = new Uint8Array(buffer)
  const keys = new Int16Array(buffer)
  const palette = new Float32Array(12 * (rig.joints + 1))
  const matrix = new Float32Array(12)
  palette[0] = palette[5] = palette[10] = 1
  const bindings = parts.map(({ vertices, mount, shape }) => ({
    source: vertices.slice(), vertices, offset: rig.shapes[shape], joint: 12 * (rig.mounts[mount] || 0),
  }))
  return (ms: number, action = 0) => {
    const [duration, frames, scale, start] = rig.clips[action] ?? rig.clips[0]
    const frame = (ms % duration) * frames / duration
    const index = Math.floor(frame)
    const n = rig.joints * 12
    const a = start / 2 + index * n, b = start / 2 + ((index + 1) % frames) * n
    const alpha = (frame - index) / scale, beta = 1 / scale - alpha
    for (let i = 0; i < n; i++) palette[12 + i] = beta * keys[a + i] + alpha * keys[b + i]
    for (const { source, vertices, offset, joint } of bindings) {
      if (!joint && offset === undefined) continue
      for (let i = 0; i < source.length; i += 8) {
        let at = joint, m = palette
        if (!joint) {
          const p = offset + i
          if (weights[p + 4] === 255) at = weights[p] * 12
          else {
            let total = 0
            matrix.fill(0)
            for (let k = 0; k < 4; k++) {
              const weight = weights[p + 4 + k]
              if (!weight) continue
              total += weight
              const base = weights[p + k] * 12
              for (let c = 0; c < 12; c++) matrix[c] += weight * palette[base + c]
            }
            if (!total) continue
            for (let c = 0; c < 12; c++) matrix[c] /= total
            m = matrix
          }
        }
        for (let k = 0; k < 3; k++, at += 4) {
          vertices[i + k] = m[at] * source[i] + m[at + 1] * source[i + 1] + m[at + 2] * source[i + 2] + m[at + 3]
          vertices[i + k + 3] = m[at] * source[i + 3] + m[at + 1] * source[i + 4] + m[at + 2] * source[i + 5]
        }
      }
    }
  }
}
