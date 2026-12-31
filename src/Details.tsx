import { EnemyPortrait } from './EnemyPortrait.tsx'
import { useNavStrip } from './NavStrip.tsx'
import { AbilityIcon, EventAbility } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { englishTerm, language } from './locale.ts'
import { traditional } from './traditional.ts'
import { identifyBoss } from './catalog.ts'
import { raidName } from './art.ts'
import { LoadoutFold } from './Loadout.tsx'
import { dialogChanged } from './useHistory.ts'
import { useState, useEffect, useId, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  X,
  Search,
  ChevronRight,
  ArrowRight,
  Check,
  CircleOff,
  Swords,
  TimerReset,
} from 'lucide-react'
import { shielder, type Fight, type Actor, type LogEvent, type Metric } from './model.ts'
import {
  barColor,
  nameColor,
  fmt,
  clock,
  dayOf,
  fightLength,
  labels,
  metrics,
  results,
  fightName,
  kinds,
  describe,
  shieldNote,
  type Roster,
} from './analysis.ts'
import { type Replay } from './Battle.tsx'
import { progressNote, progressOf, progressText, type Progress } from './progress.ts'
import { firstLoss } from './reviewRules.ts'
import { isReset, outcomeName, readChoices, type Choices } from './counted.ts'
import type { Book } from './storage.ts'

export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: ReactNode
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const box = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const d = box.current!
    const trigger = document.activeElement
    d.showModal()
    return () => {
      d.close()
      if (trigger instanceof HTMLElement && trigger.isConnected && trigger !== document.body)
        trigger.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    dialogChanged()
    return dialogChanged
  }, [])
  return (
    <dialog
      ref={box}
      aria-labelledby={titleId}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === box.current) close()
      }}
    >
      <div className="dialogBody">
        <div className="dialogHead">
          <h2 id={titleId}>{title}</h2>
          <button title="关闭 (Esc)" className="square" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

