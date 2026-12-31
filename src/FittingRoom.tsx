import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BowArrow, ChevronDown, Maximize2, Minus, Plus, RotateCcw, Rotate3d, Swords, X } from 'lucide-react'
import { defaultModel, hasRanged, initialView, models, releasePlates, type View } from './fitting.ts'
import { fittingView, type ViewState } from './fittingView.ts'
import { dialogChanged } from './useHistory.ts'

type Props = {
  en: boolean
  art: string
  hero: string
  profile: string
  outfit: string
  horde: boolean
  selected?: number
  choose: (slot: number) => void
}

function Model({ combat, choosePose, en, art, hero, profile, outfit, horde, selected, choose, preset, select, view, large, toggle }: Props & {
  combat: boolean
  choosePose: (combat: boolean) => void
  preset: number
  select: (model: number) => void
  view: View
  large: boolean
  toggle: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const controller = useRef<ReturnType<typeof fittingView> | null>(null)
  const [status, notify] = useState<ViewState>('loading')
  const [cpu, fallback] = useState(false)
  const body = preset || defaultModel(profile, horde)
  const hasBow = hasRanged(outfit)
  const ranged = selected === 16 && hasBow
  const hint = en ? 'Drag to rotate, scroll to zoom, right-click to reset' : '拖动旋转，滚轮缩放，右键复位'
  const name = en ? '3D outfit preview' : '3D 配装预览'
  const reset = en ? 'Reset view' : '视角复位'
  const size = large ? (en ? 'Close' : '关闭') : (en ? 'Enlarge preview' : '放大预览')
  const changeWeapon = ranged ? (en ? 'Show melee weapons' : '显示近战武器') : (en ? 'Show ranged weapon' : '显示远程武器')
  useLayoutEffect(() => {
    const el = canvas.current!
    const recover = () => { if (cpu) notify('failed'); else fallback(true) }
    el.addEventListener('webglcontextlost', recover)
    try { controller.current = fittingView(el, view, notify, cpu) }
    catch { recover() }
    return () => {
      el.removeEventListener('webglcontextlost', recover)
      controller.current?.dispose()
      controller.current = null
    }
  }, [view, cpu])
  useLayoutEffect(() => {
    void controller.current?.equip(outfit, body, ranged)
  }, [outfit, body, ranged, cpu])
  useLayoutEffect(() => {
    controller.current?.pose(combat)
  }, [combat, cpu])
  return (
    <div className="fit-model" data-status={status}>
      <img className="fit-scenery" src={art} alt="" draggable={false} />
      <div className="fit-ground" aria-hidden />
      <canvas key={String(cpu)} ref={canvas} tabIndex={0} aria-label={name + ' · ' + hint}
        data-outfit={outfit} data-body={body} data-weapon={ranged ? 'ranged' : 'melee'}
        aria-keyshortcuts="ArrowRight ArrowLeft ArrowUp ArrowDown Home" />
      {status === 'loading' && <div role="status" className="fit-wait">{en ? 'Fitting gear…' : '正在试穿…'}</div>}
      {status === 'failed' && <>
        <img className="best-figure" src={hero} alt={en ? 'Class illustration' : '职业立绘'} />
        <div role="status" className="fit-wait">{en ? '3D unavailable · /fl bis in game' : '3D 暂不可用 · 游戏内输入 /fl bis'}</div>
      </>}
      <div className="fit-poses fl-switch" role="group" aria-label={en ? 'Stance' : '待机动作'}>
        <button type="button" aria-pressed={!combat} onClick={() => choosePose(false)}>{en ? 'Idle' : '普通待机'}</button>
        <button type="button" aria-pressed={combat} onClick={() => choosePose(true)}>{en ? 'Combat' : '战斗待机'}</button>
      </div>
      <div className="fit-actions">
        <button type="button" onClick={() => controller.current?.reset()} title={reset} aria-label={reset}><RotateCcw /></button>
        <button type="button" onClick={toggle} aria-label={size} title={size}>{large ? <X /> : <Maximize2 />}</button>
      </div>
      {large && <div className="fit-zoom">
        <button type="button" onClick={() => controller.current?.zoom(1.2)} aria-label={en ? 'Zoom in' : '放大'}><Plus /></button>
        <button type="button" onClick={() => controller.current?.zoom(1 / 1.2)} aria-label={en ? 'Zoom out' : '缩小'}><Minus /></button>
      </div>}
      <div className="fit-tools">
        <label className="fit-preset">
          <select aria-label={en ? 'Display model' : '展示模型'} value={body} onChange={(e) => select(Number(e.target.value))}>
            <option value={0}>{en ? 'Automatic' : '跟随职业'}</option>
            {models.flatMap(([base, zh, english]) => [0, 1].map((offset) =>
              <option key={base + offset} value={base + offset}>{en ? english : zh} · {offset + 1}</option>))}
          </select>
          <ChevronDown aria-hidden />
        </label>
        <div className="fit-hint" title={hint}><Rotate3d aria-hidden />
          {large ? hint : (en ? 'Drag to rotate' : '拖动旋转')}
        </div>
        {hasBow && <button type="button" className="fit-weapon" aria-label={changeWeapon} title={changeWeapon}
          onClick={() => choose(ranged ? 14 : 16)}>{ranged ? <Swords /> : <BowArrow />}</button>}
      </div>
    </div>
  )
}

export function FittingRoom(props: Props) {
  const [preset, select] = useState(0)
  const [combat, choosePose] = useState(false)
  const [large, expand] = useState(false)
  const view = useRef(initialView())
  const pane = useRef<HTMLDialogElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  useEffect(() => () => releasePlates(), [])
  useLayoutEffect(() => {
    if (!large) return
    const dialog = pane.current!
    dialog.showModal()
    dialog.querySelector('canvas')?.focus({ preventScroll: true })
    dialogChanged()
    return () => {
      dialog.close()
      dialogChanged()
    }
  }, [large])
  const toggle = () => {
    expand(!large)
    if (large) requestAnimationFrame(() => holder.current?.querySelector('canvas')?.focus({ preventScroll: true }))
  }
  const model = <Model {...props} combat={combat} choosePose={choosePose} preset={preset} select={select} view={view.current} large={large} toggle={toggle} />
  return <div className="fit-holder" ref={holder}>
    {large ? <dialog ref={pane} className="fit-large" aria-label={props.en ? '3D outfit preview' : '3D 配装预览'}
      onClick={(e) => { if (e.target === pane.current) toggle() }}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => { e.preventDefault(); toggle() }}>
      {model}
    </dialog> : model}
  </div>
}
