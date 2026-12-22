import {
  memo,
  useMemo,
  useReducer,
  useState,
  useLayoutEffect,
  useRef,
  type CSSProperties,
} from 'react'
import { SonyaDesk } from './SonyaDesk.tsx'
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
import { coaching, notes, type Observation, type Ruling, type Notes } from './reviewMetrics.ts'
import type { Fight, LogEvent } from './model.ts'
import { clock, fmt, nameColor, kinds, type Roster } from './analysis.ts'
import { classIcon, spellIcon } from './art.ts'
import { englishTerm } from './locale.ts'
import type { Query } from './finder.ts'
import {
  reviewFight,
  movementEvidence,
  adviceFor,
  skillName,
  type Finding,
  type Cause,
} from './reviewRules.ts'

const requested = new WeakMap<Fight, number>()
const unruled: Notes = {}
type ReviewProps = {
  all: Fight[]
  openPull: (key: string) => void
  f: Fight
  r: Roster
  en: boolean
  seek: (time: number, follow?: string) => void
  find: (q: Query) => void
  journal?: OpenCard
}
const category = {
  interrupt: ['漏断', 'Interrupt', Ban],
  position: ['可躲技能', 'Avoidable hits', Footprints],
  spread: ['波及', 'Splash', Waves],
  dispel: ['驱散', 'Dispel', Wind],
  raid: ['协作', 'Team', Users],
  death: ['阵亡', 'Deaths', Skull],
} as const
const keys = Object.keys(category) as Cause[]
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

