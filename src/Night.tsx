import { EnemyPortrait } from './EnemyPortrait.tsx'
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Clock3,
  Download,
  Search,
  Swords,
  HeartPulse,
  FlaskConical,
  Target,
  X,
} from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { classIcon } from './art.ts'
import { downloadCsv } from './csv.ts'
import { memberMatches } from './playerNames.ts'
import { supplyName } from './supplyReport.ts'
import { clock, fightLength, fmt, nameColor, playerNames } from './analysis.ts'
import { InstanceArt } from './InstanceBook.tsx'
import { encounterEntry } from './catalog.ts'
import { currentLocale } from './locale.ts'
import { useNavStrip } from './NavStrip.tsx'
import { progressNote } from './progress.ts'
import {
  bossLabel,
  dayLabel,
  duration,
  moment,
  nightReport,
  nights,
  nightText,
  partNames,
  reachText,
  resetKey,
  zoneLabel,
  type KillRow,
  type KillStats,
  type Night,
  type NightBoss,
  type NightPull,
} from './night.ts'
import type { Book } from './storage.ts'

type Open = (id: string) => void
/** Any pull of a night, and when the latest night began at that time. A choice holds until a
 * newer night is there. */
export type NightChoice = { started: string; latest: number }
const outcomes = {
  kill: { Icon: Check, zh: '击杀', en: 'Killed', pull: 'Kill' },
  wipe: { Icon: X, zh: '未击杀', en: 'Not killed', pull: 'Wipe' },
  partial: { Icon: Target, zh: '未结束', en: 'Incomplete', pull: 'Incomplete' },
}
const inferred = (en: boolean) => (en ? ' (inferred)' : '（推定）')
const count = (n: number, word: string, en: boolean) =>
  n + (en ? ' ' + word + (n === 1 ? '' : 's') : ' 次')
const hour = (ms: number) => new Date(ms).toISOString().slice(11, 16)
// Hours of wipes on one boss do not fit the minutes and seconds of a single fight.
const spent = (seconds: number) =>
  seconds < 3600 ? clock(seconds) : Math.floor(seconds / 3600) + ':' + clock(seconds % 3600)

/** Large figures with small units, from the same words as the copied text. */
function Measure({ text }: { text: string }) {
  return text
    .split(/(\d+)/)
    .map((part, i) => (i % 2 ? part : part && <small key={i}>{part}</small>))
}

function Head({
  night,
  text,
  demo,
  en,
  older,
  newer,
}: {
  night: Night
  text: string
  demo: boolean
  en: boolean
  older?: () => void
  newer?: () => void
}) {
  // Another night or a new pull is another text and starts over.
  const [last, show] = useState<{ text: string; copied: boolean }>()
  const { copied } = last?.text === text ? last : {}
  const button = useRef<HTMLButtonElement>(null)
  const time = (zone: Night['zones'][number]) => zone.bosses.reduce((sum, b) => sum + b.seconds, 0)
  const main = night.zones.reduce((a, b) => (time(b) > time(a) ? b : a))
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      show({ text, copied: true })
      setTimeout(() => show(undefined), 2100)
    } catch {
      show({ text, copied: false })
    }
  }
  const close = () => {
    show(undefined)
    button.current?.focus()
  }
  return (
    <>
      <div className="raid-banner nt-head">
        <InstanceArt zone={main.zone} wide />
        <div className="banner-content">
          <div className="raid-name">
            <div className="raid-crumb">
              {night.zones.map(({ zone }) => (
                <span key={zone}>{zoneLabel(zone, en)}</span>
              ))}
              {demo && <em>{en ? 'Demo' : '演示'}</em>}
            </div>
            <div className="boss-name">
              <h1 aria-live="polite">
                <time dateTime={night.date}>{dayLabel(night.date, currentLocale())}</time>
              </h1>
              {(older || newer) && (
                <span className="nt-switch">
                  <button
                    title={en ? 'Previous session' : '上一次活动'}
                    aria-label={en ? 'Previous session' : '上一次活动'}
                    disabled={!older}
                    onClick={older}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    title={en ? 'Next session' : '下一次活动'}
                    aria-label={en ? 'Next session' : '下一次活动'}
                    disabled={!newer}
                    onClick={newer}
                  >
                    <ChevronRight />
                  </button>
                </span>
              )}
            </div>
            <div className="when">
              <span>
                <Clock3 />
                {hour(night.from)} – {hour(night.to)}
              </span>
            </div>
          </div>
          <div className="grow" />
          <button ref={button} className="nt-copy" onClick={copy}>
            {copied ? <Check /> : <ClipboardCopy />}
            {copied ? (en ? 'Copied' : '已复制') : en ? 'Copy text' : '复制文字'}
          </button>
        </div>
      </div>
      {copied === false && (
        <div className="nt-manual">
          <textarea
            readOnly
            autoFocus
            rows={text.split('\n').length + 1}
            value={text}
            aria-label={en ? 'Copy this text' : '复制以下内容'}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close()
            }}
          />
          <button title={en ? 'Close' : '关闭'} aria-label={en ? 'Close' : '关闭'} onClick={close}>
            <X />
          </button>
        </div>
      )}
    </>
  )
}

