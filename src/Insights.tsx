import { useNavStrip } from './NavStrip.tsx'
import { PhasePicks } from './PhasePicks.tsx'
import { abilityName } from './abilityNames.ts'
import { AbilityIcon } from './Ability.tsx'
import { classIcon } from './art.ts'
import { Recorder, recorderNote } from './Person.tsx'
import { useForgetName } from './KeepNames.tsx'
import { language } from './locale.ts'
import { useMemo, useState, useRef, type CSSProperties, type PointerEvent } from 'react'
import {
  Swords,
  Shield,
  HeartPulse,
  Zap,
  Sparkles,
  Crosshair,
  Ban,
  Activity,
  Search,
  Clock3,
  ArrowRight,
  ArrowUpRight,
  RotateCcw,
  Play,
  ScrollText,
  ChevronRight,
  ChevronLeft,
  X,
  Info,
  ArrowLeftRight,
  MapPin,
  MousePointer2,
  FilterX,
  type LucideIcon,
} from 'lucide-react'
import {
  atOrBefore,
  clock,
  barColor,
  nameColor,
  fmt,
  kinds,
  shieldNote,
  noSource,
  sourceless,
  type Roster,
} from './analysis.ts'
import { usesMana } from './mana.ts'
import { metricInk } from './palette.ts'
import type { Fight } from './model.ts'
import {
  analyze,
  auraOrigin,
  auraPeriods,
  buckets,
  defaults,
  displayNames,
  facets,
  parseTime,
  showTime,
  scopeLabel,
  resourcePlot,
  resourceTitle,
  type InsightMode,
  type InsightQuery,
  type Breakdown,
  type Group,
  type Line,
  type Totals,
} from './insights.ts'
import { stepTo } from './stepTo.ts'
import { TimeScale } from './TimeScale.tsx'

type Jump = {
  src?: string
  dst?: string
  kind?: string
  spell?: string
  from?: number
  to?: number
  who?: string
  mode?: string
}
export type InsightProps = {
  f: Fight
  r: Roster
  t: number
  seek: (t: number) => void
  inspect: (query: Jump) => void
  supplies: (who?: string) => void
  mana: (who: string) => void
}
type Change = (patch: Partial<InsightQuery>) => void
const modes: Record<InsightMode, [string, LucideIcon, string]> = {
  damage: ['伤害输出', Swords, '#efbc73'],
  heal: ['治疗与吸收', HeartPulse, '#65d6ad'],
  taken: ['承受伤害', Shield, '#85b7ff'],
  casts: ['技能施放', Zap, '#9bb7ff'],
  utility: ['打断与驱散', Ban, '#81d7d7'],
  aura: ['增益与减益', Sparkles, '#c4a3ff'],
  mechanic: ['机制命中', Crosshair, '#ff9a7a'],
  life: ['生命与资源', Activity, '#ff8b91'],
}
const groups: Record<Group, string> = { spell: '按技能', src: '按来源', dst: '按目标' }
const percent = (n: number, d: number) => (d > 0 ? ((100 * n) / d).toFixed(1) + '%' : '—')
const seconds = (n: number) => n.toFixed(2) + ' 秒'
const ink = (r: Roster, id: string) => {
  const a = r.actors.get(id)
  return a ? nameColor(a) : undefined
}
const avg = (n: number, d: number) => (d > 0 ? fmt(n / d) : '—')
const rate = (n: number, d: number) => (d > 0 ? ((n / d) * 60).toFixed(1) : '—')
function metric(q: InsightQuery) {
  if (q.facet === 'over') return q.mode === 'heal' ? '过量治疗' : '过杀'
  if (q.mode === 'damage') return '伤害'
  if (q.mode === 'taken' || q.mode === 'life') return '承伤'
  if (q.mode === 'heal') return q.facet === 'absorb' ? '吸收' : '有效治疗'
  if (q.mode === 'aura') return '覆盖时间'
  if (q.mode === 'casts')
    return q.facet === 'miss' ? '未命中' : q.facet === 'start' ? '读条次数' : '施放次数'
  if (q.mode === 'mechanic') return '记录数'
  return '次数'
}
type Pair = [string, string, string?]
function summary(q: InsightQuery, stats: Totals, lines: Line[], actors: number): Pair[] {
  const time = q.to - q.from
  const count = (k: string) => fmt(lines.filter((l) => l.e.kind === k).length)
  const value: [string, string] = [metric(q), fmt(stats.value)]
  const crit: Pair = ['暴击率', percent(stats.crit, lines.length)]
  const targets: Pair = ['涉及目标', fmt(stats.targets.size)]
  if (q.mode === 'life')
    return [
      ['阵亡人次', fmt(stats.deaths)],
      ['查看成员', fmt(actors)],
      ['受到治疗', fmt(stats.healing)],
      ['受到伤害', fmt(stats.damage)],
    ]
  if (q.mode === 'utility')
    return [
      ['打断', count('interrupt')],
      ['驱散', count('dispel')],
      ['复活', count('resurrect')],
      ['参与来源', fmt(stats.sources.size)],
    ]
  if (q.mode === 'aura')
    return [
      ['光环种类', fmt(new Set(lines.map((l) => l.e.spellId || l.e.spell)).size)],
      targets,
      ['持续段数', fmt(lines.length)],
      ['起止不完整', fmt(lines.filter((l) => l.span?.missingStart || l.span?.missingEnd).length)],
    ]
  if (q.mode === 'mechanic')
    return [
      ['涉及成员', fmt(stats.targets.size)],
      ['伤害次数', fmt(stats.hits)],
      ['减益记录', fmt(stats.debuffs)],
      ['实际承伤', fmt(stats.damage)],
    ]
  if (q.mode === 'casts')
    return [
      value,
      ['每分钟', rate(stats.value, time)],
      ['来源数', fmt(stats.sources.size)],
      targets,
    ]
  if (q.facet === 'over' || q.facet === 'absorb')
    return [value, ['事件数', fmt(lines.length)], ['单次最高', fmt(stats.largest)], targets]
  if (q.mode === 'heal')
    return [
      value,
      ['每秒治疗', avg(stats.value, time)],
      ['过量治疗', fmt(stats.excess)],
      ['过量率', percent(stats.excess, stats.healing + stats.excess)],
    ]
  if (q.mode === 'taken')
    return [
      value,
      ['每秒承伤', avg(stats.value, time)],
      ['格挡', fmt(stats.blocked)],
      ['抵抗', fmt(stats.resisted)],
    ]
  return [
    [...value, shieldNote(stats.shield)],
    ['每秒伤害', avg(stats.value, time)],
    ['周期伤害', fmt(stats.periodic)],
    crit,
  ]
}

