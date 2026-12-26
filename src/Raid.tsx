import { EnemyPortrait } from './EnemyPortrait.tsx'
import { useNavStrip } from './NavStrip.tsx'
import { memberMatches } from './playerNames.ts'
import { SonyaDesk } from './SonyaDesk.tsx'
import { SONYA } from './sonya.ts'
import type { RaidSection } from './feed.ts'
import { Supplies } from './Supplies.tsx'
import { EnemyReport, ManaPanel } from './Resources.tsx'
import { CastTimelinePanel } from './CastTimeline.tsx'
import { LoadoutPanel } from './Loadout.tsx'
import { GuideStrip } from './Strategy.tsx'
import { AuraPanel } from './Auras.tsx'
import { englishTerm, language } from './locale.ts'
import { traditional } from './traditional.ts'
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import {
  Activity,
  ArrowLeft,
  ChevronsUpDown,
  ChevronRight,
  Play,
  ScrollText,
  Check,
  Clock3,
  Calendar,
  GitCompareArrows,
  UsersRound,
  HeartPulse,
  Skull,
  Swords,
  Sparkles,
  FlaskConical,
  Droplets,
  Shield,
  ShieldAlert,
  ShieldX,
  Shirt,
  Wind,
  Search,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  X,
  Target,
} from 'lucide-react'
import {
  labels,
  units,
  classes,
  clock,
  dayOf,
  describe,
  fightLength,
  fightName,
  fmt,
  barColor,
  nameColor,
  resultName,
  shieldNote,
  type Roster,
} from './analysis.ts'
import { raidTheme, raidName, classIcon } from './art.ts'
import { BossList, InstanceArt } from './InstanceBook.tsx'
import { abilityName } from './abilityNames.ts'
import {
  bossHealth,
  contribution,
  damageTargets,
  enemyShields,
  groupsFor,
  teamProfile,
} from './summary.ts'
import { progressLine, progressNote, progressOf } from './progress.ts'
import type { Metric, Fight, LogEvent } from './model.ts'
import type { Query } from './finder.ts'
import { PlayerReport, RaidRecords } from './PlayerReport.tsx'
import { watchDeath, type Seek } from './watch.ts'
import { crowdLabel, crowdNames, crowds } from './crowds.ts'
import { DeathList } from './DeathList.tsx'
import { supportEvents } from './playerStats.ts'

