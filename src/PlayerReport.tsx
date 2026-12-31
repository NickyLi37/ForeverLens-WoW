import { EnemyPortrait } from './EnemyPortrait.tsx'
import { abilityName } from './abilityNames.ts'
import { metricInk } from './palette.ts'
import { AbilityIcon, abilityHint } from './Ability.tsx'
import { spellAlias, language, t } from './locale.ts'
import { useMemo, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Ban,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Cross,
  Droplets,
  HeartPulse,
  Play,
  Search,
  Shield,
  ShieldCheck,
  Skull,
  Sparkles,
  FlaskConical,
  Shirt,
  Swords,
  UserRound,
} from 'lucide-react'
import type { Fight, LogEvent, Actor, Metric } from './model.ts'
import {
  classes,
  nameColor,
  clock,
  fmt,
  describe,
  kinds,
  noSource,
  shieldNote,
  type Roster,
} from './analysis.ts'
import { usesMana } from './mana.ts'
import type { Query } from './finder.ts'
import { stepTo } from './stepTo.ts'
import { watchDeath, type Seek } from './watch.ts'
import { classIcon } from './art.ts'
import { useForgetName } from './KeepNames.tsx'
import { LoadoutStrip } from './Loadout.tsx'
import { DispelSummary } from './DispelSummary.tsx'
import { PhasePicks } from './PhasePicks.tsx'
import { isSacrifice, sacrificeName } from './reviewRules.ts'
import { Hardest, RescueNote } from './SelfRescue.tsx'
import { Named, Recorder, recorderNote } from './Person.tsx'
import { TimeScale } from './TimeScale.tsx'
import {
  contributor,
  deathPacket,
  groupEntries,
  incoming,
  measureEvents,
  playerStats,
  precursor,
  series,
  supportEvents,
  type Measure,
  type Group,
  type Range,
  type Support,
  type StatRow,
} from './playerStats.ts'

type Context = {
  f: Fight
  r: Roster
  select: (id: string) => void
  seek: Seek
  find: (q: Query) => void
}
type PlayerProps = Context & {
  actor: Actor
  metric: Metric
  back: () => void
  auras: () => void
  supplies: () => void
  mana?: () => void
  casts?: () => void
  loadout: () => void
}
type RecordProps = Context & {
  kind: 'death' | Support
  /** The death that is open first. */
  at?: { time: number }
  /** Shows how a member was healed before a death. */
  healing?: (e: LogEvent) => void
  /** The button that exports a death as a picture. */
  picture?: (e: LogEvent) => ReactNode
}
const displays = {
  damage: { label: '伤害输出', unit: '每秒伤害', ink: '#f5c477', Icon: Swords },
  heal: { label: '有效治疗', unit: '每秒治疗', ink: '#64d8a6', Icon: HeartPulse },
  taken: { label: '承受伤害', unit: '每秒承伤', ink: '#fa9982', Icon: Shield },
  received: { label: '获得治疗', unit: '每秒受疗', ink: '#75c9c5', Icon: Cross },
  absorb: { label: '护盾吸收', unit: '每秒吸收', ink: '#aabaff', Icon: ShieldCheck },
}
const rate = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const pct = (n: number, d: number) => (d > 0 ? ((100 * n) / d).toFixed(1) + '%' : '—')
const per = (v: number, seconds: number) => (seconds > 0 ? rate.format(v / seconds) : '—')
const seconds = (n: number) => Number(n.toFixed(3)) + ' 秒'
const activeStyle = (v: string) =>
  ({
    '--pr-accent': metricInk(v),
  }) as CSSProperties
