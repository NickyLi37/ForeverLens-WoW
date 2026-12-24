import { pose, type Scene, type Surface, type Framing } from './fitting.ts'
import { animate, frameClock, inflate, type Rig } from './motion.ts'
import { renderer } from './fittingRender.ts'

type Piece = [number, number, number, number]
type Record3D = { model: number; parts: Piece[]; view: [number, number, number, number]; facing?: number }
type Library = { scenes: Record<number, Record3D>; rigs: Record<number, Rig>; mounts: number[][] }
let library: Library | undefined
function asset(id: string) {
  return document.getElementById('portrait/' + id)?.textContent || ''
}
export function hasPortrait(id: number) {
  if (!id || typeof document === 'undefined') return false
  const value = library ??= JSON.parse(asset('index') || '{"scenes":{}}') as Library
  return !!value.scenes[id] && typeof DecompressionStream !== 'undefined'
}

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]
async function prepare(id: number) {
  const { scenes, rigs, mounts } = library!
  const { model, parts, view } = scenes[id]
  const material = new Map<number, Promise<HTMLCanvasElement>>()
  const rig = { ...rigs[model], mounts: {} as Record<number, number> }
  async function texture(key: number) {
    const img = new Image()
    img.src = 'data:image/webp;base64,' + asset('t' + key)
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    canvas.getContext('2d')!.drawImage(img, 0, 0)
    return canvas
  }
  async function piece([shape, tex, mount, flags]: Piece): Promise<Surface> {
    if (!material.has(tex)) material.set(tex, texture(tex))
    const matrix = mount ? mounts[mount - 1].slice(1) : identity
    if (mount) rig.mounts[mount] = mounts[mount - 1][0]
    const vertices = pose(await inflate(asset('s' + shape)), matrix)
    return { ...vertices, flags, mount, shape, texture: await material.get(tex)! }
  }
  const [surfaces, data] = await Promise.all([Promise.all(parts.map(piece)), inflate(asset('r' + model))])
  const scene: Scene = { parts: surfaces, move: animate(surfaces, rig, data) }
  return { view, scene, period: rig.clips[0][0] }
}

function camera(view: Record3D['view'], yaw: number, size: number, zoom: number): Framing {
  const [x, y, z, span] = view
  const a = Math.cos(.055), b = Math.sin(.055), s = Math.sin(yaw), c = Math.cos(yaw)
  const axis = [s, -b * c, a * c, c, b * s, -s * a, 0, a, b]
  const scale = size * zoom / span
  return { axis, scale, x: size / 2 - (s * x + c * y) * scale, y: size / 2 + (a * z - b * (c * x - s * y)) * scale }
}

type Tile = {
  canvas: HTMLCanvasElement
  still: boolean
  detail: boolean
  stage?: ReturnType<typeof surface>
  angle: number
  zoom: number
  reload: boolean
}
type ActorView = {
  tiles: Set<Tile>
  draw?: (now: number) => void
  dispose?: () => void
  next: number
}
const actors = new Map<number, ActorView>()
const jobs = new Set<ActorView>()
const clock = frameClock(paint)
let enlarged: Tile | undefined
function wake() {
  if (!jobs.size || document.hidden) clock.cancel()
  else clock.request()
}
function paint(now: number) {
  if (document.hidden) return
  const start = performance.now()
  // Draw at most one slice per frame. Long boss lists share a small budget,
  // and a repeated enemy in a banner and the history list shares one rig.
  for (const job of [...jobs]) {
    if (job.next > now + 4 || !job.draw || (enlarged && !job.tiles.has(enlarged))) continue
    jobs.delete(job)
    job.draw(now)
    let delay = Infinity
    for (const tile of job.tiles) {
      if (tile.still || (enlarged && tile !== enlarged)) continue
      // Small idle portraits share a long interval. The focused model and
      // detail view get more frames. User input bypasses this delay.
      delay = Math.min(delay, tile.stage ? (tile.stage.gpu ? 50 : 110) : tile.detail ? 90 : 190)
    }
    if (delay !== Infinity) {
      job.next = now + delay
      jobs.add(job)
    }
    if (performance.now() - start > 5) break
  }
  let due = Infinity
  for (const job of jobs) if (!enlarged || job.tiles.has(enlarged)) due = Math.min(job.next, due)
  if (due !== Infinity) clock.request(due)
}

