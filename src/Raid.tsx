import { useForgetName } from './KeepNames.tsx'
import { memberMatches } from './playerNames.ts'
import { WildSpirits } from './WildSpirits.tsx'
import { WILD_KING } from './wildSpirits.ts'
import { SonyaDesk } from './SonyaDesk.tsx'
import { WipeNote } from './WipeNote.tsx'
import { conclusion } from './conclusion.ts'
import { SONYA } from './sonya.ts'
import { Supplies } from './Supplies.tsx'
import { EnemyReport } from './EnemyReport.tsx'
import { ManaPanel } from './Resources.tsx'
import { CastTimelinePanel } from './CastTimeline.tsx'
import { LoadoutPanel } from './Loadout.tsx'
import { GuideCard } from './Strategy.tsx'
import { AuraPanel } from './Auras.tsx'
import { AbilityIcon } from './Ability.tsx'
import { currentLocale, englishTerm, language } from './locale.ts'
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
  ChevronRight,
  Play,
  UsersRound,
  Skull,
  Search,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  PawPrint,
  X,
  Target,
} from 'lucide-react'
import {
  labels,
  units,
  classes,
  clock,
  describe,
  exportRoster,
  fmt,
  barColor,
  nameColor,
  shieldNote,
  type Roster,
} from './analysis.ts'
import { raidName, classIcon } from './art.ts'
import { abilityName } from './abilityNames.ts'
import {
  bossHealth,
  contribution,
  damageTargets,
  enemyShields,
  teamProfile,
} from './summary.ts'
import { strays, type Metric, type Fight, type LogEvent } from './model.ts'
import type { Query } from './finder.ts'
import type { Section } from './FightHead.tsx'
import { PictureButton } from './PictureDialog.tsx'
import { deathPicture } from './pictureDeath.ts'
import { PlayerReport, RaidRecords } from './PlayerReport.tsx'
import { watchDeath, type Seek } from './watch.ts'
import { crowdLabel, crowdNames, crowds } from './crowds.ts'
import { DeathList } from './DeathList.tsx'
import { deathPacket } from './playerStats.ts'
import { firstLoss } from './reviewRules.ts'
import { Recorder } from './Person.tsx'
import { TimeScale } from './TimeScale.tsx'

const speedText = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
type Profile = ReturnType<typeof teamProfile>

/** The first death with what was hit last, and the way to all of them when there are more. */
function Losses({ f, r, seek, all }: { f: Fight; r: Roster; seek: Seek; all?: () => void }) {
  const en = language()
  const first = useMemo(() => firstLoss(f, r), [f, r])
  const hit = useMemo(() => first && deathPacket(f, first).last, [f, first])
  if (!first) return null
  const member = r.actors.get(first.dst)
  const icon = classIcon(member?.spec)
  const name = r.name(first.dst)
  const spell = hit && abilityName(hit.spell, hit.spellId)
  return (
    <div className="losses">
      <button
        className="first-loss"
        aria-label={
          (en ? 'Replay the death at ' + clock(first.t) + ': ' : '回放 ' + clock(first.t) + ' 的阵亡：') +
          [name, spell].filter(Boolean).join(en ? ', ' : '，')
        }
        onClick={() => watchDeath(seek, r, first)}
      >
        <Skull />
        <time>{clock(first.t)}</time>
        <span>
          <span>
            {icon && <img src={icon} alt="" />}
            <b data-raw style={{ color: member && nameColor(member) }}>
              {name}
            </b>
          </span>
          {hit && (
            <span>
              <AbilityIcon id={hit.spellId} name={hit.spell} kind="damage" size={16} />
              {spell}
            </span>
          )}
        </span>
        <em>
          <Play />
          {en ? 'Replay' : '回放'}
        </em>
      </button>
      {all && r.deaths.length > 1 && (
        <button className="all-losses" onClick={all}>
          {en ? 'All ' + r.deaths.length + ' deaths' : '全部 ' + r.deaths.length + ' 次阵亡'}
          <ChevronRight />
        </button>
      )}
    </div>
  )
}

