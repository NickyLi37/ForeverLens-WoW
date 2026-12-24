import type { Framing, Scene } from './fitting.ts'

export interface Renderer {
  install(scene: Scene): void
  paint(frame: Framing): void
  dispose(): void
}

// Upload indices and textures once per outfit. Only the skinned vertices change.
function hardware(gl: WebGL2RenderingContext): Renderer {
  const program = gl.createProgram()!
  function compile(type: number, source: string) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  compile(gl.VERTEX_SHADER, '#version 300 es\n' + `
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec2 uv;
    uniform mat3 facing;
    uniform vec4 frame;
    out vec3 N;
    out vec2 T;
    void main() {
      vec3 p = facing * position;
      gl_Position = vec4(p.xy * frame.xy + frame.zw, -p.z * .15, 1.);
      N = facing * normal;
      T = uv;
    }`)
  compile(gl.FRAGMENT_SHADER, '#version 300 es\n' + `
    precision highp float;
    in vec3 N;
    in vec2 T;
    uniform sampler2D surface;
    uniform int mode;
    out vec4 frag;
    void main() {
      vec4 pixel = texture(surface, T);
      int blend = mode & 7;
      if (blend == 1 && pixel.a < .5) discard;
      vec3 n = normalize(N);
      float key = max(dot(n, normalize(vec3(-.48, .73, .82))), 0.);
      float light = (mode & 8) > 0 ? 1.06 : .74 + .53 * key;
      float rim = pow(max(0.,1. - abs(n.z)), 3.) * max(0., n.x * .4 + n.y * .5 + .6);
      vec3 rgb = pixel.rgb * light + vec3(.18, .20, .26) * rim;
      float a = blend > 1 ? pixel.a : 1.;
      frag = vec4(rgb * a, a);
    }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    throw Error('3D shader unavailable')
  }
  const mode = gl.getUniformLocation(program, 'mode')
  const facing = gl.getUniformLocation(program, 'facing')
  const frame = gl.getUniformLocation(program, 'frame')
  const textures = new Map<HTMLCanvasElement, WebGLTexture>()
  const parts: { moving?: Float32Array; v: WebGLBuffer; t: WebGLBuffer; count: number; tex: WebGLTexture; flags: number }[] = []
  function clear() {
    for (const part of parts) {
      gl.deleteBuffer(part.v)
      gl.deleteBuffer(part.t)
    }
    parts.length = 0
    for (const tex of textures.values()) gl.deleteTexture(tex)
    textures.clear()
  }
  gl.useProgram(program)
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.BLEND)
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i)
  return {
    install(scene) {
      clear()
      for (const { vertices, triangles, texture, flags } of scene.parts) {
        let tex = textures.get(texture)
        if (!tex) {
          tex = gl.createTexture()!
          gl.bindTexture(gl.TEXTURE_2D, tex)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texture)
          gl.generateMipmap(gl.TEXTURE_2D)
          textures.set(texture, tex)
        }
        const v = gl.createBuffer()!, t = gl.createBuffer()!
        gl.bindBuffer(gl.ARRAY_BUFFER, v)
        gl.bufferData(gl.ARRAY_BUFFER, vertices, scene.move ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, t)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW)
        parts.push({ moving: scene.move && vertices, v, t, count: triangles.length, tex, flags })
      }
    },
    paint({ axis, scale, x, y }) {
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
      gl.viewport(0, 0, w, h)
      gl.uniformMatrix3fv(facing, false, axis)
      gl.uniform4f(frame, 2 * scale / w, 2 * scale / h, 2 * x / w - 1, 1 - 2 * y / h)
      gl.depthMask(true)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      for (const part of parts) {
        const blend = part.flags & 7
        gl.depthMask(blend < 2)
        gl.blendFunc(gl.ONE, blend > 2 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA)
        gl.uniform1i(mode, part.flags)
        gl.bindTexture(gl.TEXTURE_2D, part.tex)
        gl.bindBuffer(gl.ARRAY_BUFFER, part.v)
        if (part.moving) gl.bufferSubData(gl.ARRAY_BUFFER, 0, part.moving)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.t)
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0)
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12)
        gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24)
        gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_SHORT, 0)
      }
    },
    dispose() {
      clear()
      gl.deleteProgram(program)
    },
  }
}

// Some PCs and remote sessions disable WebGL. Rasterize the same triangles
// and UVs into a depth buffer in that case. No screenshots or network calls.
function software(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext('2d')!
  const paints = new Map<HTMLCanvasElement, ImageData>()
  let parts: Scene['parts'] = []
  let frame: ImageData, depth: Float32Array
  let points = new Float32Array(0)
  return {
    install(scene) {
      parts = scene.parts
      paints.clear()
      for (const { texture, vertices } of parts) {
        if (points.length < vertices.length) points = new Float32Array(vertices.length)
        if (!paints.has(texture)) paints.set(texture,
          texture.getContext('2d')!.getImageData(0, 0, texture.width, texture.height))
      }
    },
    paint({ axis: a, scale, x, y }) {
      const w = canvas.width, h = canvas.height
      if (!frame || w !== frame.width || h !== frame.height) {
        frame = ctx.createImageData(w, h)
        depth = new Float32Array(w * h)
      }
      depth.fill(-Infinity)
      const pixels = frame.data, p = points
      pixels.fill(0)
      for (const { vertices: v, triangles, texture, flags } of parts) {
        const blend = flags & 7
        const { width: tw, height: th, data } = paints.get(texture)!
        for (let i = 0; i < v.length; i += 8) {
          p[i] = x + scale * (a[0] * v[i] + a[3] * v[i + 1])
          p[i + 1] = y - scale * (a[1] * v[i] + a[4] * v[i + 1] + a[7] * v[i + 2])
          p[i + 2] = a[2] * v[i] + a[5] * v[i + 1] + a[8] * v[i + 2]
          const nx = a[0] * v[i + 3] + a[3] * v[i + 4]
          const ny = a[1] * v[i + 3] + a[4] * v[i + 4] + a[7] * v[i + 5]
          const nz = a[2] * v[i + 3] + a[5] * v[i + 4] + a[8] * v[i + 5]
          p[i + 3] = flags & 8 ? 1.06 : .74 + .44 * Math.max(0, -.48 * nx + .73 * ny + .82 * nz)
          const rim = 1 - Math.abs(nz)
          p[i + 4] = rim * rim * rim * Math.max(0, .4 * nx + .5 * ny + .6)
          p[i + 6] = v[i + 6] * tw
          p[i + 7] = v[i + 7] * th
        }
        for (let n = 0; n < triangles.length; n += 3) {
          const i = triangles[n] * 8, j = triangles[n + 1] * 8, k = triangles[n + 2] * 8
          const u = p[i], t = p[i + 1]
          const ux = p[j] - u, uy = p[j + 1] - t, vx = p[k] - u, vy = p[k + 1] - t
          const determinant = ux * vy - uy * vx
          if (Math.abs(determinant) < .001) continue
          const x0 = Math.max(0, Math.floor(Math.min(u, p[j], p[k])))
          const x1 = Math.min(w, Math.ceil(Math.max(u, p[j], p[k])))
          if (x0 >= x1) continue
          const y0 = Math.max(0, Math.floor(Math.min(t, p[j + 1], p[k + 1])))
          const y1 = Math.min(h, Math.ceil(Math.max(t, p[j + 1], p[k + 1])))
          const inverse = 1 / determinant
          for (let py = y0; py < y1; py++) {
            const dy = py + .5 - t
            for (let px = x0; px < x1; px++) {
              const dx = px + .5 - u
              const b = (dx * vy - dy * vx) * inverse
              const c = (dy * ux - dx * uy) * inverse
              const f = 1 - b - c
              if (b < 0 || c < 0 || f < 0) continue
              const at = py * w + px
              const z = f * p[i + 2] + b * p[j + 2] + c * p[k + 2]
              if (z <= depth[at]) continue
              const tx = Math.floor(f * p[i + 6] + b * p[j + 6] + c * p[k + 6]) & (tw - 1)
              const ty = Math.floor(f * p[i + 7] + b * p[j + 7] + c * p[k + 7]) & (th - 1)
              const src = 4 * (ty * tw + tx)
              if (blend === 1 && data[src + 3] < 128) continue
              const light = f * p[i + 3] + b * p[j + 3] + c * p[k + 3]
              const rim = f * p[i + 4] + b * p[j + 4] + c * p[k + 4]
              const target = 4 * at
              if (blend <= 1) {
                pixels[target] = data[src] * light + rim * 48
                pixels[target + 1] = data[src + 1] * light + rim * 48
                pixels[target + 2] = data[src + 2] * light + rim * 66
                pixels[target + 3] = 255
                depth[at] = z
                continue
              }
              const alpha = data[src + 3] / 255
              const back = blend > 2 ? 1 : 1 - alpha
              for (let ch = 0; ch < 3; ch++)
                pixels[target + ch] = pixels[target + ch] * back +
                  (data[src + ch] * light + rim * (ch === 2 ? 66 : 48)) * alpha
              pixels[target + 3] = Math.min(255, pixels[target + 3] * back + alpha * 255)
            }
          }
        }
      }
      ctx.putImageData(frame, 0, 0)
    },
    dispose() {
      paints.clear()
      parts = []
    },
  }
}

export function renderer(canvas: HTMLCanvasElement, cpu = false) {
  const gl = !cpu && canvas.getContext('webgl2', { antialias: true, alpha: true })
  canvas.dataset.renderer = gl ? 'webgl' : 'cpu'
  return gl ? hardware(gl) : software(canvas)
}