// Use at most one WebGL context for the journal, only while the large
// preview is open. The list keeps its small software buffers and last frame.
function surface(scene: Scene, large = false) {
  let canvas = document.createElement('canvas')
  let painter: ReturnType<typeof renderer>
  try {
    painter = renderer(canvas, !large)
    painter.install(scene)
  } catch (error) {
    if (!large) throw error
    canvas = document.createElement('canvas')
    painter = renderer(canvas, true)
    painter.install(scene)
  }
  const gpu = canvas.dataset.renderer === 'webgl'
  function fallback() {
    painter.dispose()
    canvas = document.createElement('canvas')
    painter = renderer(canvas, true)
    painter.install(scene)
    if (enlarged) {
      enlarged.reload = true
      const job = actors.get(Number(enlarged.canvas.dataset.display))
      if (job?.draw) { job.next = 0; jobs.add(job); wake() }
    }
  }
  if (gpu) canvas.addEventListener('webglcontextlost', fallback, { once: true })
  return {
    get gpu() { return canvas.dataset.renderer === 'webgl' },
    draw(view: Record3D['view'], face: Tile, size: number) {
      if (canvas.width !== size) canvas.width = canvas.height = size
      painter.paint(camera(view, face.angle, size, face.zoom))
      return canvas
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', fallback)
      painter.dispose()
      if (canvas.dataset.renderer === 'webgl')
        canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
function present(face: Tile, target: HTMLCanvasElement, x = 0) {
  const el = face.canvas, ctx = el.getContext('2d')!
  ctx.clearRect(0, 0, el.width, el.height)
  ctx.drawImage(target, x, 0, target.height, target.height, 0, 0, el.width, el.height)
  if (face.reload) {
    el.dataset.ready = '1'
    el.dataset.renderer = target.dataset.renderer
    face.reload = false
  }
}

// A small, fixed camera repeats the same few idle poses. Save only those
// frames, on demand, with one shared limit across the active list. Scrolling
// out of view frees the strip. Detail and interactive views stay live.
let stripBytes = 0
function idleStrip(size: number, period: number) {
  const count = Math.min(32, Math.max(2, Math.round(period / 190)))
  const bytes = size * size * 4 * count
  if (stripBytes + bytes > 6 * 1024 * 1024) return
  const canvas = document.createElement('canvas')
  canvas.width = size * count
  canvas.height = size
  canvas.dataset.renderer = 'cpu'
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  stripBytes += bytes
  const ready = new Uint8Array(count)
  return {
    size, count, ready, canvas, ctx,
    dispose() {
      stripBytes -= bytes
      canvas.width = 0
    },
  }
}

function join(id: number, tile: Tile) {
  let actor = actors.get(id)
  if (!actor) {
    const entry: ActorView = { tiles: new Set(), next: 0 }
    actor = entry
    actors.set(id, entry)
    if (actors.size === 1) document.addEventListener('visibilitychange', wake)
    void prepare(id).then(({ view, scene, period }) => {
      if (actors.get(id) !== entry) return
      let sheet: ReturnType<typeof surface> | undefined
      let strip: ReturnType<typeof idleStrip>
      entry.dispose = () => {
        strip?.dispose()
        sheet?.dispose()
      }
      entry.draw = (now) => {
        if (enlarged) {
          const stage = enlarged.stage ??= surface(scene, true)
          const size = Math.min(enlarged.canvas.width, stage.gpu ? 900 : 448)
          scene.move?.(enlarged.still ? 0 : now)
          present(enlarged, stage.draw(view, enlarged, size))
          return
        }
        const first: Tile = entry.tiles.values().next().value!
        const size = first.canvas.width
        const small = !first.still && !first.detail && size <= 96 && entry.tiles.size === 1
        if (strip && (!small || strip.size !== size)) {
          strip.dispose()
          strip = undefined
        }
        if (small) {
          strip ??= idleStrip(size, period)
          if (strip) {
            const i = Math.floor((now % period) * strip.count / period)
            if (!strip.ready[i]) {
              scene.move?.(i * period / strip.count)
              sheet ??= surface(scene)
              strip.ctx.drawImage(sheet.draw(view, first, size), i * size, 0)
              strip.ready[i] = 1
            }
            present(first, strip.canvas, i * size)
            return
          }
        }
        const rendered = new Map<number, Tile[]>()
        let moving = false
        for (const face of entry.tiles) {
          if (face.still && !face.reload) continue
          if (!face.still) moving = true
          const key = face.angle
          const group = rendered.get(key) ?? []
          group.push(face)
          rendered.set(key, group)
        }
        if (!rendered.size) return
        scene.move?.(moving ? now : 0)
        sheet ??= surface(scene)
        for (const group of rendered.values()) {
          const size = Math.max(...group.map((face) => face.canvas.width))
          const target = sheet.draw(view, group[0], size)
          for (const face of group) present(face, target)
        }
      }
      jobs.add(entry)
      wake()
    }).catch(() => { /* Keep the encounter's 2D image if a record cannot be decoded. */ })
  }
  actor.tiles.add(tile)
  if (actor.draw) jobs.add(actor)
  wake()
  return actor
}

export type PortraitControls = { rotate: (by: number) => void; zoom: (by: number) => void; reset: () => void }
export function portraitView(el: HTMLCanvasElement, id: number, still: boolean, turn: boolean,
  controls?: (viewer: PortraitControls | null) => void) {
  if (!hasPortrait(id)) return () => {}
  const { model, facing } = library!.scenes[id]
  // A spider's face can disappear behind a leg at the usual three-quarter angle.
  const initialAngle = facing ?? -.34
  still ||= library!.rigs[model].clips[0][1] === 1
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const tile: Tile = { canvas: el, still: still || reduced.matches, detail: turn, angle: initialAngle, zoom: 1, reload: true }
  let actor: ActorView | undefined
  function update() {
    if (!actor) return
    const size = Math.min(controls ? 900 : 400, Math.max(48, Math.ceil(el.clientWidth * (turn ? 1.65 : 1.35))))
    if (el.width !== size) el.width = el.height = size
    tile.still = still || reduced.matches
    tile.reload = true
    actor.next = 0
    if (actor.draw) jobs.add(actor)
    wake()
  }
  function hide() {
    if (!actor) return
    actor.tiles.delete(tile)
    if (tile === enlarged) {
      enlarged = undefined
      tile.stage?.dispose()
      tile.stage = undefined
      if (actor.draw) jobs.add(actor)
      actor.next = 0
    }
    if (!actor.tiles.size) {
      jobs.delete(actor)
      actor.dispose?.()
      actors.delete(id)
    }
    if (!actors.size) {
      document.removeEventListener('visibilitychange', wake)
      clock.cancel()
    }
    actor = undefined
    wake()
  }
  function orbit(e: PointerEvent) {
    const rect = el.getBoundingClientRect()
    tile.angle = (facing ?? 0) + ((e.clientX - rect.left) / rect.width - .5) * 2.4
    update()
  }
  function reset() {
    tile.angle = initialAngle
    tile.zoom = 1
    update()
  }
  const events = new AbortController()
  if (controls) {
    const { signal } = events
    let drag: { id: number; x: number } | undefined
    const rotate = (by: number) => { tile.angle += by; update() }
    const zoom = (by: number) => { tile.zoom = Math.max(.55, Math.min(2.2, tile.zoom * by)); update() }
    controls({ rotate, zoom, reset })
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return
      el.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.clientX }
    }, { signal })
    el.addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) return
      rotate((e.clientX - drag.x) * Math.PI * 2 / Math.max(1, el.clientWidth))
      drag.x = e.clientX
    }, { signal })
    el.addEventListener('lostpointercapture', () => { drag = undefined }, { signal })
    el.addEventListener('wheel', (e) => {
      if (!e.deltaY || e.ctrlKey) return
      e.preventDefault()
      zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12)
    }, { signal, passive: false })
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); reset() }, { signal })
    el.addEventListener('keydown', (e) => {
      switch (e.key) {
        case 'ArrowLeft': rotate(-.35); break
        case 'ArrowRight': rotate(.35); break
        case 'ArrowUp': case '+': case '=': zoom(1.2); break
        case 'ArrowDown': case '-': zoom(1 / 1.2); break
        case 'Home': case '0': reset(); break
        default: return
      }
      e.preventDefault()
    }, { signal })
  }
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) hide()
    else if (!actor) {
      if (controls) enlarged = tile
      actor = join(id, tile)
      update()
    }
  })
  const size = new ResizeObserver(update)
  size.observe(el)
  observer.observe(el)
  reduced.addEventListener('change', update)
  if (turn && !still) {
    el.addEventListener('pointermove', orbit)
    el.addEventListener('pointerleave', reset)
  }
  return () => {
    events.abort()
    controls?.(null)
    observer.disconnect()
    size.disconnect()
    reduced.removeEventListener('change', update)
    el.removeEventListener('pointermove', orbit)
    el.removeEventListener('pointerleave', reset)
    hide()
    delete el.dataset.ready
    delete el.dataset.renderer
  }
}
