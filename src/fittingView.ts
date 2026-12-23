import { clamp, dressModel, framing, initialView, type Scene, type View } from './fitting.ts'
import { readyStance } from './best.ts'
import { renderer } from './fittingRender.ts'

export type ViewState = 'loading' | 'ready' | 'failed'
export function fittingView(canvas: HTMLCanvasElement, view: View, notify: (state: ViewState) => void, cpu = false) {
  const painter = renderer(canvas, cpu)
  const listeners = new AbortController()
  const signal = listeners.signal
  let request: AbortController | undefined
  let model: Scene | undefined
  let queued = 0, last = -Infinity, start = 0, stance = 26
  let combat = false, visible = true, changed = true
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let frame: ReturnType<typeof framing> | undefined
  const touches = new Map<number, [number, number]>()
  function draw(now = performance.now()) {
    queued = 0
    if (!model || !visible || document.hidden || signal.aborted) return
    const moving = model.move && !reduced.matches
    if (moving) queued = requestAnimationFrame(draw)
    if (!changed && now - last < (canvas.dataset.renderer === 'webgl' ? 32 : 90)) return
    last = now
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    const fast = canvas.dataset.renderer === 'webgl'
    const density = Math.min(Math.max(1.5, window.devicePixelRatio), (fast ? 2400 : 960) / Math.max(w, h))
    const width = Math.round(w * density), height = Math.round(h * density)
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width
      canvas.height = height
    }
    const action = combat ? stance : 0
    const elapsed = reduced.matches ? 0 : Math.max(0, now - start)
    model.move?.(elapsed, action)
    // A fixed camera lets the shoulders and weapon move without making the
    // whole figure shrink on each breath. Refit only on a view change.
    if (!frame || changed) {
      frame = framing(model, { ...view, zoom: view.zoom * (model.move ? .963 : 1) }, width, height)
      changed = false
    }
    painter.paint(frame)
    canvas.dataset.pose = combat ? 'combat' : 'idle'
    canvas.dataset.animation = String(action)
    canvas.dataset.yaw = view.yaw.toFixed(3)
    canvas.dataset.zoom = view.zoom.toFixed(2)
  }
  const refresh = () => {
    changed = true
    if (!queued && !signal.aborted) queued = requestAnimationFrame(draw)
  }
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    refresh()
  })
  visibility.observe(canvas)
  document.addEventListener('visibilitychange', refresh, { signal })
  reduced.addEventListener('change', refresh, { signal })
  const resize = new ResizeObserver(refresh)
  resize.observe(canvas)
  function reset() {
    Object.assign(view, initialView())
    refresh()
  }
  function orbit(yaw: number, pitch = 0) {
    view.yaw = (view.yaw + yaw) % (Math.PI * 2)
    view.pitch = clamp(view.pitch + pitch, -.48, .48)
    refresh()
  }
  function pan(x: number, y: number) {
    const max = Math.max(0, (view.zoom - 1) / 2)
    view.x = clamp(x, -max, max)
    view.y = clamp(y, -max, max)
    refresh()
  }
  // Anchor zoom at the pointer, so a wheel over the helm keeps it in view.
  function zoom(by: number, x = 0, y = 0) {
    const old = view.zoom
    view.zoom = clamp(old * by, .72, 3.8)
    pan(x + (view.x - x) * view.zoom / old, y + (view.y - y) * view.zoom / old)
  }
  function at(clientX: number, clientY: number, by: number) {
    const rect = canvas.getBoundingClientRect()
    zoom(by, (clientX - rect.left) / rect.width - .5, (clientY - rect.top) / rect.height - .5)
  }
  canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); reset() }, { signal })
  canvas.addEventListener('dblclick', reset, { signal })
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault()
    const amount = e.deltaY * (e.deltaMode ? 30 : 1)
    at(e.clientX, e.clientY, Math.exp(-clamp(amount, -160, 160) * .0018))
  }, { signal, passive: false })
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || touches.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, [e.clientX, e.clientY])
    canvas.dataset.drag = 'true'
  }, { signal })
  canvas.addEventListener('pointermove', (e) => {
    const prior = touches.get(e.pointerId)
    if (!prior) return
    touches.set(e.pointerId, [e.clientX, e.clientY])
    if (touches.size === 2) {
      for (const [id, [x, y]] of touches) if (id !== e.pointerId) {
        const before = Math.hypot(prior[0] - x, prior[1] - y)
        if (before > 1) at((e.clientX + x) / 2, (e.clientY + y) / 2, Math.hypot(e.clientX - x, e.clientY - y) / before)
      }
      return
    }
    const dx = (e.clientX - prior[0]) / canvas.clientWidth
    const dy = (e.clientY - prior[1]) / canvas.clientHeight
    if (e.shiftKey && view.zoom > 1) pan(view.x + dx, view.y + dy)
    else orbit(dx * 2 * Math.PI, dy * 1.5)
  }, { signal })
  function stop(e: PointerEvent) {
    touches.delete(e.pointerId)
    if (!touches.size) delete canvas.dataset.drag
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(event, stop, { signal })
  canvas.addEventListener('keydown', (e) => {
    switch (e.key) {
      case 'ArrowLeft': orbit(-Math.PI / 8); break
      case 'ArrowRight': orbit(Math.PI / 8); break
      case 'ArrowUp': case '+': case '=': zoom(1.2); break
      case 'ArrowDown': case '-': zoom(1 / 1.2); break
      case 'Home': case '0': reset(); break
      default: return
    }
    e.stopPropagation()
    e.preventDefault()
  }, { signal })

  return {
    reset, orbit, zoom,
    pose(ready: boolean) {
      if (ready === combat) return
      combat = ready
      start = performance.now()
      refresh()
    },
    async equip(key: string, body: number, ranged: boolean) {
      request?.abort()
      const ticket = request = new AbortController()
      notify('loading')
      model = undefined
      try {
        const next = await dressModel(key, body, ranged, ticket.signal)
        if (ticket.signal.aborted) return
        painter.install(next)
        model = next
        const weapon = Number(key.split('-')[ranged ? 11 : 9])
        stance = readyStance(weapon)
        start = performance.now()
        changed = true
        if (queued) cancelAnimationFrame(queued)
        draw()
        notify('ready')
      } catch {
        if (!ticket.signal.aborted) notify('failed')
      }
    },
    dispose() {
      request?.abort()
      listeners.abort()
      resize.disconnect()
      visibility.disconnect()
      cancelAnimationFrame(queued)
      painter.dispose()
    },
  }
}
