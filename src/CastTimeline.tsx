import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  Maximize2,
  Minimize2,
  Skull,
} from 'lucide-react'
import { classes, clock, exportRoster, fmt, nameColor, type Roster } from './analysis.ts'
import { classIcon } from './art.ts'
import {
  Axis,
  bring,
  Dead,
  Lanes,
  Sample,
  seenIn,
  Strip,
  useStretch,
  useWidth,
  type Lane,
  type LaneGroup,
  type Stretch,
} from './CastLanes.tsx'
import { CastList, castTable, passes, type Filter } from './CastList.tsx'
import {
  around,
  foeLanes,
  isPicked,
  memberLanes,
  openLanes,
  SHORT,
  spellName,
  xOf,
  type Look,
  type SpellLane,
  type View,
} from './castMarks.ts'
import {
  Choice,
  count,
  Fact,
  lasting,
  lostReason,
  others,
  period,
  ReplayButton,
  sayCast,
  seconds,
  selfDamage,
  Spell,
  SpellLabel,
  Stamp,
  statusWord,
  Who,
  type CastsPage,
} from './CastParts.tsx'
import {
  castFigures,
  castTimeline,
  fightCasts,
  isCast,
  landed,
  landing,
  within,
  type CastFigures,
  type CastSpan,
  type CastTimeline,
  type FightCasts,
} from './castTimeline.ts'
import { crowdLabel } from './crowds.ts'
import { csvName, downloadCsv } from './csv.ts'
import { HealingCheck, type GapPick } from './HealingCheck.tsx'
import type { GapRule } from './healingGaps.ts'
import { KeepNames, useKeepNames } from './KeepNames.tsx'
import { recorderNote } from './Person.tsx'
import { language } from './locale.ts'
import type { Actor, Fight, LogEvent } from './model.ts'
import { firstLoss } from './reviewRules.ts'
import { stepTo } from './stepTo.ts'
import type { Seek } from './watch.ts'

type Mode = 'casts' | 'gaps'
type Part = { f: Fight; from: number; to: number }
// The page opens the way it was left, on the next pull as well as after a look at another tab.
const kept = {
  mode: 'casts' as Mode,
  rule: { line: 70, min: 3 } as GapRule,
  who: '',
  /** The last question of another page. It is answered once. */
  asked: undefined as { time: number } | undefined,
  /** What was looked at in the healing gaps, by fight. */
  picks: {} as Record<string, GapPick>,
}

export function CastTimelinePanel({
  f,
  r,
  seek,
  initial,
  at,
  hidden,
  back,
  showDeath,
}: {
  f: Fight
  r: Roster
  seek: Seek
  initial?: string
  /** The death of `initial` another page asks about. A new object is a new question. */
  at?: { time: number }
  hidden: boolean
  back?: () => void
  showDeath?: (e: LogEvent) => void
}) {
  const en = language()
  const casts = useMemo(() => fightCasts(f), [f])
  // A member is opened from their own page to see what they cast.
  const [mode, show] = useState<Mode>(initial && !at ? 'casts' : kept.mode)
  const [rule, change] = useState(kept.rule)
  const [who, choose] = useState(initial || kept.who)
  const [asked, ask] = useState(kept.asked)
  const [picks, pick] = useState(kept.picks)
  if (at && at !== asked) {
    ask(at)
    if (initial) pick({ ...picks, [f.id]: { who: initial, at: at.time } })
    show('gaps')
  }
  useEffect(() => {
    Object.assign(kept, { mode, rule, who, asked, picks })
  }, [mode, rule, who, asked, picks])
  // What was open before the other mode took over.
  const part = useRef<Part>(undefined)
  const modes = (
    <>
      {back && (
        <button
          type="button"
          className="ct-back"
          aria-label={en ? 'Back to player' : '返回成员'}
          title={en ? 'Back to player' : '返回成员'}
          onClick={back}
        >
          <ArrowLeft />
        </button>
      )}
      <div className="ct-modes fl-switch" role="group" aria-label={en ? 'View' : '查看方式'}>
        <button type="button" aria-pressed={mode === 'casts'} onClick={() => show('casts')}>
          {en ? 'Player / boss casts' : '个人 / 首领施法'}
        </button>
        <button type="button" aria-pressed={mode === 'gaps'} onClick={() => show('gaps')}>
          {en ? 'Healing gaps' : '断疗排查'}
        </button>
      </div>
      <i className="ct-rule" />
    </>
  )
  const page = { f, r, casts, seek, modes }
  return (
    <section className="ct" aria-label={en ? 'Casts' : '施法时间线'}>
      {mode === 'casts' ? (
        <Casts key={f.id} {...page} {...{ hidden, who, choose, part }} />
      ) : (
        <HealingCheck
          key={f.id}
          {...page}
          {...{ rule, change, showDeath }}
          choice={picks[f.id]}
          choose={(choice) => pick({ ...picks, [f.id]: choice })}
          open={(id, from, to) => {
            part.current = { f, from, to }
            choose(id)
            show('casts')
          }}
        />
      )}
    </section>
  )
}
// ---- whose casts ----

