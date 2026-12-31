import {
  memo,
  useMemo,
  useReducer,
  useState,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import { WildSpirits } from './WildSpirits.tsx'
import { WILD_KING } from './wildSpirits.ts'
import { SonyaDesk } from './SonyaDesk.tsx'
import { useForgetName } from './KeepNames.tsx'
import { Recorder, recorderNote } from './Person.tsx'
import { PictureButton } from './PictureDialog.tsx'
import { wipePicture } from './pictureWipe.ts'
import { memberMatches } from './playerNames.ts'
import { SONYA, sonyaReport } from './sonya.ts'
import {
  ShieldAlert,
  Skull,
  Footprints,
  Ban,
  Waves,
  Wind,
  Users,
  Play,
  Search,
  ListFilter,
  ChevronRight,
  Clock3,
  ChevronDown,
  Flag,
  Target,
  Check,
  Lightbulb,
  Lock,
  ShieldQuestion,
  ArrowRight,
} from 'lucide-react'
import {
  CardSource,
  CoachNav,
  CoachingPanel,
  VerdictBar,
  type Mode,
  type OpenCard,
} from './Coaching.tsx'
import { recordOf } from './attempts.ts'
import {
  coaching,
  notes,
  ruled,
  type Observation,
  type Ruling,
  type Notes,
} from './reviewMetrics.ts'
import type { Fight, LogEvent } from './model.ts'
import { clock, exportRoster, fmt, nameColor, kinds, type Roster } from './analysis.ts'
import { classIcon, spellIcon } from './art.ts'
import { currentLocale, englishTerm } from './locale.ts'
import type { Query } from './finder.ts'
import { runUp, watchDeath, type Seek } from './watch.ts'
import { isStranger } from './bossBook.ts'
import { keyAbilities, wantsAbilities } from './keyAbilities.ts'
import { KeyAbilities } from './KeyAbilities.tsx'
import { lossesOf, peopleOf, reviewRows, type Use } from './reviewUses.ts'
import {
  carriersOf,
  reviewFight,
  movementEvidence,
  heldNote,
  adviceFor,
  isSacrifice,
  meleeNote,
  sacrificeName,
  skillName,
  type Finding,
  type Cause,
} from './reviewRules.ts'
import { conclusion } from './conclusion.ts'
import { WipeLine } from './WipeNote.tsx'

const requested = new WeakMap<Fight, number>()
const unruled: Notes = {}
type ReviewProps = {
  all: Fight[]
  openPull: (key: string) => void
  f: Fight
  r: Roster
  en: boolean
  demo: boolean
  seek: Seek
  find: (q: Query) => void
  journal?: OpenCard
  /** The open section. It outlasts the fight, so that the next pull goes on with it. */
  mode: Mode
  view: (mode: Mode) => void
}
const category = {
  interrupt: ['漏断', 'Missed kicks', Ban],
  position: ['可躲技能', 'Avoidable', Footprints],
  spread: ['波及', 'Splash', Waves],
  dispel: ['驱散', 'Dispel', Wind],
  raid: ['协作', 'Team', Users],
  death: ['阵亡', 'Deaths', Skull],
} as const
const keys = Object.keys(category) as Cause[]
/** The name of one entry. The tabs count several. */
const single = ({ kind, given }: Finding, en: boolean) =>
  given
    ? sacrificeName[+en]
    : en
      ? category[kind][1].replace(/(kick|Death)s$/, '$1')
      : category[kind][0]
const labels = {
  damage: 'Damage',
  cast: 'Cast',
  start: 'Casting',
  interrupt: 'Interrupt',
  dispel: 'Dispel',
  debuff: 'Debuff',
  death: 'Death',
  miss: 'Miss',
  absorb: 'Absorb',
  heal: 'Healing',
}
const unique = (rows: string[]) => [...new Set(rows)]
const hits = (list: LogEvent[]) => list.reduce((total, h) => total + (h.amount || 0), 0)
const last = (i: Finding) =>
  i.kind === 'death' ? i.evidence.filter((e) => e.kind === 'damage').at(-1) : undefined
const subject = (i: Finding) => last(i) || i.event
/** Everything about one use of an ability as one finding. It belongs to nobody, so nobody can be
 * confirmed or excused with it. */
function whole(use: Use): Finding {
  const all = <T,>(read: (i: Finding) => T[]) => [...new Set(use.items.flatMap(read))]
  return {
    ...use.items[0],
    focus: undefined,
    held: undefined,
    affected: peopleOf(use),
    evidence: all((i) => i.evidence).sort((a, b) => a.t - b.t),
    hits: all((i) => i.hits),
    deaths: lossesOf(use),
  }
}
/** What was picked in the list. `one` picks a single member out of a use that hit several. */
type Pick = { index: number; one?: boolean }
const nothing: Pick = { index: -1 }

export const Review = memo(
  function Review(props: ReviewProps) {
    const { f, r, en, seek, find, mode, view } = props
    const t = (cn: string, eng: string) => (en ? eng : cn)
    const name = r.name
    const report = useMemo(() => reviewFight(f, r), [f, r])
    const { issues, packets, cause, kicks, lead } = report
    const events = useMemo(() => reviewRows(issues), [issues])
    const abilities = useMemo(
      () => (wantsAbilities(f) ? keyAbilities(f, r, report) : []),
      [f, r, report],
    )
    // The monitor can replace the fight while it is open. Its rulings move along in `notes`.
    const decisions = notes.get(recordOf(f)) ?? unruled
    const [, redraw] = useReducer((n: number) => n + 1, 0)
    const data = useMemo(() => coaching(f, props.all, report), [f, props.all, report, decisions])
    const setRuling = (idx: number, rule: Ruling) => {
      notes.set(recordOf(f), { ...decisions, [idx]: rule })
      ruled.dispatchEvent(new Event('change'))
      redraw()
    }
    const assign = issues.map((_, i) => decisions[i]?.assigned || '')
    const anchor = useRef<HTMLDivElement>(null)
    const [filter, change] = useState<Cause | ''>('')
    const [who, target] = useState('')
    const [term, query] = useState('')
    useForgetName(r, term, () => query(''))
    const [picked, pick] = useState<Pick>(() =>
      requested.has(f) ? { index: requested.get(f)!, one: true } : nothing,
    )
    // The use whose members are listed, by any of them.
    const [unfolded, unfold] = useState<Finding | undefined>(() => issues[requested.get(f) ?? -1])
    useLayoutEffect(() => {
      if (requested.has(f)) {
        requested.delete(f)
        anchor.current?.scrollIntoView({ block: 'start' })
      }
    }, [f])
    const [onlyFatal, restrict] = useState(false)
    const current = useRef<HTMLButtonElement>(null)
    const list = useRef<HTMLDivElement>(null)
    const body = useRef<HTMLDivElement>(null)
    const page = useRef<HTMLElement>(null)
    /** How far the list has to scroll until the chosen row is in sight. Nothing if it is. */
    const beyond = () => {
      const p = list.current,
        el = current.current
      if (!p || !el) return 0
      const above = p.getBoundingClientRect().top + p.clientTop
      const top = el.getBoundingClientRect().top - above
      // Heights are rounded, places are not.
      if (top > -1 && top + el.offsetHeight < p.clientHeight + 1) return 0
      // The row before it stays in sight, and none is cut at the upper edge.
      const before = el.closest('.rv-use')?.previousElementSibling
      return el.matches('.rv-one')
        ? top - p.clientHeight / 3
        : (before ?? el).getBoundingClientRect().top - above
    }
    const reach = () => {
      if (list.current) list.current.scrollTop += beyond()
    }
    // The list ends with the window. What stands above it changes its height with the text.
    useLayoutEffect(() => {
      const fit = () => {
        const top = body.current?.getBoundingClientRect().top
        if (top === undefined || !page.current?.offsetParent) return
        // A shorter list keeps the chosen row, unless the player had scrolled away from it.
        const seen = !beyond()
        page.current.style.setProperty('--rv-top', Math.round(top + scrollY) + 'px')
        if (seen) reach()
      }
      const observer = new ResizeObserver(fit)
      observer.observe(page.current!)
      addEventListener('resize', fit)
      return () => {
        observer.disconnect()
        removeEventListener('resize', fit)
      }
    }, [])
    const relevant = (i: Finding) =>
      !who || who === i.focus || i.affected.includes(who) || who === assign[issues.indexOf(i)]
    const base = issues.filter(
      (i) =>
        relevant(i) &&
        (!term.trim() ||
          (i.focus && memberMatches(name(i.focus), term)) ||
          i.affected.some((id) => memberMatches(name(id), term)) ||
          [
            category[i.kind][en ? 1 : 0],
            i.focus ? name(i.focus) : '',
            ...i.affected.map(name),
            subject(i).spell,
            subject(i).spellId,
            skillName(subject(i), en),
          ]
            .join(' ')
            .toLowerCase()
            .includes(term.trim().toLowerCase())),
    )
    const rows = reviewRows(base, filter, onlyFatal)
    const chosen = issues[picked.index]
    const holding = (i?: Finding) => i && rows.find((use) => use.items.includes(i))
    const shown = holding(chosen) ?? holding(lead) ?? rows[0]
    const alone = shown?.items.length === 1 || (picked.one && shown?.items.includes(chosen))
    /** The single finding on the right. Without one the whole use stands there. */
    const active = !alone ? undefined : shown.items.includes(chosen) ? chosen : shown.items[0]
    const idx = issues.indexOf(active ?? shown?.items[0])
    /** A death is always listed with the others: under 「全部」 another row may tell it already. */
    const show = (i?: Finding, one = false) => {
      view('events')
      change(i?.kind === 'death' ? 'death' : '')
      target('')
      query('')
      restrict(false)
      pick(i ? { index: issues.indexOf(i), one } : nothing)
      if (one) unfold(i)
    }
    useLayoutEffect(reach, [idx, alone, filter, who, term, onlyFatal])
    const first = cause?.first ?? packets.find((d) => !isSacrifice(d)) ?? packets[0]
    const burst = cause?.cluster || []
    const { later } = data
    const finished = kicks.flat().filter((c) => !c.by).length
    // As in the list below: an ability that hits seven people counts once.
    const flags = events.filter((use) => use.kind !== 'death').length
    const wipe = f.result === 'wipe'
    const told = useMemo(() => (wipe ? conclusion(f, r, en, report) : undefined), [wipe, f, r, en, report])
    const affected = (i: Finding) =>
      i.focus
        ? name(i.focus)
        : i.kind === 'interrupt' && assign[issues.indexOf(i)]
          ? name(assign[issues.indexOf(i)])
          : t('团队', 'Team')
    const found = (i: Finding) =>
      i.affected.length > 0 && i.kind !== 'death' && !(i.kind === 'dispel' && i.focus)
        ? (i.kind === 'position'
            ? t(i.hits.length + ' 次命中', i.hits.length + (i.hits.length === 1 ? ' hit' : ' hits'))
            : t(i.affected.length + ' 人受影响', i.affected.length + ' affected')) +
          (i.held ? t(' · 被控', ' · controlled') : '')
        : ''
    const crowd = (use: Use) => {
      const n = peopleOf(use).length
      return use.kind === 'position'
        ? t(n + ' 人命中', n + ' hit')
        : use.kind === 'spread'
          ? t('波及 ' + n + ' 人', n + ' splashed')
          : t(n + ' 人受影响', n + ' affected')
    }
    /** One member who died needs no number. */
    const lost = (n: number, one = false) =>
      n > 0 && (
        <em>
          <Skull />
          {one ? t('阵亡', 'died') : t(n + ' 人阵亡', n + ' died')}
        </em>
      )
    const primary = lead && subject(lead)
    const heading = wipe && !packets.length
      ? t('本场未记录到成员阵亡', 'No recorded player deaths')
      : t(
          (flags ? flags + ' 条机制线索 · ' : '') + (packets.length ? packets.length + ' 次阵亡' : '本场无阵亡'),
          flags +
            (flags === 1 ? ' mechanic signal · ' : ' mechanic signals · ') +
            packets.length +
            (packets.length === 1 ? ' death' : ' deaths'),
        )
    const person = (id: string) => {
      const actor = r.actors.get(id),
        pic = classIcon(actor?.spec)
      return (
        <span
          className="rv-person"
          style={{ '--rv-class': actor ? nameColor(actor) : 'var(--text)' } as CSSProperties}
        >
          {pic && <img alt="" src={pic} />}
          {name(id)}
          <Recorder r={r} id={id} />
        </span>
      )
    }
    return (
      <section className="rv" data-review="" ref={page}>
        <div className="rv-overview">
          <div className="rv-top">
            <div className="rv-lead">
              <div className="rv-tag">
                <ShieldAlert />
                {t('机制复盘', 'Review')}
                <span> / </span>
                {wipe
                  ? t('团灭经过', 'Wipe summary')
                  : t('战斗小结', 'Fight summary')}
              </div>
              {told ? <WipeLine told={told} every={packets.length} /> : <h2>{heading}</h2>}
              {later !== undefined && (
                <button
                  className="rv-later"
                  onClick={() => seek(Math.max(0, later - runUp), undefined, true)}
                >
                  <Play />
                  {t('减员过半在 ', 'More than half the group was down at ') + clock(later)}
                </button>
              )}
            </div>
            {wipe && packets.length > 0 && (
              <PictureButton
                className="rv-picture"
                hidden={r.hidden}
                demo={props.demo}
                draw={(setting, keep) =>
                  wipePicture(f, exportRoster(f, r, keep), props.all, currentLocale(), setting, keep)
                }
              />
            )}
            <div className="rv-cards">
              <button
                disabled={!first}
                onClick={() => show(issues.find((i) => i.event === first.death))}
              >
                <span>
                  <Skull />
                  {t('首次阵亡', 'First death')}
                </span>
                <b>{first ? name(first.death.dst) : '—'}</b>
                <small>{first ? clock(first.death.t, true) : t('无记录', 'No record')}</small>
              </button>
              <button
                disabled={!lead}
                title={primary ? skillName(primary, en) : undefined}
                onClick={() => show(lead)}
              >
                <span>
                  <Flag />
                  {t('优先回看', 'Start here')}
                </span>
                <b>{primary ? skillName(primary, en) : '—'}</b>
                <small>{primary ? clock(primary.t, true) : t('无记录', 'No record')}</small>
              </button>
              <button
                disabled={!finished}
                onClick={() => {
                  show()
                  change('interrupt')
                }}
              >
                <span>
                  <Ban />
                  {t('漏断读条', 'Missed kicks')}
                </span>
                <b>
                  {finished} <em>/ {kicks.flat().length}</em>
                </b>
                <small>{t('已统计轮次', 'Tracked casts')}</small>
              </button>
            </div>
          </div>
          {packets.length > 0 && (
            <Trail key={f.id + en} count={packets.length} hidden={r.hidden} en={en}>
              {packets.map((p, i) => (
                <button
                  key={i}
                  className={burst.includes(p) ? 'rv-spot fl-pick' : 'fl-pick'}
                  aria-current={active?.event === p.death ? 'true' : undefined}
                  title={
                    clock(p.death.t, true) +
                    ' · ' +
                    name(p.death.dst) +
                    (p.last ? ' · ' + skillName(p.last, en) : '')
                  }
                  onClick={() => show(issues.find((i) => i.event === p.death))}
                >
                  <time>{clock(p.death.t)}</time>
                  {person(p.death.dst)}
                  {isSacrifice(p) && <em className="fl-tag">{sacrificeName[+en]}</em>}
                </button>
              ))}
            </Trail>
          )}
        </div>
        <div className="co-anchor" ref={anchor} />
        <CoachNav
          mode={mode}
          model={data}
          events={events.length}
          change={view}
          en={en}
          r={r}
        />
        {mode !== 'events' ? (
          <CoachingPanel
            key={mode}
            {...props}
            model={data}
            mode={mode}
            change={view}
            inspect={(obs) => {
              if (obs.pull === f) {
                show(issues[obs.index], true)
                requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: 'start' }))
              } else {
                requested.set(obs.pull, obs.index)
                view('events')
                props.openPull(obs.pull.id)
              }
            }}
          />
        ) : (
          <>
            {(issues.length > 0 || !abilities.length) && <div className="rv-filters">
              <div className="rv-tabs fl-filter">
                {(['', ...keys] as (Cause | '')[]).map((k) => {
                  if (k && !issues.some((i) => i.kind === k)) return null
                  const Icon = k ? category[k][2] : ListFilter
                  return (
                    <button
                      key={k}
                      aria-pressed={filter === k}
                      onClick={() => {
                        change(k)
                        pick(nothing)
                      }}
                    >
                      <Icon />
                      {k ? category[k][en ? 1 : 0] : t('全部', 'All')}
                      {k && <b>{reviewRows(base, k, onlyFatal).length}</b>}
                    </button>
                  )
                })}
              </div>
              <div className="rv-inputs">
                <label>
                  <input
                    type="checkbox"
                    checked={onlyFatal}
                    onChange={(e) => restrict(e.target.checked)}
                  />
                  {t('关联阵亡', 'Deaths linked')}
                </label>
                <label className="rv-select">
                  <select
                    value={who}
                    onChange={(e) => target(e.target.value)}
                    aria-label={t('筛选角色', 'Filter player')}
                  >
                    <option value="">{t('全部成员', 'All players')}</option>
                    {r.team.map((a) => (
                      <option key={a.id} value={a.id}>
                        {name(a.id)}
                        {recorderNote(r, a.id)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
                <label className="rv-query">
                  <Search />
                  <input
                    type="search"
                    value={term}
                    onChange={(e) => query(e.target.value)}
                    placeholder={t('成员、技能或编号', 'Player, spell or ID')}
                    aria-label={t('搜索复盘', 'Search review')}
                  />
                </label>
              </div>
            </div>}
            {shown ? (
              <div className="rv-body" ref={body}>
                <div className="rv-list" ref={list}>
                  {rows.map((use) => {
                    const [i] = use.items
                    const Icon = category[use.kind][2],
                      e = subject(i),
                      pic = spellIcon(e.spellId, e.spell),
                      several = use.items.length > 1,
                      open = several && use.items.includes(unfolded!),
                      here = use === shown && (!several || !active)
                    return (
                      <div key={issues.indexOf(i)} className="rv-use">
                        <button
                          ref={here ? current : undefined}
                          className={'rv-event fl-row is-' + use.kind}
                          aria-pressed={here}
                          aria-expanded={several ? open : undefined}
                          onClick={() => {
                            pick({ index: issues.indexOf(i) })
                            if (several) unfold(open && here ? undefined : i)
                          }}
                        >
                          <span>
                            <time>{clock(i.event.t, true)}</time>
                            <small>
                              <Icon />
                              {single(i, en)}
                            </small>
                          </span>
                          <span>{pic ? <img src={pic} alt="" /> : <Icon />}</span>
                          <span>
                            <strong>{skillName(e, en)}</strong>
                            <small>
                              {several
                                ? crowd(use)
                                : [use.kind !== 'raid' && affected(i), found(i)]
                                    .filter(Boolean)
                                    .join(' · ')}
                              {use.kind !== 'death' &&
                                lost(lossesOf(use).length, !several && i.focus === i.deaths[0]?.dst)}
                            </small>
                          </span>
                          {several ? <ChevronDown /> : <ChevronRight />}
                        </button>
                        {open &&
                          use.items.map((one) => {
                            const index = issues.indexOf(one)
                            return (
                              <button
                                key={index}
                                ref={one === active ? current : undefined}
                                className="rv-one fl-row"
                                aria-pressed={one === active}
                                onClick={() => pick({ index, one: true })}
                              >
                                {person(one.focus!)}
                                <small>
                                  {found(one)}
                                  {lost(one.deaths.length, one.focus === one.deaths[0]?.dst)}
                                </small>
                              </button>
                            )
                          })}
                      </div>
                    )
                  })}
                </div>
                <Details
                  key={(active ? '' : 'use') + idx}
                  {...props}
                  issue={active ?? whole(shown)}
                  assign={(active && assign[idx]) || ''}
                  set={(s) => setRuling(idx, { assigned: s, verdict: 'check' })}
                  obs={active && data.raw[idx]}
                  update={(rule) => setRuling(idx, rule)}
                />
              </div>
            ) : issues.length || !abilities.length ? (
              <div className="rv-none">
                <ShieldQuestion />
                <strong>
                  {issues.length
                    ? t('当前筛选下没有记录', 'No matching events')
                    : t('没有可以判定的失误', 'No mistake the log can prove')}
                </strong>
                <div>
                  {issues.length > 0 && (
                    <button onClick={() => show()}>{t('清除筛选', 'Clear filters')}</button>
                  )}
                  <button onClick={() => find({ kind: f.result === 'pack' ? 'cast' : 'boss' })}>
                    <ListFilter />
                    {t('施法记录', 'Inspect casts')}
                  </button>
                  <button onClick={() => seek(0)}>
                    <Play />
                    {t('回看开场', 'View pull')}
                  </button>
                </div>
              </div>
            ) : null}
            {abilities.length > 0 && (
              <KeyAbilities
                rows={abilities}
                en={en}
                find={find}
                all={props.journal && isStranger(f) ? () => props.journal!(f.encounter) : undefined}
              />
            )}
          </>
        )}
        {f.encounter === WILD_KING && (
          <WildSpirits key={f.id} f={f} r={r} all={props.all} seek={seek} pick={props.openPull} review />
        )}
        {f.encounter === SONYA && (
          <SonyaDesk f={f} r={r} all={props.all} seek={seek} pick={props.openPull} review />
        )}
        <details className="rv-note">
          <summary>{t('判定依据', 'How to read this review')}</summary>
          <p>
            {t(
              '8 秒内至少 2 人、且达到全团 15% 阵亡，算作集中减员，显示最早的一段。其中至少 2 人在阵亡前 1 秒内的最后一击来自同一技能，且涉及的人数最多，才列为共同致死技能。',
              'A burst is at least 2 deaths and 15% of the group within 8s, and the first one is shown. A shared killing blow needs at least 2 players whose last hit within 1s of death came from the same spell, more than from any other.',
            )}
          </p>
          <p>
            {t(
              '这一段没有共同致死技能时，改看半数队员倒下之前的全部阵亡：同一技能至少致死 3 次、占四成以上并且最多，才写出来。主动牺牲都不算。',
              'When that burst shares none, all deaths before half the group was down are counted. A spell is named if it caused at least 3 of them, at least 40%, and more than any other. Sacrifices never count.',
            )}
          </p>
          <p>
            {t(
              '打断只看已知机制和本场打断过的同一敌人的法术，读条要有开始和结束记录。同一事件可能出现在多个分类中。',
              'Interrupts cover known mechanics and spells interrupted on the same enemy in this pull, and only casts with a start and an end. One event can appear in several categories.',
            )}
          </p>
        </details>
      </section>
    )
  },
  (a, b) =>
    a.f === b.f && a.r === b.r && a.en === b.en && a.all === b.all && a.mode === b.mode,
)
/** The deaths in their order. What does not fit stands behind a button that lists all of them.
 * `hidden`: numbers stand for the names, and they are shorter. */
function Trail({ count, hidden, en, children }: {
  count: number
  hidden: boolean
  en: boolean
  children: ReactNode[]
}) {
  const box = useRef<HTMLDivElement>(null)
  const [all, showAll] = useState(false)
  const [{ width }, measure] = useState({ width: 0 })
  /** How many stand in the lines there is room for. Unknown until all of them were drawn. */
  const [fits, fit] = useState<number>()
  useLayoutEffect(() => {
    // A hidden page has no width. Keep what was measured. Once it is back it is drawn again, since
    // the names may have changed in the meantime.
    const observer = new ResizeObserver(
      ([{ contentRect: { width } }]) => width && measure({ width }),
    )
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => fit(undefined), [width, hidden])
  useLayoutEffect(() => {
    if (all || fits !== undefined || !box.current?.offsetParent) return
    const tops = Array.from(box.current.children, (el) => (el as HTMLElement).offsetTop)
    const lines = [...new Set(tops)]
    const room = innerHeight > 800 ? 2 : 1
    // The button takes the place of the last one.
    fit(lines.length > room ? tops.filter((top) => top < lines[room]).length - 1 : count)
  })
  const rest = all || fits === undefined ? 0 : count - fits
  // The button goes, and the focus moves on to what it made room for.
  const open = () => {
    flushSync(() => showAll(true))
    ;(box.current!.children[fits!] as HTMLElement).focus()
  }
  return (
    <div className="rv-trail">
      <span>
        <Clock3 />
        {en ? 'Death sequence' : '减员过程'}
      </span>
      <div ref={box}>
        {rest ? children.slice(0, fits) : children}
        {rest > 0 && (
          <button className="rv-rest" onClick={open}>
            {en ? rest + ' more' : '还有 ' + rest + ' 次'}
          </button>
        )}
      </div>
    </div>
  )
}
type DetailProps = ReviewProps & {
  /** Missing for a whole use of an ability, which nobody is ruled on for. */
  obs?: Observation
  update: (rule: Ruling) => void
  issue: Finding
  assign: string
  set: (s: string) => void
}
function Details({
  issue: i,
  obs,
  update,
  assign,
  set,
  f,
  r,
  en,
  seek,
  find,
  journal,
}: DetailProps) {
  const t = (cn: string, eng: string) => (en ? eng : cn)
  const names = (ids: string[]) =>
    unique(ids)
      .map((id) => r.name(id))
      .join(en ? ', ' : '、')
  const actual = subject(i),
    spell = skillName(actual, en),
    e = i.event
  const round = i.rotation?.find((c) => c.end === e)
  const focus = assign || i.focus
  const actor = focus ? r.actors.get(focus) : undefined
  const icon = classIcon(actor?.spec)
  const marks = e.spellId === 1310753
    ? sonyaReport(f)?.volleys.find((v) => v.rays.some((w) => w.hits.includes(e)))
    : undefined
  const start = marks?.at ?? round?.start.t ?? i.evidence[0].t
  const earliest = i.kind === 'death' ? Math.max(0, e.t - 8) : Math.max(0, start - 3)
  const latest = Math.min(f.duration, i.evidence.at(-1)!.t + 1)
  const camera = actor?.samples.length ? actor.id : undefined
  const killed = i.deaths.map((d) => d.dst)
  const loss = last(i)
  const attempts = i.attempts || []
  const stopped = unique(
    i.evidence.filter((x) => x.kind === 'interrupt').map((x) => x.dst),
  ).length
  const movement = movementEvidence(r, i)
  const advice = adviceFor(i, f, en)
  const melee = meleeNote(i, f, r, en)
  const facts = () => {
    if (!obs)
      switch (i.kind) {
        case 'spread': {
          const carriers = names(carriersOf(i, r))
          return t(
            carriers + ' 身上的「' + spell + '」波及 ' + names(i.affected) + '，共造成 ' +
              fmt(hits(i.hits)) + ' 点队友伤害。未计自身受击。',
            carriers + ' spread ' + fmt(hits(i.hits)) + ' damage to ' + names(i.affected) +
              ' with ' + spell + '. Self-hits excluded.',
          )
        }
        case 'dispel':
          return t(
            names(i.affected) + ' 身上的「' + spell + '」没有找到匹配的驱散。',
            'No matching dispel of ' + spell + ' was logged on ' + names(i.affected) + '.',
          )
        default:
          return t(
            i.affected.length + ' 人被「' + spell + '」命中 ' + i.hits.length + ' 次，共承受 ' +
              fmt(hits(i.hits)) + ' 点伤害。',
            i.affected.length + ' players took ' + fmt(hits(i.hits)) + ' damage from ' +
              i.hits.length + ' hits of ' + spell + '.',
          )
      }
    switch (i.kind) {
      case 'interrupt':
        return (
          t(
            '第 ' +
              (i.rotation!.indexOf(round!) + 1) +
              ' 次读条持续 ' +
              (e.t - start).toFixed(2) +
              ' 秒，施法完成，未匹配到成功打断。',
            'Cast #' +
              (i.rotation!.indexOf(round!) + 1) +
              ' completed in ' +
              (e.t - start).toFixed(2) +
              's without a matched interrupt.',
          ) +
          (stopped
            ? t(
                ' 这次技能打断了 ' + stopped + ' 名队员的施法。',
                ' It disrupted ' + stopped + (stopped === 1 ? ' player.' : ' players.'),
              )
            : i.hits.length
              ? t(
                  ' 其后 1 秒内命中 ' + names(i.affected) + '。',
                  ' Hits within 1s included ' + names(i.affected) + '.',
                )
              : '')
        )
      case 'spread':
        return t(
          r.name(i.focus!) +
            ' 名下的「' +
            spell +
            '」波及 ' +
            names(i.affected) +
            '，共造成 ' +
            fmt(hits(i.hits)) +
            ' 点队友伤害。未计自身受击。',
          r.name(i.focus!) +
            ' dealt ' +
            fmt(hits(i.hits)) +
            ' splash damage to ' +
            names(i.affected) +
            ' with ' +
            spell +
            '. Self-hits excluded.',
        )
      case 'position':
        // The log gives no damage for being wrapped up.
        if (i.hits.every((h) => h.kind === 'cast'))
          return t(
            r.name(i.focus!) + ' 被「' + spell + '」裹住，打破之前无法行动。',
            r.name(i.focus!) + ' was held by ' + spell + ' until it was broken.',
          )
        return (
          t(
            r.name(i.focus!) +
              ' 被「' +
              spell +
              '」命中 ' +
              i.hits.length +
              ' 次，共承受 ' +
              fmt(hits(i.hits)) +
              ' 点伤害。',
            r.name(i.focus!) +
              ' took ' +
              fmt(hits(i.hits)) +
              ' damage from ' +
              i.hits.length +
              (i.hits.length === 1 ? ' hit of ' : ' hits of ') +
              spell +
              '.',
          ) +
          (i.hits.length > 1
            ? t(
                ' 首末两次相隔 ' + (i.hits.at(-1)!.t - e.t).toFixed(2) + ' 秒。',
                ' First to last hit: ' + (i.hits.at(-1)!.t - e.t).toFixed(2) + 's.',
              )
            : '')
        )
      case 'raid': {
        if (e.spellId === 1250396)
          return t(
            '「' + spell + '」炸到 ' + i.affected.length + ' 名没有被点名的队员：' +
              names(i.affected) + '，共造成 ' + fmt(hits(i.hits)) + ' 点伤害。',
            spell + ' also hit ' + i.affected.length +
              (i.affected.length === 1 ? ' player' : ' players') + ' without the mark: ' +
              names(i.affected) + ', for ' + fmt(hits(i.hits)) + ' damage.',
          )
        if (!i.prior)
          return t(
            '同一轮「' +
              spell +
              '」影响了 ' +
              i.affected.length +
              ' 人，包括 ' +
              names(i.affected) +
              '。',
            spell +
              ' affected ' +
              i.affected.length +
              ' players in one wave, including ' +
              names(i.affected) +
              '.',
          )
        const contacts = i.prior || []
        return t(
          '爆炸前后记录到 ' +
            contacts.length +
            ' 次宝珠接触或未命中' +
            (contacts.length ? '（' + names(contacts.map((x) => x.dst)) + '）' : '') +
            '。爆炸命中 ' +
            i.affected.length +
            ' 人，团队承伤 ' +
            fmt(hits(i.hits)) +
            '。',
          contacts.length +
            ' orb contacts or misses near detonation' +
            (contacts.length ? ' (' + names(contacts.map((x) => x.dst)) + ')' : '') +
            '. The burst hit ' +
            i.affected.length +
            ' players for ' +
            fmt(hits(i.hits)) +
            ' damage.',
        )
      }
      case 'dispel': {
        const elapsed = ((i.evidence.at(-1)?.t || e.t) - e.t).toFixed(1)
        return e.spellId === 1289435
          ? t(
              r.name(i.focus!) +
                ' 在「受折磨的心智」施加 ' +
                elapsed +
                ' 秒后出现「疯狂」。未找到期间的成功解诅咒记录。',
              r.name(i.focus!) +
                ' gained Madness ' +
                elapsed +
                's after Tortured Mind. No successful decurse was logged between the two events.',
            )
          : t(
              r.name(i.focus!) +
                ' 获得「' +
                spell +
                '」后 ' +
                elapsed +
                ' 秒内阵亡，末次受击来自该效果。期间没有找到匹配的驱散。',
              r.name(i.focus!) +
                ' died ' +
                elapsed +
                's after receiving ' +
                spell +
                '. The same spell was the last hit. No matching dispel was logged in between.',
            )
      }
      case 'death': {
        const damage = hits(i.evidence.filter((x) => x.kind === 'damage')),
          heal = hits(i.evidence.filter((x) => x.kind === 'heal')),
          absorb = hits(i.evidence.filter((x) => x.kind === 'absorb'))
        return (
          t(
            '阵亡前 8 秒内，承伤 ' +
              fmt(damage) +
              '，有效治疗 ' +
              fmt(heal) +
              '，护盾吸收 ' +
              fmt(absorb) +
              '。',
            'Up to 8s before death, ' +
              fmt(damage) +
              ' damage taken, ' +
              fmt(heal) +
              ' effective healing and ' +
              fmt(absorb) +
              ' absorbed. ',
          ) +
          (loss
            ? t(
                '最后一次受伤距阵亡 ' + (e.t - loss.t).toFixed(3) + ' 秒。',
                'Last hit ' + (e.t - loss.t).toFixed(3) + 's before death.',
              )
            : t('没有可关联的伤害记录。', 'No matching damage event.'))
        )
      }
    }
  }
  // Only where a name or a number would be misread without it.
  const note = marks?.complete
    ? t('本轮点名 ', 'Marked this wave: ') +
      names(marks.marks.map((m) => m.who)) +
      (marks.marks.some((m) => m.who === i.focus)
        ? ''
        : t('，不含该成员', ', not this player'))
    : f.encounter === SONYA && e.spellId === 1292396
      ? t('只算刀扇直接命中，不含流血', 'Direct hits only, bleeds excluded')
      : i.prior
        ? t('接触次数含爆炸目标本人', 'Contacts include the target of the blast')
        : ''
  const addressee = actor ? r.name(actor.id) : obs && t('全队', 'Team')
  const picture = obs ? undefined : spellIcon(actual.spellId, actual.spell)
  const query: Query = {
    from: earliest,
    to: latest,
    ...(!obs
      ? { spell: actual.spellId ? '#' + actual.spellId : actual.spell }
      : i.kind === 'death' || i.kind === 'dispel'
      ? { dst: i.focus }
      : i.kind === 'position'
        ? { who: i.focus }
        : i.kind === 'spread'
          ? { who: i.focus }
          : i.kind === 'interrupt'
            ? { who: e.src }
            : { src: e.src }),
  }
  return (
    <article className="rv-detail">
      <div className="rv-detailhead">
        <span className="rv-symbol">
          {picture || icon ? <img alt="" src={picture || icon} /> : <Users />}
        </span>
        <div>
          <small>
            {single(i, en)} · {clock(e.t, true)}
          </small>
          <h3>
            {addressee && (
              <>
                {addressee}
                <ChevronRight />
              </>
            )}
            {spell}
            {actual.spellId && <small>#{actual.spellId}</small>}
          </h3>
        </div>
        <button className="rv-view" onClick={() => seek(earliest, camera)}>
          <Play />
          {t('回看过程', 'Replay')}
        </button>
      </div>
      <div className="rv-facts">
        <p>{facts()}</p>
        {melee && <p>{melee}</p>}
        {i.held && (
          <p className="rv-held">
            <Lock />
            {/* A splash names several people. This is about the one who carried it. */}
            {i.kind === 'spread' && r.name(i.focus!) + ' · '}
            {heldNote(i.held, en)}
          </p>
        )}
        {movement?.change && (
          <p>
            {t(
              '受击前约 ' +
                movement.change.seconds.toFixed(1) +
                ' 秒，' +
                r.name(i.focus!) +
                ' 的两次站位采样相距 ' +
                movement.change.yards.toFixed(1) +
                ' 码。',
              r.name(i.focus!) +
                ' was sampled ' +
                movement.change.yards.toFixed(1) +
                ' yd apart over ' +
                movement.change.seconds.toFixed(1) +
                's before the hit.',
            )}
          </p>
        )}
        {movement?.nearby && (
          <p>
            {t(
              '触发时与受波及的 ' +
                r.name(movement.nearby.id) +
                ' 采样间距约 ' +
                movement.nearby.yards.toFixed(1) +
                ' 码。',
              'Sampled distance to ' +
                r.name(movement.nearby.id) +
                ' at impact was about ' +
                movement.nearby.yards.toFixed(1) +
                ' yd.',
            )}
          </p>
        )}
        {killed.length > 0 && i.kind !== 'death' && (
          <p className="rv-fall">
            <Skull />
            {t('关联阵亡', 'Linked deaths')} · {names(killed)}
          </p>
        )}
        {note && <small>{note}</small>}
      </div>
      {i.rotation && (
        <div className="rv-assign">
          <div>
            {i.rotation.map((c, index) => (
              <button
                key={index}
                className={(c.by ? 'ok ' : '') + (c.end === e ? 'this' : '')}
                title={
                  clock(c.end.t, true) + ' · ' + (c.by ? r.name(c.by) : t('施法完成', 'Completed'))
                }
                onClick={() => seek(c.start.t, c.by)}
              >
                {c.by ? <Check /> : <Ban />}
                {index + 1}
              </button>
            ))}
          </div>
          <label>
            {t('本轮负责打断', 'Assigned kicker')}
            <span className="rv-select">
              <select
                aria-label={t('本轮负责打断', 'Assigned kicker')}
                value={assign}
                onChange={(ev) => set(ev.target.value)}
              >
                <option value="">{t('未指定', 'Unknown')}</option>
                {r.team.map((a) => (
                  <option key={a.id} value={a.id}>
                    {r.name(a.id)}
                    {recorderNote(r, a.id)}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </span>
          </label>
          <small>
            {attempts.length
              ? t(
                  '读条期间有打断尝试的成员',
                  'Possible interrupt attempts during cast',
                ) +
                ' · ' +
                names(attempts.map((e) => e.src))
              : t(
                  '该轮读条期间未见针对此目标的打断技能记录。',
                  'No recognized interrupt attempt on this target was logged during this cast.',
                )}
          </small>
        </div>
      )}
      {obs && <VerdictBar obs={obs} update={update} r={r} en={en} />}
      {advice && (
        <div className="rv-advice">
          <Lightbulb />
          <div>
            <b>{t('如何提升', 'How to improve')}</b>
            <p>{advice}</p>
            <CardSource issue={i} f={f} en={en} journal={journal} />
          </div>
        </div>
      )}
      <div className="rv-ehead">
        <h3>
          <Target />
          {t('事件证据', 'Evidence')} <small>{i.evidence.length}</small>
        </h3>
        <button onClick={() => find(query)}>
          <ListFilter />
          {t('查看相关事件', 'Related events')}
          <ChevronRight />
        </button>
      </div>
      <div className="rv-evidence">
        {i.evidence.map((x, j) => {
          const positive = x.kind === 'heal' || x.kind === 'absorb'
          const verb = en ? labels[x.kind as keyof typeof labels] || x.kind : kinds[x.kind]
          const d = r.name(x.dst),
            s = r.origin(x)
          const pic = spellIcon(x.spellId, x.spell)
          const label = skillName(x, en)
          return (
            <button
              key={j}
              className={x === e ? 'rv-anchor' : ''}
              onClick={() => (x.kind === 'death' ? watchDeath(seek, r, x) : seek(x.t, camera))}
              title={
                (x.kind === 'death' ? t('回放 ', 'Replay ') : t('定位至', 'Jump to ')) +
                clock(x.t, true) +
                ' · ' +
                [s !== '—' && s, verb, label, d, x.extra && (en ? englishTerm(x.extra) : x.extra)]
                  .filter(Boolean)
                  .join(' ')
              }
            >
              <time>{clock(x.t, true)}</time>
              <span>{verb}</span>
              <span>
                {s !== '—' && s}
                {s !== '—' && d !== '—' && <ArrowRight />}
                {d !== '—' && d}
              </span>
              <span>
                {pic && <img src={pic} alt="" />}
                {label}
              </span>
              <b className={positive ? 'up' : x.kind === 'damage' ? 'down' : ''}>
                {x.amount !== undefined
                  ? (positive ? '+' : x.kind === 'damage' ? '−' : '') + fmt(x.amount)
                  : x.extra && x.kind === 'interrupt'
                    ? en
                      ? englishTerm(x.extra)
                      : x.extra
                    : ''}
              </b>
              <Play />
            </button>
          )
        })}
      </div>
    </article>
  )
}
