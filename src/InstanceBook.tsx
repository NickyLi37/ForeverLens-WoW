import { EnemyPortrait } from './EnemyPortrait.tsx'
import { useModules } from './Modules.tsx'
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  Castle,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  CircleX,
  FileQuestion,
  ListFilter,
  UsersRound,
} from 'lucide-react'
import { fightLength } from './analysis.ts'
import {
  raidName,
  zoneFocus,
  zoneIcon,
  zoneTheme,
  wideScene,
} from './art.ts'
import { englishTerm, language } from './locale.ts'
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
  library: () => void
  journal: (zone: string) => void
  demo: boolean
}

function status({ state, pulls }: Pick<BossRow, 'state' | 'pulls'>, en: boolean) {
  const inferred = state === 'kill' && !pulls.some((f) => f.result === 'kill' && !f.inferred)
  return {
    untried: en ? 'No log' : '暂无记录',
    partial: en ? 'Incomplete log' : '日志不完整',
    wipe: en ? 'Not killed' : '未击杀',
    kill: inferred ? (en ? 'Defeated (inferred)' : '已击杀（推定）') : en ? 'Defeated' : '已击杀',
  }[state]
}

function bossName(row: BossRow, en: boolean) {
  if (row.boss) return en ? row.boss.nameEn : row.boss.name
  return en ? englishTerm(row.pulls[0].name) : row.pulls[0].name
}

function attemptCount(n: number, en: boolean) {
  return en ? n + (n === 1 ? ' pull' : ' pulls') : n + ' 次尝试'
}

function BossItem({ row, f, pick }: { row: BossRow; f: Fight; pick: Props['pick'] }) {
  const en = language()
  const { pulls, boss, state } = row
  const active = pulls.includes(f)
  const suggested = pulls.length ? chooseDefault(pulls) : undefined
  const visible = active ? f : suggested
  const name = bossName(row, en)
  const Icon = { untried: CircleDashed, partial: FileQuestion, wipe: CircleX, kill: Check }[state]
  const optional = boss?.encounter === 3488
  const desc = status(row, en)
  const count = attemptCount(pulls.length, en)
  const current = active && state === 'kill' && (f.result === 'wipe' || f.result === 'partial')
  const detail = current
    ? f.result === 'wipe'
      ? en
        ? 'Wipe'
        : '本次未击杀'
      : en
        ? 'Incomplete'
        : '本次日志不完整'
    : visible && state === 'kill'
      ? fightLength(visible.duration)
      : desc
  const title = [
    name,
    optional ? (en ? 'Hidden boss' : '隐藏首领') : '',
    desc,
    pulls.length ? count : '',
    current ? detail : '',
    visible ? fightLength(visible.duration) : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <button
      aria-current={active ? 'true' : undefined}
      className={'boss-pick state-' + state + (active ? ' current' : '')}
      data-encounter={boss?.encounter || visible?.encounter}
      title={title}
      aria-label={title}
      disabled={!suggested}
      onClick={suggested ? () => pick(suggested.id) : undefined}
    >
      <EnemyPortrait className="boss-image" encounter={boss?.encounter} fight={visible} />
      <span>
        <strong>
          {name}
          {optional && <em>{en ? 'Hidden' : '隐藏'}</em>}
        </strong>
        <small className={current ? 'current-' + f.result : undefined}>
          {visible ? detail + ' · ' + count : desc}
        </small>
      </span>
      <Icon aria-hidden className="boss-state" />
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
  const label = en ? englishTerm(z.zone) : z.zone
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

export function BossList({ f, all, pick, library, journal, demo }: Props) {
  const en = language()
  const { guide, loot } = useModules()
  const hasJournal = guide || loot
  const zones = useMemo(
    () => instanceDirectory(all).filter((z) => hasJournal || z.chosen),
    [all, hasJournal],
  )
  const name = raidName(f)
  const active = zones.find((z) => z.zone === name)!
  const [show, open] = useState(false)
  const rail = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const popover = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = rail.current
    const item = box?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!box || !item) return
    const reveal = () => {
      const frame = box.getBoundingClientRect(),
        selected = item.getBoundingClientRect()
      if (selected.bottom > frame.bottom || selected.top < frame.top)
        box.scrollTop += selected.top - frame.top - (frame.height - selected.height) / 2
      if (selected.right > frame.right || selected.left < frame.left)
        box.scrollLeft += selected.left - frame.left - (frame.width - selected.width) / 2
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(box)
    return () => observer.disconnect()
  }, [f.id, en])
  useLayoutEffect(() => {
    if (!show) return
    const menu = popover.current
    if (!menu) return
    const fit = () => {
      const top = trigger.current?.getBoundingClientRect().bottom || 0
      menu.style.maxHeight = Math.max(135, Math.min(642, window.innerHeight - top - 16)) + 'px'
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
  const { wins, rows, tried, raid, other } = active
  const key = (row: BossRow) => row.boss?.encounter || row.pulls[0].id
  return (
    <aside
      className={'boss-book' + (rows.length > 10 ? ' long-list' : '')}
      aria-label={en ? 'Instance progress' : '副本进度'}
    >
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
          {raid ? <Castle /> : <UsersRound />}
          <strong>{en ? englishTerm(name) : name}</strong>
          <ChevronDown />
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
              {[true, false].map((isRaid) => {
                const items = zones.filter((z) => z.raid === isRaid)
                return items.length ? (
                  <section key={String(isRaid)}>
                    <h3>
                      {isRaid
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
      <div className="boss-meta">
        <span>
          {demo
            ? en
              ? 'Demo kills'
              : '演示击杀'
            : raid
              ? en
                ? 'Raid kills'
                : '团本击杀'
              : en
                ? 'Logged kills'
                : '日志内已击杀'}
        </span>
        <b>
          {wins} / {rows.length}
        </b>
        {raid && tried < rows.length && (
          <small>
            {en ? rows.length - tried + ' unlogged' : '无记录 ' + (rows.length - tried)}
          </small>
        )}
      </div>
      <div className="progress-gems">
        {rows.map((row) => (
          <i
            key={key(row)}
            className={'gem-' + row.state + (row.pulls.includes(f) ? ' here' : '')}
            title={bossName(row, en) + ' · ' + status(row, en)}
          />
        ))}
      </div>
      <div className="boss-scroll" ref={rail}>
        {rows.map((row) => (
          <BossItem key={key(row)} row={row} f={f} pick={pick} />
        ))}
        {other.length > 0 && (
          <div className="footnote">{en ? 'Other logged encounters' : '其他日志遭遇'}</div>
        )}
        {other.map((row) => (
          <BossItem key={'other-' + key(row)} row={row} f={f} pick={pick} />
        ))}
        {!rows.length && (
          <div className="footnote">
            {en ? 'Only trash pulls in this log' : '当前日志仅包含小怪战斗'}
          </div>
        )}
      </div>
      <button className="to-all" onClick={library}>
        <ListFilter />
        {en ? 'All fights & trash' : '全部战斗与小怪'}
        <ChevronRight />
      </button>
    </aside>
  )
}
