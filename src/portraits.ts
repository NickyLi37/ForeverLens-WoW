import { pose, type Scene, type Surface, type Framing } from './fitting.ts'
import { animate, inflate, type Rig } from './motion.ts'
import { renderer } from './fittingRender.ts'

type Piece = [number, number, number, number]
type Record3D = { model: number; parts: Piece[]; view: [number, number, number, number] }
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
  return { view, scene }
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
  angle: number
  zoom: number
  reload: boolean
}
type ActorView = {
  tiles: Set<Tile>
  draw?: (now: number) => void
  dispose?: () => void
  last: number
}
const actors = new Map<number, ActorView>()
const jobs = new Set<ActorView>()
let frame = 0
function wake() {
  if (!frame && jobs.size && !document.hidden) frame = requestAnimationFrame(paint)
}
function paint(now: number) {
  frame = 0
  if (document.hidden) return
  const start = performance.now()
  // Draw at most one slice per frame. Long boss lists share a small budget,
  // and a repeated enemy in a banner and the history list shares one rig.
  for (const job of [...jobs]) {
    if (now - job.last < 90 || !job.draw) continue
    jobs.delete(job)
    job.last = now
    job.draw(now)
    if ([...job.tiles].some((tile) => !tile.still)) jobs.add(job)
    if (performance.now() - start > 5) break
  }
  wake()
}

function join(id: number, tile: Tile) {
  let actor = actors.get(id)
  if (!actor) {
    const entry: ActorView = { tiles: new Set(), last: -Infinity }
    actor = entry
    actors.set(id, entry)
    if (actors.size === 1) document.addEventListener('visibilitychange', wake)
    void prepare(id).then(({ view, scene }) => {
      if (actors.get(id) !== entry) return
      // Small portraits share the CPU depth-buffer renderer. This also
      // keeps scrolling the journal from exhausting browser WebGL contexts.
      const target = document.createElement('canvas')
      const painter = renderer(target, true)
      painter.install(scene)
      entry.dispose = () => painter.dispose()
      entry.draw = (now) => {
        const rendered = new Map<number | Tile, Tile[]>()
        for (const face of entry.tiles) {
          if (face.still && !face.reload) continue
          // A zoomed preview shares the animation, never the crop, with
          // the matching thumbnail behind it.
          const key = face.zoom === 1 ? face.angle : face
          const group = rendered.get(key) ?? []
          group.push(face)
          rendered.set(key, group)
        }
        // A manual zoom or rotation should not advance a paused pose.
        scene.move?.([...entry.tiles].every((tile) => tile.still) ? 0 : now)
        for (const group of rendered.values()) {
          const size = Math.max(...group.map((face) => face.canvas.width))
          if (target.width !== size) target.width = target.height = size
          painter.paint(camera(view, group[0].angle, size, group[0].zoom))
          for (const face of group) {
            const el = face.canvas, ctx = el.getContext('2d')!
            ctx.clearRect(0, 0, el.width, el.height)
            ctx.drawImage(target, 0, 0, el.width, el.height)
            if (face.reload) {
              el.dataset.ready = '1'
              face.reload = false
            }
          }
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
  still ||= library!.rigs[library!.scenes[id].model].clips[0][1] === 1
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const tile: Tile = { canvas: el, still: still || reduced.matches, angle: -.34, zoom: 1, reload: true }
  let actor: ActorView | undefined
  function update() {
    if (!actor) return
    const size = Math.min(controls ? 576 : 400, Math.max(48, Math.ceil(el.clientWidth * 1.65)))
    if (el.width !== size) el.width = el.height = size
    tile.still = still || reduced.matches
    tile.reload = true
    actor.last = -Infinity
    if (actor.draw) jobs.add(actor)
    wake()
  }
  function hide() {
    if (!actor) return
    actor.tiles.delete(tile)
    if (!actor.tiles.size) {
      jobs.delete(actor)
      actor.dispose?.()
      actors.delete(id)
    }
    if (!actors.size) {
      document.removeEventListener('visibilitychange', wake)
      cancelAnimationFrame(frame)
      frame = 0
    }
    actor = undefined
  }
  function orbit(e: PointerEvent) {
    const rect = el.getBoundingClientRect()
    tile.angle = ((e.clientX - rect.left) / rect.width - .5) * 2.4
    update()
  }
  function reset() {
    tile.angle = -.34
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
  }
}
