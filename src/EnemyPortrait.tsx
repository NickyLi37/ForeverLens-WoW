import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ChevronLeft, ChevronRight, Maximize2, Minus, Plus, RotateCcw, Skull, Swords, X } from 'lucide-react'
import { encounterIcon, gameIcon } from './art.ts'
import { actorSubject, creatureFallback, encounterSubject, fightSubject, subject } from './enemies.ts'
import { hasPortrait, portraitView, type PortraitControls } from './portraits.ts'
import { t } from './locale.ts'
import type { Actor, Fight } from './model.ts'
import { dialogChanged } from './useHistory.ts'

const key = 'foreverlens.enemyPortraits'
function preference() {
  try { return localStorage.getItem(key) !== '2d' } catch { return true }
}
let animated = preference()
const read = () => animated
function listen(notify: () => void) {
  const update = (e: StorageEvent) => {
    if (e.key === key || e.key === null) { animated = preference(); notify() }
  }
  window.addEventListener('storage', update)
  window.addEventListener(key, notify)
  return () => {
    window.removeEventListener('storage', update)
    window.removeEventListener(key, notify)
  }
}
function select(value: boolean) {
  animated = value
  try { localStorage.setItem(key, value ? '3d' : '2d') } catch { /* Session only. */ }
  window.dispatchEvent(new Event(key))
}

export function PortraitSetting({ en, compact }: { en: boolean; compact?: boolean }) {
  const model = useSyncExternalStore(listen, read)
  const label = en ? 'Enemy portraits' : '首领和小怪头像'
  return <div className={compact ? 'journal-faces' : 'text-size'}>
    {!compact && <span>{label}</span>}
    <div className="fl-switch" role="group" aria-label={label}>
      <button type="button" aria-pressed={model} title={en ? 'Animated models' : '动态模型'} onClick={() => select(true)}>3D</button>
      <button type="button" aria-pressed={!model} title={en ? 'Still icons' : '静态图标'} onClick={() => select(false)}>2D</button>
    </div>
  </div>
}

function BossViewer({ encounter, title, en, close }: {
  encounter: number; title: string; en: boolean; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewer = useRef<PortraitControls | null>(null)
  const [other, choose] = useState(false)
  const pair = encounter === 3485
  const boss = pair && other ? subject(259906) : encounterSubject(encounter)
  const { display, npc } = boss
  const icon = (pair && other && gameIcon(creatureFallback(boss))) || encounterIcon(encounter)
  const name = !pair ? title : other ? (en ? 'Darlissa' : t('达莉莎')) : (en ? 'Ravus' : t('拉弗斯'))
  const hint = en ? 'Drag to rotate, scroll to zoom, right-click to reset' : t('拖动旋转，滚轮缩放，右键复位')
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    canvas.current?.focus({ preventScroll: true })
    dialogChanged()
    return () => {
      el.close()
      dialogChanged()
    }
  }, [])
  useEffect(() => {
    if (canvas.current && hasPortrait(display))
      return portraitView(canvas.current, display, false, false, (v) => { viewer.current = v })
  }, [display])
  return (
    <dialog className="foe-dialog" ref={dialog} aria-label={title}
      onCancel={(e) => { e.preventDefault(); close() }}
      onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <section>
        <header>
          <div><strong>{name}</strong><small>NPC #{npc}</small></div>
          {pair && <div className="foe-pair fl-switch" role="group">
            <button type="button" aria-pressed={!other} onClick={() => choose(false)}>{en ? 'Ravus' : t('拉弗斯')}</button>
            <button type="button" aria-pressed={other} onClick={() => choose(true)}>{en ? 'Darlissa' : t('达莉莎')}</button>
          </div>}
          <button type="button" onClick={close} aria-label={en ? 'Close' : t('关闭')}><X /></button>
        </header>
        <div className="foe-stage">
          <img src={icon} alt="" draggable={false} />
          <canvas ref={canvas} key={display} data-display={display} tabIndex={0} aria-label={name + ' · ' + hint} />
        </div>
        <footer>
          <div>
            <button type="button" onClick={() => viewer.current?.rotate(-.4)} aria-label={en ? 'Rotate left' : t('向左旋转')}><ChevronLeft /></button>
            <button type="button" onClick={() => viewer.current?.zoom(1 / 1.2)} aria-label={en ? 'Zoom out' : t('缩小')}><Minus /></button>
            <button type="button" onClick={() => viewer.current?.reset()} aria-label={en ? 'Reset view' : t('视角复位')}><RotateCcw /></button>
            <button type="button" onClick={() => viewer.current?.zoom(1.2)} aria-label={en ? 'Zoom in' : t('放大')}><Plus /></button>
            <button type="button" onClick={() => viewer.current?.rotate(.4)} aria-label={en ? 'Rotate right' : t('向右旋转')}><ChevronRight /></button>
          </div>
          <small>{hint}</small>
        </footer>
      </section>
    </dialog>
  )
}

export function JournalPortrait({ encounter, title, en }: { encounter: number; title: string; en: boolean }) {
  const enabled = useSyncExternalStore(listen, read)
  const [large, toggle] = useState(false)
  const thumb = <EnemyPortrait encounter={encounter} detail />
  if (!enabled || !hasPortrait(encounterSubject(encounter).display)) return thumb
  const label = en ? 'Enlarge boss model' : t('放大查看首领模型')
  return <>
    <button type="button" className="foe-enlarge" aria-label={label} title={label} aria-haspopup="dialog" onClick={() => toggle(true)}>
      {thumb}<Maximize2 aria-hidden />
    </button>
    {large && <BossViewer encounter={encounter} title={title} en={en} close={() => toggle(false)} />}
  </>
}

export function EnemyPortrait({ fight, encounter, actor, className, alt = '', detail }: {
  fight?: Fight
  encounter?: number
  actor?: Actor
  className?: string
  alt?: string
  detail?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const enabled = useSyncExternalStore(listen, read)
  const individual = actor && actorSubject(actor)
  const enemy = individual?.npc ? individual : encounter ? encounterSubject(encounter) : fight ? fightSubject(fight) : subject(0)
  const src = enemy.encounter ? encounterIcon(enemy.encounter) : ''
  const icon = src || gameIcon(creatureFallback(enemy))
  const show = (enabled || !src) && hasPortrait(enemy.display)
  useEffect(() => {
    if (ref.current && show) return portraitView(ref.current, enemy.display, !enabled, !!detail)
  }, [enemy.display, show, detail, enabled])
  if (!icon && !show) return fight?.result === 'pack' ? <Swords aria-hidden /> : <Skull aria-hidden />
  const img = <img className={className} src={icon || gameIcon('ability_tracking')} alt={alt} draggable={false} decoding="async" />
  if (!show) return img
  return (
    <i className={'foe-view' + (detail ? ' foe-detail' : '')} data-npc={enemy.npc}>
      {img}
      <canvas key={enemy.display} ref={ref} aria-hidden data-display={enemy.display} data-mode={enabled ? '3d' : '2d'} />
    </i>
  )
}