const kindOf = (f: Fight, choices?: Choices) => (isReset(f, choices) ? 'reset' : f.result)
export function Result({ f }: { f: Fight }) {
  // Red is for a pull that was lost, not for one that never began.
  const kind = kindOf(f)
  const Icon =
    kind === 'kill' ? Check : kind === 'wipe' ? X : kind === 'pack' ? Swords : CircleOff
  return (
    <span className={'result ' + kind}>
      <Icon />
      {outcomeName(f)}
    </span>
  )
}
/** How far a wipe got, next to its result. */
function Reach({ p }: { p: Progress }) {
  const en = language()
  const { label, who, value } = progressText(p, en)
  return (
    <span className={'fight-reach' + (p.closest ? ' is-closest' : '')} title={progressNote(p, en)}>
      {label && <em>{label}</em>}{' '}
      <span>
        {who} {value}
      </span>
    </span>
  )
}
const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[·‧'’]/g, '')
function fightKeywords(f: Fight) {
  const boss = f.result === 'pack' ? undefined : identifyBoss(f)
  const names = new Set([raidName(f), f.zone, f.subzone, f.name, boss?.name, boss?.nameEn, boss?.zoneEn])
  const terms = [f.started, dayOf(f.started)]
  for (const name of names) {
    if (name) terms.push(name, englishTerm(name), traditional(name))
  }
  return normalize(terms.join('\n'))
}

export function Library({
  books,
  fights: all,
  find,
  current,
  pick,
  hidden,
}: {
  books: Book[]
  fights: Fight[]
  find: (id: string) => Fight | undefined
  current: Fight
  pick: (id: string) => void
  hidden: boolean
}) {
  const [query, search] = useState(''),
    [file, chooseFile] = useState(''),
    [zone, chooseZone] = useState('')
  const [result, choose] = useState(current.result === 'pack' ? 'pack' : 'boss')
  const resultNav = useNavStrip<HTMLDivElement>(result)
  const needle = normalize(query.trim())
  // A pull that two logs hold is listed once, but belongs to both of them.
  const logged = useMemo(
    () => new Set(books.find((b) => b.file === file)?.fights.map((f) => find(f.id))),
    [books, file, find],
  )
  // Resolve client names once per library search, even on long multi-file reports.
  const searching = !!needle
  const terms = useMemo(() => searching ? all.map(fightKeywords) : null, [all, searching])
  const reached = useMemo(() => progressOf(all), [all])
  const choices = readChoices()
  const counts = { boss: 0, kill: 0, wipe: 0, reset: 0, partial: 0, pack: 0 }
  const found: Fight[] = []
  for (const [i, f] of all.entries()) {
    if (file && !logged.has(f)) continue
    if (zone && zone !== raidName(f)) continue
    if (terms && !terms[i].includes(needle)) continue
    // All result chips describe the same search, file and instance scope.
    const kind = kindOf(f, choices)
    counts[kind]++
    if (kind !== 'pack') counts.boss++
    if (result === 'boss' ? kind !== 'pack' : result === kind) found.push(f)
  }
  const rowsKey = JSON.stringify([result, file, zone, query])
  const rowsNav = useNavStrip<HTMLDivElement>(rowsKey, true)
  function reset() {
    search('')
    chooseFile('')
    chooseZone('')
    choose(current.result === 'pack' ? 'pack' : 'boss')
  }
  return (
    <>
      <div className="filters">
        <label className="search">
          <Search />
          <input
            autoFocus
            placeholder="搜索首领、副本或日期"
            aria-label="搜索首领、副本或日期"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select aria-label="日志文件" value={file} onChange={(e) => chooseFile(e.target.value)}>
          <option value="">全部日志 · {books.length}</option>
          {books.map((b, i) => (
            <option key={i} value={b.file}>
              {hidden ? '文件 ' + (i + 1) : b.file}
            </option>
          ))}
        </select>
        <select aria-label="区域" value={zone} onChange={(e) => chooseZone(e.target.value)}>
          <option value="">全部副本</option>
          {Array.from(new Set(all.map(raidName))).map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
      </div>
      <div {...resultNav} className="filters chips fl-filter" role="group" aria-label="战斗列表">
        {(Object.keys(counts) as (keyof typeof counts)[])
          // Most logs have none, and then nobody has to wonder what it is.
          .filter((key) => key !== 'reset' || counts.reset || result === 'reset')
          .map((key) => (
            <button key={key} aria-pressed={key === result} onClick={() => choose(key)}>
              {key === 'boss' ? '全部首领' : key === 'reset' ? '疑似重置' : results[key]}{' '}
              <small>{counts[key]}</small>
            </button>
          ))}
        <span className="grow" />
        {(file || zone || needle) && (
          <button className="clear-library fl-link" onClick={reset}>
            清空筛选
          </button>
        )}
        <small role="status">匹配 {found.length} 场</small>
      </div>
      <div {...rowsNav} className="listScroll" key={rowsKey}>
        {found.map((f) => (
          <button
            key={f.id}
            className="fightRow fl-row"
            aria-current={current.id === f.id ? 'true' : undefined}
            onClick={() => pick(f.id)}
          >
            <time>
              {dayOf(f.started, 5)}　{f.started.slice(11, 19)}
            </time>
            <strong>
              <EnemyPortrait className="miniBoss" fight={f} />
              {fightName(f)}
            </strong>
            <span>{raidName(f)}</span>
            <span>{f.size} 人</span>
            <time title={clock(f.duration, true)}>{fightLength(f.duration)}</time>
            <Result f={f} />
            {reached.has(f.id) && <Reach p={reached.get(f.id)!} />}
            <ChevronRight />
          </button>
        ))}
        {!found.length && <div className="empty">没有匹配的战斗，请调整筛选条件。</div>}
      </div>
    </>
  )
}
function EventRow({ e, r, jump }: { e: LogEvent; r: Roster; jump: (t: number) => void }) {
  const actor = r.actors.get(e.src),
    dest = r.actors.get(e.dst)
  const tip = [
    describe(e, r),
    e.spellId ? '技能编号 ' + e.spellId : '',
    e.crit ? '暴击' : '',
    e.excess ? (e.kind === 'heal' ? '过量 ' : '过杀 ') + fmt(e.excess) : '',
    e.shield && shieldNote(e.shield),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <button className="eventRow" title={tip} onClick={() => jump(e.t)}>
      <time>{clock(e.t, true)}</time>
      <span className={'type ' + e.kind}>{kinds[e.kind]}</span>
      <span style={{ color: actor ? nameColor(actor) : '' }}>{r.origin(e)}</span>
      <ArrowRight />
      <span style={{ color: dest ? nameColor(dest) : '' }}>{r.name(e.dst)}</span>
      <EventAbility e={e} />
      <b>{e.amount != null ? (e.crit ? '✦ ' : '') + fmt(e.amount) : '—'}</b>
      <ChevronRight />
    </button>
  )
}
export function Deaths({ r, f, seek, selected }: Replay & { selected?: LogEvent }) {
  const [death, show] = useState(selected || firstLoss(f, r))
  if (!death) return <div className="empty">这场战斗没有记录到成员阵亡。</div>
  const hits = f.events.filter(
    (e) =>
      e.dst === death.dst &&
      e.t <= death.t &&
      e.t >= death.t - 8 &&
      ['damage', 'heal', 'absorb', 'debuff', 'dispel', 'death', 'miss'].includes(e.kind),
  )
  return (
    <>
      <div className="filters chips fl-filter">
        {r.deaths.map((e, i) => (
          <button aria-pressed={e === death} key={i} onClick={() => show(e)}>
            {clock(e.t, true)}　{r.name(e.dst)}
          </button>
        ))}
      </div>
      <div className="footnote">
        {r.name(death.dst)} 阵亡前 8 秒　·　受伤{' '}
        {fmt(hits.reduce((n, e) => n + (e.taken ? e.amount || 0 : 0), 0))}　·　获得治疗{' '}
        {fmt(hits.reduce((n, e) => n + (e.kind === 'heal' ? e.amount || 0 : 0), 0))}　·　护盾吸收{' '}
        {fmt(hits.reduce((n, e) => n + (e.kind === 'absorb' ? e.amount || 0 : 0), 0))}
      </div>
      <div className="listScroll">
        {hits.map((e, i) => (
          <EventRow key={i} e={e} r={r} jump={seek} />
        ))}
      </div>
      <div className="footnote pageNav">
        <div className="grow" />
        <button className="gold" onClick={() => seek(Math.max(0, death.t - 8))}>
          <TimerReset />
          定位到阵亡前 8 秒
        </button>
      </div>
    </>
  )
}
export function Member({
  f,
  r,
  actor,
  range,
  initial,
  events,
}: Replay & {
  actor: Actor
  range: [number, number]
  initial: Metric
  events: (spell: string, kind: string) => void
}) {
  const [metric, set] = useState(initial),
    [targets, group] = useState(false)
  const rows = new Map<
    string,
    { total: number; hits: number; crit: number; excess: number; spellId?: number }
  >()
  let sum = 0,
    absorbed = 0,
    shield = 0
  for (const e of f.events) {
    if (shielder(r.actors, e) === actor.id && e.t >= range[0] && e.t <= range[1])
      absorbed += e.amount || 0
    if (e[metric] !== actor.id || e.t < range[0] || e.t > range[1]) continue
    const key = targets ? (metric === 'taken' ? r.origin(e) : r.name(e.dst)) : e.spell
    const row = rows.get(key) || { total: 0, hits: 0, crit: 0, excess: 0, spellId: e.spellId }
    row.total += e.amount || 0
    sum += e.amount || 0
    shield += e.shield || 0
    row.hits++
    if (e.crit) row.crit++
    row.excess += e.excess || 0
    rows.set(key, row)
  }
  return (
    <>
      <div className="filters chips">
        <div className="fl-switch" role="group">
          {metrics.map((m) => (
            <button key={m} aria-pressed={metric === m} onClick={() => set(m)}>
              {labels[m]}
            </button>
          ))}
        </div>
        <div className="grow" />
        <select aria-label="明细分组" value={+targets} onChange={(e) => group(!!+e.target.value)}>
          <option value={0}>按技能</option>
          <option value={1}>{metric === 'taken' ? '按来源' : '按目标'}</option>
        </select>
      </div>
      <div className="footnote pageNav">
        {clock(range[0])} – {clock(range[1])}　·　{labels[metric]} {fmt(sum)}
        {metric === 'heal' && <span>　·　另有护盾吸收 {fmt(absorbed)}</span>}
        {shield > 0 && <span>　·　{shieldNote(shield)}</span>}
        <div className="grow" />
        <button className="more fl-link" onClick={() => events('', 'all')}>
          角色事件 <ChevronRight />
        </button>
      </div>
      <LoadoutFold actor={actor} />
      <div className="spellRow tableTitle">
        <span>{targets ? '单位' : '技能'}</span>
        <span>次数</span>
        <span>暴击</span>
        <span>{metric === 'heal' ? '过量' : '过杀'}</span>
        <span>有效值</span>
        <span>占比</span>
      </div>
      <div className="listScroll">
        {[...rows]
          .sort((a, b) => b[1].total - a[1].total)
          .map(([key, row]) => (
            <button
              key={key}
              className="spellRow"
              onClick={() => events(key, metric === 'heal' ? 'heal' : 'damage')}
            >
              <span className="fl-inline-spell">
                {!targets && <AbilityIcon id={row.spellId} name={key} />}
                <span>{targets ? key : abilityName(key, row.spellId)}</span>
              </span>
              <span>{row.hits}</span>
              <span>{row.crit}</span>
              <span>{fmt(row.excess)}</span>
              <b>{fmt(row.total)}</b>
              <span>{sum ? ((row.total / sum) * 100).toFixed(1) : 0}%</span>
              <i
                style={{
                  width: (sum ? (row.total / sum) * 100 : 0) + '%',
                  background: barColor(actor),
                }}
              />
            </button>
          ))}
        {!rows.size && <div className="empty">所选时段没有此类记录</div>}
      </div>
    </>
  )
}