const unitLists = new WeakMap<Roster, Map<string, string>>()
function unitLabel(r: Roster, id: string) {
  if (!id) return noSource()
  let labels = unitLists.get(r)
  if (!labels) {
    const matching = new Map<string, string[]>()
    for (const a of r.actors.values())
      if (a.kind !== 'player') {
        const key = a.kind + '/' + r.name(a.id)
        const group = matching.get(key)
        if (group) group.push(a.id)
        else matching.set(key, [a.id])
      }
    labels = new Map()
    for (const list of matching.values())
      if (list.length > 1) list.forEach((uid, i) => labels!.set(uid, r.name(uid) + ' · ' + (i + 1)))
    unitLists.set(r, labels)
  }
  return labels.get(id) || r.name(id)
}
function Unit({
  f,
  r,
  id,
  linked,
  listed,
}: {
  f: Fight
  r: Roster
  id: string
  linked?: (id: string) => void
  /** In a list of members, where the recorder is marked. */
  listed?: boolean
}) {
  const a = r.actors.get(id)
  const url = a?.kind === 'player' ? classIcon(a.spec || 0) : ''
  const credit = contributor(r, id)
  const label = unitLabel(r, id)
  const title =
    (a?.kind === 'player' && classes[a.spec || 0]?.[0] ? classes[a.spec || 0][0] + ' · ' : '') +
    label
  const name = <span className={a?.kind === 'player' ? 'pr-character' : undefined}>{label}</span>
  const content = (
    <span className="pr-unit" style={{ color: a ? nameColor(a) : undefined }} title={title}>
      {!!url && <img src={url} alt="" />}
      {a?.kind === 'boss' && <EnemyPortrait fight={f} actor={a} />}
      {a?.kind === 'enemy' && <EnemyPortrait actor={a} />}
      {listed ? <Named r={r} id={id}>{name}</Named> : name}
    </span>
  )
  return linked && credit ? (
    <button
      className="pr-profile"
      title={'查看 ' + r.name(credit) + ' 个人分析'}
      onClick={() => linked(credit)}
    >
      {content}
      <ChevronRight />
    </button>
  ) : (
    content
  )
}
function Spell({ name, id, showId = false }: { name: string; id?: number; showId?: boolean }) {
  return (
    <span className="pr-spell" title={abilityHint({ id, name })}>
      <AbilityIcon id={id} name={name} />
      <span>{abilityName(name, id) || '—'}</span>
      {showId && !!id && <small>#{id}</small>}
    </span>
  )
}

function EventAmount({ e, outgoing = false }: { e: LogEvent; outgoing?: boolean }) {
  const text =
    e.extra === '即死'
      ? '即死'
      : e.amount == null
        ? kinds[e.kind]
        : (outgoing ? '' : e.kind === 'damage' ? '−' : e.kind === 'heal' ? '+' : '') + fmt(e.amount)
  return (
    <b className={'pr-number pr-' + (outgoing ? 'outgoing' : e.kind)}>
      {e.crit ? '✦ ' : ''}
      {text}
    </b>
  )
}
function Timeline({
  f,
  events,
  duration,
  range,
  setRange,
  seek,
  measure,
}: {
  f: Fight
  events: LogEvent[]
  duration: number
  range: Range
  setRange: (r: Range) => void
  seek: (t: number) => void
  measure: Measure
}) {
  const { step, bars, peak } = useMemo(() => series(events, duration), [events, duration])
  const [hover, over] = useState<number>()
  const [drag, start] = useState<number>()
  const position = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return Math.max(
      0,
      Math.min(bars.length - 1, Math.floor(((e.clientX - box.left) / box.width) * bars.length)),
    )
  }
  const focus = hover != null ? bars[hover] : undefined
  const first = drag != null && hover != null ? bars[Math.min(drag, hover)]?.start : range[0]
  const last = drag != null && hover != null ? bars[Math.max(drag, hover)]?.end : range[1]
  return (
    <div className="pr-chart">
      <div className="pr-caption">
        <b>
          {focus
            ? clock(focus.start) +
              ' – ' +
              clock(focus.end) +
              '　' +
              fmt(focus.total) +
              ' · ' +
              focus.count +
              ' 条'
            : language()
              ? t(displays[measure].label) + ' / ' + step + ' s'
              : '每 ' + step + ' 秒' + displays[measure].label}
        </b>
        <small>拖选区间，单击回放</small>
        <span className="pr-window" title={clock(range[0], true) + ' – ' + clock(range[1], true)}>
          {clock(range[0])} – {clock(range[1], range[1] !== duration)}
        </span>
        <button
          disabled={range[0] === 0 && range[1] === duration}
          onClick={() => setRange([0, duration])}
        >
          整场
        </button>
      </div>
      <PhasePicks f={f} from={range[0]} to={range[1]} pick={(from, to) => setRange([from, to])} />
      <div
        className="pr-plot"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          const i = position(e)
          e.currentTarget.setPointerCapture(e.pointerId)
          over(i)
          start(i)
        }}
        onPointerMove={(e) => over(position(e))}
        onPointerUp={(e) => {
          if (drag == null) return
          const i = position(e)
          start(undefined)
          if (i === drag) {
            const { start, end } = bars[i]
            seek(events.find((ev) => ev.t >= start && (ev.t < end || end === duration))?.t ?? start)
          } else {
            const hi = Math.max(drag, i)
            const to =
              hi === bars.length - 1 ? duration : Math.round((bars[hi].end - 0.001) * 1000) / 1000
            setRange([bars[Math.min(i, drag)].start, to])
          }
        }}
        onPointerLeave={() => {
          if (drag == null) over(undefined)
        }}
        onPointerCancel={() => {
          start(undefined)
          over(undefined)
        }}
      >
        {bars.map((b, i) => (
          <i
            key={i}
            className={
              (b.start > last || b.end <= first ? 'pr-dim ' : '') + (hover === i ? 'pr-hover' : '')
            }
          >
            <i style={{ height: (b.total / peak) * 100 + '%' }} />
          </i>
        ))}
      </div>
      <TimeScale duration={duration} />
    </div>
  )
}

export function PlayerReport(props: PlayerProps) {
  return <MemberPanel {...props} key={props.f.id + props.metric} />
}