/** The fight in time: the raid's output per second with the deaths marked on it. */
function Pace({ f, data, m, r, seek, deaths }: {
  f: Fight
  data: Profile
  m: Metric
  r: Roster
  seek: Seek
  /** Opens all of them. Left out where the conclusion of a wipe leads there. */
  deaths?: () => void
}) {
  const en = language()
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
    const points = b.map((v, i) => [((i + 0.5) * 1000) / b.length, 124 - (116 * v) / peak])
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
    <section className="team-trend">
      <div className="team-stat">
        <div>
          <span>
            {en ? 'Raid ' : '团队'}
            {units[m]}
          </span>
          <strong>{speedText.format(data.total / data.duration)}</strong>
        </div>
        <div>
          <span>{m === 'damage' ? '总伤害' : labels[m]}</span>
          <b>{fmt(data.total)}</b>
        </div>
      </div>
      <div
        className="trend-graph"
        ref={graph}
        title="点击图表，跳至此时的站位回放"
        onPointerMove={(e) => track(fraction(e))}
        onPointerLeave={() => track(undefined)}
      >
        <button
          className="trend-seek"
          aria-label={
            (en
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
        <svg viewBox="0 0 1000 124" preserveAspectRatio="none" aria-hidden>
          <path className="scale" d="M0 31H1000 M0 62H1000 M0 93H1000" />
          <path className="area" d={path + ' V124 H0 Z'} />
          <path className="curve" d={path} />
          <path className="base" d="M0 124H1000" />
        </svg>
        <TimeScale duration={data.duration} />
        {crowds(r.deaths, data.duration, width, 24).map((list, i) => {
          const [e] = list
          const many = list.length > 1
          return (
            <button
              key={i}
              className={many ? 'loss-tick is-crowd' : 'loss-tick'}
              style={{ left: Math.min(100, (e.t / data.duration) * 100) + '%' }}
              title={many ? crowdNames(list, r) : clock(e.t, true) + '　' + describe(e, r)}
              aria-label={
                many
                  ? crowdLabel(list)
                  : en
                    ? 'Replay the death at ' + clock(e.t)
                    : '回放 ' + clock(e.t) + ' 的阵亡'
              }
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
            <span className={hover > 0.5 ? 'to-left' : undefined}>
              <time>{clock(hover * data.duration)}</time>
              <b>{speedText.format(data.buckets[idx])}</b>
            </span>
          </div>
        )}
      </div>
      <Losses f={f} r={r} seek={seek} all={deaths} />
      {open && (
        <DeathList {...open} r={r} pick={(e) => watchDeath(seek, r, e)} close={() => show(undefined)} />
      )}
    </section>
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
          className="damage-focus fl-filter"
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

/** The ranking under the tabs, and beside it the fight in time and what to watch on this boss. */
function Overview({
  f,
  r,
  metric: m,
  table,
  choose,
  seek,
  selected,
  select,
  journal,
  deaths,
  enemies,
}: {
  f: Fight
  r: Roster
  metric: Metric
  table: Table
  choose: (id: string) => void
  seek: Seek
  selected: string
  select: (key: string) => void
  journal: (zone?: string) => void
  deaths?: () => void
  enemies: () => void
}) {
  const scope = useMemo(
    () =>
      m === 'damage'
        ? { targets: damageTargets(f, r), health: bossHealth(f, r), shields: enemyShields(f, r) }
        : undefined,
    [f, r, m],
  )
  const target = scope?.targets.groups.find((g) => g.key === selected)
  const data = useMemo(() => teamProfile(f, r, m, target), [f, r, m, target])
  return (
    <div className="raid-board">
      <Standings
        f={f}
        r={r}
        metric={m}
        table={table}
        data={data}
        target={target?.name}
        enemies={enemies}
        choose={choose}
        focus={
          scope &&
          ((sorted) => (
            <DamageFocus
              {...scope}
              selected={selected}
              select={(key) => {
                select(key)
                sorted()
              }}
              r={r}
              seek={seek}
              pools={f.encounter === 3349}
            />
          ))
        }
      />
      <aside className="raid-side">
        <div>
          <Pace f={f} data={data} m={m} r={r} seek={seek} deaths={deaths} />
          <GuideCard f={f} journal={journal} />
        </div>
      </aside>
    </div>
  )
}

type Column = 'share' | 'rate' | 'total' | 'shield' | 'crits' | 'special'
type Order = { sort: Column; ascending: boolean }
type Table = ReturnType<typeof useTable>
/** The search and the order of the member table. They outlast a look at a member and, like the
 * tab, a step to another pull. */
function useTable(r: Roster) {
  const [word, filter] = useState('')
  useForgetName(r, word, () => filter(''))
  const [orders, order] = useState<Partial<Record<Metric, Order>>>({})
  return { word, filter, orders, order: (m: Metric, by: Order) => order({ ...orders, [m]: by }) }
}
type Row = Profile['rows'][number]
const crit = (row: Row) => (row.hits ? row.crits / row.hits : 0)

function Standings({
  f,
  r,
  metric: m,
  table,
  data,
  target,
  enemies,
  choose,
  focus,
}: {
  f: Fight
  r: Roster
  metric: Metric
  table: Table
  data: Profile
  /** The name of the enemy the figures are limited to. */
  target?: string
  enemies: () => void
  choose: (id: string) => void
  /** What narrows the ranking down. It calls back to sort it by rate again. */
  focus?: (sorted: () => void) => ReactNode
}) {
  const en = language()
  const heal = m === 'heal'
  const { word, filter } = table
  const { sort, ascending } = table.orders[m] ?? { sort: heal ? 'share' : 'rate', ascending: false }
  const order = (by: Order) => table.order(m, by)
  const bossDamage = m === 'damage' && !target && f.actors.some((a) => a.kind === 'boss')
  const special = (row: Row) => (bossDamage ? row.boss : heal ? row.excess : row.peak)
  const value = (row: Row) =>
    sort === 'crits'
      ? crit(row)
      : sort === 'special'
        ? special(row)
        : sort === 'shield'
          ? row.shield
          : sort === 'share'
            ? contribution(row, m)
            : row.total
  const isMember = (row: Row) => row.actor.id !== strays
  // The place in the raid's output, whatever the table is sorted by. Damage taken has none.
  const places = useMemo(() => {
    const ranked =
      m === 'taken' ? [] : data.rows.filter((row) => isMember(row) && contribution(row, m) > 0)
    ranked.sort((a, b) => contribution(b, m) - contribution(a, m))
    return new Map(ranked.map((row, i) => [row, i + 1]))
  }, [data, m])
  const fallen = useMemo(() => {
    const times = new Map<string, number[]>()
    for (const e of r.deaths) times.set(e.dst, [...(times.get(e.dst) ?? []), e.t])
    return times
  }, [r])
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
  const tips: Partial<Record<Column, string>> = {
    crits: en ? 'Critical hits divided by logged hits' : '暴击记录占命中记录比例',
    special:
      bossDamage && f.guessed
        ? en
          ? 'No unit has the name of this encounter. The enemies with the most health count as its bosses'
          : '没有与战斗同名的单位，按生命上限最高的敌人计算'
        : undefined,
  }
  function column(id: Column, title: ReactNode) {
    const active = id === sort
    const Direction = ascending ? ArrowUpNarrowWide : ArrowDownWideNarrow
    const next =
      active && !ascending
        ? en
          ? 'Sort ascending'
          : '点击升序排列'
        : en
          ? 'Sort descending'
          : '点击降序排列'
    return (
      <th
        scope="col"
        className={'is-' + id}
        aria-sort={!active ? undefined : ascending ? 'ascending' : 'descending'}
      >
        <button
          data-sort={id}
          title={[tips[id], next].filter(Boolean).join(' · ')}
          onClick={() => order({ sort: id, ascending: active && !ascending })}
        >
          {title}
          {active && <Direction aria-hidden />}
        </button>
      </th>
    )
  }
  const sums = data.rows.map((row) => contribution(row, m))
  const top = Math.max(1, ...sums)
  const whole = sums.reduce((n, v) => n + v, 0) || 1
  return (
    <section className={'raid-table' + (heal ? ' with-shield' : '')}>
      <div className="roster-toolbar">
        <h2>
          <UsersRound />
          {target ? <span data-raw>{target}</span> : '团队成员'}
          <small>
            {rows.filter(isMember).length}
            {word ? '/' + data.rows.filter(isMember).length : ''} 人
          </small>
          {heal && <small>{en ? 'HPS without shields' : '秒疗不含护盾'}</small>}
        </h2>
        {!heal && <button className="enemy-link fl-link" onClick={enemies}>
          <Target />{en ? 'By enemy' : '按敌人查看'}
        </button>}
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
      {focus?.(() => order({ sort: 'rate', ascending: false }))}
      <table>
        <thead>
          <tr className="raid-label">
            <th scope="col">成员</th>
            {heal ? (
              column('share', en ? 'Share with shields' : <span>含盾<wbr />占比</span>)
            ) : (
              <th scope="col" className="is-share">
                {m === 'damage' ? '伤害占比' : '承伤占比'}
              </th>
            )}
            {column('total', m === 'damage' ? '总伤害' : labels[m])}
            {heal && column('shield', en ? 'Shields' : '护盾')}
            {column(
              'special',
              bossDamage ? <>{f.guessed && '≈ '}首领伤害</> : heal ? '过量治疗' : '单次峰值',
            )}
            {column('crits', '暴击率')}
            {column('rate', units[m])}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const a = row.actor,
              name = r.name(a.id),
              klass = classes[a.spec || 0]?.[0],
              src = classIcon(a.spec),
              deaths = fallen.get(a.id)
            const figure = (v: number, id: Column) => (
              <td className={'is-' + id} data-zero={!v || undefined}>
                {fmt(v)}
              </td>
            )
            const member = isMember(row)
            const Name = member ? 'button' : 'span'
            return (
              <tr
                key={a.id}
                data-member={member ? a.id : undefined}
                className="raid-member"
                style={{ '--ink': barColor(a) } as CSSProperties}
                title={
                  !member
                    ? en
                      ? 'The log does not name the owners of these pets'
                      : '日志未记录这些宠物的主人'
                    : name +
                      ' · ' +
                      (klass || '未知职业') +
                      (row.pet ? ' · 包含召唤物 ' + fmt(row.pet) : '') +
                      (!row.shield
                        ? ''
                        : heal
                          ? (en ? ' · with shields ' : ' · 含护盾 ') + fmt(contribution(row, m))
                          : ' · ' + shieldNote(row.shield))
                }
                onClick={member ? () => choose(a.id) : undefined}
              >
                <th scope="row">
                  <Name className="raider">
                    <i>{places.get(row)}</i>
                    {!member ? <PawPrint /> : src ? <img src={src} alt={klass} /> : <UsersRound />}
                    <span>
                      <b data-raw style={{ color: nameColor(a) }}>
                        {name}
                      </b>
                      <Recorder r={r} id={a.id} />
                      {deaths && (
                        // Whoever falls in the last seconds lost no output by it.
                        <span className={'fell' + (f.duration - deaths[0] > 15 ? ' is-early' : '')}>
                          <Skull aria-hidden />
                          {en && 'Died '}
                          {clock(deaths[0])}
                          {!en && ' 阵亡'}
                          {deaths.length > 1 && ' ×' + deaths.length}
                        </span>
                      )}
                    </span>
                  </Name>
                </th>
                <td className="is-share" data-zero={!contribution(row, m) || undefined}>
                  <span className="raid-contrib">
                    <span>
                      <i style={{ width: (100 * row.total) / top + '%' }} />
                      {heal && row.shield > 0 && (
                        <i className="is-shield" style={{ width: (100 * row.shield) / top + '%' }} />
                      )}
                    </span>
                    <small>{((100 * contribution(row, m)) / whole).toFixed(1)}%</small>
                  </span>
                </td>
                {figure(row.total, 'total')}
                {heal && figure(row.shield, 'shield')}
                {figure(special(row), 'special')}
                <td className="is-crits" data-zero={!row.hits || undefined}>
                  {row.hits ? (100 * crit(row)).toFixed(1) + '%' : '—'}
                </td>
                <td className="is-rate" data-zero={!row.total || undefined}>
                  <strong>{speedText.format(row.total / data.duration)}</strong>
                  <ChevronRight aria-hidden visibility={member ? undefined : 'hidden'} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {!rows.length && <div className="empty">未找到匹配的成员</div>}
    </section>
  )
}
/** Back in the table, keyboard users go on from the member they looked at. Whoever stands below
 * the window comes into view. */
export const toMember = (id: string) =>
  requestAnimationFrame(() => {
    const row =
      document.querySelector<HTMLElement>(`[data-member="${CSS.escape(id)}"] button`) ??
      document.querySelector<HTMLElement>('.record-tabs [aria-selected="true"]')
    row?.focus({ preventScroll: true })
    row?.scrollIntoView({ block: 'nearest' })
  })
export const RaidHome = memo(
  function RaidHome(props: {
    f: Fight
    r: Roster
    all: Fight[]
    /** The attempt before a wipe. */
    before?: Fight
    pick: (id: string) => void
    review: () => void
    inactive: boolean
    /** The open tab, the member who is open on it and the metric the member page shows. */
    section: Section
    metric: Metric
    who: string
    at?: { time: number }
    open: (section: Section, who?: string, time?: number) => void
    select: (who: string) => void
    journal: (zone: string) => void
    demo: boolean
    onHold: (active: boolean) => void
    seek: Seek
    find: (q: Query) => void
    hidden: boolean
  }) {
    const { f, r, seek, find, section, who, select, hidden } = props
    const [aimed, aim] = useState<{ f: Fight; key: string }>()
    const table = useTable(r)
    const actor = r.actors.get(who)
    const aura = section === 'aura'
    const supply = section === 'supplies'
    const loadout = section === 'loadout'
    const mana = section === 'mana'
    const utility = aura || supply || loadout || mana || section === 'enemies' || section === 'casts'
    const [mechanicOpen, setMechanicOpen] = useState(false)
    const kind = section === 'death' || section === 'interrupt' || section === 'dispel' ? section : undefined
    const overview = !actor && !kind && !utility
    const en = language()
    const told = useMemo(() => (f.result === 'wipe' ? conclusion(f, r, en) : undefined), [f, r, en])
    const holding = mechanicOpen || !overview
    useEffect(() => {
      props.onHold(holding)
      return () => props.onHold(false)
    }, [holding, props.onHold])
    const m: Metric = kind ? 'damage' : props.metric
    const top = () => window.scrollTo(0, 0)
    function choose(id: string) {
      select(id)
      top()
    }
    function open(section: Section, who?: string, time?: number) {
      props.open(section, who, time)
      top()
    }
    const target = (key: string) => aim({ f, key })
    const back = actor ? () => { props.open(props.metric, who); top() } : undefined
    return (
      <div
        className="raid-home"
        id="report-page"
        role="tabpanel"
        aria-labelledby={'tab-' + (mana ? 'supplies' : section)}
      >
        {overview && told && (
          <WipeNote told={told} f={f} r={r} all={props.all} before={props.before} review={props.review}
            deaths={(time) => open('death', '', time)} seek={seek} />
        )}
        {overview && f.encounter === WILD_KING && (
          <WildSpirits key={f.id} f={f} r={r} all={props.all} pick={props.pick} seek={seek} hold={setMechanicOpen} />
        )}
        {overview && f.encounter === SONYA && (
          <SonyaDesk key={f.id} f={f} r={r} all={props.all} pick={props.pick} seek={seek} hold={setMechanicOpen} />
        )}
        {overview && (
          <Overview
            key={f.id + section}
            f={f}
            r={r}
            metric={m}
            table={table}
            selected={aimed?.f === f ? aimed.key : ''}
            select={target}
            choose={choose}
            seek={seek}
            journal={(zone) => props.journal(zone || raidName(f))}
            deaths={told ? undefined : () => open('death')}
            enemies={() => open('enemies')}
          />
        )}
        {section === 'enemies' && (
          <EnemyReport
            key={f.id}
            f={f} r={r} demo={props.demo} seek={seek} find={find}
            initial={{
              direction: m === 'taken' ? 'taken' : 'damage',
              key: m === 'damage' && aimed?.f === f ? aimed.key : undefined,
            }}
            focus={(key) => {
              target(key)
              open('damage')
            }}
          />
        )}
        {section === 'casts' && (
          <CastTimelinePanel
            key={who}
            f={f}
            r={r}
            seek={seek}
            initial={actor?.id}
            at={props.at}
            hidden={hidden}
            back={props.at ? undefined : back}
            showDeath={(e) => open('death', '', e.t)}
          />
        )}
        {mana && (
          <ManaPanel
            key={f.id + who}
            f={f} r={r} seek={seek} initial={actor?.id}
            demo={props.demo} hidden={hidden} open={open}
            back={back}
          />
        )}
        {supply && (
          <Supplies
            key={f.id}
            f={f}
            r={r}
            open={open}
            initial={actor?.id}
            hidden={hidden}
            seek={seek}
            find={find}
            auras={(id) => {
              select(id)
              open('aura')
            }}
            back={back}
          />
        )}
        {loadout && (
          <LoadoutPanel key={f.id} f={f} r={r} initial={actor?.id} hidden={hidden} back={back} />
        )}
        {aura && (
          <AuraPanel
            key={f.id}
            f={f}
            r={r}
            initial={actor?.id}
            seek={seek}
            find={find}
            supplies={(id) => {
              select(id)
              open('supplies')
            }}
            back={back}
          />
        )}
        {actor ? (
          <div hidden={utility}>
            <PlayerReport
              key={f.id}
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
                toMember(actor.id)
              }}
              seek={(t) => seek(t, actor.samples.length ? actor.id : undefined)}
              find={find}
            />
          </div>
        ) : null}
        {kind && (
          // Whoever is opened from the list covers it. It keeps its filters and what was picked.
          <div hidden={!!actor}>
            <RaidRecords
              key={f.id + kind}
              f={f}
              r={r}
              select={choose}
              kind={kind}
              seek={seek}
              find={find}
              at={props.at}
              healing={(e) => open('casts', e.dst, e.t)}
              picture={(e) => (
                <PictureButton
                  className="pr-picture"
                  hidden={r.hidden}
                  demo={props.demo}
                  draw={(setting, keep) =>
                    deathPicture(f, exportRoster(f, r, keep), e, props.all, currentLocale(), setting, keep)
                  }
                />
              )}
            />
          </div>
        )}
      </div>
    )
  },
  (a, b) => a.inactive && b.inactive && a.f === b.f && a.r === b.r,
)