/** A member, or every enemy of one name: five adds of a kind cast as one. */
type Subject = {
  key: string
  name: string
  units: string[]
  kind: 'boss' | 'player' | 'enemy'
  member?: Actor
}
const groupNames = { boss: ['首领', 'Boss'], player: ['团队成员', 'Players'], enemy: ['敌方小怪', 'Adds'] }

function subjectsOf(f: Fight, r: Roster, casts: FightCasts) {
  const foes = new Map<string, Subject>()
  for (const { id, kind } of f.actors) {
    if (kind !== 'boss' && kind !== 'enemy') continue
    // Of the adds only those with a cast bar matter: theirs are the casts somebody could stop.
    const bars = casts.units.get(id)?.some((s) => isCast(s) && s.status !== 'instant')
    if (kind === 'enemy' && !bars) continue
    const key = kind + '/' + r.name(id)
    const same = foes.get(key)
    if (same) same.units.push(id)
    else foes.set(key, { key, name: r.name(id), units: [id], kind })
  }
  const all = [...foes.values()]
  return {
    boss: all.filter((s) => s.kind === 'boss'),
    player: r.team.map(
      (a): Subject => ({ key: a.id, name: r.name(a.id), units: [a.id], kind: 'player', member: a }),
    ),
    enemy: all.filter((s) => s.kind === 'enemy'),
  }
}
/** Whoever wrote the log, else the member who healed most: theirs is the busiest timeline. */
function firstOf(f: Fight, members: Subject[], casts: FightCasts) {
  const healed = (s: Subject) =>
    (casts.units.get(s.key) ?? []).reduce((n, c) => n + (c.mends ? (c.amount ?? 0) : 0), 0)
  return (
    members.find((s) => s.key === f.recorder) ??
    [...members].sort((a, b) => healed(b) - healed(a)).at(0)
  )
}

type CastsProps = CastsPage & {
  hidden: boolean
  who: string
  choose: (key: string) => void
  part: RefObject<Part | undefined>
}
function Casts(props: CastsProps) {
  const { f, r, casts, who } = props
  const subjects = useMemo(() => subjectsOf(f, r, casts), [f, r, casts])
  const all = [...subjects.boss, ...subjects.player, ...subjects.enemy]
  const subject = all.find((s) => s.key === who) ?? firstOf(f, subjects.player, casts) ?? all[0]
  if (!subject) return <div className="ct-bar">{props.modes}</div>
  return <Timeline {...props} subjects={subjects} subject={subject} />
}

// ---- the page ----

/** The lanes with anything on the open part. The number is what the list below holds of it. */
const laneRows = (lanes: SpellLane[], v: View) =>
  openLanes(lanes, v).map(({ lane, count }) => ({
    key: lane.key,
    marks: lane.marks,
    label: <SpellLabel lane={lane} count={count} />,
  }))
const byTime = (lanes: SpellLane[]) =>
  lanes.flatMap((l) => l.marks).sort((a, b) => a.at - b.at || a.id - b.id)
// More lanes of one enemy push the member's own out of sight.
const MOST = 6

