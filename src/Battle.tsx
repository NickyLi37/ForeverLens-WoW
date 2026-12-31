import { useModules } from './Modules.tsx'
import { useNavStrip } from './NavStrip.tsx'
import { ActiveEffects } from './Auras.tsx'
import { useState, useRef, useMemo, useLayoutEffect, useEffect } from 'react'
import {
  Crosshair,
  Map as MapIcon,
  MapPin,
  ChevronLeft,
  LocateFixed,
  Flag,
  Route,
  Maximize,
  Minimize,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Plus,
  Minus,
  Scan,
  UsersRound,
  ChevronRight,
  ChevronDown,
  StepBack,
  Swords,
  Type,
  Shield,
  HeartPulse,
  CircleHelp,
  CircleDashed,
  Lightbulb,
  Ruler as RulerIcon,
  Radius,
  Eraser,
  X,
} from 'lucide-react'
import { guideFor } from './guidebook.ts'
import { stepTo } from './stepTo.ts'
import { monsterTargets } from './summary.ts'
import { identifyBoss } from './catalog.ts'
import {
  color,
  barColor,
  nameColor,
  classes,
  glyph,
  metrics,
  fmt,
  clock,
  describe,
  labels,
  units,
  atOrBefore,
  type Roster,
  kinds,
} from './analysis.ts'
import {
  replayTotals,
  bossTint,
  defeated,
  available,
  draw,
  frame,
  tooltip,
  makeBadgeLayout,
  makeCamera,
  projection,
  deathTimeline,
  worldSymbols,
  flags,
  unitsAt,
  spawnStatus,
  spreadReading,
  type Bounds,
  type Overlay,
} from './scene.ts'
import {
  cardName,
  guideRanges,
  place,
  presets,
  reach,
  reachText,
  same,
  span,
  tidy,
  tints,
  toggleRing,
  yards,
  yd,
  type Anchor,
  type Ring,
  type Ruler,
} from './measure.ts'
import { floorFrame, mapOptions } from './maps.ts'
import { language, localName } from './locale.ts'
import type { FloorLayer } from './terrain.ts'
import { classIcon, bossIcon, raidTheme, spellIcon } from './art.ts'
import { Named, recorderNote } from './Person.tsx'
import { strays, type Fight, type Actor, type Metric } from './model.ts'
import type { Seek } from './watch.ts'

