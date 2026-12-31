import { EnemyPortrait } from './EnemyPortrait.tsx'
import { useModules } from './Modules.tsx'
import { Strip } from './NavStrip.tsx'
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, ChevronRight, Ellipsis, X } from 'lucide-react'
import { resultName } from './analysis.ts'
import { isReset } from './counted.ts'
import {
  encounterIcon,
  isRaid,
  raidName,
  zoneFocus,
  zoneIcon,
  zoneTheme,
  wideScene,
} from './art.ts'
import { englishTerm, language, t } from './locale.ts'
import { chooseDefault, instanceDirectory, type BossRow } from './summary.ts'
import type { Fight } from './model.ts'

export function InstanceArt({ zone, wide = false }: { zone: string; wide?: boolean }) {
  const src = zoneIcon(zone)
  const expansion = wide ? wideScene(zone) : undefined
  const ref = useRef<HTMLImageElement>(null)
  const [expand, setExpand] = useState(false)
  const originalWidth = expansion?.originalWidth
  useLayoutEffect(() => {
    const img = ref.current
    if (!img || !originalWidth) return
    const check = () => setExpand(img.clientWidth > originalWidth)
    check()
    const observer = new ResizeObserver(check)
    observer.observe(img)
    return () => observer.disconnect()
  }, [src, originalWidth])
  if (!src) return null
  const scene = expand ? expansion : undefined
  return (
    <img
      ref={ref}
      className="instance-paint"
      alt=""
      draggable={false}
      data-art={scene ? 'extended' : 'original'}
      style={{ objectPosition: '50% ' + (scene?.focus ?? zoneFocus(zone)) + '%' }}
      src={scene?.src ?? src}
    />
  )
}

type Directory = ReturnType<typeof instanceDirectory>[number]
type Props = {
  f: Fight
  all: Fight[]
  pick: (id: string) => void
  journal: (zone: string) => void
}

function status({ state, pulls }: Pick<BossRow, 'state' | 'pulls'>, en: boolean) {
  if (state === 'untried') return en ? 'No log' : '暂无记录'
  const certain = pulls.some((f) => f.result === state && !f.inferred)
  return t(resultName({ result: state, inferred: certain ? undefined : true }))
}

function bossName(row: BossRow, en: boolean) {
  if (row.boss) return en ? row.boss.nameEn : row.boss.name
  return en ? englishTerm(row.pulls[0].name) : row.pulls[0].name
}

const marks = { kill: Check, wipe: X, partial: Ellipsis }

/** A portrait, the result under it as a bar and on it as a mark. Without a record it is an outline. */
function BossItem({ row, f, pick }: { row: BossRow; f: Fight; pick: Props['pick'] }) {
  const en = language()
  const { pulls, boss, state } = row
  const active = pulls.includes(f)
  const suggested = pulls.length ? chooseDefault(pulls) : undefined
  const Mark = state === 'untried' ? undefined : marks[state]
  // At this size the painted icon shows who it is. A model would not.
  const icon = boss && encounterIcon(boss.encounter)
  // As the daily summary counts them, so without a pull that was reset at once.
  const count = pulls.filter((p) => !isReset(p)).length
  const title = [
    t(bossName(row, en)),
    boss?.encounter === 3488 && (en ? 'Hidden boss' : '隐藏首领'),
    pulls.length > count && !count ? t('疑似重置') : status(row, en),
    count > 0 && (en ? count + (count === 1 ? ' pull' : ' pulls') : '开怪 ' + count + ' 次'),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <button
      aria-current={active ? 'true' : undefined}
      className={'boss-pick fl-pick state-' + state}
      data-encounter={boss?.encounter || suggested?.encounter}
      title={title}
      aria-label={title}
      disabled={!suggested}
      onClick={suggested ? () => pick(suggested.id) : undefined}
    >
      <span>
        {icon ? (
          <img className="boss-image" src={icon} alt="" draggable={false} />
        ) : (
          <EnemyPortrait className="boss-image" fight={active ? f : suggested} />
        )}
      </span>
      {Mark && <Mark aria-hidden className="boss-state" />}
    </button>
  )
}

function ZoneCard({
  z,
  selected,
  onChoose,
}: {
  z: Directory
  selected: boolean
  onChoose: () => void
}) {
  const en = language()
  const label = en ? englishTerm(z.zone) : t(z.zone)
  const summary = !z.chosen
    ? status({ state: 'untried', pulls: [] }, en)
    : z.rows.length
      ? en
        ? z.wins + ' / ' + z.rows.length + ' defeated'
        : '已击杀 ' + z.wins + ' / ' + z.rows.length
      : en
        ? 'Trash only'
        : '仅小怪记录'
  return (
    <button
      type="button"
      className={'zone-card realm-' + zoneTheme(z.zone) + (!z.chosen ? ' no-logs' : '')}
      aria-pressed={selected}
      onClick={onChoose}
      title={label + ' · ' + summary}
    >
      <InstanceArt zone={z.zone} />
      <span>
        <strong>{label}</strong>
        <small>{summary}</small>
      </span>
      {selected ? (
        <Check className="zone-check" aria-hidden />
      ) : !z.chosen ? (
        <ChevronRight aria-hidden />
      ) : null}
    </button>
  )
}