type Section = RaidSection | 'loadout'
const iconFor = {
  damage: Swords,
  heal: HeartPulse,
  taken: Shield,
  enemies: Target,
  casts: Activity,
  mana: Droplets,
  interrupt: ShieldX,
  dispel: Wind,
  death: Skull,
  aura: Sparkles,
  supplies: FlaskConical,
  loadout: Shirt,
}
// Supplies and mana share one report entry. Keep both deep links for the quick window.
const tabs: Record<Section, string> = {
  damage: '伤害输出',
  heal: '治疗',
  taken: '承受伤害',
  enemies: '怪物承伤',
  casts: '施法时间线',
  mana: '回蓝排行',
  interrupt: '打断',
  dispel: '驱散',
  death: '阵亡',
  aura: '增益与减益',
  supplies: '消耗品',
  loadout: '装备天赋',
}
const speedText = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
type Common = { f: Fight; r: Roster; all: Fight[]; pick: (id: string) => void; library: () => void }
function Avatar({ f }: { f: Fight }) {
  return <EnemyPortrait className="boss-image" fight={f} alt={f.name} />
}
function Medal({ f }: { f: Fight }) {
  return (
    <div className="boss-medal">
      <svg className="wing" viewBox="0 0 148 122" aria-hidden>
        <defs>
          <linearGradient id="metal" x1="0" y1="0" x2=".2" y2="1">
            <stop stopColor="#ffe7a2" />
            <stop offset=".28" stopColor="#a27035" />
            <stop offset=".54" stopColor="#563618" />
            <stop offset=".74" stopColor="#b99454" />
            <stop offset="1" stopColor="#51351c" />
          </linearGradient>
          <g id="antler">
            <path
              d="M40 95Q14 77 13 53L2 35l15 7L8 8l31 25 7 28Z"
              fill="url(#metal)"
              stroke="#24160a"
              strokeWidth="2"
            />
            <path d="M33 71 15 55 5 40 26 56 16 28 10 13 35 42" fill="#392716" stroke="#c99c58" />
            <path d="M20 24 31 35 37 52 M15 55 29 66 31 77" fill="#b98d51" />
            <path d="m18 78 8 3 12 13 22 8-12 5-27-16 13 2z" fill="url(#metal)" stroke="#3e2a19" />
          </g>
        </defs>
        <use href="#antler" />
        <use href="#antler" transform="translate(148 0) scale(-1 1)" />
        <circle cx="74" cy="60" r="51" fill="#140f0b" stroke="url(#metal)" strokeWidth="4" />
        <circle cx="74" cy="60" r="47" fill="url(#metal)" stroke="#ffd687" strokeWidth="1.5" />
        <path
          d="M59 105 74 121 89 105 74 101Z M62 13 74 1 86 13 74 17Z"
          stroke="#efca83"
          fill="url(#metal)"
        />
        <path d="m74 105-5 4 5 8 5-8zM74 4l-5 6 5 3 5-3z" fill="var(--jewel)" stroke="#2a1a11" />
      </svg>
      <span>
        <Avatar f={f} />
      </span>
    </div>
  )
}
export const Masthead = memo(function Masthead({
  f,
  r,
  all,
  pick,
  library,
  demo,
  overview,
  low,
  replay,
  review,
  compare,
  back,
  fromNight,
}: {
  back?: () => void
  fromNight?: boolean
  demo: boolean
  overview: boolean
  /** The window is low, so that every page gets the flat banner. */
  low: boolean
  replay: () => void
  review: () => void
  compare?: () => void
} & Common) {
  const siblings = useMemo(() => groupsFor(f, all).find((g) => g.includes(f)) || [f], [f, all])
  const reached = useMemo(() => progressOf(siblings), [siblings])
  const reach = reached.get(f.id)
  const en = language()
  const count = all.reduce((n, b) => n + Number(b.result !== 'pack'), 0)
  const zones = raidName(f)
  return (
    <div
      className={
        'raid-banner realm-' + raidTheme(f) + (overview && !low ? ' wide-banner' : ' small-banner')
      }
    >
      <InstanceArt zone={zones} wide />
      <div className="metalEdge" />
      <div className="banner-content">
        <Medal f={f} />
        <div className="raid-name">
          <div className="raid-crumb">
            <button onClick={library} className="chooseFight" title="浏览全部战斗">
              <ScrollText />
              战斗列表 <b>{count}</b>
            </button>
            <ChevronRight />
            <span>{zones}</span>
            <i />{' '}
            <span>
              {f.size || r.team.length}
              {language()
                ? f.size >= 10
                  ? ' players · Raid'
                  : ' players · Party'
                : f.size >= 10
                  ? ' 人团队'
                  : ' 人小队'}
            </span>
            {demo && <em>演示战斗</em>}
          </div>
          <div className="boss-name">
            <button onClick={library} title={fightName(f)}>
              <h1>{fightName(f)}</h1>
            </button>
            <span className={'raid-result ' + f.result}>
              {f.result === 'kill' ? <Check /> : f.result === 'wipe' ? <X /> : <Target />}
              {resultName(f)}
            </span>
            {reach && (
              <span className="raid-reach" title={progressNote(reach, en)}>
                {progressLine(reach, en)}
              </span>
            )}
          </div>
          <div className="when">
            <span>
              <Calendar />
              {dayOf(f.started).replaceAll('-', '/')}　{f.started.slice(11, 19)}
            </span>
            <span>
              <Clock3 />
              <span title={clock(f.duration, true)}>{fightLength(f.duration)}</span>
            </span>
            {siblings.length > 1 && (
              <label className="pullPicker">
                <ChevronsUpDown />第 {siblings.indexOf(f) + 1} / {siblings.length}{' '}
                {language() ? '' : '次尝试'}
                <select
                  aria-label="切换本首领尝试"
                  value={f.id}
                  onChange={(e) => pick(e.target.value)}
                >
                  {siblings.map((b, i) => {
                    const p = reached.get(b.id)
                    return (
                      <option key={b.id} value={b.id} title={p && progressNote(p, en)}>
                        第 {i + 1} {en ? '' : '次'}　{resultName(b)}
                        {'　' + (p ? progressLine(p, en) + '　' : '') + fightLength(b.duration) + '　'}
                        {dayOf(b.started, 5)} {b.started.slice(11, 19)}
                      </option>
                    )
                  })}
                </select>
              </label>
            )}
            {compare && (
              <button className="pull-compare" onClick={compare}>
                <GitCompareArrows />
                {en ? 'Compare with previous' : '和上一次对比'}
              </button>
            )}
          </div>
        </div>
        <div className="grow" />
        {back && (
          <button
            className="summary-back"
            title={fromNight ? undefined : en ? 'Back to details (Esc)' : '返回明细 (Esc)'}
            aria-keyshortcuts={fromNight ? undefined : 'Escape'}
            onClick={back}
          >
            <ArrowLeft />
            {!fromNight ? '返回明细' : en ? 'Back to daily summary' : '返回今日总结'}
          </button>
        )}
        {overview && (
          <div className={'banner-actions' + (f.result === 'wipe' ? ' of-wipe' : '')}>
            {f.result === 'wipe' && (
              <button className="review-cta" onClick={review}>
                <ShieldAlert />
                {en ? 'Review wipe' : '去机制复盘'}
              </button>
            )}
            <button className="replay-cta" onClick={replay}>
              <Play fill="currentColor" />
              站位回放
            </button>
          </div>
        )}
      </div>
    </div>
  )
})
function Trend({
  data,
  m,
  r,
  seek,
}: {
  data: ReturnType<typeof teamProfile>
  m: Metric
  r: Roster
  seek: Seek
}) {
  const [hover, track] = useState<number>()
  const graph = useRef<HTMLDivElement>(null)
  const [width, measure] = useState(0)
  useLayoutEffect(() => {
    // A hidden report has no width. Keep the last one.
    const observer = new ResizeObserver(([entry]) => measure((w) => entry.contentRect.width || w))
    observer.observe(graph.current!)
    return () => observer.disconnect()
  }, [])
  const [open, show] = useState<{ list: LogEvent[]; mark: HTMLElement }>()
  const path = useMemo(() => {
    const b = data.buckets,
      peak = Math.max(1, ...b)
    const points = b.map((v, i) => [((i + 0.5) * 1000) / b.length, 80 - (73 * v) / peak])
    return (
      points.reduce((d, [x, y], i) => {
        if (!i) return 'M0 ' + y + ' H' + x
        const [px, py] = points[i - 1],
          mid = (x + px) / 2
        return d + ' C ' + mid + ' ' + py + ' ' + mid + ' ' + y + ' ' + x + ' ' + y
      }, '') + ' H1000'
    )
  }, [data])
  const fraction = (e: React.PointerEvent | React.MouseEvent) => {
    const bounds = e.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - bounds.left) / bounds.width))
  }
  const idx = Math.min(data.buckets.length - 1, Math.floor((hover || 0) * data.buckets.length))
  return (
    <div className={'team-trend is-' + m}>
      <div className="team-stat">
        <span>{language() ? 'Raid ' : '团队'}{units[m]}</span>
        <strong>{speedText.format(data.total / data.duration)}</strong>
        <small>
          {m === 'damage' ? '总伤害' : labels[m]}　{fmt(data.total)}
        </small>
      </div>
      <div
        className="graph"
        ref={graph}
        title="点击图表，跳至此时的站位回放"
        onPointerMove={(e) => track(fraction(e))}
        onPointerLeave={() => track(undefined)}
      >
        <button
          className="trend-seek"
          aria-label={
            (language()
              ? 'Replay from the chart. Use left and right arrows to choose a time. '
              : '从图表定位回放，按左右方向键选择时间。') +
            clock((hover ?? 0) * data.duration, true)
          }
          aria-keyshortcuts="ArrowLeft ArrowRight Home End"
          onFocus={() => track((v) => v ?? 0)}
          onBlur={() => track(undefined)}
          onKeyDown={(e) => {
            const delta = (e.shiftKey ? 5 : 1) / data.duration
            const at = hover ?? 0
            switch (e.key) {
              case 'Home':
                track(0)
                break
              case 'End':
                track(1)
                break
              case 'ArrowLeft':
                track(Math.max(0, at - delta))
                break
              case 'ArrowRight':
                track(Math.min(1, at + delta))
                break
              default:
                return
            }
            e.preventDefault()
          }}
          onClick={(e) => seek((e.detail === 0 ? (hover ?? 0) : fraction(e)) * data.duration)}
        />
        <svg viewBox="0 0 1000 80" preserveAspectRatio="none">
          <defs>
            <linearGradient x1="0" y1="0" x2="0" y2="1" id="fillTrack">
              <stop stopColor="currentColor" stopOpacity=".35" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".025" />
            </linearGradient>
          </defs>
          {[8, 32, 56, 79].map((y) => (
            <path
              key={y}
              d={'M0 ' + y + 'H1000'}
              stroke="#cbd3ee23"
              strokeDasharray="3 5"
              strokeWidth="1"
            />
          ))}
          <path d={path + ' L1000 80 H0Z'} fill="url(#fillTrack)" />
          <path
            d={path}
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="axis-ticks">
          {Array.from({ length: 7 }, (_, i) => (
            <small key={i}>{clock((data.duration * i) / 6)}</small>
          ))}
        </div>
        {crowds(r.deaths, data.duration, width).map((list, i) => {
          const [e] = list
          const many = list.length > 1
          return (
            <button
              key={i}
              className={many ? 'loss-tick is-crowd' : 'loss-tick'}
              style={{ left: Math.min(100, (e.t / data.duration) * 100) + '%' }}
              title={many ? crowdNames(list, r) : clock(e.t, true) + '　' + describe(e, r)}
              aria-label={many ? crowdLabel(list) : undefined}
              aria-haspopup={many || undefined}
              onClick={(ev) => {
                ev.stopPropagation()
                if (many) show({ list, mark: ev.currentTarget })
                else watchDeath(seek, r, e)
              }}
            >
              {many ? <b>{list.length}</b> : <Skull />}
            </button>
          )
        })}
        {hover !== undefined && (
          <div className="cross" style={{ left: hover * 100 + '%' }}>
            <span style={hover > 0.5 ? { right: 9 } : { left: 9 }}>
              {clock(hover * data.duration)}　{speedText.format(data.buckets[idx])} {units[m]} ·{' '}
              {data.step.toFixed(1)} 秒均值
            </span>
          </div>
        )}
      </div>
      {open && (
        <DeathList {...open} r={r} pick={(e) => watchDeath(seek, r, e)} close={() => show(undefined)} />
      )}
    </div>
  )
}
function DamageFocus({
  targets,
  selected,
  select,
  health,
  shields,
  r,
  seek,
  pools,
}: {
  targets: ReturnType<typeof damageTargets>
  selected: string
  select: (key: string) => void
  health: ReturnType<typeof bossHealth>
  shields: ReturnType<typeof enemyShields>
  r: Roster
  seek: Seek
  pools: boolean
}) {
  const en = language()
  const { groups, total } = targets
  const [expanded, expand] = useState(() => groups.slice(4).some((g) => g.key === selected))
  const shown = expanded ? groups : groups.slice(0, 4)
  const all = en ? 'All targets' : '全部目标'
  return (
    <>
      {groups.length > 1 && (
        <div
          className="damage-focus"
          role="group"
          aria-label={en ? 'Damage by target' : '按伤害目标筛选'}
        >
          <button aria-pressed={!selected} onClick={() => select('')}>
            <Target />
            {all}
          </button>
          {shown.map((g) => {
            const pct = (100 * g.total) / total
            return (
              <button
                key={g.key}
                data-target={g.boss ? 'boss' : 'add'}
                aria-pressed={g.key === selected}
                onClick={() => select(g.key === selected ? '' : g.key)}
                title={g.name + ' · ' + fmt(g.total) + ' · ' + pct.toFixed(2) + '%'}
              >
                <span data-raw>
                  {g.name}
                  {g.ids.size > 1 && ' ×' + g.ids.size}
                </span>
                <b>{pct < 0.1 ? '<0.1' : pct.toFixed(1)}%</b>
                <i style={{ width: pct + '%' }} />
              </button>
            )
          })}
          {groups.length > 4 && (
            <button
              aria-expanded={expanded}
              onClick={() => {
                if (expanded && groups.slice(4).some((g) => g.key === selected)) select('')
                expand(!expanded)
              }}
            >
              {expanded ? (en ? 'Less' : '收起') : '+' + (groups.length - 4)}
            </button>
          )}
        </div>
      )}
      {(health.healed > 0 || pools) && (
        <details className="boss-recovery">
          <summary>
            <span>
              {en ? 'Boss healing received' : '首领回血'} <b>+{fmt(health.healed)}</b>
            </span>
            <span>
              {health.events.length} {en ? 'heals' : '次'}
            </span>
            <span>
              {en ? 'Net boss damage' : '首领净伤害'} <b>{fmt(health.net)}</b>
            </span>
            <ChevronRight />
          </summary>
          <p>
            {health.events.length
              ? en
                ? 'Damage to the boss minus the healing it received.'
                : '对首领的伤害减去首领收到的治疗。'
              : en
                ? 'No effective boss healing was recorded in this pull.'
                : '这次尝试没有记录到首领收到的有效治疗。'}
            {shields.length > 0 &&
              (en ? ' Damage to shields is left out.' : '不含打在护盾上的伤害。')}
          </p>
          <div>
            {health.events.map((e, i) => (
              <button key={i} onClick={() => seek(Math.max(0, e.t - 3), e.src)}>
                <time>{clock(e.t, true)}</time>
                <span data-raw>
                  {r.name(e.src)} · {abilityName(e.spell, e.spellId)}
                </span>
                <strong>+{fmt(e.amount || 0)}</strong>
                <Play />
              </button>
            ))}
          </div>
        </details>
      )}
      {shields.length > 0 && (
        <details className="boss-recovery enemy-shields">
          <summary>
            <span>
              {en ? 'Enemy shields' : '敌方护盾'} <b>{shields.length}</b>
            </span>
            <span>
              {en ? 'Broken' : '已打破'} <b>{shields.filter((s) => s.broken).length}</b>
            </span>
            <span>
              {en ? 'Damage to shields' : '打盾伤害'}{' '}
              <b>{fmt(shields.reduce((n, s) => n + s.total, 0))}</b>
            </span>
            <ChevronRight />
          </summary>
          <div>
            {shields.map((s, i) => {
              const [who, most] = s.by[0] || []
              const mark = s.missingStart ? '≈' : ''
              const time = mark + (s.last - s.first).toFixed(1)
              return (
                <button key={i} onClick={() => seek(Math.max(0, s.first - 3), s.dst)}>
                  <time title={mark ? '起点缺失' : undefined}>{mark + clock(s.first, true)}</time>
                  <span data-raw>
                    {r.name(s.dst)} · {abilityName(s.spell, s.spellId)}
                  </span>
                  <b>
                    {s.broken
                      ? en
                        ? 'broken in ' + time + ' s'
                        : time + ' 秒打破'
                      : en
                        ? 'never broke'
                        : '未打破'}
                  </b>
                  {who && (
                    <span data-raw>
                      {en ? 'most: ' : '最多 '}
                      {r.name(who)} {fmt(most!)}
                    </span>
                  )}
                  <strong>{fmt(s.total)}</strong>
                  <Play />
                </button>
              )
            })}
          </div>
        </details>
      )}
    </>
  )
}