export const symbols = { damage: Swords, heal: HeartPulse, taken: Shield }
export function Badge({ a }: { a: Actor }) {
  const ink = color(a)
  return (
    <span
      className="badge"
      style={{ color: ink, backgroundColor: ink + '18', borderColor: ink + '48' }}
      title={classes[a.spec || 0]?.[0] || '职业未知'}
    >
      {classIcon(a.spec || 0) ? (
        <img
          className="replayBadge"
          src={classIcon(a.spec || 0)}
          alt={classes[a.spec || 0]?.[0] || ''}
        />
      ) : (
        <svg width="21" height="21" viewBox="0 0 24 24">
          <path d={glyph(a)} fill="currentColor" fillRule="evenodd" />
        </svg>
      )}
    </span>
  )
}
export type Replay = { f: Fight; r: Roster; t: number; seek: Seek }
type Controls = Replay & {
  initialCamera?: string
  focus: string
  detail: (id: string) => void
  playing: boolean
  play: () => void
  rate: number
  speed: (n: number) => void
  help: () => void
}
export function Battle({
  f,
  r,
  t,
  seek,
  playing,
  play,
  rate,
  speed,
  focus,
  detail,
  help,
  initialCamera,
}: Controls) {
  const canvas = useRef<HTMLCanvasElement>(null),
    panel = useRef<HTMLElement>(null),
    stage = useRef<HTMLDivElement>(null)
  const automatic = useMemo(() => makeCamera(f), [f])
  const whole = useMemo(() => frame(f), [f])
  const samples = useMemo(() => available(f), [f])
  const life = useMemo(() => deathTimeline(f), [f])
  const [camera, track] = useState(initialCamera || 'auto')
  const [fixed, lock] = useState<Bounds | null>(null)
  const english = language()
  const maps = useMemo(() => mapOptions(f), [f])
  const [floorId, setFloor] = useState(maps.selected?.id || 0)
  const [precise, setPrecise] = useState(false)
  const badges = useMemo(makeBadgeLayout, [f, camera, precise])
  const level = maps.available.find((m) => m.id === floorId && m.src)
  const levelImage = level?.src
  const [loaded, load] = useState<FloorLayer>()
  const [failed, mapError] = useState(0)
  useLayoutEffect(() => {
    load(undefined)
    mapError(0)
    if (!level || !levelImage) return
    const image = new Image()
    image.onload = () => load({ map: level, image })
    image.onerror = () => mapError(level.id)
    image.src = levelImage
    return () => {
      image.onload = null
      image.onerror = null
    }
  }, [level, levelImage])
  const layer = loaded?.map === level ? loaded : undefined
  const levelName = english ? level?.en : level && localName(level.name)
  const layerTitle =
    level?.kind === 'minimap'
      ? english
        ? 'Game minimap'
        : '游戏小地图'
      : level?.kind === 'terrain'
        ? english
          ? 'Game model projection'
          : '游戏模型俯视图'
        : english
          ? 'Dungeon map'
          : '游戏副本地图'
  const following = r.actors.get(camera)
  const spawn = useMemo(() => {
    const unit = initialCamera && r.actors.get(initialCamera)
    if (!unit || unit.kind !== 'enemy') return
    const label = monsterTargets(f, r, true).groups.find(g => g.key === unit.id)?.name
    return { id: unit.id, label: label ?? r.name(unit.id) }
  }, [initialCamera, f, r])
  const spawnLabel = spawn && camera === spawn.id ? spawn.label : undefined
  const snapshot = following?.samples[atOrBefore(following.samples, t)]
  const status = following?.kind === 'enemy' ? spawnStatus(snapshot, defeated(life, following, t), t) : 'visible'
  const bounds = useMemo(
    () =>
      fixed ??
      (camera === 'floor' && level
        ? floorFrame(level)
        : camera === 'all'
          ? whole
          : automatic(t, status === 'visible' ? following : undefined)),
    [fixed, camera, whole, automatic, t, following, status, level],
  )
  const flagList = flags(f, t)
  const [hover, hoverAt] = useState<{ id: string; x: number; y: number } | null>(null)
  const [marksVisible, displayMarks] = useState(true)
  const images = useMemo(() => new Map<string, HTMLImageElement>(), [f])
  const haveFlags = !!f.markers?.length
  const theme = raidTheme(f)
  const bosses = useMemo(() => f.actors.filter((a) => a.kind === 'boss'), [f])
  const [trails, trail] = useState(true),
    [namePreference, name] = useState<boolean>(),
    [adds, add] = useState(f.result === 'pack' || !!spawn)
  const names = namePreference ?? (precise || r.team.length <= 12)
  // Spread check: 0 is off, otherwise the distance in yards players should keep.
  const [spread, setSpread] = useState(0)
  const [spacing, setSpacing] = useState<ReturnType<typeof spreadReading>>('insufficient')
  const [lastOnly, setLastOnly] = useState(false)
  // Map instruments. A ruler end or ring centre placed on a unit follows it, others stay on
  // the map. They outlive the tool being switched off and go when the pull changes.
  const [tool, setTool] = useState<Overlay['tool']>('')
  const [rulers, setRulers] = useState<Ruler[]>([])
  const [rings, setRings] = useState<Ring[]>([])
  const [pending, setPending] = useState<Anchor | null>(null)
  const [aim, setAim] = useState<Overlay['aim']>(null)
  const [radius, setRadius] = useState(10)
  const [custom, setCustom] = useState('10')
  const [pick, setPick] = useState<Ring['label']>()
  const [zoom, setZoom] = useState(1),
    [pan, move] = useState({ x: 0, y: 0 }),
    [full, expand] = useState(false)
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const marks = useRef<ReturnType<typeof draw>>([])
  const [count, setCount] = useState(0)
  const [sampled, active] = useState(0)
  const [hoverText, describeHover] = useState('')
  const reset = (camera = 'auto') => {
    lock(null)
    if (spawn?.id === camera) add(true)
    track(camera)
    setZoom(1)
    move({ x: 0, y: 0 })
  }
  const magnify = (factor: number, dx = 0, dy = 0) => {
    const next = Math.max(0.45, Math.min(camera === 'floor' ? 100 : 7, zoom * factor))
    const ratio = next / zoom
    setZoom(next)
    move({ x: dx + (pan.x - dx) * ratio, y: dy + (pan.y - dy) * ratio })
  }
  useLayoutEffect(() => {
    const c = canvas.current!
    function scroll(e: WheelEvent) {
      if (!bounds || !e.deltaY) return
      e.preventDefault()
      const rect = c.getBoundingClientRect()
      magnify(
        e.deltaY > 0 ? 1 / 1.16 : 1.16,
        e.clientX - rect.x - rect.width / 2,
        e.clientY - rect.y - rect.height / 2 - 8,
      )
    }
    c.addEventListener('wheel', scroll, { passive: false })
    return () => c.removeEventListener('wheel', scroll)
  }, [zoom, pan, !!bounds])
  const [resize, refresh] = useState(0)
  const [canvasSize, sizeCanvas] = useState({ w: 0, h: 0 })
  const avoidBoxes = useRef<[number, number, number, number][]>([])
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => {
      const el = canvas.current
      if (el) sizeCanvas({ w: el.clientWidth, h: el.clientHeight })
    })
    ro.observe(canvas.current!)
    const onfull = () => expand(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onfull)
    return () => {
      ro.disconnect()
      document.removeEventListener('fullscreenchange', onfull)
    }
  }, [])
  useLayoutEffect(() => {
    const el = canvas.current
    if (!el || !(tool || rulers.length || rings.length || (precise && names))) {
      avoidBoxes.current = []
      return
    }
    const host = el.getBoundingClientRect()
    avoidBoxes.current = Array.from(
      stage.current?.querySelectorAll(
        '.replayTray,.replayCue,.floorBar,.replayMeter,.replayBosses,.zoom',
      ) ?? [],
      (node): [number, number, number, number] => {
        const b = node.getBoundingClientRect()
        return [b.left - host.left, b.top - host.top, b.right - host.left, b.bottom - host.top]
      },
    )
  }, [canvasSize, full, tool, rulers.length, rings.length, bosses.length, !!level, precise, names])
  useLayoutEffect(() => {
    const art = (a: Actor) => {
      if (a.kind !== 'player' && (a.kind !== 'boss' || bosses.length > 1)) return
      const key = a.kind === 'boss' ? 'boss' : String(a.spec || 0)
      if (images.has(key)) return images.get(key)
      const src = a.kind === 'boss' ? bossIcon(f) : classIcon(a.spec || 0)
      if (!src) return
      const img = new Image()
      img.onload = () => refresh((v) => v + 1)
      img.src = src
      images.set(key, img)
      return img
    }
    // Labels drawn on the canvas keep clear of the panels that float above it.
    let measure: Overlay | undefined
    if (tool || rulers.length || rings.length || (precise && names)) {
      measure = { tool, rulers, rings, pending, aim, radius, avoid: avoidBoxes.current }
    }
    marks.current = draw(canvas.current!, {
      t,
      f,
      badges,
      roster: r,
      names,
      trails,
      focus: focus || hover?.id || following?.id || '',
      spawn: spawnLabel ? spawn : undefined,
      art,
      theme,
      life,
      marksVisible,
      zoom,
      pan,
      bounds,
      layer,
      precision: precise,
      adds,
      spread,
      measure,
    })
    const visible = marks.current.filter(
      (m) =>
        m.x > -m.radius &&
        m.y > -m.radius &&
        m.x < canvas.current!.clientWidth + m.radius &&
        m.y < canvas.current!.clientHeight + m.radius,
    )
    setCount(visible.length)
    const living = visible.filter((m) => m.a.kind === 'player' && !m.dead)
    active(living.filter((m) => !m.stale).length)
    setLastOnly(living.length > 0 && living.every((m) => m.stale))
    if (spread) setSpacing(spreadReading(marks.current, r.team, life, t))
    const selected = hover && marks.current.find((m) => m.a.id === hover.id)
    describeHover(selected ? tooltip(selected, t, r, marks.current) : '')
  }, [
    t,
    f,
    r,
    badges,
    names,
    trails,
    focus,
    zoom,
    pan,
    bounds,
    adds,
    resize,
    canvasSize,
    layer,
    precise,
    following,
    spawn,
    hover,
    marksVisible,
    spread,
    tool,
    rulers,
    rings,
    pending,
    aim,
    radius,
  ])
  const hit = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - box.left
    const py = e.clientY - box.top
    for (let i = marks.current.length - 1; i >= 0; i--) {
      const m = marks.current[i]
      if (Math.hypot(m.x - px, m.y - py) < m.radius + 5) return m
    }
    for (let i = marks.current.length - 1; i >= 0; i--) {
      const m = marks.current[i]
      const lb = m.labelBox
      if (lb && px >= lb[0] && px <= lb[2] && py >= lb[1] && py <= lb[3]) return m
    }
    return undefined
  }
  const choose = (next: Overlay['tool']) => {
    setTool(next === tool ? '' : next)
    setPending(null)
    setAim(null)
    hoverAt(null)
  }
  // `card` is the guide card a quick pick came from; rings placed next carry its name.
  const size = (yards: number, card?: Ring['label']) => {
    setRadius(yards)
    setCustom(String(yards))
    setPick(card)
  }
  // A click with a tool in hand: on a unit it attaches there, elsewhere it pins the map position.
  const mark = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!bounds) return
    const m = hit(e),
      c = e.currentTarget,
      box = c.getBoundingClientRect()
    const view = projection(c.clientWidth, c.clientHeight, bounds, zoom, pan)
    const spot: Anchor = m
      ? { id: m.a.id }
      : view.at({
          x: e.clientX - box.left,
          y: e.clientY - box.top,
        })
    // A click within 12 pixels of a spot on the ground means that spot.
    const near = yards(view.at({ x: 0, y: 0 }), view.at({ x: 12, y: 0 }))
    if (tool === 'ring') return setRings(toggleRing(rings, { at: spot, radius, label: pick }, near))
    if (!pending) return setPending(spot)
    // Both ends on the same unit or spot would measure nothing.
    if (same(pending, spot, near)) return
    setRulers(place(rulers, { a: pending, b: spot }))
    setPending(null)
  }
  useEffect(() => {
    if (!tool) return
    const leave = (e: KeyboardEvent) => {
      // Esc inside an open dialog belongs to the dialog.
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (e.target instanceof Element && e.target.closest('dialog')) return
      e.preventDefault()
      if (pending) setPending(null)
      else setTool('')
      setAim(null)
    }
    // On the document, so that it comes before the page's own use of Esc on the window.
    document.addEventListener('keydown', leave)
    return () => document.removeEventListener('keydown', leave)
  }, [tool, pending])
  const events = useMemo(() => {
    const deaths = new Set(r.deaths)
    return f.events.filter(
      (e) =>
        (r.isBoss(e.src) && (e.kind === 'start' || e.kind === 'cast')) ||
        deaths.has(e) ||
        e.kind === 'interrupt' ||
        e.kind === 'dispel',
    )
  }, [r, f])
  const last = events[atOrBefore(events, t)]
  const prev = events[atOrBefore(events, t - 0.0005)]
  const next = events[atOrBefore(events, t + 0.0005) + 1]
  const cue = last ?? next
  const cueIcon = cue && spellIcon(cue.spellId, cue.spell)
  const { guide } = useModules()
  // When the cue is one of the guide's key abilities, show what the raid should do about it.
  const advice = useMemo(
    () => (guide && f.result !== 'pack' ? guideFor(identifyBoss(f)?.encounter ?? f.encounter) : undefined),
    [guide, f],
  )
  const cueSpell =
    cue && (cue.kind === 'interrupt' || cue.kind === 'dispel' ? cue.extraId : cue.spellId)
  const hint =
    cue && cueSpell && t - cue.t < 12
      ? advice?.mechanics?.find((m) => m.ids?.includes(cueSpell))
      : undefined
  const picks = useMemo(() => guideRanges(advice?.mechanics), [advice])
  const picked = picks.findIndex((p) => p.card === pick && p.radius === radius)
  // Live read-outs for the open tray, from the same units and positions the canvas draws.
  const listed = !!tool && rulers.length + rings.length > 0
  const units = useMemo(() => (listed ? unitsAt(f, t, life, adds) : []), [listed, f, t, life, adds])
  const end = (p: Anchor) => ('id' in p ? r.name(p.id) : english ? 'a fixed point' : '定点')
  const toolName =
    tool === 'measure' ? (english ? 'Measure' : '测距') : english ? 'Range ring' : '范围圈'
  // One line of guidance: what the next click does.
  const tip =
    tool === 'ring'
      ? rings.length
        ? ''
        : english
          ? 'Click a unit or the ground to place a ring'
          : '点单位或空地放圈，点到单位会跟随'
      : pending
        ? english
          ? 'Now click the second point'
          : '再点第二处'
        : rulers.length
          ? ''
          : english
            ? 'Click two points; an end on a unit follows it'
            : '点两处量距离，点到单位会跟随'
  const currentMarks = flagList.map((m) => worldSymbols[m.icon] ?? '').join(' ')
  const hpLabel = status === 'dead' ? (english ? 'Dead' : '已死亡')
    : status === 'expired' ? (english ? 'Position expired' : '坐标过期')
    : snapshot
    ? Math.round((snapshot.hp / Math.max(1, snapshot.max)) * 100) + '%'
    : '等待坐标'
  const point = hover && hoverText ? hover : null
  const viewport = projection(canvasSize.w, canvasSize.h, bounds, zoom, pan).viewport
  const floorBounds = level ? floorFrame(level) : null
  const seekPct = (t / Math.max(0.001, f.duration)) * 100
  return (
    <section className={'panel replay replay-' + theme} ref={panel}>
      <div className="stage" ref={stage}>
        <canvas
          ref={canvas}
          aria-label="按高级战斗日志坐标还原的相对站位"
          data-sampled={sampled}
          data-visible={count}
          data-map={layer?.map.id || 'grid'}
          data-position-mode={precise ? 'anchor' : 'badge'}
          onPointerLeave={() => {
            hoverAt(null)
            setAim(null)
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            hoverAt(null)
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { x: e.clientX, y: e.clientY, ox: pan.x, oy: pan.y }
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (d) {
              if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return
              if (!fixed) lock(bounds)
              move({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y })
              // No preview while the map is being dragged; it returns with the next move.
              if (aim) setAim(null)
              return
            }
            const m = hit(e)
            if (tool) {
              // The previews follow the pointer and show which unit a click would attach to.
              setAim({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY, id: m?.a.id })
              e.currentTarget.style.cursor = 'crosshair'
              return
            }
            hoverAt(m ? { id: m.a.id, x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY } : null)
            e.currentTarget.style.cursor = m ? 'pointer' : 'grab'
          }}
          onPointerUp={(e) => {
            const d = drag.current
            drag.current = null
            if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return
            if (tool) return mark(e)
            const m = hit(e)
            if (!m) return
            if (full) void document.exitFullscreen()
            detail(m.a.id)
          }}
          onPointerCancel={() => (drag.current = null)}
          onDoubleClick={() => !tool && reset()}
        />
        {point && (
          <div
            className="replayHint"
            style={{
              left: 'clamp(10px,' + point.x + 'px,100% - 228px)',
              top: Math.max(4, point.y - 51),
            }}
          >
            {hoverText}
          </div>
        )}
        <div className="stagehead">
          <h2>
            <Crosshair size={18} />
            站位回放
          </h2>
          <button
            className="subtle"
            title="坐标说明"
            onClick={() => {
              if (full) void document.exitFullscreen()
              help()
            }}
          >
            <CircleHelp size={15} />
          </button>
          <div className="grow" />
          {whole && (
            <label className="select tracking">
              <LocateFixed />
              <select
                aria-label="回放镜头"
                disabled={!whole}
                title="跟随团队或指定成员，拖动地图锁定视野"
                value={fixed ? 'pan' : camera}
                onChange={(e) => reset(e.target.value)}
              >
                {fixed && (
                  <option disabled value="pan">
                    手动视野
                  </option>
                )}
                <option value="auto">跟随团队</option>
                <option value="all">全场视野</option>
                {spawn && <option value={spawn.id}>{spawn.label}</option>}
                {level && <option value="floor">{english ? 'Entire floor' : '完整地图'}</option>}
                {!!bosses.length && (
                  <optgroup label="跟随首领">
                    {bosses.map((a, i) => (
                      <option key={a.id} value={a.id}>
                        {bosses.length > 1 ? i + 1 + ' · ' : ''}
                        {r.name(a.id)}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="跟随队员">
                  {r.team.map((a) => (
                    <option key={a.id} value={a.id}>
                      {r.name(a.id)}
                      {recorderNote(r, a.id)}
                    </option>
                  ))}
                </optgroup>
              </select>
              <ChevronDown />
            </label>
          )}
          <div className="tools">
            <button
              className="fl-pick"
              aria-label="移动轨迹"
              aria-pressed={trails && !!bounds}
              disabled={!bounds}
              title="移动轨迹"
              onClick={() => trail(!trails)}
            >
              <Route size={15} />
              轨迹
            </button>
            <button
              className="fl-pick"
              aria-label="角色名称"
              aria-pressed={names && !!bounds}
              disabled={!bounds}
              title="角色名称"
              onClick={() => name(!names)}
            >
              <Type className="compact-tool" />
              姓名
            </button>
            <button
              className="fl-pick"
              aria-label="显示小怪"
              aria-pressed={adds && !!bounds}
              disabled={!bounds}
              title="显示小怪"
              onClick={() => {
                if (adds && spawnLabel) reset()
                add(!adds)
              }}
            >
              <Swords className="compact-tool" />
              小怪
            </button>
            <button
              className="fl-pick"
              aria-pressed={!!spread && !!bounds}
              disabled={!bounds}
              aria-label={(english ? 'Spread' : '散开') + (spread ? ' ' + yd(spread, english) : '')}
              title={
                english
                  ? 'Spread check: a ring around each living player. Rings that touch are closer than the chosen distance. Click to change 5 / 8 / 10 yards or turn off.'
                  : '散开检查：给每名存活成员画圈，两个圈相交说明距离不足所选码数。点击切换 5 / 8 / 10 码或关闭。'
              }
              onClick={() => setSpread(spread === 0 ? 5 : spread === 5 ? 8 : spread === 8 ? 10 : 0)}
            >
              <CircleDashed size={15} />
              {english ? 'Spread' : '散开'}
              {spread ? ' ' + spread : ''}
            </button>
            {whole && (
              <button
                className="tool fl-pick"
                aria-pressed={tool === 'measure'}
                aria-label={english ? 'Measure' : '测距'}
                title={
                  english
                    ? 'Measure: click two points on the map for the distance in yards. An end placed on a unit follows it. Keeps the last 4.'
                    : '测距：在地图上点两处，量出相距多少码。点在单位上的一端会跟着它移动。最多保留 4 条。'
                }
                onClick={() => choose('measure')}
              >
                <RulerIcon size={15} />
                <span>{english ? 'Measure' : '测距'}</span>
                {!!rulers.length && <i>{rulers.length}</i>}
              </button>
            )}
            {whole && (
              <button
                className="tool fl-pick"
                aria-pressed={tool === 'ring'}
                aria-label={english ? 'Range ring' : '范围圈'}
                title={
                  english
                    ? 'Range ring: click a unit or the ground to draw a ring of the chosen radius and count who stands inside. Keeps the last 4.'
                    : '范围圈：点一个单位或空地，按所选半径画圈并数出圈内人数。最多保留 4 个。'
                }
                onClick={() => choose('ring')}
              >
                <Radius size={15} />
                <span>{english ? 'Range' : '范围圈'}</span>
                {!!rings.length && <i>{rings.length}</i>}
              </button>
            )}
            {haveFlags && (
              <button
                title={'场地标记 ' + (currentMarks || '当前未放置')}
                aria-label="场地标记"
                className="fl-pick"
                aria-pressed={marksVisible}
                onClick={() => displayMarks(!marksVisible)}
              >
                <Flag className="compact-tool" />
                标记
              </button>
            )}
          </div>
          <button
            className="square dark"
            title={full ? '退出全屏' : '全屏回放'}
            onClick={() => (full ? document.exitFullscreen() : panel.current?.requestFullscreen())}
          >
            {full ? <Minimize /> : <Maximize />}
          </button>
        </div>
        {tool && bounds && (
          <div className="replayTray" role="group" aria-label={toolName}>
            <div className="trayHead">
              {tool === 'measure' ? <RulerIcon /> : <Radius />}
              <b>{toolName}</b>
            </div>
            {tool === 'ring' && (
              <div
                className="trayGroup radii"
                role="group"
                aria-label={english ? 'Radius' : '半径'}
              >
                {presets.map((n) => (
                  <button
                    key={n}
                    className="fl-pick"
                    aria-pressed={radius === n}
                    title={yd(n, english)}
                    onClick={() => size(n)}
                  >
                    {n}
                  </button>
                ))}
                <label
                  title={english ? 'Custom radius, 1 to 100 yards' : '自定义半径，1 到 100 码'}
                >
                  <input
                    type="number"
                    inputMode="decimal"
                    min={1}
                    max={100}
                    step={0.5}
                    aria-label={english ? 'Custom radius in yards' : '自定义半径（码）'}
                    value={custom}
                    onChange={(e) => {
                      setCustom(e.target.value)
                      const n = parseFloat(e.target.value)
                      if (Number.isFinite(n)) {
                        setRadius(tidy(n))
                        setPick(undefined)
                      }
                    }}
                    onBlur={() => setCustom(String(radius))}
                  />
                  <i>{english ? 'yd' : '码'}</i>
                </label>
              </div>
            )}
            {tool === 'ring' && !!picks.length && (
              <div
                className="trayGroup picks"
                role="group"
                aria-label={english ? 'Ranges from the boss guide' : '攻略里提到的范围'}
              >
                <small
                  title={english ? 'Ranges named in this boss guide' : '本首领攻略里提到的范围'}
                >
                  {english ? 'Guide' : '攻略'}
                </small>
                {picks.map((p, i) => (
                  <button
                    key={i}
                    data-raw="1"
                    className="fl-pick"
                    aria-pressed={i === picked}
                    onClick={() => size(p.radius, p.card)}
                  >
                    {cardName(p.card, english)}
                    <b>{yd(p.radius, english)}</b>
                  </button>
                ))}
              </div>
            )}
            {tool === 'ring' && !!picks.length && (
              // The same picks as a menu, shown instead of the chips when the map is narrow.
              <label className="select trayGroup pickMenu">
                <select
                  aria-label={english ? 'Ranges from the boss guide' : '攻略里提到的范围'}
                  value={picked}
                  onChange={(e) => {
                    const p = picks[+e.target.value]
                    if (p) size(p.radius, p.card)
                  }}
                >
                  <option value={-1}>{english ? 'Guide ranges' : '攻略范围'}</option>
                  {picks.map((p, i) => (
                    <option key={i} value={i} data-raw="1">
                      {cardName(p.card, english) + ' ' + yd(p.radius, english)}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            )}
            {tool === 'measure' && !!rulers.length && (
              <div className="trayGroup placed">
                {rulers.map((o) => {
                  const got = span(o, units)
                  const value = got
                    ? got.yards.toFixed(1) + (english ? ' yd' : ' 码')
                    : english
                      ? 'off map'
                      : '不在场'
                  return (
                    <span
                      key={o.slot}
                      role="group"
                      aria-label={
                        (english ? 'Ruler ' : '测距 ') +
                        (o.slot + 1) +
                        (english ? ': ' : '：') +
                        value
                      }
                      className={'trayChip' + (got ? '' : ' away')}
                      style={{ '--tint': tints[o.slot % tints.length] } as React.CSSProperties}
                      title={end(o.a) + ' ↔ ' + end(o.b)}
                    >
                      <i>{o.slot + 1}</i>
                      <b>{value}</b>
                      <button
                        title={english ? 'Remove this ruler' : '移除这条测距'}
                        aria-label={(english ? 'Remove ruler ' : '移除测距 ') + (o.slot + 1)}
                        onClick={() => setRulers(rulers.filter((x) => x !== o))}
                      >
                        <X />
                      </button>
                    </span>
                  )
                })}
                <button
                  className="trayClear"
                  title={english ? 'Remove every ruler' : '清除全部测距'}
                  aria-label={english ? 'Remove every ruler' : '清除全部测距'}
                  onClick={() => setRulers([])}
                >
                  <Eraser />
                  <span>{english ? 'Clear' : '清除'}</span>
                </button>
              </div>
            )}
            {tool === 'ring' && !!rings.length && (
              <div className="trayGroup placed">
                {rings.map((o) => {
                  const got = reach(o, units)
                  const value = got ? reachText(got, english) : english ? 'off map' : '不在场'
                  return (
                    <span
                      key={o.slot}
                      role="group"
                      aria-label={
                        (english ? 'Ring ' : '范围圈 ') +
                        (o.slot + 1) +
                        (english ? ': ' : '：') +
                        yd(o.radius, english) +
                        ' · ' +
                        value
                      }
                      className={'trayChip' + (got ? '' : ' away')}
                      style={{ '--tint': tints[o.slot % tints.length] } as React.CSSProperties}
                      title={
                        (o.label ? cardName(o.label, english) + ' · ' : '') +
                        end(o.at) +
                        ' · ' +
                        value
                      }
                    >
                      <i>{o.slot + 1}</i>
                      <b>{yd(o.radius, english)}</b>
                      {got ? (
                        <>
                          <span className="in">
                            <UsersRound />
                            {got.players}
                          </span>
                          {!!got.enemies && (
                            <span className="foe">
                              <Swords />
                              {got.enemies}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="in">{value}</span>
                      )}
                      <button
                        title={english ? 'Remove this ring' : '移除这个范围圈'}
                        aria-label={(english ? 'Remove ring ' : '移除范围圈 ') + (o.slot + 1)}
                        onClick={() => setRings(rings.filter((x) => x !== o))}
                      >
                        <X />
                      </button>
                    </span>
                  )
                })}
                <button
                  className="trayClear"
                  title={english ? 'Remove every ring' : '清除全部范围圈'}
                  aria-label={english ? 'Remove every ring' : '清除全部范围圈'}
                  onClick={() => setRings([])}
                >
                  <Eraser />
                  <span>{english ? 'Clear' : '清除'}</span>
                </button>
              </div>
            )}
            {tip && <p>{tip}</p>}
            <button
              className="trayClose"
              title={english ? 'Put the tool away (Esc)' : '收起工具（Esc）'}
              aria-label={english ? 'Put the tool away' : '收起工具'}
              onClick={() => choose('')}
            >
              <X />
            </button>
          </div>
        )}
        <div className="compass" aria-hidden="true">
          <svg width="50" height="60" viewBox="-25 -33 50 60">
            <text x="0" y="-20" textAnchor="middle" fontSize="10" fill="#b2bbc2">
              N
            </text>
            <circle r="16" stroke="#c8d2d555" fill="none" />
            <path d="M-22 0H22M0 0V22" stroke="#c8d2d580" />
            <path d="M0 -18L-5 5 0 2 5 5Z" fill="#e2bb7e" />
            <path d="M0 -18V2L5 5Z" fill="#a48553" />
            <path d="M0 5L-4 8 0 16 4 8Z" fill="#bfc9ce" />
          </svg>
        </div>
        {bounds && (
          <div
            className="replayMeter"
            title="近 5 秒有位置采样且在画面内的存活队员。滚轮缩放，拖动平移，双击空白处复位。"
          >
            <span>
              {sampled} / {r.team.length} 人
            </span>{' '}
            · 近期采样
            {lastOnly ? (
              <strong>{english ? 'Last known positions · over 5 s old' : '超过 5 秒没有新坐标，显示上次位置'}</strong>
            ) : samples.count < 3 && <strong>坐标稀少</strong>}
            {!!spread && (
              <em className={typeof spacing === 'number' ? 'crowded' : spacing}>
                {english ? spread + ' yd spread · ' : '散开 ' + spread + ' 码 · '}
                {spacing === 'insufficient' ? (english ? 'Too few positions' : '采样不足，无法判断')
                  : spacing === 'partial' ? (english ? 'No close pair in partial data' : '采样不全，已采样成员未见过近')
                  : spacing === 'clear' ? (english ? 'Clear' : '无人过近')
                  : spacing + (english ? ' too close' : ' 人过近')}
              </em>
            )}
            {bosses.length > 1 && (
              <div className="replayBosses">
                {bosses.map((a, i) => {
                  const s = a.samples[atOrBefore(a.samples, t)]
                  const dead = defeated(life, a, t)
                  const status = dead
                    ? '阵亡'
                    : !s
                      ? '—'
                      : t - s.t > 5
                        ? '···'
                        : Math.round(Math.min(1, s.hp / s.max) * 100) + '%'
                  return (
                    <button
                      key={a.id}
                      title={
                        r.name(a.id) +
                        ' · ' +
                        (status === '···' ? '采样已过期' : status) +
                        ' · 点击跟随'
                      }
                      className="fl-pick"
                      aria-pressed={!fixed && camera === a.id}
                      style={{ color: bossTint(i) }}
                      onClick={() => reset(!fixed && camera === a.id ? 'auto' : a.id)}
                    >
                      <strong>{i + 1}</strong>
                      <span>{r.name(a.id)}</span>
                      <small>{status}</small>
                    </button>
                  )
                })}
              </div>
            )}
            {following && !fixed && (
              <button
                onClick={() => {
                  if (full) void document.exitFullscreen()
                  detail(following.id)
                }}
              >
                {spawnLabel ?? r.name(following.id)}　{hpLabel}
              </button>
            )}
          </div>
        )}
        {bounds && (
          <div className="floorBar">
            {level && layer && (
              <button
                className="floorLocator"
                title={
                  camera === 'floor'
                    ? english
                      ? 'Follow raid'
                      : '回到跟团视野'
                    : english
                      ? 'View entire floor'
                      : '查看完整地图'
                }
                aria-pressed={camera === 'floor'}
                onClick={() => reset(camera === 'floor' ? 'auto' : 'floor')}
              >
                <img src={level.src} alt={levelName} />
                {floorBounds && (
                  <i
                    style={{
                      left: ((viewport.x - floorBounds.x) / floorBounds.w + 0.5) * 100 + '%',
                      top: ((viewport.y - floorBounds.y) / floorBounds.h + 0.5) * 100 + '%',
                      width: (100 * viewport.w) / floorBounds.w + '%',
                      height: (100 * viewport.h) / floorBounds.h + '%',
                    }}
                  />
                )}
              </button>
            )}
            <div className="floorTools">
              {maps.available.some((m) => m.src) ? (
                <label
                  className="floorChoice"
                  title={
                    level
                      ? layerTitle + ' · ' + levelName
                      : english
                        ? 'Choose a floor'
                        : '选择地图楼层'
                  }
                >
                  <MapIcon size={14} />
                  <select
                    aria-label={english ? 'Map layer' : '地图图层'}
                    value={level?.id || 0}
                    onChange={(e) => {
                      setFloor(+e.target.value)
                      if (camera === 'floor' || fixed) reset()
                    }}
                  >
                    <option value={0}>{english ? 'Grid only' : '战术网格'}</option>
                    {maps.available
                      .filter((m) => m.src)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {english ? m.en : m.name}
                        </option>
                      ))}
                  </select>
                  <ChevronDown size={13} />
                </label>
              ) : (
                <span
                  className="gridOnly"
                  title={english ? 'No calibrated floor for this fight' : '本场没有可校准的地图'}
                >
                  <MapIcon size={14} />
                  {english ? 'Grid' : '战术网格'}
                </span>
              )}
              <button
                className="fl-pick"
                aria-pressed={precise}
                title={
                  english
                    ? 'Show exact sampled positions without offsetting crowded icons'
                    : '显示真实站位，人群密集时不自动错开图标'
                }
                onClick={() => setPrecise(!precise)}
              >
                <MapPin size={14} />
                {english ? 'Exact positions' : '真实站位'}
              </button>
            </div>
            {level && (
              <small>
                {failed === level.id
                  ? english
                    ? 'Map unavailable'
                    : '地图未能载入'
                  : !layer
                    ? english
                      ? 'Loading map…'
                      : '正在载入地图…'
                    : layerTitle}
              </small>
            )}
          </div>
        )}
        {!count && (
          <div className="waiting">
            {!bounds ? (
              <>
                <p>{english ? 'This log has no position data.' : '这场日志没有站位数据。'}</p>
                {!f.advanced && (
                  <p>
                    {english
                      ? 'Turn on Advanced Combat Logging in the game’s System settings and record again.'
                      : '在游戏的系统设置里打开「高级战斗日志」后重新记录。'}
                  </p>
                )}
              </>
            ) : t < samples.first ? (
              <button onClick={() => seek(samples.first)}>
                跳到首次坐标　{clock(samples.first, true)}
              </button>
            ) : (
              <button onClick={() => reset()}>视野内暂无单位 · 重新居中</button>
            )}
          </div>
        )}
        {!!bounds && (
          <div className="zoom">
            <button title="放大" onClick={() => magnify(1.3)}>
              <Plus />
            </button>
            <button title="缩小" onClick={() => magnify(1 / 1.3)}>
              <Minus />
            </button>
            <button title="居中复位" onClick={() => reset()}>
              <Scan />
            </button>
          </div>
        )}
        {cue && (
          <div className="replayCue">
            <button title="上一个关键事件" {...stepTo(prev && (() => seek(prev.t)))}>
              <ChevronLeft />
            </button>
            <button
              className={'last ' + cue.kind}
              title="定位到事件时间"
              onClick={() => seek(cue.t)}
            >
              <time>{clock(cue.t)}</time>
              {cueIcon && <img alt="" src={cueIcon} />}
              <span>
                {cue.kind === 'death'
                  ? describe(cue, r)
                  : kinds[cue.kind] +
                    ' · ' +
                    cue.spell +
                    (cue.dst && r.actors.get(cue.dst)?.kind === 'player'
                      ? ' → ' + r.name(cue.dst)
                      : '')}
              </span>
            </button>
            <button title="下一个关键事件" {...stepTo(next && (() => seek(next.t)))}>
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      {following && <ActiveEffects f={f} r={r} id={following.id} t={t} seek={seek} />}
      <div className="transport">
        <button className="play" onClick={play} title={playing ? '暂停 (空格)' : '播放 (空格)'}>
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <button className="skip" title="回到开战" onClick={() => seek(0)}>
          <StepBack fill="currentColor" />
        </button>
        <button className="skip" title="后退 5 秒" onClick={() => seek(t - 5)}>
          <RotateCcw />
          <b>5</b>
        </button>
        <button className="skip" title="前进 5 秒" onClick={() => seek(t + 5)}>
          <RotateCw />
          <b>5</b>
        </button>
        <time title={clock(t, true)}>
          {clock(t, true).slice(0, -1)}{' '}
          <span>
            /{' '}
            {f.duration > 0 && f.duration < 1
              ? clock(f.duration, true).slice(0, -1)
              : clock(f.duration)}
          </span>
        </time>
        <div className="scrub">
          <div className="track">
            <i style={{ width: seekPct + '%' }} />
            {r.deaths.map((e, i) => (
              <b key={i} style={{ left: (e.t / Math.max(0.001, f.duration)) * 100 + '%' }} />
            ))}
          </div>
          <input
            aria-label="回放进度"
            type="range"
            aria-valuetext={clock(t, true)}
            onKeyDown={(e) => {
              if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault()
                e.stopPropagation()
                seek(
                  Math.max(
                    0,
                    Math.min(
                      f.duration,
                      t + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 5 : 1),
                    ),
                  ),
                )
              }
            }}
            min={0}
            step=".001"
            max={f.duration}
            value={t}
            onChange={(e) => seek(+e.target.value)}
          />
        </div>
        <label className="select speed">
          <select aria-label="播放速度" value={rate} onChange={(e) => speed(+e.target.value)}>
            {[0.25, 0.5, 1, 1.5, 2, 4, 8].map((x) => (
              <option key={x} value={x}>
                {x}×
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
      </div>
      {hint && (
        <div className="replayAdvice" role="note">
          <Lightbulb />
          <b data-raw="guide">{hint.name[+english] || hint.name[0]}</b>
          <span data-raw="guide">{hint.how[+english]}</span>
        </div>
      )}
    </section>
  )
}
export type Period = 'all' | 'now' | 'last'
export function section(p: Period, f: Fight, t: number): [number, number] {
  return [p === 'last' ? Math.max(0, t - 10) : 0, p === 'all' ? f.duration : t]
}
type StatsProps = Replay & {
  metric: Metric
  setMetric: (m: Metric) => void
  period: Period
  changePeriod: (p: Period) => void
  detail: (id: string) => void
  highlight: (id: string) => void
}
export function Stats({
  f,
  r,
  t,
  period,
  changePeriod,
  metric,
  setMetric,
  detail,
  highlight,
}: StatsProps) {
  const statsNav = useNavStrip<HTMLDivElement>(metric)
  const [lo, hi] = section(period, f, t)
  const totals = useMemo(() => replayTotals(f), [f])
  const { total, rows } = useMemo(() => totals(lo, hi), [totals, lo, hi])
  const top = Math.max(1, ...Array.from(rows.values(), (row) => row[metric]))
  const per = (v: number) => (hi > lo ? fmt(v / (hi - lo)) : '—')
  const pets = r.actors.get(strays)
  const people = pets && metric !== 'taken' ? [...r.team, pets] : r.team
  return (
    <section className="panel stats">
      <div className="panelhead">
        <h2>
          <UsersRound />
          团队数据
        </h2>
        <span className="num">{r.team.length} 人</span>
        <div className="grow" />
        <label className="select">
          <select
            aria-label="统计时段"
            value={period}
            onChange={(e) => changePeriod(e.target.value as Period)}
          >
            <option value="all">整场战斗</option>
            <option value="now">截至当前</option>
            <option value="last">最近 10 秒</option>
          </select>
          <ChevronDown />
        </label>
      </div>
      <div {...statsNav} className="tabs fl-switch" role="group" aria-label="团队数据">
        {metrics.map((m) => (
          <button
            key={m}
            aria-pressed={metric === m}
            onClick={() => setMetric(m)}
          >
            {labels[m]}
          </button>
        ))}
      </div>
      <div className="cols titles">
        <span>成员</span>
        <span>{metric === 'damage' ? '总伤害' : metric === 'heal' ? '有效治疗' : '总承伤'}</span>
        <span>{units[metric]}</span>
      </div>
      <div className="people">
        {people.map((a) => {
          const v = rows.get(a.id)?.[metric] || 0
          return (
            <button
              key={a.id}
              className="person cols"
              onClick={() => detail(a.id)}
              onMouseEnter={() => highlight(a.id)}
              onMouseLeave={() => highlight('')}
              onFocus={() => highlight(a.id)}
              onBlur={() => highlight('')}
              title={r.name(a.id) + ' · ' + (language() ? 'View abilities and targets' : '查看成员技能和目标')}
            >
              <Badge a={a} />
              <Named r={r} id={a.id}>
                <strong style={{ color: nameColor(a) }}>{r.name(a.id)}</strong>
              </Named>
              <b>{fmt(v)}</b>
              <span>{per(v)}</span>
              <ChevronRight size={15} />
              <div className="bar">
                <i style={{ width: (v / top) * 100 + '%', background: barColor(a) }} />
              </div>
            </button>
          )
        })}
        {!r.team.length && <p className="empty">未识别到队伍成员</p>}
      </div>
      <div className="cols totals">
        <span>团队合计</span>
        <b>{fmt(total[metric])}</b>
        <span>{per(total[metric])}</span>
      </div>
    </section>
  )
}