function Timeline({
  f,
  r,
  casts,
  seek,
  modes,
  hidden,
  choose,
  part,
  subjects,
  subject,
}: CastsProps & { subjects: ReturnType<typeof subjectsOf>; subject: Subject }) {
  const en = language()
  const names = useKeepNames(hidden)
  const { member } = subject
  const line = useMemo(() => castTimeline(f, subject.units, casts), [f, casts, subject.key])
  const { timed } = line
  const healer = useMemo(() => {
    const whole = castFigures(f, line, 0, f.duration)
    return whole.heal + whole.shield > whole.damage
  }, [line])
  const death = useMemo(() => firstLoss(f, r)?.t ?? 0, [f, r])
  const stretch = useStretch(f.duration, () => {
    const was = part.current
    return was?.f === f ? [was.from, was.to] : around(death, f.duration)
  })
  const { from, to } = stretch
  useEffect(() => {
    part.current = { f, from, to }
  }, [from, to])
  const [shots, showShots] = useState(false)
  const [rest, showRest] = useState(false)
  const [filter, refine] = useState<Filter>({})
  const [hold, keep] = useState<number>()
  const [area, width] = useWidth(!!line.spans.length)

  const spans = useMemo(
    () => (shots ? line.spans : line.spans.filter((s) => s.status !== 'auto')),
    [line, shots],
  )
  const own = useMemo(() => {
    const aim = (s: CastSpan) => {
      const target = r.actors.get(s.dst)
      return target?.kind === 'player' ? classIcon(target.spec) : undefined
    }
    return member ? memberLanes(spans, aim) : foeLanes(f, spans)
  }, [f, r, spans])
  // What a member cast is read against what the boss did, or the adds where there is no boss.
  const foes = useMemo(() => {
    if (!member) return []
    return (subjects.boss.length ? subjects.boss : subjects.enemy).map((s) => ({
      ...s,
      lanes: foeLanes(f, castTimeline(f, s.units, casts).spans),
    }))
  }, [f, casts, subjects, !member])
  /** The last cast before the first death: what was done while there was still time. */
  const before = (list: CastSpan[]) => {
    const seen = list.filter((s) => isCast(s) && within(s, from, to))
    return (seen.filter((s) => landing(s) <= death).at(-1) ?? seen[0])?.id
  }
  const [picked, pick] = useState(() => before(spans))
  const ownMarks = useMemo(() => byTime(own), [own])
  const foeMarks = useMemo(() => byTime(foes.flatMap((s) => s.lanes)), [foes])
  const order = foeMarks.some((m) => m.id === picked) ? foeMarks : ownMarks
  const current = [...spans, ...foeMarks.map((m) => m.span!)].find((s) => s.id === picked)
  const follow = (s: CastSpan) => seek(Math.max(0, s.start - 2), s.src, true)

  const v: View = { from, to, width }
  const groups: LaneGroup[] = []
  for (const foe of foes) {
    const lanes = laneRows(foe.lanes, v)
    if (!lanes.length) continue
    const more = lanes.length - MOST
    groups.push({
      key: foe.key,
      title: groupNames[foe.kind][+en] + ' · ' + foe.name,
      lanes: rest ? lanes : lanes.slice(0, MOST),
      extra: more > 0 && (
        <button type="button" className="ct-more" aria-expanded={rest} onClick={() => showRest(!rest)}>
          {rest ? (en ? 'Show fewer' : '收起') : en ? 'Show ' + more + ' more' : '显示其余 ' + more + ' 项'}
          <ChevronRight />
        </button>
      ),
    })
  }
  groups.push({
    key: subject.key,
    title: member ? (
      <span data-raw="name">{subject.name}</span>
    ) : (
      groupNames[subject.kind][+en] + ' · ' + subject.name
    ),
    lanes: laneRows(own, v).map((lane) => ({ ...lane, under: <Dead dead={line.dead} v={v} /> })),
    extra: line.spans.some((s) => s.status === 'auto') && (
      <button type="button" className="ct-more" aria-expanded={shots} onClick={() => showShots(!shots)}>
        {shots
          ? en ? 'Hide auto shots' : '隐藏自动射击'
          : en ? 'Show auto shots' : '显示自动射击'}
        <ChevronRight />
      </button>
    ),
  })

  // The list prints when a cast landed, so that is its order too.
  const open = spans.filter((s) => within(s, from, to)).sort((a, b) => landing(a) - landing(b))
  const rows = open.filter((s) => passes(s, filter))
  const save = () => {
    const file = exportRoster(f, r, names.keep)
    downloadCsv(csvName(en ? 'Casts' : '施法时间线', f, names.keep), castTable(rows, file, timed, en))
  }
  const select = (key: string) => {
    const next = Object.values(subjects).flat().find((s) => s.key === key)!
    choose(key)
    refine({})
    pick(before(castTimeline(f, next.units, casts).spans))
  }
  return (
    <>
      <div className="ct-bar">
        {modes}
        <Choice
          label={en ? 'Show casts of' : '查看对象'}
          value={subject.key}
          set={select}
          options={(['boss', 'player', 'enemy'] as const).map(
            (kind) =>
              subjects[kind].length > 0 && (
                <optgroup key={kind} label={groupNames[kind][+en]}>
                  {subjects[kind].map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.name}
                      {s.member ? ' · ' + className(s.member) + recorderNote(r, s.key) : ''}
                    </option>
                  ))}
                </optgroup>
              ),
          )}
        >
          {member && classIcon(member.spec) && <img src={classIcon(member.spec)} alt="" />}
          <b data-raw="name" style={member && { color: nameColor(member) }}>
            {subject.name}
          </b>
          <small>{member ? className(member) : groupNames[subject.kind][+en]}</small>
        </Choice>
        <span className="ct-push" />
        <KeepNames {...names} en={en} />
        <button type="button" className="ct-act" disabled={!rows.length} onClick={save}>
          <Download />
          {en ? 'Export CSV' : '导出 CSV'}
          <small>{count(rows.length, en, '条', 'row')}</small>
        </button>
      </div>
      {line.spans.length ? (
        <>
          <Summary
            {...{ line, stretch, healer, member: !!member }}
            figures={castFigures(f, line, from, to)}
            narrow={() => stretch.set(...around(current ? landing(current) : death, f.duration))}
          />
          <div className="ct-card ct-time">
            <div className="ct-whole">
              <div className="ct-label">
                <span>{en ? 'Whole fight' : '全场'}</span>
                <small>{clock(f.duration)}</small>
              </div>
              <Strip
                marks={ownMarks}
                deaths={r.deaths}
                duration={f.duration}
                stretch={stretch}
                width={width}
                drag={(on) => keep(on ? area.current!.clientHeight : undefined)}
              />
            </div>
            <Axis v={v} />
            <Lanes
              label={en ? 'Casts' : '施法'}
              groups={groups}
              order={order}
              stretch={stretch}
              duration={f.duration}
              picked={picked}
              pick={(m) => pick(m.id)}
              play={(m) => follow(m.span!)}
              say={(m) => sayCast(m.span!, r, timed, en)}
              over={<DeathFlags deaths={r.deaths} r={r} v={v} />}
              area={area}
              width={width}
              hold={hold}
            />
            {current && (
              <Readout
                s={current}
                r={r}
                timed={timed}
                seek={seek}
                step={(by) => {
                  const next = order[order.findIndex((m) => isPicked(m, picked)) + by]
                  if (!next) return undefined
                  return () => {
                    pick(next.id)
                    bring(stretch, next.at)
                  }
                }}
              />
            )}
            <Legend
              lanes={groups.flatMap((g) => g.lanes)}
              v={v}
              boss={!subjects.enemy.includes(subject) && subjects.boss.length > 0}
              fallen={r.deaths.some((e) => e.t >= from && e.t <= to)}
              dead={line.dead.some(([a, b]) => a < to && b > from)}
            >
              {!timed
                ? en
                  ? 'This log has no cast starts. Marks stand where casts landed.'
                  : '这份日志没有读条开始的记录，标记画在生效时刻'
                : member && !line.cancels
                  ? en
                    ? 'A log names the cancelled casts of its recorder only.'
                    : '游戏日志只记录日志记录者本人取消的施法'
                  : ''}
            </Legend>
          </div>
          <CastList
            {...{ spans, open, rows, r, timed, healer, picked, pick, filter, refine }}
            time={period(from, to)}
            play={follow}
          />
        </>
      ) : (
        <div className="ct-card ct-none">{en ? 'No casts on record' : '没有记录到施法'}</div>
      )}
    </>
  )
}
const className = (a: Actor) => classes[a.spec || 0]?.[0] ?? ''

