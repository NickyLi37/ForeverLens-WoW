import {
  Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode,
} from 'react'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Clock3,
  Ellipsis,
  FlaskConical,
  HeartPulse,
  Info,
  Swords,
  Target,
  X,
} from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { clock, fmt } from './analysis.ts'
import { encounterEntry } from './catalog.ts'
import { changeSides, readChoices } from './counted.ts'
import { rescueSeconds } from './defensives.ts'
import { EnemyPortrait } from './EnemyPortrait.tsx'
import { InstanceArt } from './InstanceBook.tsx'
import { currentLocale } from './locale.ts'
import type { Fight } from './model.ts'
import { useNavStrip } from './NavStrip.tsx'
import {
  bossLabel,
  breakLength,
  dayLabel,
  duration,
  figureNames,
  figureText,
  foesCount,
  foesText,
  groupLabel,
  hours,
  moment,
  nightReport,
  nights,
  nightText,
  partNames,
  plural,
  prepKinds,
  prepNames,
  spent,
  wordsIn,
  zoneLabel,
  type Figure,
  type KillStats,
  type Night,
  type NightBoss,
  type NightCause,
  type NightGroup,
  type NightMain,
  type NightPack,
  type NightPull,
  type NightTrash,
  type NightZone,
  type Scope,
} from './night.ts'
import { NightLane } from './NightLane.tsx'
import { inferred, Mark, outcomes, pullLabel, PullMark } from './NightMark.tsx'
import { guessNote, NightMembers } from './NightMembers.tsx'
import { PictureButton } from './PictureDialog.tsx'
import { nightPicture } from './pictureNight.ts'
import { progressText } from './progress.ts'
import { tallyText } from './reviewRules.ts'
import { stepTo } from './stepTo.ts'
import type { Book } from './storage.ts'
import type { SavedEvening } from './vault.ts'

/** Opens a pull. With the time of a death it opens on the tab of deaths and shows that one. */
type Open = (id: string, death?: number) => void
/** Any pull of a night, and when the latest night began at that time. A choice holds until a
 * newer night is there. */
export type NightChoice = { started: string; latest: number }

/** What was set on the page when one of its pulls was opened. Only the way back finds it again. */
export type NightView = {
  from: number; scope: Scope; group?: number; figure?: Figure
  /** The bosses whose pulls are listed, by the first pull of each. */
  listed?: string[]
}
/** A pull stands on the lane, as a mark in its table and in the list below its boss, or among the
 * resets, and a pack in one of two lists. The way back leads to the one that opened it. */