function TimeFields({ q, f, t, change }: { q: InsightQuery; f: Fight; t: number; change: Change }) {
  const [start, a] = useState(showTime(q.from))
  const [end, b] = useState(showTime(q.to))
  const [error, fail] = useState(false)
  function apply() {
    const from = parseTime(start),
      to = parseTime(end)
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to > f.duration) {
      fail(true)
      return
    }
    fail(false)
    change({ from, to })
  }
  function quick(from: number, to: number) {
    a(showTime(from))
    b(showTime(to))
    fail(false)
    change({ from, to })
  }
  return (
    <div className="is-range">
      <div
        className={'is-time ' + (error ? 'is-invalid' : '')}
        title="输入秒数或 分:秒.毫秒，按回车确认"
      >
        <Clock3 />
        <input
          value={start}
          onFocus={(e) => e.target.select()}
          onChange={(e) => a(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') apply()
          }}
          aria-label="区间起点"
        />
        <span>–</span>
        <input
          value={end}
          onFocus={(e) => e.target.select()}
          onChange={(e) => b(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') apply()
          }}
          aria-label="区间终点"
        />
        <button onClick={apply} title="应用选定区间" aria-label="应用选定区间">
          <ArrowRight />
        </button>
      </div>
      <button
        className="is-textbutton"
        title={language()
          ? 'Five seconds either side of ' + clock(t, true)
          : '回放位置 ' + clock(t, true) + ' 前后各 5 秒'}
        onClick={() => quick(Math.max(0, t - 5), Math.min(f.duration, t + 5))}
      >
        当前 ±5 秒
      </button>
      <button className="is-textbutton" onClick={() => quick(0, f.duration)}>
        整场
      </button>
      {error && <span role="alert">起点应早于终点，最晚 {showTime(f.duration)}</span>}
    </div>
  )
}

function UnitSelect({
  r,
  side,
  q,
  change,
}: {
  r: Roster
  side: 'src' | 'dst'
  q: InsightQuery
  change: Change
}) {
  const name = useMemo(() => displayNames(r), [r])
  const actors = Array.from(r.actors.values())
  const isSource = side === 'src',
    life = q.mode === 'life'
  const label = life ? '成员' : isSource ? '来源' : '目标'
  const groups = [
    ['player', '队伍成员'],
    ['boss', '首领'],
    ['enemy', '其他敌方'],
    ['pet', '宠物和召唤物'],
    ['other', '其他单位'],
  ]
  return (
    <select
      aria-label={'分析' + label}
      title={label}
      value={q[side]}
      onChange={(e) => change({ [side]: e.target.value })}
    >
      <option value="">
        {language()
          ? life
            ? 'All members'
            : isSource
              ? 'All sources'
              : 'All targets'
          : '全部' + label}
      </option>
      {!life && (
        <optgroup label="按阵营筛选">
          <option value="@team">队伍成员</option>
          <option value="@boss">首领</option>
          <option value="@enemy">所有敌方</option>
          <option value="@none">{isSource ? noSource() : '未指定目标'}</option>
        </optgroup>
      )}
      {groups.map(([kind, title]) => {
        const list = actors.filter((a) => a.kind === kind)
        if (!list.length || (life && kind !== 'player')) return null
        return (
          <optgroup key={kind} label={title}>
            {list.map((a) => (
              <option value={a.id} key={a.id}>
                {name(a.id)}
                {a.owner ? ' · ' + name(a.owner) : recorderNote(r, a.id)}
              </option>
            ))}
          </optgroup>
        )
      })}
    </select>
  )
}

