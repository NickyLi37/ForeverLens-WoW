import { EnemyPortrait } from './EnemyPortrait.tsx'
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Clock3,
  Swords,
  HeartPulse,
  FlaskConical,
  Target,
  X,
} from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { supplyName } from './supplyReport.ts'
import { clock, fightLength, fmt, nameColor, playerNames } from './analysis.ts'
import { InstanceArt } from './InstanceBook.tsx'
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
  zoneLabel,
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
          <dt>{en ? 'Pulls' : '开怪'}</dt>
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

function Items({ items, en }: { items: Map<number, number>; en: boolean }) {
  return <ul className="nt-items">{[...items].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id, n]) => {
    const label = supplyName(id, en)
    return <li key={id} title={label}>
      <AbilityIcon id={id} name={label} size={20} /><span>{label}</span><b>×{n}</b>
    </li>
  })}</ul>
}

function Kills({ night, hidden, en }: { night: Night; hidden: boolean; en: boolean }) {
  const { kills: stats } = night
  const [detail, select] = useState<'boss' | 'damage' | 'heal' | 'uses'>()
  if (!stats.count) return null
  const columns = [
    ['damage', en ? 'Damage in kills' : '击杀战总伤害', Swords],
    ['boss', en ? 'To bosses only' : '其中对首领本体', Target],
    ['heal', en ? 'Effective healing' : '有效治疗', HeartPulse],
    ['uses', en ? 'Consumables used' : '消耗品使用次数', FlaskConical],
  ] as const
  const names = playerNames(stats.members.map((m) => m.actor), hidden)
  const rows = detail ? [...stats.members].sort((a, b) => b[detail] - a[detail]) : []
  const top = detail && rows[0]?.[detail]
  return <section className="nt-kills" aria-labelledby="nt-kill-heading">
    <div className="nt-zone">
      <h2 id="nt-kill-heading">{en ? 'Successful pulls' : '击杀统计'}<span>
        {en ? count(stats.count, 'kill', true) : stats.count + ' 场'}
        {!!stats.inferred && (en ? ' · ' + stats.inferred + ' inferred' : ' · 含 ' + stats.inferred + ' 场推定')}
      </span></h2>
      <button className="nt-more" aria-expanded={!!detail} onClick={() => select(detail ? undefined : 'damage')}>
        {detail ? en ? 'Collapse' : '收起明细' : en ? 'View members' : '查看成员'}
        <ChevronRight size={15} />
      </button>
    </div>
    <div className="nt-measures">
      {columns.map(([key, label, Icon]) => <button key={key} aria-pressed={detail === key}
        onClick={() => select(detail === key ? undefined : key)}>
        <span><Icon size={16} />{label}</span>
        <b>{fmt(stats[key])}</b>
      </button>)}
    </div>
    {detail && <div className="nt-detail">
      {detail === 'uses' && <Items items={stats.items} en={en} />}
      <div className="nt-scroll">
        <table>
          <thead><tr>
            <th scope="col">{en ? 'Member' : '成员'}</th>
            <th scope="col">{en ? 'Kills' : '场次'}</th>
            {columns.map(([key, label]) => <th key={key} scope="col" aria-sort={key === detail ? 'descending' : undefined}>
              <button onClick={() => select(key)}>{label}{key === detail && ' ↓'}</button>
            </th>)}
          </tr></thead>
          <tbody>{rows.map((m) => <tr key={m.actor.id}>
            <th scope="row"><span className="nt-person" style={{ color: nameColor(m.actor) }}>{names.get(m.actor.id)}</span>
              {detail === 'uses' && m.uses > 0 && <Items items={m.items} en={en} />}
            </th>
            <td>{m.fights}</td>
            {columns.map(([key]) => <td key={key} className={key === detail ? 'nt-ranked' : ''}>
              {key === detail && !!top && <i aria-hidden="true" style={{ width: (100 * m[key]) / top + '%' }} />}
              {fmt(m[key])}
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </div>}
    <p>{en ? 'Kills only. Excludes trash pulls and wipes. Consumables exclude pre-pull uses and equipment.'
      : '只统计击杀场次，排除独立小怪战和未击杀场次。消耗品不含战前使用和装备主动效果。'}
      {stats.overlap && (en ? ' Overlapping events counted once.' : '重叠场次的相同事件只计一次。')}
    </p>
  </section>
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
  const evenings = useMemo(() => nights(books), [books])
  const latest = evenings[0]?.from
  const time = chosen && chosen.latest >= latest ? moment(chosen.started) : NaN
  const at = Math.max(0, evenings.findIndex((n) => time >= n.from && time <= n.to))
  const night = useMemo(() => evenings[at] && nightReport(evenings[at]), [evenings, at])
  if (!night) return <p className="nt-none">{en ? 'No boss pulls yet' : '还没有首领战记录'}</p>
  const turn = (step: number) => {
    const next = evenings[at + step]
    return next && (() => choose({ started: next.pulls[0].started, latest }))
  }
  const most = night.causes[0]?.count
  return (
    <div className="nt">
      <Head
        night={night}
        text={nightText(night, currentLocale())}
        demo={demo}
        en={en}
        older={turn(1)}
        newer={turn(-1)}
      />
      <Totals night={night} en={en} />
      <Kills key={night.from} night={night} hidden={hidden} en={en} />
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