type Place = 'lane' | 'table' | 'pulls' | 'resets' | 'worst' | 'longest'
let place: Place = 'table'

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
  busy,
}: {
  night: Night
  text: string
  demo: boolean
  en: boolean
  older?: () => void
  newer?: () => void
  /** A saved evening is being opened. */
  busy: boolean
}) {
  // Another night or a new pull is another text and starts over.
  const [last, show] = useState<{ text: string; copied: boolean }>()
  const { copied } = last?.text === text ? last : {}
  const button = useRef<HTMLButtonElement>(null)
  const time = (zone: NightZone) => zone.bosses.reduce((sum, b) => sum + b.seconds, 0)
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
  const locale = currentLocale()
  const where = night.zones.map(({ zone }) => zoneLabel(zone, locale)).join(' · ')
  return (
    <>
      <div className="nt-head">
        <InstanceArt zone={main.zone} wide />
        <div className="nt-when">
          <p>
            <span title={where}>{where}</span>
            {demo && <em>{en ? 'Demo' : '演示'}</em>}
          </p>
          <div>
            <h1 aria-live="polite">
              <time dateTime={night.date}>{dayLabel(night.date, locale)}</time>
            </h1>
            {(older || newer) && (
              <span className="nt-switch" aria-busy={busy}>
                <button
                  title={en ? 'Previous session' : '上一次活动'}
                  aria-label={en ? 'Previous session' : '上一次活动'}
                  {...stepTo(!busy && older)}
                >
                  <ChevronLeft />
                </button>
                <button
                  title={en ? 'Next session' : '下一次活动'}
                  aria-label={en ? 'Next session' : '下一次活动'}
                  {...stepTo(!busy && newer)}
                >
                  <ChevronRight />
                </button>
              </span>
            )}
          </div>
          <p>
            <Clock3 />
            {hours(night)}
          </p>
        </div>
        <dl>
          <div className={night.wins ? 'nt-wins' : undefined}>
            <dt>{en ? 'Bosses killed' : '击杀首领'}</dt>
            <dd>
              {night.wins}
              {night.total && <small> / {night.total}</small>}
            </dd>
          </div>
          <div>
            <dt>
              {night.resets.length || night.emptyResets.length
                ? en ? 'Counted pulls' : '有效开怪'
                : en ? 'Pulls' : '开怪'}
            </dt>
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
        </dl>
        <div className="nt-share">
          <button ref={button} className="nt-copy" onClick={copy}>
            {copied ? <Check /> : <ClipboardCopy />}
            {copied ? (en ? 'Copied' : '已复制') : en ? 'Copy text' : '复制文字'}
          </button>
          <PictureButton
            className="nt-copy"
            demo={demo}
            draw={(setting) => nightPicture(night, locale, setting)}
          />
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

/** The marks that this evening uses. */
function Legend({ night, en }: { night: Night; en: boolean }) {
  const has = (test: (f: Fight) => boolean) => night.pulls.some(test)
  const { kill, wipe, partial } = outcomes
  const keys = [
    has((f) => f.result === 'kill' && !f.inferred) && [<Mark result="kill" />, kill],
    has((f) => f.result === 'wipe') && [<Mark result="wipe" reach={0.6} />, wipe],
    has((f) => f.result === 'partial') && [<Mark result="partial" reach={0.6} />, partial],
    has((f) => !!f.inferred) && [<Mark result="kill" guess />, { zh: '推定', en: 'Inferred' }],
    night.trash.length > 0 && [<i className="nt-packs" />, { zh: '小怪', en: 'Trash' }],
    night.unlogged.length > 0 && [<i className="nt-lost" />, { zh: '无记录', en: 'Not logged' }],
  ].filter((key) => !!key) as [React.ReactNode, { zh: string; en: string }][]
  return (
    <ul className="nt-key" aria-hidden="true">
      {keys.map(([sample, name]) => (
        <li key={name.en}>
          {sample}
          {en ? name.en : name.zh}
        </li>
      ))}
    </ul>
  )
}

function Time({
  night,
  en,
  back,
  open,
  toggle,
}: {
  night: Night
  en: boolean
  back: Place
  open: (from: Place) => Open
  toggle: (f: Fight) => void
}) {
  const { idle, pulls, trash } = night
  const resets = night.resets.length + night.emptyResets.length
  // A single pull is the whole evening. There is nothing to put on a line of time.
  const drawn = pulls.length > 0 && pulls.length + trash.length + resets > 1
  if (!drawn && !resets) return null
  const title = en ? 'Timeline' : '时间线'
  return (
    <section className="nt-card nt-time" aria-label={title}>
      {drawn && (
        <>
          <header>
            <h2>{title}</h2>
            <ul className="nt-parts">
              {night.parts
                .filter((part) => part.percent)
                .map(({ key, percent, minutes }) => (
                  <li key={key} data-part={key}>
                    {partNames[key][+en]} <b>{duration(minutes, en)}</b> {percent}%
                  </li>
                ))}
            </ul>
          </header>
          <div className="nt-legend">
            <Legend night={night} en={en} />
            {idle && (
              <p>
                {en ? 'Longest break' : '最长脱战'} <b>{breakLength(idle, en)}</b> · {hours(idle)}
                {idle.moved && <span>{en ? 'Raid change' : '换副本'}</span>}
              </p>
            )}
          </div>
          <NightLane night={night} en={en} marked={back === 'lane'} open={open('lane')} />
        </>
      )}
      <Resets night={night} en={en} back={back} open={open('resets')} toggle={toggle} />
    </section>
  )
}

function Pulls({ pulls, en, marked, open }: {
  pulls: NightPull[]; en: boolean; marked: boolean; open: Open
}) {
  const strip = useNavStrip<HTMLDivElement>('')
  const [stop, rove] = useState<number>()
  return (
    <div {...strip} className="nt-pulls" role="toolbar" aria-label={en ? 'Pulls' : '每次开怪'}>
      {pulls.map((pull, i) => {
        const label = pullLabel(pull, i + 1, en)
        return (
          <button
            key={pull.fight.id}
            type="button"
            data-pull={marked ? pull.fight.id : undefined}
            title={label}
            aria-label={label}
            tabIndex={i === (stop ?? pulls.length - 1) ? 0 : -1}
            onFocus={() => rove(i)}
            onClick={() => open(pull.fight.id)}
          >
            <PullMark pull={pull} check />
          </button>
        )
      })}
    </div>
  )
}

const columns = [
  ['首领', 'Boss'],
  ['结果', 'Result'],
  ['开怪', 'Pulls'],
  ['最低', 'Lowest'],
  ['主要死因', 'Main cause'],
  ['阵亡', 'Deaths'],
  ['用时', 'Time'],
]

/** What the count beside a cause means. */
function causeNote({ spell, spellId, count, of, tally }: NightMain, en: boolean) {
  const name = abilityName(spell, spellId)
  if (tally) return tallyText(tally, en) + ' ' + name
  return en ? `${count} of the first ${of} deaths to ${name}` : `最先倒下的 ${of} 人里 ${count} 人死于 ${name}`
}

/** What one pull died to. It opens that pull at the first of these deaths. */
function Cause({ pull, note, en, open }: { pull?: NightPull; note?: string; en: boolean; open: Open }) {
  const { fight, cause, fall, at } = pull ?? {}
  if (!cause && !fall) return <span className="nt-fall" data-none="">—</span>
  return (
    <button type="button" className="nt-fall" onClick={() => open(fight!.id, at)}
      title={[note, cause && causeNote(cause, en)].filter(Boolean).join('\n') || undefined}>
      {cause && <AbilityIcon id={cause.spellId} name={cause.spell} kind="damage" size={18} />}
      {cause ? (
        <span>
          {abilityName(cause.spell, cause.spellId)} <small>{cause.count + '/' + cause.of}</small>
        </span>
      ) : en ? 'No shared ability' : '无共同技能'}
    </button>
  )
}

function Result({ state, guess, en }: { state: NightBoss['state']; guess: boolean; en: boolean }) {
  const { Icon, zh, en: english } = outcomes[state]
  return (
    <span className="nt-result">
      <Icon />
      {guess ? (en ? 'Inferred kill' : zh + inferred(en)) : en ? english : zh}
    </span>
  )
}

/** One line for each pull at a boss, in the columns of the bosses. */
function PullLine({ pull, number, lowest, en, marked, open }: {
  pull: NightPull; number: number; lowest: boolean; en: boolean; marked: boolean; open: Open
}) {
  const { fight, reach, fall, deaths } = pull
  const got = reach && progressText({ ...reach, closest: false }, en)
  return (
    <tr className="nt-pull" data-state={fight.result}>
      <th scope="row">
        <button type="button" className="nt-name" data-pull={marked ? fight.id : undefined}
          onClick={() => open(fight.id)}>
          {en ? 'Pull ' + number : '第 ' + number + ' 次'} <time>{fight.started.slice(11, 16)}</time>
        </button>
      </th>
      <td>
        <Result state={fight.result as NightBoss['state']} guess={!!fight.inferred} en={en} />
      </td>
      <td data-none={fall ? undefined : ''}>
        {fall ? (
          <>
            <span>{en ? 'Death cluster' : '集中减员'}</span> <b>{clock(fall.time)}</b>
            {en ? ` · ${fall.size} players` : ` · ${fall.size} 人`}
          </>
        ) : '—'}
      </td>
      <td data-none={got ? undefined : ''} data-best={lowest ? '' : undefined}>
        {got ? <>{got.value} {got.who && <small>{got.who}</small>}</> : '—'}
      </td>
      <td><Cause pull={pull} en={en} open={open} /></td>
      <td data-none={deaths ? undefined : ''}>
        <small className="nt-label" aria-hidden="true">{columns[5][+en]}</small>
        {deaths}
      </td>
      <td>{clock(fight.duration)}</td>
    </tr>
  )
}

function BossLine({ row, en, back, listed, list, open }: {
  row: NightBoss; en: boolean; back: Place; listed: boolean; list: () => void
  open: (from: Place) => Open
}) {
  const { pulls, state, low, told } = row
  const last = pulls[pulls.length - 1].fight
  const kills = pulls.filter(({ fight }) => fight.result === 'kill')
  const guess = !!kills.length && kills.every(({ fight }) => fight.inferred)
  const missed = kills.length < pulls.length
  const lowest = low && progressText({ ...low.reach!, closest: false }, en)
  // Two figures speak about one pull, which need not be the last. They open that one.
  const which = (pull: NightPull) => pullLabel(pull, pulls.indexOf(pull) + 1, en)
  const count = en ? pulls.length : pulls.length + ' 次'
  const here = open('table')
  const cells = [
    <Result key="result" state={state} guess={guess} en={en} />,
    <div key="pulls" className="nt-tries">
      {/* The line of a single kill says everything about it already. */}
      {missed || pulls.length > 1 ? (
        <button type="button" className="nt-count" aria-expanded={listed} onClick={list}
          title={en ? 'Every pull' : '逐次列出'}>
          {count}
          <ChevronDown />
        </button>
      ) : <span className="nt-count">{count}</span>}
      <Pulls pulls={pulls} en={en} marked={back !== 'lane' && back !== 'pulls'} open={here} />
    </div>,
    lowest ? (
      <button key="low" type="button" className="nt-low" title={which(low)} onClick={() => here(low.fight.id)}>
        <b>{lowest.value}</b>
        {lowest.who && <small>{lowest.who}</small>}
      </button>
    ) : (
      <span key="low" className="nt-low" data-none={missed ? undefined : ''}>
        {missed ? (en ? 'Unknown' : '未知') : '—'}
      </span>
    ),
    <Cause key="cause" pull={told} note={told && which(told)} en={en} open={here} />,
    <span key="deaths" data-none={row.deaths ? undefined : ''}>{row.deaths}</span>,
    <b key="time">{spent(row.seconds)}</b>,
  ]
  return (
    <>
      <tr className="nt-boss" data-encounter={last.encounter} data-state={state}>
        <th scope="row">
          <div>
            <EnemyPortrait className="nt-face" fight={last} />
            <button
              type="button"
              className="nt-name"
              title={en ? 'Open the last pull' : '打开最后一次'}
              onClick={() => here(last.id)}
            >
              {bossLabel(row, currentLocale())}
            </button>
          </div>
        </th>
        {cells.map((cell, i) => (
          <td key={i}>
            <small className="nt-label" aria-hidden="true">{columns[i + 1][+en]}</small>
            {cell}
          </td>
        ))}
      </tr>
      {listed && pulls.map((pull, i) => (
        <PullLine key={pull.fight.id} pull={pull} number={i + 1} lowest={pull === low} en={en}
          marked={back === 'pulls'} open={open('pulls')} />
      ))}
    </>
  )
}

function Raid({ zone: { zone, wins, total, bosses, run }, en, back, listed, list, open }: {
  zone: NightZone; en: boolean; back: Place
  listed: string[]; list: (boss: string) => void; open: (from: Place) => Open
}) {
  // The id of a fight holds the name of its log. With a space in it nothing is found by it.
  const id = useId()
  return (
    <section className="nt-card nt-raid" aria-labelledby={id}>
      <header>
        <h2 id={id}>{zoneLabel(zone, currentLocale())}</h2>
        <span>{total ? wins + ' / ' + total : en ? wins + ' killed' : '击杀 ' + wins}</span>
        {run && (
          <p>
            <time>{hours(run)}</time>
            <span>
              {en ? 'Length' : '全程'} <b>{duration(run.minutes, en)}</b>
            </span>
            <span>
              {partNames.rest[+en]} <b>{duration(run.rest, en)}</b>
            </span>
          </p>
        )}
      </header>
      <table>
        <thead>
          <tr>
            {columns.map((names) => (
              <th key={names[1]} scope="col">{names[+en]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bosses.map((row) => {
            const key = row.pulls[0].fight.id
            return <BossLine key={key} row={row} en={en} back={back} open={open}
              listed={listed.includes(key)} list={() => list(key)} />
          })}
        </tbody>
      </table>
    </section>
  )
}

function Packs({ name, rows, en, marked, open }: {
  name: string; rows: NightPack[]; en: boolean; marked: boolean; open: Open
}) {
  const heads = en ? ['Start', name, 'Length', 'Deaths'] : ['开始', name, '用时', '阵亡']
  return (
    <table>
      <thead>
        <tr>{heads.map((head) => <th key={head} scope="col">{head}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map(({ fight, foes, deaths, fallen }) => {
          const names = foesText(foes, currentLocale())
          return <tr key={fight.id}>
            <td>{fight.started.slice(11, 16)}</td>
            <th scope="row">
              <div>
                <button type="button" className="nt-name" data-pull={marked ? fight.id : undefined}
                  title={names} onClick={() => open(fight.id, fallen)}>
                  {names}
                </button>
                {foes.length > 1 && <small>{en ? foesCount(foes) + ' mobs' : foesCount(foes) + ' 个'}</small>}
              </div>
            </th>
            <td>{clock(fight.duration)}</td>
            <td data-none={deaths ? undefined : ''}>{deaths}</td>
          </tr>
        })}
      </tbody>
    </table>
  )
}

function Trash({ packs, en, back, open }: {
  packs: NightTrash; en: boolean; back: Place; open: (from: Place) => Open
}) {
  const { count, deaths, worst, longest } = packs
  // Of three packs the second list would only repeat the first one.
  const lists = [
    worst.length > 0 && count > longest.length && { key: 'worst', name: en ? 'Most deaths' : '阵亡最多', rows: worst },
    { key: 'longest', name: en ? 'Longest' : '用时最长', rows: longest },
  ].filter((list) => !!list) as { key: Place; name: string; rows: NightPack[] }[]
  return (
    <section className="nt-card nt-trash" aria-labelledby="nt-trash">
      <header>
        <h2 id="nt-trash">{partNames.trash[+en]}</h2>
        <span>
          {en ? plural(count, 'pack') : count + ' 波'}
          {deaths > 0 && (en ? ' · ' + plural(deaths, 'death') : ` · 阵亡 ${deaths} 次`)}
        </span>
      </header>
      <div>
        {lists.map(({ key, name, rows }) => (
          <Packs key={key} name={name} rows={rows} en={en} marked={back === key} open={open(key)} />
        ))}
      </div>
    </section>
  )
}

function pullName(f: { started: string; encounter: number; name: string }) {
  const boss = encounterEntry(f.encounter)
  const name = wordsIn(currentLocale())(boss?.name ?? f.name, boss?.nameEn ?? f.name)
  return f.started.slice(11, 19) + ' · ' + name
}

function Resets({ night, en, back, open, toggle }: {
  night: Night; en: boolean; back: Place; open: Open; toggle: (f: Fight) => void
}) {
  const { resets, emptyResets, pulls } = night
  if (!resets.length && !emptyResets.length) return null
  const excluded = resets.filter((f) => !pulls.includes(f)).length
  const labels = [
    resets.length && (en ? `Suspected resets · ${excluded} excluded` : `疑似重置 · 已排除 ${excluded} 次`),
    emptyResets.length && (en ? plural(emptyResets.length, 'instant reset') : `瞬间重置 ${emptyResets.length} 次`),
  ]
  return <details className="nt-fold nt-resets" open={back === 'resets' || !pulls.length}>
    <summary><ChevronRight />{labels.filter(Boolean).join(' · ')}</summary>
    {resets.length > 0 && <p>{en
      ? 'Over within 15 seconds, without damage or deaths.'
      : '不到 15 秒就结束，没有伤害也没有阵亡。'}</p>}
    <ul>
      {resets.map((f) => {
        const restored = pulls.includes(f)
        return <li key={f.id}>
          <button className="nt-link" data-pull={back === 'resets' || !restored ? f.id : undefined} onClick={() => open(f.id)}>
            {pullName(f)} · {f.duration.toFixed(3)} {en ? 's' : '秒'}
          </button>
          <button className="nt-restore" onClick={() => toggle(f)}>
            {restored ? en ? 'Exclude again' : '撤销计入' : en ? 'Count this pull' : '恢复计入'}
          </button>
        </li>
      })}
      {emptyResets.map((f) => <li key={f.started + f.encounter}>
        <span>{pullName(f)} · {Math.round(f.duration * 1000)} {en ? 'ms' : '毫秒'}</span>
        <span>{en ? 'No combat events' : '没有战斗记录'}</span>
      </li>)}
    </ul>
  </details>
}

function KillNotes({ pulls, stats, en, open }: {
  pulls: Fight[]; stats: KillStats; en: boolean; open: Open
}) {
  const { shared } = stats
  if (!stats.inferred && !shared.length) return null
  const labels = [
    stats.inferred && (en ? `${stats.inferred} inferred` : `含 ${stats.inferred} 场推定`),
    shared.length && (en ? 'Overlapping events counted once' : '重叠事件已去重'),
  ]
  const link = (f: Fight) =>
    <button className="nt-link" onClick={() => open(f.id)}>{pullName(f)}</button>
  return <details className="nt-fold">
    <summary><ChevronRight />{labels.filter(Boolean).join(' · ')}</summary>
    <ul>
      {pulls.filter((f) => f.inferred).map((f) => <li key={f.id}>
        {link(f)}
        <span>{en ? 'No end marker. Inferred from boss deaths.' : '缺少结束标记，根据首领死亡推定击杀。'}</span>
      </li>)}
      {shared.map(({ first, second, damage, heal, shield, uses }) => <li key={first.id + second.id}>
        {link(first)}
        {link(second)}
        <span>{en
          ? `Counted once: damage ${fmt(damage)}, healing ${fmt(heal + (shield || 0))}`
          : `已扣除重复：伤害 ${fmt(damage)}，有效治疗 ${fmt(heal + (shield || 0))}`}
          {uses > 0 && (en ? `, consumables ${uses}` : `，消耗品 ${uses} 次`)}
        </span>
      </li>)}
    </ul>
  </details>
}

/** What the figures include, for whoever asks. */
function Rules({ scope, en }: { scope: Scope; en: boolean }) {
  const [shown, show] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!shown) return
    const leave = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) show(false)
    }
    document.addEventListener('pointerdown', leave)
    document.addEventListener('focusin', leave)
    return () => {
      document.removeEventListener('pointerdown', leave)
      document.removeEventListener('focusin', leave)
    }
  }, [shown])
  const rules = [
    scope === 'kills'
      ? en ? 'Kills only, no trash and no failed pulls.' : '仅统计已击杀的首领战，不含小怪和未击杀场次。'
      : en ? 'Every boss pull, no trash and no excluded resets.' : '统计全部首领战，不含小怪和已排除的重置。',
    en ? 'Healing includes shields, as in the overview of a fight.' : '治疗含护盾吸收，与单场总览一致。',
    en ? 'Consumables used in combat, without gear effects.' : '消耗品仅统计战中消耗，不含装备主动效果。',
    en
      ? 'Prep covers only pulls with a snapshot of the member.'
      : '战前覆盖仅统计有开战快照的人次。',
  ]
  return (
    <div className="nt-rules" ref={box} onKeyDown={(e) => e.key === 'Escape' && show(false)}>
      <button type="button" aria-expanded={shown} onClick={() => show(!shown)}>
        <Info />
        {en ? 'What counts' : '统计口径'}
      </button>
      {shown && (
        <div role="note">
          {rules.map((rule) => <p key={rule}>{rule}</p>)}
        </div>
      )}
    </div>
  )
}

const figureIcons: Record<Figure, typeof Swords> = {
  damage: Swords, boss: Target, heal: HeartPulse, uses: FlaskConical,
}
const figures = Object.keys(figureIcons) as Figure[]

function Totals({ night, group, scope, figure, more, en, open, pick, setScope, press }: {
  night: Night; group: NightGroup; scope: Scope
  /** Of the open table of members. */
  figure?: Figure
  more: React.RefObject<HTMLButtonElement | null>
  en: boolean; open: Open; pick: (group: NightGroup) => void
  setScope: (scope: Scope) => void; press: (figure?: Figure) => void
}) {
  const { groups } = night
  const stats = group[scope]
  const names = figureNames(scope, stats)
  const known = prepKinds.map((kind) => {
    const [n, of] = [stats.prep[kind], stats.prep.known[kind]]
    return { name: prepNames[kind][+en], share: of ? Math.round((100 * n) / of) + '%' : '—', n, of }
  })
  const below: Partial<Record<Figure, { text?: React.ReactNode; title?: string }>> = {
    boss: stats.guessed ? { title: guessNote(en) } : undefined,
    heal: stats.shield
      ? { text: (en ? 'Shields ' : '含护盾 ') + fmt(stats.shield) }
      : undefined,
    uses: {
      text: <>
        {en ? 'Prep' : '战前覆盖'}
        {known.map(({ name, share }) => <Fragment key={name}> · <span>{name} {share}</span></Fragment>)}
      </>,
      title: known.map(({ name, n, of }) => name + ' ' + n + '/' + of).join(' · '),
    },
  }
  return <section className="nt-card nt-totals" aria-labelledby="nt-totals">
    <header>
      <h2 id="nt-totals">{scope === 'kills'
        ? en ? 'Kill totals' : '击杀统计'
        : en ? 'All boss pulls' : '全部首领战统计'}</h2>
      <span>{en ? plural(stats.count, scope === 'kills' ? 'kill' : 'pull') : stats.count + ' 场'}</span>
      <button ref={more} type="button" className="nt-more" aria-expanded={!!figure}
        aria-controls="nt-members" onClick={() => press(figure ? undefined : 'damage')}>
        {figure ? en ? 'Hide members' : '收起明细' : en ? 'Members' : '查看成员'}
        <ChevronDown />
      </button>
    </header>
    {groups.length > 1 && <label className="nt-group">
      <select
        aria-label={en ? 'Raid and group' : '副本和团队'}
        value={groups.indexOf(group)}
        onChange={(e) => pick(groups[Number(e.target.value)])}
      >
        {groups.map((g, i) => {
          const size = g.all.members.length
          return <option key={g.from} value={i}>
            {groupLabel(g, groups, currentLocale()) + ' · ' + (en ? plural(size, 'player') : size + ' 人')}
          </option>
        })}
      </select>
      <ChevronDown />
    </label>}
    {group.kills.count > 0 && group.all.count > group.kills.count &&
      <div className="nt-scope fl-switch" role="group" aria-label={en ? 'Which pulls count' : '统计范围'}>
        {([['kills', en ? 'Kills' : '仅击杀'], ['all', en ? 'All pulls' : '全部场次']] as const).map(([key, name]) =>
          <button key={key} type="button" aria-pressed={scope === key} onClick={() => setScope(key)}>
            {name} ({group[key].count})
          </button>)}
      </div>}
    <div className="nt-figures">
      {figures.map((key) => {
        const Icon = figureIcons[key]
        const { text, title } = below[key] ?? {}
        return <button key={key} type="button" className="fl-pick" data-figure={key} aria-pressed={figure === key}
          title={title} onClick={() => press(figure === key ? undefined : key)}>
          <Icon />
          <span>{names[key][+en]}</span>
          <b>{figureText(stats, stats, key)}</b>
          {text && <small>{text}</small>}
        </button>
      })}
    </div>
    <footer>
      <KillNotes key={group.from} pulls={group.pulls} stats={stats} en={en} open={open} />
      <Rules scope={scope} en={en} />
    </footer>
  </section>
}

function Causes({ night, en }: { night: Night; en: boolean }) {
  const { deaths, causes, others } = night
  const rows: (NightCause | null)[] = others.count ? [...causes, null] : causes
  const most = Math.max(others.count, ...causes.map((c) => c.count))
  // As high as the totals beside it.
  const lines = rows.length > 4 ? Math.ceil(rows.length / 2) : rows.length
  return (
    <section className="nt-card nt-causes" aria-labelledby="nt-causes">
      <header>
        <h2 id="nt-causes">{en ? 'Causes of death' : '死因'}</h2>
        <span>{en ? 'All pulls' : '全部场次'}</span>
        <small>{en ? plural(deaths.count, 'death') : `阵亡 ${deaths.count} 次`}</small>
      </header>
      {deaths.late > 0 && (
        <p title={en ? 'Late wipe: half of the group already lay dead' : '收尾阶段：半数队员已经倒下'}>
          <span>
            <i />
            {en ? 'Before' : '收尾前'} <b>{deaths.count - deaths.late}</b>
          </span>
          <span data-late>
            <i />
            {en ? 'Late wipe' : '收尾阶段'} <b>{deaths.late}</b>
          </span>
        </p>
      )}
      <ol style={{ '--rows': rows.length, '--lines': lines } as CSSProperties}>
        {rows.map((cause) => {
          const { count: all, late, bare } = cause ?? others
          return (
            <li key={cause?.spell ?? 'others'} data-others={cause ? undefined : ''}>
              {cause ? (
                <AbilityIcon id={cause.spellId} name={cause.spell} kind="damage" size={26} />
              ) : (
                <Ellipsis />
              )}
              <span>{cause ? abilityName(cause.spell, cause.spellId) : en ? 'Other' : '其他'}</span>
              {all > late && (
                <small
                  title={
                    en
                      ? `Of the ${all - late} before the late wipe: no healthstone, potion or defensive in the last ${rescueSeconds} s`
                      : `收尾前的 ${all - late} 次里，前 ${rescueSeconds} 秒没用治疗石、药水和减伤`
                  }
                >
                  {en ? 'No defensive' : '无自救'} {bare}
                </small>
              )}
              <b>{all}</b>
              <div aria-hidden="true">
                <i style={{ width: (100 * (all - late)) / most + '%' }} />
                <i data-late style={{ width: (100 * late) / most + '%' }} />
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** Where the totals and the causes of death stand: beside the tables when these are about as tall,
 * and under them when they are shorter. Beside very long tables they follow the page. */
function sideOf({ zones, groups, causes, others, packs }: Night) {
  const line = (b: NightBoss) => 12 + 28 * Math.ceil(b.pulls.length / 12)
  const tables = zones.reduce((sum, z) => sum + 80 + z.bosses.reduce((n, b) => n + line(b), 0), -12) +
    (packs ? 92 + 34 * packs.longest.length : 0)
  const rows = causes.length + Number(others.count > 0)
  const side = 330 + (groups.length > 1 ? 36 : 0) + (rows && 88 + 38 * rows)
  if (tables < side) return 'under'
  return tables > side + 38 * rows ? 'follow' : 'beside'
}

/** Everything about one evening. Another evening starts over. */
function Evening({ night, hidden, en, scope, setScope, kept, keep, open, toggle }: {
  night: Night; hidden: boolean; en: boolean
  scope: Scope; setScope: (scope: Scope) => void
  kept?: NightView; keep: (view: NightView) => void
  open: Open; toggle: (f: Fight) => void
}) {
  const [back] = useState(place)
  const from = (where: Place): Open => (id, death) => {
    place = where
    keep({ from: night.from, scope, group: chosen, figure: detail?.figure, listed })
    open(id, death)
  }
  const { groups } = night
  const [chosen, pick] = useState(kept?.group)
  const [listed, list] = useState(kept?.listed ?? [])
  const main = [...groups].sort(
    (a, b) => b.kills.count - a.kills.count || b.all.count - a.all.count)[0]
  const group = groups.find((g) => g.from === chosen) ?? main
  const shown = group?.kills.count ? scope : 'all'
  // Each press on a figure leads to the table of members, also when it is open already. One that
  // was open before has no press yet and leaves the page where it is.
  const [detail, show] = useState<{ figure: Figure; press: number } | undefined>(
    kept?.figure && { figure: kept.figure, press: 0 },
  )
  const more = useRef<HTMLButtonElement>(null)
  const press = (figure?: Figure) =>
    show((last) => figure && { figure, press: (last?.press ?? 0) + 1 })
  return (
    <>
      <Time night={night} en={en} back={back} open={from} toggle={toggle} />
      {group && (
        <div className="nt-body" data-side={sideOf(night)}>
          <div className="nt-raids">
            {night.zones.map((zone) => (
              <Raid key={zone.bosses[0].pulls[0].fight.id} zone={zone} en={en} back={back} open={from}
                listed={listed} list={(boss) =>
                  list(listed.includes(boss) ? listed.filter((id) => id !== boss) : [...listed, boss])} />
            ))}
            {night.packs && <Trash packs={night.packs} en={en} back={back} open={from} />}
          </div>
          <div className="nt-side">
            <Totals night={night} group={group} scope={shown} figure={detail?.figure} more={more}
              en={en} open={from('table')} pick={(g) => pick(g.from)} setScope={setScope} press={press} />
            {night.causes.length > 0 && <Causes night={night} en={en} />}
          </div>
        </div>
      )}
      {group && detail && (
        <NightMembers
          night={night}
          group={group}
          scope={shown}
          figure={detail.figure}
          press={detail.press}
          hidden={hidden}
          en={en}
          choose={(figure) => show({ ...detail, figure })}
          close={() => {
            show(undefined)
            more.current?.focus()
          }}
        />
      )}
    </>
  )
}

export function NightPage({
  hidden,
  books,
  demo,
  en,
  chosen,
  choose,
  view,
  open,
  saved,
  fetch,
  missing,
}: {
  hidden: boolean
  books: Book[]
  demo: boolean
  en: boolean
  chosen?: NightChoice
  choose: (night: NightChoice) => void
  view: { current?: NightView }
  open: Open
  /** Evenings of the archive with a log that is not open, newest first. */
  saved: SavedEvening[]
  /** Opens these logs and returns everything that is open then. */
  fetch: (files: string[]) => Promise<Book[]>
  /** Says what an evening lacks whose fights come from these logs. */
  missing: (files: Set<string>) => ReactNode
}) {
  const [choices, setChoices] = useState(readChoices)
  const [kept, forget] = useState(view.current)
  const [selection, setSelection] = useState<{ from: number; scope: Scope } | undefined>(kept)
  const [busy, setBusy] = useState(false)
  const evenings = useMemo(() => nights(books, choices), [books, choices])
  const latest = evenings[0]?.from
  const time = chosen && chosen.latest >= latest ? moment(chosen.started) : NaN
  const at = Math.max(0, evenings.findIndex((n) => time >= n.from && time <= n.to))
  const night = useMemo(() => evenings[at] && nightReport(evenings[at]), [evenings, at])
  if (!night) return <p className="nt-none">{en ? 'No boss pulls yet' : '还没有首领战记录'}</p>
  const scope = selection?.from === night.from ? selection.scope : 'kills'
  const show = (next: (typeof evenings)[number], latest: number) => {
    forget(undefined)
    choose({ started: (next.pulls[0] ?? next.resets[0]).started, latest })
  }
  /** The next evening on that side. One of the archive is opened first. */
  const turn = (step: 1 | -1) => {
    const next = evenings[at + step]
    const beside = (time: number) => (step > 0 ? time < night.from : time > night.to)
    // The next one itself may miss one of its logs.
    const nearer = (time: number) => !next || (step > 0 ? time >= next.from : time <= next.to)
    const between = saved.filter((s) => beside(moment(s.started)) && nearer(moment(s.started)))
    const stored = between.at(step > 0 ? 0 : -1)
    if (!stored) return next && (() => show(next, latest))
    return async () => {
      setBusy(true)
      const all = nights(await fetch(stored.files), choices)
      setBusy(false)
      // One log can hold more than one evening.
      const opened = all
        .filter((n) => [...n.pulls, ...n.resets].some((f) => stored.files.includes(f.file)))
        .at(step > 0 ? 0 : -1)
      if (opened) show(opened, all[0].from)
    }
  }
  const text = nightText(night, currentLocale(), night.groups.some((g) => g.kills.count) ? scope : 'all')
  const fights = [...night.pulls, ...night.resets, ...night.trash]
  return (
    <>
      {missing(new Set(fights.map((f) => f.file)))}
      <div className="nt">
        <Head night={night} text={text} demo={demo} en={en} older={turn(1)} newer={turn(-1)} busy={busy} />
        <Evening
          key={night.from}
          night={night}
          hidden={hidden}
          en={en}
          scope={scope}
          setScope={(scope) => setSelection({ from: night.from, scope })}
          kept={kept?.from === night.from ? kept : undefined}
          keep={(now) => (view.current = now)}
          open={open}
          toggle={(f) => setChoices(changeSides(f, choices))}
        />
      </div>
    </>
  )
}