/** One line about the open part. It says which part that is, and every figure follows it. */
function Summary({
  line,
  figures: n,
  stretch: { from, to, full, reset },
  healer,
  member,
  narrow,
}: {
  line: CastTimeline
  figures: CastFigures
  stretch: Stretch
  healer: boolean
  member: boolean
  narrow: () => void
}) {
  const en = language()
  const all = n.heal + n.overheal
  const share = all > 0 ? ((100 * n.overheal) / all).toFixed(1) + '%' : ''
  const mana = line.spans.some((s) => s.status === 'mana')
  const zero = (v: number) => (v ? undefined : 'faint')
  return (
    <div className="ct-card ct-sum">
      <div className="ct-facts">
        <span>
          <b>{period(from, to)}</b>
          <small>{Math.round(to - from) + (en ? ' s' : ' 秒')}</small>
        </span>
        <span>
          <Fact name={en ? 'Done' : '完成'}>{fmt(n.done)}</Fact>
          {member && (
            <Fact name={en ? 'Cancelled' : '取消'} tone={line.cancels ? zero(n.failed) : 'faint'}>
              {line.cancels ? fmt(n.failed) : '—'}
            </Fact>
          )}
          <Fact name={en ? 'Interrupted' : '被打断'} tone={zero(n.interrupted)}>
            {fmt(n.interrupted)}
          </Fact>
          {n.cut > 0 && <Fact name={en ? 'Cut short' : '中断'}>{fmt(n.cut)}</Fact>}
        </span>
        <span>
          {healer ? (
            <Fact
              name={en ? 'Healing' : '有效治疗'}
              sub={[
                share && (en ? share + ' overheal' : '过量 ' + share),
                n.shield > 0 && (en ? fmt(n.shield) + ' absorbed' : '护盾 ' + fmt(n.shield)),
              ].filter(Boolean).join(' · ')}
            >
              {fmt(n.heal)}
            </Fact>
          ) : (
            <Fact name={en ? 'Damage' : '伤害'}>{fmt(n.damage)}</Fact>
          )}
        </span>
        {mana && (
          <span>
            <Fact
              name={en ? 'Mana' : '回蓝'}
              tone={n.gains ? 'power' : 'faint'}
              sub={
                n.gains > 0 &&
                '+' + fmt(n.mana) + ' · ' + (en ? fmt(n.waste) + ' overflow' : '溢出 ' + fmt(n.waste))
              }
            >
              {count(n.gains, en, '次', 'gain')}
            </Fact>
          </span>
        )}
        {member && (
          <span>
            <Fact name={en ? 'Longest pause' : '最长空档'}>{seconds(n.pause, en)}</Fact>
          </span>
        )}
      </div>
      {(!full || to > SHORT) && (
        <button type="button" className="ct-act" onClick={full ? narrow : reset}>
          {full ? <Minimize2 /> : <Maximize2 />}
          {full ? (en ? 'Show 30 s' : '只看 30 秒') : en ? 'Whole fight' : '显示全场'}
        </button>
      )}
    </div>
  )
}