function MemberPanel({
  f,
  r,
  actor,
  metric,
  select,
  seek,
  find,
  back,
  auras,
  supplies,
  mana,
  casts,
  loadout,
}: PlayerProps) {
  const [m, change] = useState<Measure>(metric),
    [range, setRange] = useState<Range>([0, f.duration])
  const [group, groupBy] = useState<Group>('skill')
  const [selection, choose] = useState<string>(),
    [filter, search] = useState('')
  useForgetName(r, filter, () => search(''))
  const info = displays[m],
    id = actor.id,
    icon = classIcon(actor.spec || 0)
  const stats = useMemo(() => playerStats(f, r, id, m, range, group), [f, r, id, m, range, group])
  const entries = useMemo(() => measureEvents(f, r, m, id), [f, r, m, id])
  const rows = useMemo(
    () =>
      stats.rows.filter((a) =>
        (
          (a.unit != null
            ? unitLabel(r, a.unit)
            : [a.spell, abilityName(a.spell || '', a.spellId), spellAlias(a.spell || '', a.spellId)].join(' ')) +
          ' ' +
          (a.spellId || '')
        )
          .toLowerCase()
          .includes(filter.trim().toLowerCase()),
      ),
    [stats, r, filter],
  )
  const current = rows.find((a) => a.key === selection) || rows[0]
  const lead = incoming(m) ? '来源' : '目标'
  const amounts = m === 'heal' || m === 'received' ? '过量治疗' : '过杀'
  const showCrit = m !== 'absorb'
  const clear = () => {
    choose(undefined)
    search('')
  }
  const swap = (next: string) => {
    clear()
    select(next)
  }
  const index = r.team.findIndex((p) => p.id === actor.id)
  const role = classes[actor.spec || 0]?.[0] || '团队成员'
  const total = stats.total
  const totalPeak = stats.peak
  const most = stats.rows.reduce((n, row) => Math.max(n, row.total), 1)
  const link = (next?: StatRow, filter?: StatRow) => {
    const q: Query = {
      from: range[0],
      to: range[1],
      kind: m === 'received' || m === 'heal' ? 'heal' : m === 'damage' ? 'out' : m,
    }
    if (m === 'received') q.dst = id
    else q.credit = id
    for (const part of [next, filter]) {
      if (part?.spell) q.spell = String(part.spellId || part.spell)
      if (part?.unit) q[incoming(m) ? 'src' : 'dst'] = part.unit
      else if (part?.unit === '') q.src = '@none'
    }
    find(q)
  }
  return (
    <section className="pr-report" style={activeStyle(info.ink)}>
      <div className="pr-frame">
        <div className="pr-top">
          <button className="pr-action fl-link" onClick={back}>
            <ArrowLeft />
            返回团队
          </button>
          <div className="pr-selector">
            <button
              aria-label="上一位成员"
              onClick={() => swap(r.team[(index + r.team.length - 1) % r.team.length].id)}
            >
              <ChevronLeft />
            </button>
            <label
              style={{
                color: nameColor(actor),
              }}
            >
              {icon ? <img alt="" src={icon} /> : <UserRound />}
              <b data-raw>{r.name(id)}</b>
              <Recorder r={r} id={id} />
              <small>{role}</small>
              <ChevronDown />
              <select aria-label="切换成员" value={id} onChange={(e) => swap(e.target.value)}>
                {r.team.map((p) => (
                  <option key={p.id} value={p.id}>
                    {r.name(p.id)} · {classes[p.spec || 0]?.[0] || '成员'}{recorderNote(r, p.id)}
                  </option>
                ))}
              </select>
            </label>
            <button
              aria-label="下一位成员"
              onClick={() => swap(r.team[(index + 1) % r.team.length].id)}
            >
              <ChevronRight />
            </button>
          </div>
          <nav className="pr-jumps" aria-label={language() ? 'More on this member' : '该成员的其他页面'}>
            {mana && usesMana(f, actor) && (
              <button
                className="pr-mana"
                onClick={mana}
                title={language() ? 'Mana sources and curve' : '查看该成员的回蓝来源与蓝量曲线'}
              >
                <Droplets />
                {language() ? 'Mana' : '回蓝'}
                <ArrowUpRight />
              </button>
            )}
            {casts && (
              <button
                className="pr-casts"
                onClick={casts}
                title={language() ? 'Chronological cast timeline' : '查看该成员的施法时间线'}
              >
                <Activity />
                {language() ? 'Casts' : '施法时间线'}
                <ArrowUpRight />
              </button>
            )}
            <button
              className="pr-supplies"
              onClick={supplies}
              title={language() ? 'Opening buffs and item use' : '开战增益和用药时间'}
            >
              <FlaskConical />
              {language() ? 'Supplies' : '消耗品'}
              <ArrowUpRight />
            </button>
            <button
              className="pr-loadout"
              onClick={loadout}
              title={language() ? 'Gear and talents at the pull' : '开战时的装备与天赋'}
            >
              <Shirt />
              {language() ? 'Gear' : '装备天赋'}
              <ArrowUpRight />
            </button>
            <button
              className="pr-auras"
              onClick={auras}
              title={language() ? 'Effects on this member' : '查看该成员身上的增益与减益'}
            >
              <Sparkles />
              {language() ? 'Auras' : '增减益'}
              <ArrowUpRight />
            </button>
          </nav>
        </div>
        <div className="pr-measures">
          <div className="pr-tabs fl-switch">
            {(Object.keys(displays) as Measure[]).map((k) => {
              const { Icon, label } = displays[k]
              return (
                <button
                  key={k}
                  aria-pressed={m === k}
                  onClick={() => {
                    change(k)
                    clear()
                  }}
                >
                  <Icon />
                  {label}
                </button>
              )
            })}
          </div>
        </div>
        <div className="pr-summary">
          <div className="pr-kpis">
            <div>
              <small>{info.unit}</small>
              <strong>{per(total, stats.seconds)}</strong>
            </div>
            <div>
              <small>{info.label}</small>
              <strong>{fmt(total)}</strong>
              {stats.shield > 0 && <small>{shieldNote(stats.shield)}</small>}
            </div>
            <div>
              <small>团队占比</small>
              <strong>{pct(total, stats.team)}</strong>
            </div>
            <div>
              <small>{showCrit ? amounts : '吸收次数'}</small>
              <b>{fmt(showCrit ? stats.excess : stats.count)}</b>
            </div>
            <div>
              <small>{showCrit ? '周期占比' : '单次平均'}</small>
              <b>{showCrit ? pct(stats.periodic, total) : per(total, stats.count)}</b>
            </div>
            <div>
              <small>单次峰值</small>
              {totalPeak ? (
                <button
                  className="pr-peak"
                  onClick={() => seek(totalPeak.t)}
                  title={
                    '回放 ' +
                    clock(totalPeak.t, true) +
                    ' · ' +
                    abilityName(totalPeak.spell, totalPeak.spellId)
                  }
                >
                  {fmt(totalPeak.amount || 0)} <Play />
                </button>
              ) : (
                <b>—</b>
              )}
            </div>
          </div>
          <Timeline
            key={id + m}
            f={f}
            events={entries}
            measure={m}
            duration={f.duration}
            seek={seek}
            range={range}
            setRange={setRange}
          />
        </div>
        {m === 'taken' && <Hardest f={f} r={r} id={id} range={range} seek={seek} />}
        <LoadoutStrip key={id} actor={actor} open={loadout} />
      </div>
      <div className="pr-grid">
        <div className="pr-frame">
          <div className="pr-head">
            <h2>
              <info.Icon />
              {info.label}
            </h2>
            <div className="pr-tabs fl-switch">
              <button
                aria-pressed={group === 'skill'}
                onClick={() => {
                  groupBy('skill')
                  clear()
                }}
              >
                按技能
              </button>
              <button
                aria-pressed={group === 'unit'}
                onClick={() => {
                  groupBy('unit')
                  clear()
                }}
              >
                {language() ? 'By ' + t(lead).toLowerCase() : '按' + lead}
              </button>
            </div>
            <label className="pr-search">
              <Search />
              <input
                type="search"
                placeholder={group === 'skill' ? '技能名称或编号' : lead + '名称'}
                aria-label="筛选明细"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <button className="pr-action fl-link" onClick={() => link()}>
              事件
              <ChevronRight />
            </button>
          </div>
          <div className="pr-table" key={m + group + id + filter}>
            <div className="pr-gridrow pr-label">
              <span>
                {group === 'skill' ? '技能' : lead} · {rows.length}
              </span>
              <span>有效值</span>
              <span>{info.unit}</span>
              <span>
                {m === 'absorb' ? '次数' : m === 'heal' || m === 'received' ? '治疗次数' : '命中'}
              </span>
              <span>{showCrit ? '暴击率' : '平均'}</span>
              <span>占比</span>
              <span />
            </div>
            {rows.map((row) => (
              <button
                className="pr-gridrow fl-row"
                key={row.key}
                aria-pressed={current === row}
                onClick={() => choose(row.key)}
              >
                <span className="pr-name">
                  {row.unit !== undefined ? (
                    <Unit f={f} r={r} id={row.unit} />
                  ) : (
                    <Spell
                      name={row.spell}
                      id={row.spellId}
                      showId={stats.rows.some(
                        (other) => other !== row && other.spell === row.spell,
                      )}
                    />
                  )}
                  <i style={{ width: (100 * row.total) / most + '%' }} />
                </span>
                <strong>{fmt(row.total)}</strong>
                <b>{per(row.total, stats.seconds)}</b>
                <span>{row.count}</span>
                <span>{showCrit ? pct(row.crit, row.count) : per(row.total, row.count)}</span>
                <span>{pct(row.total, total)}</span>
                <ChevronRight />
              </button>
            ))}
            {!rows.length && (
              <div className="pr-empty">
                {filter ? '未找到匹配记录' : '所选时段没有此类记录'}
              </div>
            )}
          </div>
          <div className="pr-note">
            <Clock3 />
            统计时长 {seconds(stats.seconds)}
            {stats.pet > 0 ? ' · 包含召唤物 ' + fmt(stats.pet) : ''}
          </div>
        </div>
        {current && (
          <EntryCard
            key={[id, m, group, current.key, ...range].join('/')}
            {...{ f, r, seek, link, current, group, m, lead }}
          />
        )}
      </div>
    </section>
  )
}
type EntryProps = Pick<Context, 'f' | 'r' | 'seek'> & {
  current: StatRow
  m: Measure
  group: Group
  lead: string
  link: (row: StatRow, filter?: StatRow) => void
}
function EntryCard({ f, r, seek, current, m, group, lead, link }: EntryProps) {
  const pairs = useMemo(
    () => groupEntries(current.entries, group === 'skill' ? 'unit' : 'skill', m),
    [current, m, group],
  )
  const [filter, setFilter] = useState<string>()
  const [page, turn] = useState(0)
  const limit = 60
  function pick(key?: string) {
    setFilter(key)
    turn(0)
  }
  const selected = pairs.find((row) => row.key === filter)
  const lines = selected?.entries || current.entries,
    peak = (selected || current).peak
  const skill = group === 'skill'
  const what =
    current.unit !== undefined
      ? unitLabel(r, current.unit)
      : abilityName(current.spell, current.spellId)
  const impact = selected || current
  const extra = m === 'heal' || m === 'received' ? '过量' : '过杀'
  const notes = [
    !selected && current.casts
      ? language()
        ? 'Casts ' + current.casts
        : '同一技能施放 ' + current.casts + ' 次'
      : '',
    impact.count ? '均值 ' + per(impact.total, impact.count) : '',
    impact.excess ? extra + ' ' + fmt(impact.excess) : '',
    shieldNote(impact.shield),
  ].filter(Boolean)
  return (
    <aside className="pr-frame">
      <div className="pr-head">
        <h2 title={what}>
          {current.unit !== undefined ? (
            <Unit f={f} r={r} id={current.unit} />
          ) : (
            <Spell name={current.spell} id={current.spellId} />
          )}
        </h2>
        {!!current.spellId && <small>#{current.spellId}</small>}
        <button className="pr-action fl-link pr-push" onClick={() => link(current, selected)}>
          相关事件
          <ChevronRight />
        </button>
      </div>
      <div className="pr-subhead">
        {skill ? lead : '技能'}
        {language() ? ' breakdown · ' : '分布 · '}
        {pairs.length}
        {language() ? '' : ' 项'}
        <button className="pr-push" disabled={!selected} onClick={() => pick(undefined)}>
          全部
        </button>
      </div>
      <div className="pr-splits">
        {pairs.map((row) => (
          <button
            key={row.key}
            className="fl-row"
            aria-pressed={row === selected}
            onClick={() => pick(row === selected ? undefined : row.key)}
          >
            {row.unit !== undefined ? (
              <Unit f={f} r={r} id={row.unit} />
            ) : (
              <Spell
                name={row.spell}
                id={row.spellId}
                showId={pairs.some((other) => other !== row && other.spell === row.spell)}
              />
            )}
            <b>{fmt(row.total)}</b>
            <small>{pct(row.total, current.total)}</small>
          </button>
        ))}
      </div>
      <div className="pr-detail">
        <span>{lines.length} 条记录</span>
        {!!peak && (
          <button className="pr-peak" title="回放单次峰值" onClick={() => seek(peak.t)}>
            <Play />
            峰值 {fmt(peak.amount || 0)}
          </button>
        )}
        <small>{notes.join(' · ')}</small>
      </div>
      {lines.length > limit && (
        <div className="pr-pager">
          <button aria-label="上一页记录" {...stepTo(page > 0 && (() => turn(page - 1)))}>
            <ChevronLeft />
          </button>
          {page + 1} / {Math.ceil(lines.length / limit)}
          <button
            aria-label="下一页记录"
            {...stepTo((page + 1) * limit < lines.length && (() => turn(page + 1)))}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      <div className="pr-sequence" key={(filter ?? 'all') + page}>
        {lines.slice(page * limit, (page + 1) * limit).map((e, i) => (
          <button
            key={i}
            onClick={() => seek(e.t)}
            title={[
              describe(e, r),
              e.excess && extra + ' ' + fmt(e.excess),
              e.shield && shieldNote(e.shield),
            ]
              .filter(Boolean)
              .join('　')}
          >
            <time>{clock(e.t, true)}</time>
            {skill ? (
              <Unit f={f} r={r} id={incoming(m) ? e.src : e.dst} />
            ) : (
              <Spell name={e.spell} id={e.spellId} />
            )}
            <EventAmount e={e} outgoing={m === 'damage'} />
            <Play />
          </button>
        ))}
      </div>
      <div className="pr-note">✦ 暴击</div>
    </aside>
  )
}
const modes = {
  death: { title: '阵亡', effect: '最后一击', role: '阵亡成员', Icon: Skull, ink: '#ef997c' },
  interrupt: { title: '打断', effect: '被打断技能', role: '执行成员', Icon: Ban, ink: '#efc377' },
  dispel: { title: '驱散', effect: '移除效果', role: '执行成员', Icon: Sparkles, ink: '#8fd8db' },
}
type Packet = ReturnType<typeof deathPacket>
export function RaidRecords(props: RecordProps) {
  return <RecordPanel key={props.f.id + props.kind} {...props} />
}
function RecordPanel({ f, r, kind, seek, find, select, at, healing, picture }: RecordProps) {
  const label = modes[kind],
    death = kind === 'death'
  const [enemy, toggle] = useState(false)
  const [filter, query] = useState(''),
    [id, narrow] = useState(''),
    [selected, pick] = useState(() => at && r.deaths.find((e) => e.t === at.time))
  useForgetName(r, filter, () => query(''))
  const packets = useMemo(() => {
    const map = new Map<LogEvent, Packet>()
    if (kind === 'death') for (const e of r.deaths) map.set(e, deathPacket(f, e))
    return map
  }, [kind, f, r])
  const [ours, theirs] = useMemo(
    () =>
      kind === 'death'
        ? [r.deaths, []]
        : [
            supportEvents(r, kind),
            r.tools.filter(
              (e) => e.kind === kind && !contributor(r, e.src) && !!contributor(r, e.dst),
            ),
          ],
    [kind, r],
  )
  const records = enemy ? theirs : ours
  const who = (e: LogEvent) => (death ? e.dst : contributor(r, enemy ? e.dst : e.src))
  const members = new Map<string, number>()
  for (const e of records) {
    const person = who(e)
    members.set(person, (members.get(person) || 0) + 1)
  }
  const all = records.filter((e) => {
    if (id && who(e) !== id) return false
    const hit = packets.get(e)?.last
    const body = [
      r.name(who(e)),
      describe(e, r),
      e.spellId,
      hit?.spell,
      spellAlias(e.spell, e.spellId),
      spellAlias(e.extra || '', e.extraId),
      spellAlias(hit?.spell || '', hit?.spellId),
      hit?.spellId,
      hit ? describe(hit, r) : '',
    ]
      .join(' ')
      .toLowerCase()
    return filter
      .toLowerCase()
      .split(/\s+/)
      .every((s) => body.includes(s))
  })
  const current = selected && all.includes(selected) ? selected : all[0]
  const swap = (other: boolean) => {
    toggle(other)
    pick(undefined)
    narrow('')
    query('')
  }
  const view = { f, r, kind, seek, find, select, healing, picture }
  const membersLabel = enemy ? '受影响成员' : label.role
  return (
    <section className="pr-report" style={activeStyle(label.ink)}>
      <div className="pr-frame">
        <div className="pr-head pr-toolbar">
          <h2>
            <label.Icon />
            {label.title + '记录'}
          </h2>
          {!death && !!theirs.length && (
            <div className="pr-tabs fl-switch">
              <button aria-pressed={!enemy} onClick={() => swap(false)}>
                {'我方' + label.title} {ours.length}
              </button>
              <button aria-pressed={enemy} onClick={() => swap(true)}>
                {'敌方' + label.title} {theirs.length}
              </button>
            </div>
          )}
          <span className="pr-count">
            <strong>{all.length}</strong> / {records.length}
            {language() ? '' : ' 次'}
          </span>
          <select
            className="pr-filter"
            aria-label={membersLabel}
            value={id}
            onChange={(e) => narrow(e.target.value)}
          >
            <option value="">
              {'全部' + membersLabel + ' · ' + members.size + ' 人'}
            </option>
            {[...members].map(([actor, n]) => (
              <option key={actor} value={actor}>
                {r.name(actor)}{recorderNote(r, actor)} · {n} 次
              </option>
            ))}
          </select>
          <label className="pr-search">
            <Search />
            <input
              type="search"
              value={filter}
              onChange={(e) => query(e.target.value)}
              placeholder="成员、技能或效果"
              aria-label="筛选记录"
            />
          </label>
          <button className="pr-reset" disabled={!id && !filter} onClick={() => swap(enemy)}>
            重置
          </button>
        </div>
      </div>
      {kind === 'dispel' && !enemy && (
        <DispelSummary f={f} r={r} seek={seek} unit={(id) => <Unit f={f} r={r} id={id} />} />
      )}
      {!all.length ? (
        <div className="pr-frame pr-empty">
          <label.Icon />
          {records.length
            ? '没有符合当前筛选条件的记录'
            : language()
              ? 'No ' +
                (death ? 'player deaths' : (enemy ? 'enemy ' : 'friendly ') + t(label.title).toLowerCase()) +
                ' recorded in this pull'
              : '本场没有记录到' +
                (death ? '团队阵亡' : (enemy ? '敌方' : '我方') + '成功' + label.title)}
        </div>
      ) : (
        <div className={'pr-grid pr-records ' + (death ? 'pr-falls' : '')}>
          <div className="pr-frame">
            <div className="pr-log" key={id + filter + String(enemy)}>
              <div className="pr-logrow pr-label">
                <span>时间</span>
                <span>{membersLabel}</span>
                <span>{label.effect}</span>
                {!death && <span>{enemy ? '执行者' : '目标'}</span>}
                <span />
              </div>
              {all.map((e, i) => {
                const last = packets.get(e)?.last
                const shown = death ? last?.spell : e.extra
                return (
                  <button
                    key={i}
                    className="pr-logrow fl-row"
                    aria-pressed={e === current}
                    onClick={() => pick(e)}
                    onDoubleClick={() => (death ? watchDeath(seek, r, e) : seek(e.t))}
                  >
                    <time>{clock(e.t, true)}</time>
                    <Unit f={f} r={r} id={who(e)} listed />
                    {shown ? (
                      <Spell name={shown} id={death ? last?.spellId : e.extraId} />
                    ) : (
                      <small>未记录</small>
                    )}
                    {!death && <Unit f={f} r={r} id={enemy ? e.src : e.dst} />}
                    <ChevronRight />
                  </button>
                )
              })}
            </div>
          </div>
          {current &&
            (death ? (
              <DeathReview
                {...view}
                packet={packets.get(current)!}
                key={f.events.indexOf(current)}
              />
            ) : (
              <SupportReview {...view} event={current} key={f.events.indexOf(current)} />
            ))}
        </div>
      )}
    </section>
  )
}

function DeathReview({
  f,
  r,
  select,
  seek,
  find,
  healing,
  picture,
  packet,
}: RecordProps & { packet: Packet }) {
  const { death: e, last, entries, from } = packet
  const given = isSacrifice(packet)
  const [all, toggle] = useState(false)
  const lines = entries.filter(
    (line) =>
      all ||
      line.kind === 'damage' ||
      line.kind === 'heal' ||
      line.kind === 'absorb' ||
      line.kind === 'resurrect',
  )
  const delta = last ? e.t - last.t : 0
  const points = (r.actors.get(e.dst)?.samples || []).filter(
    (s) => s.max > 0 && s.t >= from && s.t <= e.t,
  )
  const byTime = new Map(points.map((s) => [s.t, s]))
  return (
    <aside className="pr-frame">
      <div className="pr-head">
        <Skull />
        <Unit f={f} r={r} id={e.dst} linked={select} />
        {given && <em className="fl-tag">{sacrificeName[+language()]}</em>}
        <time>{clock(e.t, true)}</time>
        {healing && (
          <button className="pr-action fl-link pr-push" onClick={() => healing(e)}>
            {language() ? 'Healing before it' : '查看当时治疗'}
            <ChevronRight />
          </button>
        )}
        <button className={'pr-action fl-link' + (healing ? '' : ' pr-push')} onClick={() => watchDeath(seek, r, e)}>
          <Play />
          回放阵亡
        </button>
        {picture?.(e)}
      </div>
      <div className="pr-end">
        {last ? (
          <>
            <span>最后一击</span>
            <Spell name={last.spell} id={last.spellId} />
            <EventAmount e={last} />
            {last.excess ? <small>过杀 {fmt(last.excess)}</small> : null}
            <small>{language() ? seconds(delta) + ' before death' : '阵亡前 ' + seconds(delta)}</small>
          </>
        ) : (
          <span>本时段没有记录到伤害事件。</span>
        )}
        {e.extra && <small>{e.extra}</small>}
        {e.extra && e.loggedAt != null && e.loggedAt !== e.t && (
          <small>日志死亡时间 {clock(e.loggedAt, true)}</small>
        )}
      </div>
      <div className="pr-totals">
        <span>
          承伤 <b className="pr-damage">{fmt(packet.damage)}</b>
        </span>
        <span>
          有效治疗 <b className="pr-heal">{fmt(packet.heal)}</b>
        </span>
        {!!packet.overheal && (
          <span>
            过量 <b>{fmt(packet.overheal)}</b>
          </span>
        )}
        <span>
          吸收 <b className="pr-absorb">{fmt(packet.absorb)}</b>
        </span>
      </div>
      {!given && <RescueNote f={f} death={e} seek={seek} />}
      {!!points.length && (
        <div className="pr-pulse">
          <div>
            <small>生命值采样</small>
            <small>
              {fmt(points[0].hp)} → {fmt(points.at(-1)!.hp)}
            </small>
          </div>
          <div className="pr-points">
            {points.map((sample, i) => {
              const x = (100 * (sample.t - from)) / Math.max(0.001, e.t - from)
              const y = 100 * Math.min(1, sample.hp / sample.max)
              const end = points[i + 1]
              const width =
                end && end.t - sample.t < 3
                  ? (100 * (end.t - sample.t)) / Math.max(0.001, e.t - from)
                  : 0
              const text = clock(sample.t, true) + ' · ' + fmt(sample.hp) + ' / ' + fmt(sample.max)
              return (
                <span
                  key={sample.t}
                  style={{
                    left: x + '%',
                    bottom: y + '%',
                    color: y > 50 ? 'var(--green)' : y > 25 ? 'var(--gold)' : 'var(--red)',
                    width: width + '%',
                  }}
                >
                  {width > 0 && (
                    <i
                      style={{
                        height: Math.abs(y - 100 * Math.min(1, end.hp / end.max)) * 0.54 + 'px',
                        bottom: y > (100 * end.hp) / end.max ? 'auto' : 0,
                      }}
                    />
                  )}
                  <button title={text} aria-label={'回放 ' + text} onClick={() => seek(sample.t)} />
                </span>
              )
            })}
          </div>
          <div>
            <small>−{seconds(e.t - from)}</small>
            <small>阵亡</small>
          </div>
        </div>
      )}
      <div className="pr-subhead">
        <button className="pr-action fl-link" onClick={() => seek(from)}>
          <Play />
          回看前 {seconds(e.t - from)}
        </button>
        <label className="pr-check">
          <input type="checkbox" checked={all} onChange={() => toggle(!all)} />
          增减益与驱散
        </label>
        <button className="pr-action fl-link" onClick={() => find({ dst: e.dst, from, to: e.t })}>
          全部事件
          <ChevronRight />
        </button>
      </div>
      <div className="pr-sequence pr-deathseq">
        {!!lines.length && (
          <div className="pr-dlabel">
            <span>相对时间</span>
            <span>来源</span>
            <span>技能</span>
            <span>变化</span>
            <span title="仅显示相同时间戳的生命值采样">生命值</span>
            <span />
          </div>
        )}
        {lines.map((line, i) => (
          <button
            key={i}
            title={
              clock(line.t, true) +
              ' · ' +
              describe(line, r) +
              (line.excess
                ? ' · ' + (line.kind === 'heal' ? '过量' : '过杀') + ' ' + fmt(line.excess)
                : '')
            }
            onClick={() => seek(line.t)}
          >
            <time>−{(e.t - line.t).toFixed(3)}s</time>
            <Unit f={f} r={r} id={line.src} />
            <Spell name={line.spell} id={line.spellId} />
            <EventAmount e={line} />
            <span className="pr-hitpoints">
              {byTime.has(line.t) ? fmt(byTime.get(line.t)!.hp) : '—'}
            </span>
            <Play />
          </button>
        ))}
        {!lines.length && <div className="pr-empty">暂无相关事件</div>}
      </div>
    </aside>
  )
}

function SupportReview({ f, r, select, seek, find, event: e }: RecordProps & { event: LogEvent }) {
  const start = precursor(f, e)
  const caster = contributor(r, e.src)
  const current = e.kind === 'interrupt'
  const title = current ? '打断' : '驱散'
  return (
    <aside className="pr-frame">
      <div className="pr-head">
        <Clock3 />
        <time>{clock(e.t, true)}</time>
        <b>{'成功' + title}</b>
        <button className="pr-action fl-link pr-push" onClick={() => seek(e.t)}>
          <Play />
          回放此刻
        </button>
      </div>
      <div className="pr-duo">
        <div>
          <small>执行者</small>
          <Unit f={f} r={r} id={e.src} linked={select} />
          {caster && caster !== e.src && <Unit f={f} r={r} id={caster} linked={select} />}
          <Spell name={e.spell} id={e.spellId} />
          <small>{e.spellId ? '#' + e.spellId : ' '}</small>
        </div>
        <ArrowRight />
        <div>
          <small>目标</small>
          <Unit f={f} r={r} id={e.dst} linked={select} />
          <Spell name={e.extra || '未记录效果'} id={e.extraId} />
          <small>{e.extraId ? '#' + e.extraId : ' '}</small>
        </div>
      </div>
      <div className="pr-evidence">
        {start ? (
          <>
            <button onClick={() => seek(start.t)}>
              <time>{clock(start.t, true)}</time>
              <span>
                {current ? '读条开始' : start.extra === '刷新' ? '光环刷新' : '获得光环'} ·{' '}
                {start.spell}
              </span>
              <Play />
            </button>
            <small>与上一条间隔 {seconds(e.t - start.t)}</small>
          </>
        ) : (
          <small>{current ? '未找到可关联的读条' : '未找到可关联的光环施加'}</small>
        )}
        <button onClick={() => seek(e.t)}>
          <time>{clock(e.t, true)}</time>
          <span>
            {title} · {e.extra || e.spell}
          </span>
          <Play />
        </button>
      </div>
      <div className="pr-subhead">
        <button className="pr-action fl-link" onClick={() => seek(Math.max(0, e.t - 5))}>
          <Play />
          回看前 5 秒
        </button>
        <button
          className="pr-action fl-link pr-push"
          onClick={() => find({ dst: e.dst, kind: e.kind, spell: String(e.spellId || e.spell) })}
        >
          同技能与目标
          <ChevronRight />
        </button>
      </div>
    </aside>
  )
}