export const Review = memo(
  function Review(props: ReviewProps) {
    const { f, r, en, seek, find } = props
    const t = (cn: string, eng: string) => (en ? eng : cn)
    const name = r.name
    const report = useMemo(() => reviewFight(f, r), [f, r])
    const { issues, packets, cause, kicks, lead } = report
    const [mode, view] = useState<Mode>('events')
    // The monitor can replace the fight while it is open. Its rulings move along in `notes`.
    const decisions = notes.get(f) ?? unruled
    const [, redraw] = useReducer((n: number) => n + 1, 0)
    const data = useMemo(() => coaching(f, props.all, report), [f, props.all, report, decisions])
    const setRuling = (idx: number, rule: Ruling) => {
      notes.set(f, { ...decisions, [idx]: rule })
      redraw()
    }
    const assign = issues.map((_, i) => decisions[i]?.assigned || '')
    const anchor = useRef<HTMLDivElement>(null)
    const [filter, change] = useState<Cause | ''>('')
    const [who, target] = useState('')
    const [term, query] = useState('')
    const [picked, pick] = useState(() => requested.get(f) ?? -1)
    useLayoutEffect(() => {
      if (requested.has(f)) {
        requested.delete(f)
        anchor.current?.scrollIntoView({ block: 'start' })
      }
    }, [f])
    const [onlyFatal, restrict] = useState(false)
    const current = useRef<HTMLButtonElement>(null)
    const list = useRef<HTMLDivElement>(null)
    const relevant = (i: Finding) =>
      !who || who === i.focus || i.affected.includes(who) || who === assign[issues.indexOf(i)]
    const base = issues.filter(
      (i) =>
        relevant(i) &&
        (!onlyFatal || i.deaths.length) &&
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
    const rows = base.filter((i) => !filter || i.kind === filter)
    const active = rows.includes(issues[picked])
      ? issues[picked]
      : lead && rows.includes(lead)
        ? lead
        : rows[0]
    const idx = issues.indexOf(active)
    const show = (i?: Finding) => {
      view('events')
      change('')
      target('')
      query('')
      restrict(false)
      pick(i ? issues.indexOf(i) : -1)
    }
    useLayoutEffect(() => {
      const p = list.current,
        el = current.current
      if (!p || !el) return
      const top = el.getBoundingClientRect().top - p.getBoundingClientRect().top
      if (top < 0 || top + el.offsetHeight > p.clientHeight)
        p.scrollTop += top - p.clientHeight * 0.25
    }, [idx, filter, who, term, onlyFatal])
    const first = packets[0]
    const burst = cause?.cluster || []
    const common = cause?.common || []
    const finished = kicks.flat().filter((c) => !c.by).length
    const flags = issues.filter((i) => i.kind !== 'death')
    const wipe = f.result === 'wipe'
    const affected = (i: Finding) =>
      i.focus
        ? name(i.focus)
        : i.kind === 'interrupt' && assign[issues.indexOf(i)]
          ? name(assign[issues.indexOf(i)])
          : t('团队', 'Team')
    const found = (i: Finding) =>
      i.affected.length > 0 && i.kind !== 'death'
        ? i.kind === 'position'
          ? t(i.hits.length + ' 次命中', i.hits.length + (i.hits.length === 1 ? ' hit' : ' hits'))
          : t(i.affected.length + ' 人受影响', i.affected.length + ' affected')
        : ''
    const primary = lead && subject(lead)
    const heading = wipe
      ? common.length
        ? t(
            common.length + ' 人阵亡前的最后一击来自「' + skillName(common[0], en) + '」',
            skillName(common[0], en) + ' was the last hit on ' + common.length + ' players',
          )
        : burst.length
          ? t(
              '多人接连阵亡，未找到共同致死技能',
              'Multiple deaths in quick succession without one common last hit',
            )
          : first
            ? t('未出现集中减员，建议回看首次阵亡', 'No death cluster — start with the first death')
            : t('本场未记录到成员阵亡', 'No recorded player deaths')
      : t(
          (flags.length ? flags.length + ' 条机制线索 · ' : '') + (packets.length ? packets.length + ' 次阵亡' : '本场无阵亡'),
          flags.length +
            (flags.length === 1 ? ' mechanic signal · ' : ' mechanic signals · ') +
            packets.length +
            (packets.length === 1 ? ' death' : ' deaths'),
        )
    const hint = burst.length
      ? t(
          clock(burst[0].death.t) +
            ' 起 8 秒内有 ' +
            burst.length +
            ' 人阵亡。' +
            (lead?.kind === 'interrupt'
              ? '请检查本轮打断分工和施法距离。'
              : lead?.kind === 'spread'
                ? '请检查技能命中时队员是否过于集中。'
                : lead?.kind === 'position'
                  ? '先检查命中前的站位与移动限制。'
                  : lead?.kind === 'raid' && lead.prior
                    ? '优先核对宝珠拦截与团体减伤。'
                    : '可按下方时间线回看阵亡过程。'),
          burst.length +
            ' players died within 8s from ' +
            clock(burst[0].death.t) +
            '. Check the events leading to the first cluster.',
        )
        : !first && wipe
        ? t(
            '首领可能提前重置，或日志记录不完整。仅凭战斗结束标记无法判断团灭原因。',
            'Likely a fast reset or incomplete log — the end marker alone cannot explain the wipe.',
          )
        : t(
            '按时间顺序回看施法、受击和阵亡记录，并结合战术分工和控制效果判断原因。',
            'Review casts, hits, and deaths alongside assignments and crowd control — a hit alone never proves fault.',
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
        </span>
      )
    }
    return (
      <section className="rv" data-review="">
        {f.encounter === SONYA && (
          <SonyaDesk f={f} r={r} all={props.all} seek={seek} pick={props.openPull} review />
        )}
        <div className="rv-overview">
          <div className="rv-top">
            <div className="rv-lead">
              <div className="rv-tag">
                <ShieldAlert />
                {t('机制复盘', 'Wipe review')}
                <span> / </span>
                {wipe
                  ? t('团灭原因 · 待核实', 'Potential wipe causes')
                  : t('战斗小结', 'Fight summary')}
              </div>
              <h2>{heading}</h2>
              <p>{hint}</p>
            </div>
            <div className="rv-cards">
              <button
                disabled={!first}
                onClick={() => show(issues.find((i) => i.event === first.death))}
              >
                <span>
                  <Skull />
                  {t('首次阵亡', 'First loss')}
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
                  {t('漏断读条', 'Missed casts')}
                </span>
                <b>
                  {finished} <em>/ {kicks.flat().length}</em>
                </b>
                <small>{t('已统计轮次', 'Tracked casts')}</small>
              </button>
            </div>
          </div>
          {packets.length > 0 && (
            <div className="rv-trail">
              <span>
                <Clock3 />
                {t('减员过程', 'Death sequence')}
              </span>
              <div>
                {packets.map((p, i) => {
                  const hot = burst.includes(p)
                  return (
                    <button
                      key={i}
                      className={hot ? 'rv-spot' : ''}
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
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
        <div className="co-anchor" ref={anchor} />
        <CoachNav mode={mode} model={data} change={view} en={en} r={r} />
        {mode !== 'events' ? (
          <CoachingPanel
            key={mode}
            {...props}
            model={data}
            mode={mode}
            change={view}
            inspect={(obs) => {
              if (obs.pull === f) {
                show(issues[obs.index])
                requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: 'start' }))
              } else {
                requested.set(obs.pull, obs.index)
                props.openPull(obs.pull.id)
              }
            }}
          />
        ) : (
          <>
            <div className="rv-filters">
              <div className="rv-tabs">
                {(['', ...keys] as (Cause | '')[]).map((k) => {
                  const number = k ? base.filter((i) => i.kind === k).length : base.length
                  if (k && !issues.some((i) => i.kind === k)) return null
                  const Icon = k ? category[k][2] : ListFilter
                  return (
                    <button
                      key={k}
                      aria-pressed={filter === k}
                      onClick={() => {
                        change(k)
                        pick(-1)
                      }}
                    >
                      <Icon />
                      {k ? category[k][en ? 1 : 0] : t('全部', 'All')}
                      <b>{number}</b>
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
            </div>
            {active ? (
              <div className="rv-body">
                <div className="rv-list" ref={list}>
                  {rows.map((i) => {
                    const Icon = category[i.kind][2],
                      e = subject(i),
                      pic = spellIcon(e.spellId, e.spell),
                      tag = found(i),
                      index = issues.indexOf(i)
                    return (
                      <button
                        key={index}
                        ref={i === active ? current : undefined}
                        className={'rv-event is-' + i.kind}
                        aria-pressed={i === active}
                        onClick={() => pick(index)}
                      >
                        <span>
                          <time>{clock(i.event.t, true)}</time>
                          <small>
                            <Icon />
                            {category[i.kind][en ? 1 : 0]}
                          </small>
                        </span>
                        <span>{pic ? <img src={pic} alt="" /> : <Icon />}</span>
                        <span>
                          <strong>{skillName(e, en)}</strong>
                          <small>
                            {affected(i)}
                            {tag ? ' · ' + tag : ''}
                          </small>
                        </span>
                        {i.deaths.length > 0 && i.kind !== 'death' ? (
                          <b>
                            <Skull />
                            {i.deaths.length}
                          </b>
                        ) : (
                          <ChevronRight />
                        )}
                      </button>
                    )
                  })}
                </div>
                <Details
                  key={idx}
                  {...props}
                  issue={active}
                  assign={assign[idx] || ''}
                  set={(s) => setRuling(idx, { assigned: s, verdict: 'check' })}
                  obs={data.raw[idx]}
                  update={(rule) => setRuling(idx, rule)}
                />
              </div>
            ) : (
              <div className="rv-none">
                <ShieldQuestion />
                <strong>
                  {issues.length
                    ? t('当前筛选下没有记录', 'No matching events')
                    : t('本场没有足够证据标记具体失误', 'No supported mistake identified')}
                </strong>
                <p>
                  {issues.length
                    ? t('试试清除条件或查看其他类别。', 'Clear filters or try another category.')
                    : t(
                        '规则覆盖有限，仍可查看所有首领施法或战斗回放。',
                        'Rule coverage is limited. You can still inspect casts or replay this pull.',
                      )}
                </p>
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
            )}
          </>
        )}
        <details className="rv-note">
          <summary>{t('判定依据', 'How to read this review')}</summary>
          <p>
            {t(
              '8 秒内至少有 2 人阵亡，且人数达到全团的 15%，即视为集中减员。复盘优先显示最早的一段。若至少 2 人在阵亡前 1 秒内的最后一击来自同一技能，且该技能涉及的人数单独排在首位，就会列为共同致死技能。',
              'Highlights the first 8s window where at least 15% of the group (minimum 2 players) dies. A common last hit requires at least 2 victims hit by the same spell within 1s of death as the unique top cause. Timing alone does not prove causality.',
            )}
          </p>
          <p>
            {t(
              '仅追踪已知机制和本场曾成功打断过的同一敌人的法术。读条需同时有开始和结束记录才计入轮次。同一事件可能出现在多个分类中。战术分工、技能冷却和缺失的坐标需另行核实。',
              'Only tracks spells covered by boss rules or interrupted on the same enemy during this pull, and only casts with matched start and outcome events. One incident may appear under several views; unlogged positions, voice calls, and cooldowns cannot be inferred.',
            )}
          </p>
        </details>
      </section>
    )
  },
  (a, b) => a.f === b.f && a.r === b.r && a.en === b.en && a.all === b.all,
)
type DetailProps = ReviewProps & {
  obs: Observation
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
  const interruptHits = i.evidence.filter((x) => x.kind === 'interrupt')
  const movement = movementEvidence(r, i)
  const facts = () => {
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
          (interruptHits.length
            ? t(
                ' 这次技能打断了 ' +
                  unique(interruptHits.map((x) => x.dst)).length +
                  ' 名队员的施法。',
                ' It disrupted ' + unique(interruptHits.map((x) => x.dst)).length + ' players.',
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
            ' was the logged source of ' +
            fmt(hits(i.hits)) +
            ' splash damage to ' +
            names(i.affected) +
            '. Self-hits excluded.',
        )
      case 'position':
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
              ' hit(s) of ' +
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
  function sonyaWarning() {
    if (e.spellId === 1292396)
      return t(
        '仅统计同一轮刀扇的直接命中，流血伤害不重复计数。请回看闪现落点及附近队员的站位。',
        'Only the initial fan counts. Check the blink and the spacing around it. Bleed ticks are excluded.',
      )
    if (!marks?.complete)
      return t(
        '同一条光线多次命中该成员。请核对雕像朝向和成员的移动路线。',
        'Repeated ticks from the same beam. Check the effigy and movement before attributing the mark.',
      )
    const marked = names(marks.marks.map((m) => m.who))
    const cause = marks.marks.some((m) => m.who === i.focus)
      ? t(
          '该成员被点名后多次受到同一条光线的伤害。请回看读条开始时的站位和移动时机。',
          'This player was marked and took repeated ticks on a single beam. Check their movement during the cast.',
        )
      : t(
          '该成员未被点名。请回看光线经过时，该成员与点名目标的相对位置。',
          'This player was not marked. Check their position when the beam crossed the group.',
        )
    return t('本轮点名 ' + marked + '。', 'Marked this wave · ' + marked + '. ') + cause
  }
  const warning =
    f.encounter === SONYA && (e.spellId === 1292396 || e.spellId === 1310753)
      ? sonyaWarning()
      : i.kind === 'interrupt'
      ? t(
          '日志不包含打断分工。如需保留手动指派结果，请保存本机存档。',
          'Interrupt assignments are not logged. Manual selection marks a player for review—save the local archive to keep it.',
        )
      : i.kind === 'spread'
        ? t(
            '日志将效果携带者记为来源。请结合双方走位判断原因。',
            'The carrier is the logged source. Either player’s movement can affect the result.',
          )
        : i.kind === 'position'
          ? t(
              '核对是否有控制、击退或指定承伤任务。',
              'Check for stuns, displacement and assigned soaks.',
            )
          : i.kind === 'death'
            ? t('末次伤害未必是根本原因。', 'The last hit may not be the root cause.')
            : i.kind === 'dispel'
              ? t(
                  '核对驱散时机、距离、视野和减益是否可被移除。',
                  'Check timing, range, line of sight and whether removal was possible.',
                )
              : !i.prior
                ? t(
                    '坦克可能需要承受该技能。请核对首领朝向、击退效果和队员站位。',
                    'The tank may be an intended target. Check facing, knockbacks and other players’ positions.',
                  )
                : t(
                    '触碰次数包含目标结算，无法单独据此判断漏接者。',
                    'The target resolution can count as a contact. The log cannot identify a missing interceptor.',
                  )
  const addressee = actor ? r.name(actor.id) : t('全队', 'Team')
  const query: Query = {
    from: earliest,
    to: latest,
    ...(i.kind === 'death' || i.kind === 'dispel'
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
        <span className="rv-symbol">{icon ? <img alt="" src={icon} /> : <Users />}</span>
        <div>
          <small>
            {category[i.kind][en ? 1 : 0]} · {clock(e.t, true)}
          </small>
          <h3>
            {addressee}
            <ChevronRight />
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
        <small>{warning}</small>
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
      <VerdictBar obs={obs} update={update} r={r} en={en} />
      <div className="rv-advice">
        <Lightbulb />
        <div>
          <b>{t('如何提升', 'How to improve')}</b>
          <p>{adviceFor(i, f, en)}</p>
          <CardSource issue={i} f={f} en={en} journal={journal} />
        </div>
      </div>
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
              onClick={() => seek(x.t, camera)}
              title={
                t('定位至', 'Jump to ') +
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