const FLAG = 184
/** A line at every death, and a flag with the name, or with the number where several are close. */
function DeathFlags({ deaths, r, v }: { deaths: LogEvent[]; r: Roster; v: View }) {
  const en = language()
  const open = deaths.filter((e) => e.t >= v.from && e.t <= v.to)
  // Near the right end a flag hangs on the left of its line, where the one before may stand.
  const turned = (x: number) => x + FLAG > v.width && x > v.width - x
  const flags: LogEvent[][] = []
  for (const e of open) {
    const last = flags.at(-1)
    const x = xOf(v, e.t)
    if (last && x - xOf(v, last[0].t) < (turned(x) ? 2 * FLAG : FLAG)) last.push(e)
    else flags.push([e])
  }
  return (
    <>
      {open.map((e, i) => (
        <i key={i} className="ct-fall" style={{ left: xOf(v, e.t) }} />
      ))}
      {flags.map((list) => {
        const [e] = list
        const x = xOf(v, e.t)
        const side = turned(x) ? { right: v.width - x + 6 } : { left: x + 6 }
        const room = (turned(x) ? x : v.width - x) - 6
        return (
          <span key={e.t} className="ct-flag" style={{ ...side, maxWidth: Math.min(FLAG - 6, room) }}>
            <Skull />
            {list.length > 1 ? (
              <span>{crowdLabel(list)}</span>
            ) : (
              <>
                <b>{clock(e.t)}</b>
                <span data-raw="name">{r.name(e.dst)}</span>
                <span className="is-word">{en ? ' died' : ' 阵亡'}</span>
              </>
            )}
          </span>
        )
      })}
    </>
  )
}