type ChartProps = {
  lines: Line[]
  q: InsightQuery
  f: Fight
  change: Change
  seek: InsightProps['seek']
  mana: InsightProps['mana']
  member?: Breakdown
}
function Trend({ lines, q, f, change, seek, member, mana }: ChartProps) {
  const dur = Math.max(0.001, f.duration)
  const { points, peak, step } = useMemo(() => buckets(lines, q, dur), [lines, q, dur])
  const actor = member && f.actors.find((a) => a.id === member.identity)
  const samples = useMemo(() => actor?.samples || [], [actor])
  const plot = useMemo(() => resourcePlot(samples, dur), [samples, dur])
  const [hover, look] = useState<number | null>(null)
  const [drag, pull] = useState<number | null>(null)
  const origin = useRef(0)
  const from = drag !== null && hover !== null ? Math.min(drag, hover) : q.from
  const to = drag !== null && hover !== null ? Math.max(drag, hover) : q.to
  const left = (100 * from) / dur,
    right = (100 * to) / dur
  const time = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return (
      Math.round(
        Math.max(0, Math.min(f.duration, ((e.clientX - rect.left) / rect.width) * dur)) * 1000,
      ) / 1000
    )
  }
  const selected =
    hover === null ? undefined : points[Math.min(points.length - 1, Math.floor(hover / step))]
  function nearest(time: number) {
    const i = atOrBefore(samples, time),
      prev = samples[i],
      next = samples[i + 1]
    return !prev || (next && time - prev.t > next.t - time) ? next : prev
  }
  const sample = hover !== null && member ? nearest(hover) : undefined
  const title = q.mode === 'aura' ? '区间中点活跃光环数' : metric(q)
  const max = Math.max(1, peak)
  return (
    <div className="is-trend">
      <div className="is-chart-title">
        {member ? (
          <>
            <strong>{member.title}</strong>
            <span style={{ color: 'var(--is-accent)' }}>生命</span>
            {plot.power && (
              <span style={{ color: 'var(--power)' }}>{plot.powerIds} · 日志原值</span>
            )}
            {actor && usesMana(f, actor) && (
              <button
                className="fl-link"
                title={language() ? 'Mana sources and curve' : '查看该成员的回蓝来源与蓝量曲线'}
                onClick={() => mana(actor.id)}
              >
                {language() ? 'Mana' : '回蓝'}
                <ArrowUpRight />
              </button>
            )}
          </>
        ) : (
          <>
            <strong>
              {title} · 每 {step} 秒
            </strong>
            <span>峰值 {fmt(peak)}</span>
          </>
        )}
        <small>
          <MousePointer2 /> 拖选区间，点击回放
        </small>
      </div>
      <div
        className="is-graph"
        role="button"
        tabIndex={0}
        aria-label={
          (language()
            ? 'Select a time with the arrow keys. Press Enter to replay. '
            : '按左右键选择时间，按回车回放。') + clock(hover ?? q.from, true)
        }
        aria-keyshortcuts="ArrowLeft ArrowRight Home End"
        onFocus={() => look((v) => v ?? q.from)}
        onBlur={() => look(null)}
        onKeyDown={(e) => {
          const at = hover ?? q.from
          const step = e.shiftKey ? 5 : 1
          switch (e.key) {
            case 'ArrowLeft':
              look(Math.max(0, at - step))
              break
            case 'ArrowRight':
              look(Math.min(f.duration, at + step))
              break
            case 'Home':
              look(0)
              break
            case 'End':
              look(f.duration)
              break
            case ' ':
            case 'Enter':
              seek(member ? (nearest(at)?.t ?? at) : at)
              break
            default:
              return
          }
          e.preventDefault()
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          origin.current = e.clientX
          pull(time(e))
          look(time(e))
        }}
        onPointerMove={(e) => look(time(e))}
        onPointerLeave={() => {
          if (drag === null) look(null)
        }}
        onPointerCancel={() => {
          pull(null)
          look(null)
        }}
        onPointerUp={(e) => {
          if (drag === null) return
          const end = time(e)
          if (Math.abs(origin.current - e.clientX) < 5 || end === drag)
            seek(member ? (nearest(end)?.t ?? end) : end)
          else change({ from: Math.min(end, drag), to: Math.max(end, drag) })
          pull(null)
          look(null)
        }}
      >
        <svg viewBox="0 0 1000 80" preserveAspectRatio="none" aria-hidden="true">
          {member ? (
            <g>
              <path
                d={plot.hp}
                fill="none"
                vectorEffect="non-scaling-stroke"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d={plot.power}
                fill="none"
                vectorEffect="non-scaling-stroke"
                stroke="var(--power)"
                strokeWidth="1.6"
              />
              {plot.points.map((p, i) => (
                <g key={i}>
                  <ellipse cx={p.x} cy={p.hpY} rx="1.8" ry="1.7" fill="currentColor" />
                  {p.powerY !== undefined && (
                    <ellipse cx={p.x} cy={p.powerY} rx="1.8" ry="1.7" fill="var(--power)" />
                  )}
                </g>
              ))}
            </g>
          ) : (
            points.map((p, i) => {
              const x = (1000 * p.from) / dur,
                w = (1000 * (p.to - p.from)) / dur,
                h = p.value ? Math.max(2, (76 * p.value) / max) : 0
              const on = p.to > from && p.from < to
              return (
                <rect
                  key={i}
                  x={x + w * 0.08}
                  y={80 - h}
                  width={w * 0.84}
                  height={h}
                  rx={Math.min(w * 0.15, 2)}
                  fill="currentColor"
                  opacity={on ? 0.53 + (p.value / max) * 0.4 : 0.18}
                />
              )
            })
          )}
        </svg>
        {(left !== 0 || right !== 100) && (
          <div className="is-selection" style={{ left: left + '%', width: right - left + '%' }} />
        )}
        {member && !samples.length && <div className="is-no-samples">此成员无生命或资源采样</div>}
        {sample && (
          <div className="is-datum" style={{ left: (sample.t / dur) * 100 + '%' }}>
            <span style={sample.t / dur > 0.54 ? { right: 6 } : { left: 6 }}>
              {clock(sample.t, true)} · 采样
              <strong>
                生命　{fmt(sample.hp)} / {fmt(sample.max)}
              </strong>
              {sample.power !== undefined && (
                <strong style={{ color: 'var(--power)' }}>
                  {resourceTitle(sample.resource)}　{fmt(sample.power)} / {fmt(sample.cap || 0)}
                </strong>
              )}
            </span>
          </div>
        )}
        {!member && selected && hover !== null && (
          <div className="is-datum" style={{ left: (hover / dur) * 100 + '%' }}>
            <span style={hover / dur > 0.54 ? { right: 6 } : { left: 6 }}>
              {showTime(selected.from)} – {showTime(selected.to)}
              <strong>
                {title}　{fmt(selected.value)}
              </strong>
            </span>
          </div>
        )}
      </div>
      <TimeScale duration={dur} />
    </div>
  )
}
type Heading = [string, string, string, string]
function columns(q: InsightQuery): Heading {
  if (q.mode === 'life') return ['最低血量', '承伤', '获得治疗', '阵亡']
  if (q.mode === 'aura')
    return ['覆盖率', '覆盖时间', '段数', q.group === 'dst' ? '来源数' : '目标数']
  if (q.mode === 'mechanic')
    return [
      q.group === 'dst' ? '记录数' : '涉及人数',
      '实际承伤',
      '伤害次数',
      q.facet === 'miss' ? '未命中' : '减益记录',
    ]
  if (q.mode === 'utility') return ['总次数', '打断', '驱散', '复活']
  if (q.mode === 'casts') return [metric(q), '每分钟', '来源数', '目标数']
  if (q.mode === 'heal' && q.facet === 'absorb') return ['吸收量', '占比', '触发次数', '单次最高']
  if (q.facet === 'over') return [metric(q), '占比', '次数', '单次最高']
  if (q.mode === 'heal') return ['有效治疗', '过量率', '次数', '暴击率']
  return [metric(q), '占比', '命中次数', '暴击率']
}
function cells(q: InsightQuery, total: Totals, row: Breakdown): Heading {
  const n = row.lines.length,
    v = fmt(row.value),
    length = q.to - q.from
  const count = (kind: string) => fmt(row.lines.filter((l) => l.e.kind === kind).length)
  const mark = row.approximate ? '≈' : ''
  if (q.mode === 'life')
    return [
      row.lowest ? percent(row.lowest.fraction, 1) : '—',
      v,
      fmt(row.healing),
      fmt(row.deaths),
    ]
  if (q.mode === 'aura')
    return [
      mark + percent(row.coverage, length),
      mark + seconds(row.coverage),
      fmt(n),
      fmt(q.group === 'dst' ? row.sources.size : row.targets.size),
    ]
  if (q.mode === 'mechanic')
    return [
      q.group === 'dst' ? fmt(n) : fmt(row.targets.size),
      fmt(row.damage),
      fmt(row.hits),
      q.facet === 'miss' ? fmt(n) : fmt(row.debuffs),
    ]
  if (q.mode === 'utility') return [v, count('interrupt'), count('dispel'), count('resurrect')]
  if (q.mode === 'casts')
    return [v, rate(row.value, length), fmt(row.sources.size), fmt(row.targets.size)]
  const second =
    q.mode === 'heal' && q.facet !== 'over' && q.facet !== 'absorb'
      ? percent(row.excess, row.healing + row.excess)
      : percent(row.value, total.value)
  return [
    v,
    second,
    fmt(n),
    q.facet === 'over' || q.facet === 'absorb' ? fmt(row.largest) : percent(row.crit, n),
  ]
}
/** How long the bar of a row is. Uptime, the lowest health and the number of people hit are shares
 *  of a whole of their own, everything else is measured against the longest row. */