function Totals({ night, en }: { night: Night; en: boolean }) {
  const parts = night.parts.filter((part) => part.percent)
  const name = (key: (typeof parts)[number]['key']) => partNames[key][en ? 1 : 0]
  const boss = night.parts.find((part) => part.key === 'boss')!
  const unlogged = night.unlogged
    .map(({ from, to }) => hour(from) + ' – ' + hour(to))
    .join(en ? ', ' : '、')
  const title = (key: string) => (key === 'missing' ? unlogged : undefined)
  return (
    <section className="nt-totals" aria-label={en ? 'Summary' : '概况'}>
      <dl>
        <div>
          <dt>{en ? 'Bosses killed' : '击杀首领'}</dt>
          <dd>
            {night.wins}
            {night.total && <small> / {night.total}</small>}
          </dd>
        </div>
        <div>
          <dt>{night.resets.length || night.emptyResets.length
            ? en ? 'Counted pulls' : '有效开怪' : en ? 'Pulls' : '开怪'}</dt>
          <dd>
            {night.pulls.length}
            {!en && <small> 次</small>}
          </dd>
        </div>
        <div>
          <dt>{en ? 'Length' : '全程'}</dt>
          <dd>
            <Measure text={duration(night.minutes, en)} />
          </dd>
        </div>
        <div>
          <dt>{en ? 'In boss fights' : '首领战'}</dt>
          <dd>
            <Measure text={duration(boss.minutes, en)} />
          </dd>
        </div>
      </dl>
      <div className="nt-bar" aria-hidden="true">
        {parts.map(({ key, percent }) => (
          <i key={key} data-part={key} title={title(key)} style={{ flexGrow: percent }} />
        ))}
      </div>
      <ul
        className="nt-parts"
        aria-label={en ? 'Time' : '时间'}
        data-many={parts.length > 3 ? '' : undefined}
      >
        {parts.map(({ key, percent, minutes }) => (
          <li key={key} data-part={key} title={title(key)} style={{ flexBasis: percent + '%' }}>
            <span>
              {name(key)} <b>{percent}%</b>
            </span>
            <small>{duration(minutes, en)}</small>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Pulls({ pulls, en, open }: { pulls: NightPull[]; en: boolean; open: Open }) {
  const strip = useNavStrip<HTMLDivElement>('')
  return (
    <div
      {...strip}
      className="nt-pulls"
      role="toolbar"
      aria-label={en ? 'Pulls' : '每次开怪'}
      style={{ '--pulls': pulls.length } as CSSProperties}
    >
      {pulls.map(({ fight, reach }, i) => {
        const { result } = fight
        const { pull, zh } = outcomes[result as NightBoss['state']]
        const known = result === 'kill' || !!reach
        const label = [
          en ? 'Pull ' + (i + 1) : '第 ' + (i + 1) + ' 次',
          (en ? pull : zh) + (fight.inferred ? inferred(en) : ''),
          fightLength(fight.duration, en),
          ...(reach ? [progressNote(reach, en)] : []),
        ].join(' · ')
        return (
          <button
            key={fight.id}
            data-pull={fight.id}
            data-result={result}
            title={label}
            aria-label={label}
            tabIndex={i === pulls.length - 1 ? 0 : -1}
            onClick={() => open(fight.id)}
          >
            <i
              data-unknown={known ? undefined : ''}
              style={known ? { height: 100 * (reach ? 1 - reach.rest / reach.of : 1) + '%' } : undefined}
            >
              {result === 'kill' && <Check />}
            </i>
          </button>
        )
      })}
    </div>
  )
}

function BossLine({ row, en, open }: { row: NightBoss; en: boolean; open: Open }) {
  const { pulls, state, best } = row
  const { Icon, zh, en: english } = outcomes[state]
  const last = pulls[pulls.length - 1].fight
  const kills = pulls.filter(({ fight }) => fight.result === 'kill')
  const guess = !!kills.length && kills.every(({ fight }) => fight.inferred)
  return (
    <li
      className="nt-boss"
      data-encounter={last.encounter}
      data-state={state}
      data-long={pulls.length > 3 ? '' : undefined}
    >
      <EnemyPortrait className="boss-image" fight={last} />
      <div className="nt-who">
        <button
          className="nt-name"
          title={en ? 'Open the last pull' : '打开最后一次'}
          onClick={() => open(last.id)}
        >
          {bossLabel(row, en)}
        </button>
        <span className="nt-result">
          <span>
            <Icon />
            {(en ? english : zh) + (guess ? inferred(en) : '')}
          </span>
          {(best || state !== 'kill') && (
            <b>
              {state === 'kill' && (en ? 'then ' : '之后')}
              {best ? reachText(best.reach!, en) : (en ? 'lowest ' : '最低 ') + '—'}
            </b>
          )}
        </span>
      </div>
      <span className="nt-count">
        <Measure text={count(pulls.length, 'pull', en)} />
      </span>
      <Pulls pulls={pulls} en={en} open={open} />
      <span className="nt-spent">{spent(row.seconds)}</span>
    </li>
  )
}

function Items({ items, en, limit }: { items: Map<number, number>; en: boolean; limit?: number }) {
  const sorted = [...items].sort((a, b) => b[1] - a[1] || a[0] - b[0])
  const visible = limit ? sorted.slice(0, limit) : sorted
  const rest = sorted.length - visible.length
  return (
    <ul className="nt-items">
      {visible.map(([id, n]) => {
        const label = supplyName(id, en)
        return (
          <li key={id} title={label + ' ×' + n}>
            <AbilityIcon id={id} name={label} size={18} />
            <span>{label}</span>
            <b>×{n}</b>
          </li>
        )
      })}
      {rest > 0 && (
        <li
          className="nt-items-more"
          title={sorted
            .slice(visible.length)
            .map(([id, n]) => supplyName(id, en) + ' ×' + n)
            .join(en ? ', ' : '、')}
        >
          +{rest}
        </li>
      )}
    </ul>
  )
}

function pullName(f: { started: string; encounter: number; name: string }, en: boolean) {
  const boss = encounterEntry(f.encounter)
  return f.started.slice(11, 19) + ' · ' + (boss ? en ? boss.nameEn : boss.name : f.name)
}

function Resets({ night, en, open, toggle }: {
  night: Night; en: boolean; open: Open; toggle: (key: string) => void
}) {
  const { resets, emptyResets, pulls } = night
  if (!resets.length && !emptyResets.length) return null
  const excluded = resets.filter((f) => !pulls.includes(f)).length
  const labels = [
    resets.length && (en ? `Suspected resets · ${excluded} excluded` : `疑似重置 · 已排除 ${excluded} 次`),
    emptyResets.length && (en ? count(emptyResets.length, 'instant reset', true) : `瞬间重置 ${emptyResets.length} 次`),
  ]
  return <details className="nt-notes nt-resets">
    <summary>{labels.filter(Boolean).join(' · ')}</summary>
    {resets.length > 0 && <p>{en
      ? 'Short failed pulls with no recorded damage or deaths. Open the original report or count a pull in this summary.'
      : '短时间内结束，未记录到有效伤害或死亡。可打开原战报核对，也可恢复计入今日总结。'}</p>}
    <ul>
      {resets.map((f) => {
        const restored = pulls.includes(f)
        return <li key={f.id}>
          <button className="nt-link" data-pull={restored ? undefined : f.id} onClick={() => open(f.id)}>
            {pullName(f, en)} · {f.duration.toFixed(3)} {en ? 's' : '秒'}
          </button>
          <button className="nt-restore" onClick={() => toggle(resetKey(f))}>
            {restored ? en ? 'Exclude again' : '撤销计入' : en ? 'Count this pull' : '恢复计入'}
          </button>
        </li>
      })}
      {emptyResets.map((f) => <li key={f.started + f.encounter}>
        <span>{pullName(f, en)} · {Math.round(f.duration * 1000)} ms</span>
        <span>{en ? 'No combat events' : '无战斗事件'}</span>
      </li>)}
    </ul>
  </details>
}

function KillNotes({
  pulls,
  stats,
  scope,
  en,
  open,
}: {
  pulls: Night['pulls']
  stats: KillStats
  scope: 'kills' | 'all'
  en: boolean
  open: Open
}) {
  const { inferred, shared } = stats
  if (!inferred && !shared.length) return null
  const labels = [
    inferred && (en ? `${inferred} inferred` : `含 ${inferred} 场推定`),
    shared.length && (en ? 'Overlapping events counted once' : '重叠事件已去重'),
  ]
  const link = (f: Night['pulls'][number]) =>
    <button className="nt-link" onClick={() => open(f.id)}>{pullName(f, en)}</button>
  const inferredPulls = pulls.filter(
    (f) => f.inferred && (scope === 'all' ? f.result !== 'pack' : f.result === 'kill'),
  )
  return <details className="nt-notes nt-kill-notes">
    <summary>{labels.filter(Boolean).join(' · ')}</summary>
    <ul>
      {inferredPulls.map((f) => <li key={f.id}>
        {link(f)}
        <span>{en ? 'Inferred from boss deaths. No end marker.' : '缺少结束标记，根据首领死亡推定击杀。'}</span>
      </li>)}
      {shared.map(({ first, second, damage, heal, shield, uses }) => <li key={first.id + second.id}>
        <div>{link(first)} + {link(second)}</div>
        <span>{en
          ? `Duplicates removed · Damage ${fmt(damage)} · Effective healing ${fmt(heal + (shield || 0))}`
          : `已扣除重复 · 伤害 ${fmt(damage)} · 有效治疗 ${fmt(heal + (shield || 0))}`}
          {uses > 0 && (en ? ` · Consumables ${uses}` : ` · 消耗品 ${uses} 次`)}
        </span>
      </li>)}
    </ul>
  </details>
}

type SortKey = 'name' | 'fights' | 'damage' | 'boss' | 'heal' | 'uses'
const metricValue = (m: KillRow, key: 'damage' | 'boss' | 'heal' | 'uses') =>
  key === 'heal' ? m.heal + m.shield : m[key]

type Scope = 'kills' | 'all'
function Kills({ night, hidden, en, open, activeScope, setScope }: {
  night: Night; hidden: boolean; en: boolean; open: Open
  activeScope: Scope; setScope: (scope: Scope) => void
}) {
  const hasKills = night.kills.count > 0
  const stats = activeScope === 'kills' ? night.kills : night.allPulls
  const [detail, select] = useState<SortKey>()
  const [asc, setAsc] = useState(false)
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<string>()
  const healingTotal = stats.heal + stats.shield
  const columns = [
    ['damage', activeScope === 'kills' ? (en ? 'Damage in kills' : '击杀战总伤害') : (en ? 'Total damage' : '全部场次总伤害'), Swords],
    ['boss', en ? 'To bosses only' : '其中对首领本体', Target],
    ['heal', stats.shield ? (en ? 'Healing + shields' : '有效治疗（含盾）') : (en ? 'Effective healing' : '有效治疗'), HeartPulse],
    ['uses', en ? 'Consumables used' : '消耗品使用次数', FlaskConical],
  ] as const
  const names = useMemo(() => playerNames(stats.members.map((m) => m.actor), hidden), [stats.members, hidden])
  const rankKey = detail && detail !== 'name' && detail !== 'fights' ? detail : 'damage'
  const filtered = useMemo(() => {
    const q = query.trim()
    return q
      ? stats.members.filter((m) => memberMatches(names.get(m.actor.id) || '', q))
      : stats.members
  }, [stats.members, names, query])
  const rows = useMemo(() => {
    if (!detail) return []
    const dir = asc ? 1 : -1
    return [...filtered].sort((a, b) => {
      if (detail === 'name')
        return dir * (names.get(a.actor.id) || '').localeCompare(names.get(b.actor.id) || '')
      if (detail === 'fights') return dir * (a.fights - b.fights) || b.damage - a.damage
      return dir * (metricValue(a, detail) - metricValue(b, detail))
    })
  }, [filtered, detail, asc, names])
  const top =
    detail && detail !== 'name' && detail !== 'fights'
      ? Math.max(0, ...filtered.map((m) => metricValue(m, detail)))
      : 0
  const pickSort = (key: SortKey) => {
    if (detail === key) setAsc((v) => !v)
    else {
      select(key)
      setAsc(key === 'name')
    }
  }
  const prepSummary = (['flask', 'elixir', 'food'] as const).flatMap((kind, i) => {
    const n = stats.prep.known[kind]
    const label = (en ? ['Flask', 'Elixir', 'Food'] : ['合剂', '药剂', '食物'])[i]
    return n ? [label + ' ' + Math.round(100 * stats.prep[kind] / n) + '%'] : []
  })
  const exportCsv = () => {
    const list = detail ? rows : [...stats.members].sort((a, b) => b.damage - a.damage)
    const header = en
      ? ['Member', activeScope === 'kills' ? 'Kills' : 'Pulls', 'Damage', 'Boss damage', 'Effective healing', 'Shields', 'Healing + shields', 'Consumables', 'Flask pulls', 'Elixir pulls', 'Food pulls']
      : ['成员', activeScope === 'kills' ? '击杀场次' : '参与场次', '总伤害', '首领本体', '有效治疗', '护盾吸收', '含盾总治疗', '战斗消耗品', '合剂场次', '药剂场次', '食物场次']
    downloadCsv(
      `ForeverLens-${night.date}-${activeScope}.csv`,
      [
        header,
        ...list.map((m) => [
          names.get(m.actor.id) || '',
          m.fights,
          m.damage,
          m.boss,
          m.heal,
          m.shield,
          m.heal + m.shield,
          m.uses,
          m.prep.flask,
          m.prep.elixir,
          m.prep.food,
        ]),
      ],
    )
  }
  const cardValue = (key: 'damage' | 'boss' | 'heal' | 'uses') =>
    key === 'heal' ? healingTotal : stats[key]
  return <section className="nt-kills" aria-labelledby="nt-kill-heading">
    <div className="nt-zone">
      <h2 id="nt-kill-heading">
        {activeScope === 'kills'
          ? en ? 'Kill totals' : '击杀统计'
          : en ? 'All boss pulls' : '全部首领战统计'}
        <span>
          {activeScope === 'kills'
            ? en ? count(stats.count, 'kill', true) : stats.count + ' 场'
            : en ? count(stats.count, 'pull', true) : stats.count + ' 场'}
        </span>
      </h2>
      <div className="nt-scope-bar">
        {hasKills && night.allPulls.count > night.kills.count && (
          <div className="nt-scope" role="group" aria-label={en ? 'Summary scope' : '统计口径'}>
            <button
              type="button"
              aria-pressed={activeScope === 'kills'}
              onClick={() => setScope('kills')}
            >
              {en ? `Kills (${night.kills.count})` : `仅击杀 (${night.kills.count})`}
            </button>
            <button
              type="button"
              aria-pressed={activeScope === 'all'}
              onClick={() => setScope('all')}
            >
              {en ? `All pulls (${night.allPulls.count})` : `全部场次 (${night.allPulls.count})`}
            </button>
          </div>
        )}
        <button className="nt-more" aria-expanded={!!detail} onClick={() => select(detail ? undefined : 'damage')}>
          {detail ? en ? 'Collapse' : '收起明细' : en ? 'View members' : '查看成员'}
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
    <div className="nt-measures">
      {columns.map(([key, label, Icon]) => <button key={key} aria-pressed={detail === key}
        onClick={() => {
          if (detail === key) select(undefined)
          else { select(key); setAsc(false) }
        }}>
        <span><Icon size={16} />{label}</span>
        <b>{fmt(cardValue(key))}</b>
        {key === 'heal' && stats.shield > 0 && (
          <small className="nt-sub">
            {en ? `Incl. ${fmt(stats.shield)} shields` : `含护盾 ${fmt(stats.shield)}`}
          </small>
        )}
        {key === 'uses' && prepSummary.length > 0 && (
          <small className="nt-sub">
            {en ? 'Pre-pull · ' : '战前覆盖 · '}{prepSummary.join(' · ')}
          </small>
        )}
      </button>)}
    </div>
    {detail && <div className="nt-detail">
      <div className="nt-detail-bar">
        <label className="nt-find">
          <Search size={14} />
          <input
            type="search"
            value={query}
            placeholder={en ? 'Filter members…' : '搜索成员…'}
            aria-label={en ? 'Filter members' : '搜索成员'}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <span className="grow" />
        <button type="button" className="nt-csv" onClick={exportCsv}>
          <Download size={14} />
          {en ? 'Export CSV' : '导出 CSV'}
        </button>
      </div>
      {(stats.items.size > 0 || stats.prep.items.size > 0) && (
        <details className="nt-items-fold" open={detail === 'uses'}>
          <summary>
            {en
              ? `Item breakdown · ${stats.items.size} in-combat · ${stats.prep.items.size} pre-pull`
              : `消耗品与战前汇总 · 战中 ${stats.items.size} 种 · 战前合剂/药剂/食物 ${stats.prep.items.size} 种`}
          </summary>
          {stats.items.size > 0 && (
            <div className="nt-items-group">
              <h4>{en ? 'In-combat consumables' : '战斗中使用'}</h4>
              <Items items={stats.items} en={en} />
            </div>
          )}
          {stats.prep.items.size > 0 && (
            <div className="nt-items-group">
              <h4>{en ? 'Pre-pull flasks, elixirs & food (player-pulls)' : '战前合剂 / 药剂 / 食物（按人次场数）'}</h4>
              <Items items={stats.prep.items} en={en} />
            </div>
          )}
        </details>
      )}
      <div className="nt-scroll">
        <table>
          <thead><tr>
            <th scope="col" aria-sort={detail === 'name' ? (asc ? 'ascending' : 'descending') : undefined}>
              <button onClick={() => pickSort('name')}>
                {en ? 'Member' : '成员'}{detail === 'name' && (asc ? ' ↑' : ' ↓')}
              </button>
            </th>
            <th scope="col" aria-sort={detail === 'fights' ? (asc ? 'ascending' : 'descending') : undefined}>
              <button onClick={() => pickSort('fights')}>
                {activeScope === 'kills' ? (en ? 'Kills' : '场次') : (en ? 'Pulls' : '场次')}
                {detail === 'fights' && (asc ? ' ↑' : ' ↓')}
              </button>
            </th>
            {columns.map(([key, label]) => <th key={key} scope="col" aria-sort={key === detail ? (asc ? 'ascending' : 'descending') : undefined}>
              <button onClick={() => pickSort(key)}>{label}{key === detail && (asc ? ' ↑' : ' ↓')}</button>
            </th>)}
          </tr></thead>
          <tbody>{rows.map((m) => {
            const icon = classIcon(m.actor.spec)
            const who = names.get(m.actor.id) || ''
            const openRow = expanded === m.actor.id
            const healTip = m.shield > 0
              ? (en
                  ? `Effective healing ${fmt(m.heal)} + Shields ${fmt(m.shield)}`
                  : `有效治疗 ${fmt(m.heal)} + 护盾 ${fmt(m.shield)}`)
              : undefined
            const prepBadges = [
              m.prep.flask > 0 && (en ? 'Flask ' : '合剂 ') + m.prep.flask + '/' + m.prep.known.flask,
              m.prep.elixir > 0 && (en ? 'Elixir ' : '药剂 ') + m.prep.elixir + '/' + m.prep.known.elixir,
              m.prep.food > 0 && (en ? 'Food ' : '食物 ') + m.prep.food + '/' + m.prep.known.food,
            ].filter(Boolean) as string[]
            return <tr key={m.actor.id}>
              <th scope="row">
                <span className="nt-person" style={{ color: nameColor(m.actor) }} title={who}>
                  {icon && <img className="nt-class" src={icon} alt="" />}
                  <span data-raw="name">{who}</span>
                </span>
                {detail === 'uses' && prepBadges.length > 0 && (
                  <div className="nt-prep-tags">
                    {prepBadges.map((b) => <span key={b}>{b}</span>)}
                  </div>
                )}
              </th>
              <td>{m.fights}</td>
              {columns.map(([key]) => {
                const value = metricValue(m, key)
                return <td
                  key={key}
                  className={key === rankKey && detail === key ? 'nt-ranked' : ''}
                  title={key === 'heal' ? healTip : undefined}
                >
                  {key === detail && !!top && <i aria-hidden="true" style={{ width: (100 * value) / top + '%' }} />}
                  {key === 'uses' && m.uses > 0 ? (
                    <div className="nt-use-cell">
                      <button
                        type="button"
                        className="nt-use-toggle"
                        aria-expanded={openRow}
                        onClick={() => setExpanded(openRow ? undefined : m.actor.id)}
                      >
                        {fmt(value)}
                      </button>
                      {openRow ? (
                        <Items items={m.items} en={en} />
                      ) : (
                        detail === 'uses' && <Items items={m.items} en={en} limit={3} />
                      )}
                    </div>
                  ) : fmt(value)}
                </td>
              })}
            </tr>
          })}</tbody>
        </table>
      </div>
    </div>}
    <p>{activeScope === 'kills'
      ? (en
          ? 'Kills only. Excludes trash pulls and wipes. Healing includes shields (matching fight overview). In-combat consumables exclude active gear; pre-pull flasks, elixirs and food are shown separately.'
          : '仅统计击杀场次，不含独立小怪与未击杀场次。治疗含护盾吸收（与单场总览一致）；战斗消耗品不含装备主动效果，战前合剂/药剂/食物单独统计。')
      : (en
          ? 'Includes all counted boss pulls (kills and wipes), excluding trash and excluded resets. Healing includes shields. Overlapping events are counted once.'
          : '包含本晚全部有效首领战（含未击杀与击杀），不含独立小怪与已排除重置。治疗含护盾吸收，重叠事件自动去重。')}
    </p>
    <KillNotes pulls={night.pulls} stats={stats} scope={activeScope} en={en} open={open} />
  </section>
}

const restoredKey = 'foreverlens.countedPulls'
function readRestored() {
  try {
    const value = JSON.parse(localStorage.getItem(restoredKey) || '[]')
    if (Array.isArray(value)) return new Set<string>(value.filter((s) => typeof s === 'string'))
  } catch { /* Storage may be disabled for an offline report. */ }
  return new Set<string>()
}

export function NightPage({
  hidden,
  books,
  demo,
  en,
  chosen,
  choose,
  open,
}: {
  hidden: boolean
  books: Book[]
  demo: boolean
  en: boolean
  chosen?: NightChoice
  choose: (night: NightChoice) => void
  open: Open
}) {
  const [restored, setRestored] = useState(readRestored)
  const [selection, setSelection] = useState<{ from: number; scope: Scope }>()
  const toggle = (key: string) => {
    const next = new Set(restored)
    if (!next.delete(key)) next.add(key)
    setRestored(next)
    try { localStorage.setItem(restoredKey, JSON.stringify([...next])) } catch { /* Session only. */ }
  }
  const evenings = useMemo(() => nights(books, restored), [books, restored])
  const latest = evenings[0]?.from
  const time = chosen && chosen.latest >= latest ? moment(chosen.started) : NaN
  const at = Math.max(0, evenings.findIndex((n) => time >= n.from && time <= n.to))
  const night = useMemo(() => evenings[at] && nightReport(evenings[at]), [evenings, at])
  if (!night) return <p className="nt-none">{en ? 'No boss pulls yet' : '还没有首领战记录'}</p>
  const scope = !night.kills.count ? 'all' : selection?.from === night.from ? selection.scope : 'kills'
  const turn = (step: number) => {
    const next = evenings[at + step]
    return next && (() => choose({ started: (next.pulls[0] ?? next.resets[0]).started, latest }))
  }
  const most = night.causes[0]?.count
  return (
    <div className="nt">
      <Head
        night={night}
        text={nightText(night, currentLocale(), scope)}
        demo={demo}
        en={en}
        older={turn(1)}
        newer={turn(-1)}
      />
      <Totals night={night} en={en} />
      <Resets key={'resets' + night.from} night={night} en={en} open={open} toggle={toggle} />
      {night.allPulls.count > 0 && <Kills key={night.from} night={night} hidden={hidden} en={en} open={open}
        activeScope={scope} setScope={(scope) => setSelection({ from: night.from, scope })} />}
      <div className="nt-body">
        <section className="nt-bosses" aria-label={en ? 'Bosses' : '首领'}>
          {night.zones.map(({ zone, wins, total, bosses }) => (
            <div key={zone}>
              <div className="nt-zone">
                <h2>
                  {zoneLabel(zone, en)}
                  {night.zones.length > 1 && (
                    <span>{total ? wins + ' / ' + total : en ? wins + ' killed' : '击杀 ' + wins}</span>
                  )}
                </h2>
                <small>{en ? 'Time' : '用时'}</small>
              </div>
              <ul>
                {bosses.map((row) => (
                  <BossLine key={row.pulls[0].fight.id} row={row} en={en} open={open} />
                ))}
              </ul>
            </div>
          ))}
        </section>
        {!!most && (
          <section className="nt-causes" aria-labelledby="nt-causes">
            <div className="nt-zone">
              <h2 id="nt-causes">{en ? 'Causes of death' : '死因'}</h2>
              <small>
                {en ? '' : '阵亡 '}
                {count(night.deaths, 'death', en)}
              </small>
            </div>
            <ol>
              {night.causes.map(({ spell, spellId, count: deaths }) => (
                <li key={spell}>
                  <AbilityIcon id={spellId} name={spell} kind="damage" size={30} />
                  <span>{abilityName(spell, spellId)}</span>
                  <b>{deaths}</b>
                  <div aria-hidden="true">
                    <i style={{ width: (100 * deaths) / most + '%' }} />
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  )
}