/** The picked cast, said once in words, with the way to the one before and the one after. */
function Readout({
  s,
  r,
  timed,
  step,
  seek,
}: {
  s: CastSpan
  r: Roster
  timed: boolean
  step: (by: -1 | 1) => (() => void) | undefined
  seek: Seek
}) {
  const en = language()
  const back = step(-1),
    on = step(1)
  const mana = s.status === 'mana'
  const lost = isCast(s) && !landed(s)
  const ran = lasting(s, en)
  return (
    <div className="ct-readout">
      <Stamp at={landing(s)} />
      <Spell spell={s.spell} spellId={s.spellId} label={spellName(s)} size={18} />
      {s.dst && (
        <span className="ct-to">
          <ArrowRight aria-label={en ? 'to' : '目标'} />
          <Who r={r} id={s.dst} more={others(s)} />
        </span>
      )}
      <span className="ct-said">
        {ran && s.status === 'channel' && <Fact name={en ? 'Channel' : '引导'}>{ran}</Fact>}
        {ran && s.status !== 'channel' && <Fact name={en ? 'Cast' : '读条'}>{ran}</Fact>}
        {lost && (
          <Fact name={statusWord(s, timed, en)} tone={s.status === 'interrupted' ? 'red' : 'gold'}>
            <span data-raw={s.by && 'name'}>{lostReason(s, r, en)}</span>
          </Fact>
        )}
        {s.amount != null && (
          <Fact
            name={
              mana
                ? en ? 'Effective mana' : '有效回蓝'
                : s.mends
                  ? en ? 'Effective' : '有效'
                  : s.self
                    ? selfDamage(en)
                    : en ? 'Damage' : '伤害'
            }
            tone={mana ? 'power' : undefined}
            sub={s.crit && (en ? 'crit' : '暴击')}
          >
            {fmt(s.amount)}
          </Fact>
        )}
        {!!s.excess && (mana || s.mends) && (
          <Fact
            name={mana ? (en ? 'Overflow' : '溢出') : en ? 'Overheal' : '过量'}
            tone={mana ? undefined : 'gold'}
            sub={!mana && Math.round((100 * s.excess) / (s.excess + (s.amount ?? 0))) + '%'}
          >
            {fmt(s.excess)}
          </Fact>
        )}
        {!!s.hurt && <Fact name={selfDamage(en)}>{fmt(s.hurt)}</Fact>}
        {s.kills && (
          <Fact name={en ? 'Killed' : '致死'} tone="red">
            <span data-raw="name">{s.kills.map(r.name).join(en ? ', ' : '、')}</span>
          </Fact>
        )}
      </span>
      <span className="ct-steps">
        <button
          type="button"
          className="ct-icon"
          {...stepTo(back)}
          aria-label={en ? 'Previous cast' : '上一次施法'}
        >
          <ChevronLeft />
        </button>
        <button
          type="button"
          className="ct-icon"
          {...stepTo(on)}
          aria-label={en ? 'Next cast' : '下一次施法'}
        >
          <ChevronRight />
        </button>
      </span>
      <ReplayButton at={s.start} who={s.src} seek={seek} />
    </div>
  )
}

const samples: [Look | 'trail', string, string][] = [
  ['cast', '施法', 'Cast'],
  ['trail', '读条', 'Cast time'],
  ['over', '全部过量', 'All overheal'],
  ['mana', '回蓝', 'Mana'],
  ['auto', '自动射击', 'Auto shot'],
  ['lost', '取消或中断', 'Cancelled or cut short'],
  ['kick', '被打断', 'Interrupted'],
  ['bar', '首领读条', 'Boss cast'],
  ['spell', '首领技能', 'Boss ability'],
  ['fatal', '致死的一次', 'Killing blow'],
]
/** A sample of each mark that is on screen, and nothing about one that is not. */
function Legend({
  lanes,
  v,
  boss,
  fallen,
  dead,
  children,
}: {
  lanes: Lane[]
  v: View
  boss: boolean
  fallen: boolean
  dead: boolean
  children?: string
}) {
  const en = language()
  const { looks, aim } = seenIn(lanes, v)
  const word = (zh: string) => (boss ? zh : zh.replace('首领', '敌方'))
  const words = (us: string) => (boss ? us : us.replace('Boss', 'Enemy'))
  return (
    <div className="ct-legend">
      {samples.map(
        ([look, zh, us]) =>
          looks.has(look) && (
            <span key={look}>
              <Sample look={look} />
              {en ? words(us) : word(zh)}
            </span>
          ),
      )}
      {fallen && (
        <span>
          <i className="ct-fall" />
          {en ? 'Death' : '阵亡'}
        </span>
      )}
      {dead && (
        <span>
          <i className="ct-dead" />
          {en ? 'Dead' : '已阵亡'}
        </span>
      )}
      {aim && (
        <span>
          <img src={aim} alt="" />
          {en ? 'Class of the target' : '施法目标的职业'}
        </span>
      )}
      {children && (
        <span className="ct-note">
          <Info />
          {children}
        </span>
      )}
    </div>
  )
}