function barWidth(q: InsightQuery, row: Breakdown, stats: Totals, most: number) {
  if (q.mode === 'aura') return row.coverage / Math.max(0.001, q.to - q.from)
  if (q.mode === 'life') return row.lowest?.fraction || 0
  if (q.mode === 'mechanic' && q.group !== 'dst')
    return row.targets.size / Math.max(1, stats.targets.size)
  return row.value / Math.max(1, most)
}
function valueOfLine(line: Line, q: InsightQuery) {
  const { e, span } = line
  if (span)
    return (span.missingEnd || span.missingStart ? '≈' : '') + seconds(span.last - span.first)
  if (q.facet === 'over') return fmt(e.excess || 0)
  if (e.amount !== undefined) return (e.crit ? '✦ ' : '') + fmt(e.amount)
  return kinds[e.kind]
}
function description(line: Line) {
  const { e, span } = line
  if (span)
    return [
      span.aura === 'unknown' ? '类型未知' : kinds[span.aura],
      auraOrigin(span, language()) || (span.missingStart ? '起点缺失' : ''),
      span.missingEnd ? '终点缺失' : '',
      span.updates ? '刷新或叠层 ' + fmt(span.updates) + ' 次' : '',
      span.stacks > 1 ? '最高 ' + span.stacks + ' 层' : '',
    ]
      .filter(Boolean)
      .join(' · ')
  return [
    abilityName(e.spell, e.spellId),
    e.extra && abilityName(e.extra, e.extraId),
    e.periodic ? '周期' : '',
    e.excess ? (e.kind === 'heal' ? '过量 ' : '过杀 ') + fmt(e.excess) : '',
    e.blocked ? '格挡 ' + fmt(e.blocked) : '',
    e.resisted ? '抵抗 ' + fmt(e.resisted) : '',
    e.shield && shieldNote(e.shield),
  ]
    .filter(Boolean)
    .join(' · ')
}
type Callbacks = Pick<InsightProps, 'r' | 'seek' | 'inspect' | 'supplies'> & {
  q: InsightQuery
  change: Change
}
function Details({ row, r, seek, inspect, supplies, q, change }: Callbacks & { row: Breakdown }) {
  const [page, setPage] = useState(0)
  const [near, setNear] = useState(false)
  const name = useMemo(() => displayNames(r), [r])
  const firstDeath = row.lines.find((l) => l.e.kind === 'death')?.e
  const sourceFocus = q.group === 'dst' || q.mode === 'life'
  const focusTargets = ['aura', 'taken', 'mechanic'].includes(q.mode)
  const related = sourceFocus ? row.sources : row.targets
  const [all, expand] = useState(false)
  const relevant =
    near && firstDeath
      ? row.lines
          .slice(0, row.lines.findIndex((l) => l.e === firstDeath) + 1)
          .filter((l) => l.e.t >= firstDeath.t - 8)
      : row.lines
  const prepOnly =
    q.mode === 'aura' &&
    relevant.length > 0 &&
    relevant.every(({ span }) => span?.opening && !span.updates && !span.finish)
  const size = 32,
    pages = Math.max(1, Math.ceil(relevant.length / size))
  const query = () => {
    const id = (v: string) => (v.startsWith('@') || !v ? undefined : v)
    let src = q.src === '@none' ? q.src : id(q.src),
      dst = id(q.dst),
      who: string | undefined
    if (q.group === 'src') src = row.identity || '@none'
    if (q.group === 'dst') dst = id(row.identity || '')
    if (src && q.mergePets && Array.from(r.actors.values()).some((a) => a.owner === src)) {
      who = src
      src = undefined
    }
    const type = relevant[0]?.e.kind
    const kind =
      q.mode === 'damage'
        ? 'out'
        : q.mode === 'taken'
          ? 'taken'
          : q.mode === 'heal' && q.facet === 'over'
            ? 'over'
            : q.mode !== 'aura' && relevant.every((l) => l.e.kind === type)
              ? type
              : undefined
    const from = near && firstDeath ? Math.max(q.from, firstDeath.t - 8) : q.from
    const to = near && firstDeath ? firstDeath.t : q.to
    const idFilter = row.spellId || q.ability?.id
    const spell = idFilter ? String(idFilter) : row.spell || q.ability?.name
    const mode = q.facet === 'tick' ? 'dot' : q.facet === 'crit' ? 'crit' : undefined
    inspect({ src, dst, who, kind, spell, from, to, mode })
  }
  const topHit = row.lines.reduce<Line | undefined>(
    (max, l) => ((l.e.amount || 0) > (max?.e.amount || 0) ? l : max),
    undefined,
  )
  const secondary = row.spellId ? '#' + row.spellId : ''
  const rowTitle = row.spell ? abilityName(row.title, row.spellId) : row.title
  return (
    <aside className="is-aside panel">
      <div className="is-rowhead">
        {row.spell && (
          <AbilityIcon
            id={row.spellId}
            name={row.spell}
            kind={row.lines[0]?.span?.aura || row.lines[0]?.e.kind}
            size={26}
          />
        )}
        <strong
          title={rowTitle}
          style={{ color: row.identity ? ink(r, row.identity) : undefined }}
        >
          {rowTitle}
        </strong>
        {!row.spell && <Recorder r={r} id={row.identity} />}
        {secondary && <small>{secondary}</small>}
        {prepOnly ? (
          <button
            className="is-more fl-link"
            onClick={() => supplies(row.targets.size === 1 ? relevant[0].e.dst : undefined)}
          >
            <ScrollText />
            {language() ? 'View supplies' : '查看消耗品'}
            <ChevronRight />
          </button>
        ) : (
          <button className="is-more fl-link" onClick={query} title="用来源、目标或技能打开相关事件">
            <ScrollText />
            相关事件
            <ChevronRight />
          </button>
        )}
      </div>
      <div className="is-sub">
        {q.mode === 'life' ? (
          <>
            {row.lowest && (
              <button onClick={() => seek(row.lowest!.t)}>
                <MapPin />
                最低血量 {percent(row.lowest.fraction, 1)} · {showTime(row.lowest.t)}
              </button>
            )}
            {firstDeath && (
              <button
                className="fl-filter"
                aria-pressed={near}
                onClick={() => {
                  setPage(0)
                  setNear(!near)
                }}
              >
                首次阵亡前 8 秒
              </button>
            )}
            <small>护盾吸收 {fmt(row.absorb)}</small>
          </>
        ) : (
          <>
            <span>
              {fmt(row.lines.length)} {q.mode === 'aura' ? '段' : '条'} ·{' '}
              {row.lines.every((l) => sourceless(l.e))
                ? noSource()
                : fmt(row.sources.size) + ' 个来源'}
            </span>
            {row.spell && (
              <button
                className="fl-link"
                onClick={() =>
                  change({
                    ability: { name: row.spell!, id: row.spellId },
                    group: focusTargets ? 'dst' : 'src',
                  })
                }
              >
                <Search />
                {focusTargets ? '分目标查看' : '分来源查看'}
              </button>
            )}
            {topHit && q.facet !== 'over' && (
              <button title="跳至单次最高值" onClick={() => seek(topHit.e.t)}>
                <MapPin />
                单次最高 {fmt(topHit.e.amount || 0)} · {showTime(topHit.e.t)}
              </button>
            )}
            {q.mode === 'aura' && row.approximate && <small>≈ 含起止不完整时段</small>}
            {q.mode === 'damage' && q.facet !== 'over' && row.shield > 0 && (
              <small>{shieldNote(row.shield)}</small>
            )}
            {q.mode === 'taken' && (
              <small>
                格挡 {fmt(row.blocked)}　抵抗 {fmt(row.resisted)}
              </small>
            )}
            {q.mode === 'heal' && q.facet !== 'absorb' && (
              <small>
                过量 {fmt(row.excess)}　周期治疗 {fmt(row.periodic)}
              </small>
            )}
          </>
        )}
      </div>
      {related.size > 0 && q.mode !== 'life' && (
        <div className="is-chips">
          <small>{sourceFocus ? '来源' : '目标'}</small>
          {[...related].slice(0, all ? undefined : 7).map((id) => (
            <button
              key={id}
              style={{ color: ink(r, id) }}
              className="fl-pick"
              aria-pressed={(sourceFocus ? q.src : q.dst) === id}
              title={'筛选' + (sourceFocus ? '来源' : '目标') + ' · ' + name(id)}
              onClick={() =>
                change(
                  sourceFocus ? { src: q.src === id ? '' : id } : { dst: q.dst === id ? '' : id },
                )
              }
            >
              {name(id)}
            </button>
          ))}
          {related.size > 7 && (
            <button onClick={() => expand(!all)}>
              {all ? '收起' : '另 ' + (related.size - 7) + ' 个'}
            </button>
          )}
        </div>
      )}
      <div className="is-list-meta">
        <small>
          共 {fmt(relevant.length)} {q.mode === 'aura' ? '段' : '条'}
        </small>
        {pages > 1 && (
          <div>
            <button title="上一页" {...stepTo(page > 0 && (() => setPage(page - 1)))}>
              <ChevronLeft />
            </button>
            {page + 1} / {pages}
            <button title="下一页" {...stepTo(page + 1 < pages && (() => setPage(page + 1)))}>
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className="is-events" key={page + '-' + near}>
        {relevant.slice(page * size, page * size + size).map((line, i) => {
          const { e, span } = line,
            first = span ? span.first : e.t
          const from = sourceless(e) ? noSource() : e.src && name(e.src)
          return (
            <button
              key={i}
              className="is-event"
              onClick={() => seek(first)}
              title={
                clock(first, true) +
                '  ' +
                (from || name(e.src)) +
                ' → ' +
                name(e.dst) +
                '  ' +
                description(line)
              }
            >
              <time>
                {clock(first, true)}
                {span && <small>至 {showTime(span.last)}</small>}
              </time>
              <AbilityIcon
                id={e.spellId}
                name={e.spell}
                kind={span?.aura || e.aura || e.kind}
                size={23}
              />
              <div>
                <div className="is-pair">
                  {from && <span style={{ color: ink(r, e.src) }}>{from}</span>}
                  {from && e.dst && <ArrowRight />}
                  {e.dst && <span style={{ color: ink(r, e.dst) }}>{name(e.dst)}</span>}
                </div>
                <small>
                  {span && q.group !== 'spell' ? abilityName(e.spell, e.spellId) + ' · ' : ''}
                  {description(line)}
                </small>
              </div>
              <strong
                style={{
                  color:
                    e.kind === 'heal'
                      ? 'var(--green)'
                      : e.kind === 'death'
                        ? 'var(--red)'
                        : undefined,
                }}
              >
                {valueOfLine(line, q)}
              </strong>
              <Play />
            </button>
          )
        })}
        {!relevant.length && <div className="is-empty">没有对应事件</div>}
      </div>
    </aside>
  )
}

function Report({ f, r, t, seek, inspect, supplies, mana }: InsightProps) {
  const [q, set] = useState(() => defaults(f))
  useForgetName(r, q.text, () => set({ ...q, text: '' }))
  const [selected, select] = useState<string | null>(null)
  function change(patch: Partial<InsightQuery>) {
    set({ ...q, ...patch })
    if (patch.group || patch.mode || patch.facet !== undefined) select(null)
  }
  const clear = () => change(defaults(f, q.mode))
  const mode = q.mode
  const strip = useNavStrip<HTMLDivElement>(mode)
  const groupNav = useNavStrip<HTMLDivElement>(q.group)
  const life = mode === 'life'
  const periods = useMemo(() => (mode === 'aura' ? auraPeriods(f) : undefined), [f, mode])
  const overview = useMemo(
    () => analyze(f, r, { ...q, from: 0, to: f.duration }, periods),
    [f, r, q, periods],
  )
  const data = useMemo(
    () => (q.from === 0 && q.to === f.duration ? overview : analyze(f, r, q, periods)),
    [f, r, q, periods, overview],
  )
  const lifeFocus = life
    ? data.rows.find((a) => a.deaths > 0) || data.rows.find((a) => a.hits > 0)
    : undefined
  const row = data.rows.find((b) => b.key === selected) || lifeFocus || data.rows[0]
  const [title, Icon, tone] = modes[mode]
  const most = data.rows.reduce((n, item) => Math.max(n, item.value), 0)
  const params = JSON.stringify(q)
  return (
    <div
      className="is-page"
      style={
        {
          '--is-accent': metricInk(tone),
        } as CSSProperties
      }
    >
      <section className="panel is-search">
        <div {...strip} className="is-modes fl-tabs" role="group" aria-label="分析类型">
          {(Object.keys(modes) as InsightMode[]).map((key) => {
            const [name, Glyph] = modes[key]
            return (
              <button
                key={key}
                aria-pressed={mode === key}
                onClick={() => change({ ...defaults(f, key), from: q.from, to: q.to })}
              >
                <Glyph />
                {name}
              </button>
            )
          })}
        </div>
        <div className="is-filterline">
          <label className="is-searchbox">
            <Search />
            <input
              aria-label="分析关键词"
              placeholder={life ? '查找成员' : '技能、编号或角色，多词用空格'}
              value={q.text}
              onChange={(e) => change({ text: e.target.value })}
            />
            {q.text && (
              <button title="清空关键词" onClick={() => change({ text: '' })}>
                <X />
              </button>
            )}
          </label>
          <div className="is-unit">
            {!life && (
              <>
                <UnitSelect r={r} q={q} side="src" change={change} />
                <button
                  className="is-swap"
                  onClick={() => change({ src: q.dst, dst: q.src })}
                  title="交换来源和目标"
                >
                  <ArrowLeftRight />
                </button>
              </>
            )}
            <UnitSelect r={r} q={q} side="dst" change={change} />
          </div>
          <TimeFields key={q.from + '-' + q.to} q={q} t={t} f={f} change={change} />
          <button className="is-reset" onClick={clear} title="清除本页筛选">
            <RotateCcw />
            重置
          </button>
        </div>
        <div className="is-facets fl-filter">
          {q.ability && (
            <button
              className="is-lock"
              aria-pressed
              title="取消技能筛选"
              onClick={() => change({ ability: undefined, group: 'spell' })}
            >
              <X />
              <AbilityIcon id={q.ability.id} name={q.ability.name} size={18} />
              {q.ability.name}
            </button>
          )}
          {Object.entries(facets[mode]).map(([id, label]) => (
            <button key={id} aria-pressed={q.facet === id} onClick={() => change({ facet: id })}>
              {label}
            </button>
          ))}
          <PhasePicks f={f} from={q.from} to={q.to} pick={(from, to) => change({ from, to })} />
        </div>
        <div className="is-summary">
          <div className="is-kpis">
            {summary(q, data.total, data.lines, data.rows.length).map(([title, n, note]) => (
              <div key={title}>
                <span>{title}</span>
                <strong>{n}</strong>
                {note && <span>{note}</span>}
              </div>
            ))}
          </div>
          <Trend
            lines={overview.lines}
            q={q}
            f={f}
            seek={seek}
            change={change}
            member={life ? row : undefined}
            mana={mana}
          />
        </div>
      </section>
      <div className="is-body">
        <section className="panel is-table">
          <div className="is-rowhead">
            <h2>
              <Icon />
              {title}
            </h2>
            <small>{data.rows.length} 项</small>
            {!life && (
              <label>
                <input
                  type="checkbox"
                  checked={q.mergePets}
                  onChange={(e) => change({ mergePets: e.target.checked })}
                />
                来源合并召唤物
              </label>
            )}
            {!life && (
              <div {...groupNav} className="is-group fl-switch" role="group" aria-label="明细分组">
                {(Object.keys(groups) as Group[]).map((g) => (
                  <button key={g} aria-pressed={q.group === g} onClick={() => change({ group: g })}>
                    {groups[g]}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="is-scroll">
            <div className="is-matrix is-table-head">
              <span>{life ? '成员' : groups[q.group].slice(1)}</span>
              {columns(q).map((h, i) => (
                <span key={i}>{h}</span>
              ))}
              <i />
            </div>
            {data.rows.map((item) => {
              const a = item.identity ? r.actors.get(item.identity) : undefined
              const hue = a ? barColor(a) : metricInk(tone)
              const title = item.spell ? abilityName(item.title, item.spellId) : item.title
              const span = item.lines[0]?.span
              const hint =
                q.group === 'spell' && span
                  ? span.aura === 'unknown'
                    ? '待核实'
                    : kinds[span.aura]
                  : ''
              return (
                <button
                  key={item.key}
                  className="is-matrix is-data fl-row"
                  title={title + (item.spellId ? ' #' + item.spellId : '')}
                  aria-pressed={row?.key === item.key}
                  onClick={() => select(item.key)}
                >
                  <span className="is-rowname" style={{ color: a ? ink(r, a.id) : undefined }}>
                    {item.spell ? (
                      <AbilityIcon
                        name={item.spell}
                        id={item.spellId}
                        kind={span?.aura || item.lines[0]?.e.kind}
                        size={28}
                      />
                    ) : a?.spec && classIcon(a.spec) ? (
                      <img className="fl-ability" src={classIcon(a.spec)} alt="" />
                    ) : (
                      <span className="fl-ability">
                        <Icon />
                      </span>
                    )}
                    <span className={a?.kind === 'player' ? 'is-character' : undefined}>{title}</span>
                    {!item.spell && <Recorder r={r} id={a?.id} />}
                    {hint && <small data-kind={span?.aura}>{hint}</small>}
                    <i>
                      <i
                        style={{
                          width: barWidth(q, item, data.total, most) * 100 + '%',
                          background: hue,
                        }}
                      />
                    </i>
                  </span>
                  {cells(q, data.total, item).map((value, i) => (
                    <span key={i}>{value}</span>
                  ))}
                  <ChevronRight />
                </button>
              )
            })}
            {!row && (
              <div className="is-empty">
                <FilterX />
                <strong>当前条件下没有匹配记录</strong>
                <button className="fl-link" onClick={clear}>
                  清除筛选
                </button>
              </div>
            )}
          </div>
          <div className="is-caption">
            <Info />
            {scopeLabel[mode]}
          </div>
        </section>
        {row ? (
          <Details
            key={params + row.key}
            q={q}
            row={row}
            r={r}
            seek={seek}
            inspect={inspect}
            supplies={supplies}
            change={change}
          />
        ) : (
          <aside className="panel is-empty">
            <ScrollText />
            选择有记录的项目查看事件明细
          </aside>
        )}
      </div>
    </div>
  )
}
export function Insights(props: InsightProps) {
  return <Report key={props.f.id} {...props} />
}