/**
 * The bosses of this raid beside the name of the fight: another one is a click away from every tab,
 * and the progress is in view. The name of the raid opens the others.
 */
export function BossStrip({ f, all, pick, journal }: Props) {
  const en = language()
  const { guide, loot } = useModules()
  const hasJournal = guide || loot
  const zones = useMemo(
    () => instanceDirectory(all).filter((z) => hasJournal || z.chosen),
    [all, hasJournal],
  )
  const name = raidName(f)
  const { wins, rows, other } = zones.find((z) => z.zone === name)!
  const [show, open] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const popover = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!show) return
    const menu = popover.current
    if (!menu) return
    const fit = () => {
      const { left, bottom } = trigger.current!.getBoundingClientRect()
      menu.style.maxHeight = Math.max(135, Math.min(642, window.innerHeight - bottom - 16)) + 'px'
      // The label stands anywhere in the bar. The list keeps inside the window.
      menu.style.left = Math.min(0, window.innerWidth - 16 - left - menu.offsetWidth) + 'px'
    }
    fit()
    const current = menu.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    current?.focus({ preventScroll: true })
    if (current && current.offsetTop + current.offsetHeight > menu.clientHeight)
      menu.scrollTop = current.offsetTop - (menu.clientHeight - current.offsetHeight) / 2
    addEventListener('resize', fit)
    addEventListener('scroll', fit, { passive: true })
    return () => {
      removeEventListener('resize', fit)
      removeEventListener('scroll', fit)
    }
  }, [show])
  function close() {
    open(false)
    trigger.current?.focus({ preventScroll: true })
  }
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    if (!show) return
    const items = Array.from(popover.current?.querySelectorAll('button') || [])
    const n = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
      return
    }
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key) || !items.length) return
    e.preventDefault()
    const pos =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? items.length - 1
          : (n + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
    items[pos].focus({ preventScroll: true })
    const box = popover.current!
    const { offsetTop: y, offsetHeight: h } = items[pos]
    if (y < box.scrollTop) box.scrollTop = y
    else if (y + h > box.scrollTop + box.clientHeight) box.scrollTop = y + h - box.clientHeight
  }
  const key = (row: BossRow) => row.boss?.encounter || row.pulls[0].id
  const bosses = [...rows, ...other]
  return (
    <div className="boss-strip" data-long={bosses.length > 10 || undefined}>
      <div
        className="boss-switch"
        onKeyDown={keys}
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) open(false)
        }}
      >
        <button
          className="raid-switch"
          ref={trigger}
          title={en ? 'Choose an instance' : '选择副本'}
          aria-expanded={show}
          aria-controls={show ? 'instance-list' : undefined}
          onClick={() => open(!show)}
          onKeyDown={(e) => {
            if (!show && e.key === 'ArrowDown') {
              e.preventDefault()
              open(true)
            }
          }}
        >
          <strong>
            {en ? englishTerm(name) : name}
            <ChevronDown />
          </strong>
          {rows.length > 0 && (
            <span>
              <b>{wins}</b> / {rows.length}
            </span>
          )}
        </button>
        {show && (
          <>
            <button
              aria-label={en ? 'Close instances' : '关闭副本选择'}
              tabIndex={-1}
              className="raid-back"
              onClick={close}
            />
            <div className="raid-options" id="instance-list" ref={popover} tabIndex={-1}>
              {[true, false].map((raids) => {
                // A raid that is not in the catalogue is still a raid.
                const items = zones.filter(
                  (z) => (z.raid || (!!z.chosen && isRaid(z.chosen))) === raids,
                )
                return items.length ? (
                  <section key={String(raids)}>
                    <h3>
                      {raids
                        ? en
                          ? 'Raids'
                          : '团队副本'
                        : en
                          ? 'Dungeons in logs'
                          : '有记录的地下城'}
                    </h3>
                    {items.map((z) => (
                      <ZoneCard
                        key={z.zone}
                        z={z}
                        selected={z.zone === name}
                        onChoose={() => {
                          close()
                          if (z.chosen) pick(z.chosen.id)
                          else journal(z.zone)
                        }}
                      />
                    ))}
                  </section>
                ) : null
              })}
            </div>
          </>
        )}
      </div>
      <Strip
        active={f.id + en}
        className="boss-scroll"
        role="group"
        aria-label={en ? 'Bosses of this instance' : '本副本的首领'}
      >
        {bosses.map((row) => (
          <BossItem key={key(row)} row={row} f={f} pick={pick} />
        ))}
      </Strip>
    </div>
  )
}