function Standings({
  f,
  r,
  metric: m,
  choose,
  seek,
  selected,
  select,
}: {
  f: Fight
  r: Roster
  metric: Metric
  choose: (id: string) => void
  seek: Seek
  selected: string
  select: (key: string) => void
}) {
  type Column = 'share' | 'rate' | 'total' | 'shield' | 'crits' | 'special'
  const heal = m === 'heal'
  const [word, filter] = useState('')
  const [{ sort, ascending }, order] = useState<{ sort: Column; ascending: boolean }>({
    sort: heal ? 'share' : 'rate',
    ascending: false,
  })
  const scope = useMemo(
    () =>
      m === 'damage'
        ? { targets: damageTargets(f, r), health: bossHealth(f, r), shields: enemyShields(f, r) }
        : undefined,
    [f, r, m],
  )
  const target = scope?.targets.groups.find((g) => g.key === selected)
  const data = useMemo(() => teamProfile(f, r, m, target), [f, r, m, target])
  const bossDamage = m === 'damage' && !target && f.result !== 'pack'
  const special = (row: (typeof data.rows)[number]) =>
    bossDamage ? row.boss : heal ? row.excess : row.peak
  const crit = (row: (typeof data.rows)[number]) => (row.hits ? row.crits / row.hits : 0)
  const value = (row: (typeof data.rows)[number]) =>
    sort === 'crits'
      ? crit(row)
      : sort === 'special'
        ? special(row)
        : sort === 'shield'
          ? row.shield
          : sort === 'share'
            ? contribution(row, m)
            : row.total
  const rows = data.rows
    .filter(({ actor }) => {
      const label = r.name(actor.id)
      if (memberMatches(label, word)) return true
      const klass = classes[actor.spec || 0]?.[0] || ''
      return [label, klass, englishTerm(klass), traditional(klass)]
        .join(' ').toLowerCase().includes(word.trim().toLowerCase())
    })
    .sort((a, b) => {
      if (sort === 'crits' && (!a.hits || !b.hits)) return Number(!a.hits) - Number(!b.hits)
      return (ascending ? 1 : -1) * (value(a) - value(b))
    })
  const en = language()
  function column(id: Column, title: ReactNode) {
    const active = id === sort
    const AscOrDesc = ascending ? ArrowUpNarrowWide : ArrowDownWideNarrow
    const direction =
      active && !ascending
        ? en
          ? 'Sort ascending'
          : '点击升序排列'
        : en
          ? 'Sort descending'
          : '点击降序排列'
    const critTip = en ? 'Critical hits divided by logged hits' : '暴击记录占命中记录比例'
    return (
      <button
        data-sort={id}
        className={active ? 'accent' : ''}
        aria-pressed={active}
        title={id === 'crits' ? critTip + ' · ' + direction : direction}
        onClick={() => order({ sort: id, ascending: active && !ascending })}
      >
        {title}
        {active && (
          <AscOrDesc
            aria-label={ascending ? (en ? 'Ascending' : '升序') : en ? 'Descending' : '降序'}
          />
        )}
      </button>
    )
  }
  const sums = data.rows.map((row) => contribution(row, m))
  const top = Math.max(1, ...sums)
  const whole = sums.reduce((n, v) => n + v, 0) || 1
  const rowClass = 'raid-row' + (heal ? ' with-shield' : '')
  return (
    <>
      {scope && (
        <DamageFocus
          {...scope}
          selected={selected}
          select={(key) => {
            select(key)
            order({ sort: 'rate', ascending: false })
          }}
          r={r}
          seek={seek}
          pools={f.encounter === 3349}
        />
      )}
      <Trend data={data} m={m} r={r} seek={seek} />
      <div className="roster-toolbar">
        <h2>
          <UsersRound />
          {target ? <span data-raw>{target.name}</span> : '团队成员'}{' '}
          <small>
            {rows.length}
            {word ? '/' + data.rows.length : ''} 人
          </small>
        </h2>
        <div className="grow" />
        <label className="roster-search">
          <Search />
          <input
            value={word}
            onChange={(e) => filter(e.target.value)}
            placeholder="成员或职业"
            aria-label="查找成员或职业"
          />
          {word && (
            <button aria-label="清除成员搜索" onClick={() => filter('')}>
              <X />
            </button>
          )}
        </label>
      </div>
      <div className={rowClass + ' raid-label'}>
        <span>成员</span>
        {heal ? (
          column('share', en ? 'Share with shields' : <span>含盾<wbr />占比</span>)
        ) : (
          <span>{m === 'damage' ? '伤害占比' : '承伤占比'}</span>
        )}
        {column('total', m === 'damage' ? '总伤害' : labels[m])}
        {heal && column('shield', en ? 'Shields' : '护盾')}
        {column('special', bossDamage ? '首领伤害' : heal ? '过量治疗' : '单次峰值')}
        {column('crits', '暴击率')}
        {column('rate', units[m])}
        <span />
      </div>
      {rows.map((row) => {
        const a = row.actor,
          name = r.name(a.id),
          klass = classes[a.spec || 0]?.[0],
          src = classIcon(a.spec)
        return (
          <button
            key={a.id}
            data-member={a.id}
            className={rowClass + ' raid-member'}
            style={{ '--ink': barColor(a) } as CSSProperties}
            title={
              name +
              ' · ' +
              (klass || '未知职业') +
              (row.pet ? ' · 包含召唤物 ' + fmt(row.pet) : '') +
              (!row.shield
                ? ''
                : heal
                  ? (en ? ' · with shields ' : ' · 含护盾 ') + fmt(contribution(row, m))
                  : ' · ' + shieldNote(row.shield))
            }
            onClick={() => choose(a.id)}
          >
            <span className="raider">
              {src ? <img src={src} alt={klass} /> : <UsersRound />}
              <b data-raw style={{ color: nameColor(a) }}>
                {name}
              </b>
            </span>
            <span className="raid-contrib">
              <span>
                <i style={{ width: (100 * row.total) / top + '%' }} />
                {heal && row.shield > 0 && (
                  <i className="is-shield" style={{ width: (100 * row.shield) / top + '%' }} />
                )}
              </span>
              <small>{((100 * contribution(row, m)) / whole).toFixed(1)}%</small>
            </span>
            <span>{fmt(row.total)}</span>
            {heal && <span>{fmt(row.shield)}</span>}
            <span>{fmt(special(row))}</span>
            <span>{row.hits ? (100 * crit(row)).toFixed(1) + '%' : '—'}</span>
            <strong>{speedText.format(row.total / data.duration)}</strong>
            <ChevronRight />
          </button>
        )
      })}
      {!rows.length && <div className="empty">未找到匹配的成员</div>}
      {heal && <div className="board-note">{en ? 'HPS without shields' : '秒疗不含护盾'}</div>}
    </>
  )
}
export const RaidHome = memo(
  function RaidHome(
    props: Common & {
      inactive: boolean
      journal: (zone: string) => void
      demo: boolean
      onHold: (active: boolean) => void
      request?: { pull: string; who?: string; section: Section }
      consumed: () => void
      seek: Seek
      find: (q: Query) => void
      hidden: boolean
    },
  ) {
    const { f, r, seek, find } = props
    const [tab, switchTo] = useState<Section>(() =>
      props.request?.pull === f.id ? props.request.section : 'damage',
    )
    const nav = useNavStrip<HTMLDivElement>(tab + String(language()))
    const [who, select] = useState(() =>
      props.request?.pull === f.id ? props.request.who || '' : '',
    )
    const [target, targetDamage] = useState('')
    const actor = r.actors.get(who)
    const aura = tab === 'aura'
    const supply = tab === 'supplies'
    const loadout = tab === 'loadout'
    const utility = aura || supply || loadout || tab === 'enemies' || tab === 'mana' || tab === 'casts'
    const [lastMetric, rememberMetric] = useState<Metric>('damage')
    const [sonyaOpen, setSonyaOpen] = useState(false)
    const holding = Boolean(sonyaOpen || actor || !['damage', 'heal', 'taken'].includes(tab))
    useEffect(() => {
      props.onHold(holding)
      return () => props.onHold(false)
    }, [holding, props.onHold])
    useEffect(() => {
      if (!props.request || props.inactive) return
      if (props.request.pull === f.id) {
        switchTo(props.request.section)
        select(props.request.who || '')
      }
      props.consumed()
    }, [props.request, props.inactive, f.id])
    const kind = tab === 'death' || tab === 'interrupt' || tab === 'dispel' ? tab : undefined
    const m: Metric = utility ? lastMetric : tab === 'heal' || tab === 'taken' ? tab : 'damage'
    const counts = useMemo(
      () => ({
        interrupt: supportEvents(r, 'interrupt').length,
        dispel: supportEvents(r, 'dispel').length,
        death: r.deaths.length,
      }),
      [r],
    )
    function top() {
      window.scrollTo(0, 0)
    }
    function choose(id: string) {
      select(id)
      top()
    }
    function open(t: Section) {
      const panel = t === 'aura' || t === 'supplies' || t === 'loadout' || t === 'mana' || t === 'casts'
      if (panel) rememberMetric(m)
      switchTo(t)
      if (!panel) select('')
      top()
    }
    return (
      <div className={'raid-home ' + (actor || kind || utility ? 'in-detail' : '')}>
        {!actor && !kind && !utility && <BossList {...props} />}
        <div className="raid-board">
          <div
            {...nav}
            className="record-tabs"
            role="group"
            aria-label={language() ? 'Report sections' : '战报栏目'}
          >
            {(Object.keys(tabs) as Section[]).filter((key) => key !== 'mana').map((key) => {
              const I = iconFor[key],
                active = key === tab || (key === 'supplies' && tab === 'mana')
              return (
                <button
                  key={key}
                  aria-pressed={active}
                  className={key + (active ? ' selected' : '')}
                  onClick={() => open(key)}
                >
                  <I />
                  {key === 'supplies'
                    ? (language() ? 'Supplies & mana' : '补给与回蓝')
                    : language() && key === 'loadout'
                      ? 'Gear'
                      : language() && key === 'casts'
                        ? 'Casts'
                        : tabs[key]}
                  {key === 'damage' || key === 'heal' ? (
                    <small>{units[key]}</small>
                  ) : key === 'death' || key === 'interrupt' || key === 'dispel' ? (
                    <b>{counts[key]}</b>
                  ) : null}
                </button>
              )
            })}
          </div>
          {(supply || tab === 'mana') && (
            <div className="resource-switch" role="group" aria-label={language() ? 'Supplies and mana' : '补给与回蓝'}>
              <button aria-pressed={supply} className="supplies" onClick={() => open('supplies')}>
                <FlaskConical size={16} />{language() ? 'Consumables' : '消耗品'}
              </button>
              <button aria-pressed={tab === 'mana'} className="mana" onClick={() => open('mana')}>
                <Droplets size={16} />{language() ? 'Mana gains' : '回蓝排行'}
              </button>
            </div>
          )}
          {f.encounter === SONYA && !actor && !kind && !utility && (
            <SonyaDesk f={f} r={r} all={props.all} pick={props.pick} seek={seek} hold={setSonyaOpen} />
          )}
          {!actor && !kind && !utility && (
            <GuideStrip f={f} journal={(zone) => props.journal(zone || raidName(f))} />
          )}
          {!actor && !kind && !utility ? (
            <Standings
              key={tab + String(props.hidden)}
              f={f}
              r={r}
              metric={m}
              selected={target}
              select={targetDamage}
              choose={choose}
              seek={seek}
            />
          ) : null}
        </div>
        {tab === 'enemies' && (
          <EnemyReport
            key={f.id + String(props.hidden)}
            f={f} r={r} seek={seek}
            focus={(target) => {
              targetDamage(target)
              open('damage')
            }}
          />
        )}
        {tab === 'casts' && (
          <CastTimelinePanel
            key={f.id + String(props.hidden) + who}
            f={f}
            r={r}
            seek={seek}
            initial={actor?.id}
            back={actor ? () => { switchTo(lastMetric); top() } : undefined}
          />
        )}
        {tab === 'mana' && (
          <ManaPanel
            key={f.id + String(props.hidden) + who}
            f={f} r={r} seek={seek} initial={actor?.id}
            demo={props.demo} hidden={props.hidden}
            back={actor ? () => { switchTo(lastMetric); top() } : undefined}
          />
        )}
        {supply && (
          <Supplies
            key={f.id + String(props.hidden)}
            f={f}
            r={r}
            initial={actor?.id}
            seek={seek}
            find={find}
            auras={(id) => {
              select(id)
              open('aura')
            }}
            back={
              actor
                ? () => {
                    switchTo(lastMetric)
                    top()
                  }
                : undefined
            }
          />
        )}
        {loadout && (
          <LoadoutPanel
            key={f.id + String(props.hidden)}
            f={f}
            r={r}
            initial={actor?.id}
            back={
              actor
                ? () => {
                    switchTo(lastMetric)
                    top()
                  }
                : undefined
            }
          />
        )}
        {aura && (
          <AuraPanel
            key={f.id + String(props.hidden)}
            f={f}
            r={r}
            initial={actor?.id}
            seek={seek}
            find={find}
            supplies={(id) => {
              select(id)
              open('supplies')
            }}
            back={
              actor
                ? () => {
                    switchTo(lastMetric)
                    top()
                  }
                : undefined
            }
          />
        )}
        {actor ? (
          <div hidden={utility}>
            <PlayerReport
              key={f.id + String(props.hidden)}
              f={f}
              r={r}
              actor={actor}
              metric={m}
              auras={() => open('aura')}
              supplies={() => open('supplies')}
              mana={() => open('mana')}
              casts={() => open('casts')}
              loadout={() => open('loadout')}
              select={choose}
              back={() => {
                choose('')
                // Keyboard users go on from the member they looked at.
                requestAnimationFrame(() =>
                  (
                    document.querySelector<HTMLElement>(`[data-member="${CSS.escape(actor.id)}"]`) ??
                    document.querySelector<HTMLElement>('.record-tabs [aria-pressed="true"]')
                  )?.focus({ preventScroll: true }),
                )
              }}
              seek={(t) => seek(t, actor.samples.length ? actor.id : undefined)}
              find={find}
            />
          </div>
        ) : kind ? (
          <RaidRecords key={kind} f={f} r={r} select={choose} kind={kind} seek={seek} find={find} />
        ) : null}
      </div>
    )
  },
  (a, b) => a.inactive && b.inactive && a.f === b.f && a.r === b.r,
)
