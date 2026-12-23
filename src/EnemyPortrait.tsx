import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Skull, Swords } from 'lucide-react'
import { encounterIcon, gameIcon } from './art.ts'
import { actorSubject, creatureFallback, encounterSubject, fightSubject, subject } from './enemies.ts'
import { hasPortrait, portraitView } from './portraits.ts'
import type { Actor, Fight } from './model.ts'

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
    <div className="at-switch" role="group" aria-label={label}>
      <button type="button" aria-pressed={model} title={en ? 'Animated models' : '动态模型'} onClick={() => select(true)}>3D</button>
      <button type="button" aria-pressed={!model} title={en ? 'Still icons' : '静态图标'} onClick={() => select(false)}>2D</button>
    </div>
  </div>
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
