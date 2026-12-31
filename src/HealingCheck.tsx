import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  Activity,
  ArrowRight,
  Check,
  ChevronRight,
  HeartPulse,
  Info,
  Maximize2,
  Minimize2,
  Play,
  Skull,
} from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { clock, fmt, nameColor, type Roster } from './analysis.ts'
import { classIcon } from './art.ts'
import {
  Axis,
  Dead,
  Lanes,
  Sample,
  seenIn,
  useStretch,
  useWidth,
  type Lane,
  type LaneGroup,
} from './CastLanes.tsx'
import {
  besideHit,
  foeLanes,
  HEALTH,
  healthPath,
  heightOf,
  hitBars,
  HITS,
  markOf,
  openLanes,
  shown,
  xOf,
  type Mark,
  type View,
} from './castMarks.ts'
import {
  Choice,
  count,
  lostReason,
  period,
  ReplayButton,
  sayCast,
  seconds,
  Spell,
  SpellLabel,
  Stamp,
  statusWord,
  Who,
  type CastsPage,
} from './CastParts.tsx'
import { castTimeline, landed, landing, type CastSpan } from './castTimeline.ts'
import {
  castsDuring,
  deathRows,
  healingGaps,
  readCare,
  type Care,
  type DeathRow,
  type GapRule,
  type HealingGap,
  type LowPoint,
  type PatientCare,
} from './healingGaps.ts'
import { language } from './locale.ts'
import type { LogEvent } from './model.ts'
import { isSacrifice } from './reviewRules.ts'
import { watchDeath } from './watch.ts'

/** What the right side is about: a stretch, a death without one, or the lowest moment of the fight. */
type Focus = { gap?: HealingGap; death?: DeathRow; low?: LowPoint }
export type GapPick = { gap: HealingGap } | { who: string; at: number }

/** Finds the choice again after the line or the time changed, or the first thing worth a look. */
function focusOf(
  choice: GapPick | undefined,
  gaps: HealingGap[],
  deaths: DeathRow[],
  low?: LowPoint,
): Focus {
  const deathOf = (gap: HealingGap) => deaths.find((d) => d.gap === gap)
  if (choice && 'gap' in choice) {
    const { who, from, to } = choice.gap
    const gap = gaps.find((g) => g.who === who && g.from < to && g.to > from)
    if (gap) return { gap, death: deathOf(gap) }
  } else if (choice) {
    const near = (d: DeathRow) => Math.abs(d.event.t - choice.at)
    const death = deaths
      .filter((d) => d.who === choice.who && near(d) < 1.5)
      .sort((a, b) => near(a) - near(b))[0]
    if (death) return { gap: death.gap, death }
  }
  if (gaps[0]) return { gap: gaps[0], death: deathOf(gaps[0]) }
  // Nobody could have healed a member who gave up his life.
  const [first] = deaths
  const lost = deaths.find((d) => !isSacrifice({ death: d.event, entries: d.blow ? [d.blow] : [] }))
  if (first) return { death: lost ?? first }
  return { low }
}

export function HealingCheck({
  f,
  r,
  casts,
  seek,
  modes,
  rule,
  change,
  choice,
  choose,
  open,
  showDeath,
}: CastsPage & {
  rule: GapRule
  change: (rule: GapRule) => void
  /** What was picked in this fight, here or by the page that asks about a death. */
  choice?: GapPick
  choose: (choice: GapPick) => void
  /** Shows the casts of a healer on the same part of the fight. */
  open: (who: string, from: number, to: number) => void
  showDeath?: (e: LogEvent) => void
}) {
  const en = language()
  const care = useMemo(() => readCare(f, casts), [f, casts])
  const { gaps, lowest } = useMemo(() => healingGaps(care, rule), [care, rule])
  const deaths = useMemo(() => deathRows(care, rule, gaps), [care, rule, gaps])
  // The longest gap often comes after most of the raid has died. Follow the
  // order of deaths without changing the evidence or the full death list.
  const fatal = useMemo(() => gaps.filter((g) => g.end === 'death').sort((a, b) => a.to - b.to), [gaps])
  const [only, limit] = useState(false)
  const filtered = only && care.health && fatal.length > 0
  const rows = filtered ? fatal : gaps
  const focus = focusOf(choice, rows, deaths, lowest)
  const { gap, death, low } = focus
  const who = gap?.who ?? death?.who ?? low?.who
  const page = { f, r, casts, seek, care, rule }
  // With nothing to choose from there is no list, and one card says all of it.
  const clear = !gaps.length && !deaths.length
  return (
    <>
      <div className="ct-bar">
        {modes}
        {care.health && (
          <Choice
            label={en ? 'Health under' : '血量低于'}
            value={rule.line}
            set={(line) => change({ ...rule, line: +line })}
            options={[90, 80, 70, 60, 50, 40, 30].map((n) => (
              <option key={n} value={n}>{n}%</option>
            ))}
          >
            <small>{en ? 'Health under' : '血量低于'}</small>
            <span>{rule.line}%</span>
          </Choice>
        )}
        <Choice
          label={en ? 'No heal cast by teammates for more than' : '队友未施放治疗超过'}
          value={rule.min}
          set={(min) => change({ ...rule, min: +min })}
          options={[2, 3, 4, 5, 6, 8].map((n) => (
            <option key={n} value={n}>{n + (en ? ' s' : ' 秒')}</option>
          ))}
        >
          <small>{en ? 'No heal cast for more than' : '队友未施放治疗超过'}</small>
          <span>{rule.min + (en ? ' s' : ' 秒')}</span>
        </Choice>
      </div>
      <div className={'hc' + (clear ? ' is-clear' : '')}>
        <div className="hc-side">
          <Gaps
            {...{ r, care, rule, gaps: rows, low: lowest, filtered }}
            total={gaps.length}
            fatal={fatal.length}
            toggle={() => {
              limit(!filtered)
              if (!filtered) choose({ gap: fatal[0] })
            }}
            on={gap}
            choose={(g) => choose({ gap: g })}
            act={clear && low && <ReplayButton at={low.t} who={low.who} seek={seek} />}
          />
          {deaths.length > 0 && (
            <Deaths
              {...{ r, care, rule, deaths }}
              on={death}
              choose={(d) => choose({ who: d.who, at: d.event.t })}
            />
          )}
        </div>
        {who && (
          <div className="hc-main">
            {!clear && <Verdict {...page} {...{ gap, death, showDeath }} />}
            <Scene
              // Another stretch opens on its own part of the fight.
              key={who + (gap?.from ?? death?.event.t ?? low?.t) + '/' + gap?.to}
              {...page}
              {...{ who, gap, death, low, deaths, open }}
              choose={(e) => choose({ who: e.dst, at: e.t })}
            />
          </div>
        )}
      </div>
    </>
  )
}

// ---- the lists ----

/** Height of the row with the names of the columns. */
const HEADS = 28
const GAPS = 9
const DEATHS = 20

/** A list that is one stop for the keyboard. Up and down change the choice. */
function Rows<T>({
  label,
  rows,
  on,
  choose,
  most,
  height,
  children,
}: {
  label: string
  rows: T[]
  on?: T
  choose: (row: T) => void
  /** So many rows are always in sight. Of a longer list as many more as the page has room for. */
  most: number
  height: number
  children: ReactNode
}) {
  const area = useRef<HTMLDivElement>(null)
  const at = on ? rows.indexOf(on) : -1
  useLayoutEffect(() => {
    const box = area.current!
    const y = at * height
    const room = box.clientHeight - box.querySelector('thead')!.offsetHeight
    if (at >= 0 && (y < box.scrollTop || y + height > box.scrollTop + room))
      box.scrollTop = y - 2 * height
  }, [at])
  return (
    <div
      ref={area}
      className="ct-rows"
      style={{ minHeight: HEADS + Math.min(rows.length, most) * height + 1 }}
      tabIndex={0}
      role="group"
      aria-label={label}
      onKeyDown={(e: KeyboardEvent) => {
        const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]
        const next = by && rows[at + by]
        if (!next) return
        e.preventDefault()
        choose(next)
      }}
    >
      {children}
    </div>
  )
}

function Gaps({
  r,
  care,
  rule,
  gaps,
  total,
  fatal,
  filtered,
  toggle,
  low,
  on,
  choose,
  act,
}: {
  r: Roster
  care: Care
  rule: GapRule
  gaps: HealingGap[]
  total: number
  fatal: number
  filtered: boolean
  toggle: () => void
  low?: LowPoint
  on?: HealingGap
  choose: (gap: HealingGap) => void
  act?: ReactNode
}) {
  const en = language()
  const [how, explain] = useState(false)
  const title = en ? 'Healing gaps' : '断疗'
  return (
    <div className={'ct-card' + (gaps.length > GAPS ? ' is-long' : '')}>
      <div className="ct-head">
        <HeartPulse />
        <h3>{title}</h3>
        <small>
          {care.health || !gaps.length
            ? (filtered ? fatal + ' / ' : '') + total + (en ? '' : ' 段')
            : en ? 'By damage taken' : '按承伤列出'}
        </small>
        <span className="ct-push" />
        {care.health ? (
          fatal > 0 && (
            <button
              type="button"
              className="hc-fatal fl-filter"
              aria-pressed={filtered}
              title={en ? 'Only gaps ending in death, earliest death first' : '只看以阵亡结束的时段，按阵亡时间从早到晚排列'}
              onClick={toggle}
            >
              {filtered ? <Check /> : <Skull />}
              {en ? 'Ended in death · ' + fatal : '以阵亡结束 · ' + fatal}
            </button>
          )
        ) : (
          <button type="button" className="ct-more" aria-expanded={how} onClick={() => explain(!how)}>
            {en ? 'Turn on advanced logging' : '开启高级战斗日志'}
            <ChevronRight />
          </button>
        )}
      </div>
      {!care.health && (
        <div className="hc-blind">
          {how && (
            <p>
              {en
                ? 'Turn on Advanced Combat Logging in the game’s System settings and record again.'
                : '在游戏的系统设置里打开「高级战斗日志」后重新记录。'}
            </p>
          )}
          <span>
            <Info />
            {en ? 'This log has no health readings' : '这份日志没有血量记录'}
          </span>
          <small>
            {en
              ? `Listed: two or more hits in a row with no heal cast by a teammate for more than ${rule.min} s`
              : `列出连续受伤 2 次以上、超过 ${rule.min} 秒没有队友施放治疗的时段`}
          </small>
        </div>
      )}
      {gaps.length ? (
        <Rows key={String(filtered)} label={title} rows={gaps} on={on} choose={choose} most={GAPS} height={36}>
          <table className={'ct-table hc-gaps' + (care.health ? '' : ' is-blind')}>
            <thead>
              <tr>
                <th scope="col">{en ? 'Player' : '成员'}</th>
                <th scope="col">{en ? 'Period' : '时段'}</th>
                <th scope="col">{en ? 'Length' : '时长'}</th>
                <th scope="col">
                  {care.health ? (en ? 'Lowest' : '最低血量') : en ? 'Taken' : '期间承伤'}
                </th>
              </tr>
            </thead>
            <tbody>
              {gaps.map((g) => (
                <tr key={g.who + g.from} className="fl-row" aria-current={g === on || undefined} onClick={() => choose(g)}>
                  <th scope="row">
                    <span className="hc-who">
                      <Who r={r} id={g.who} listed />
                      {g.end === 'death' && <Skull aria-label={en ? 'died' : '阵亡'} />}
                    </span>
                  </th>
                  <td>{period(g.from, g.to)}</td>
                  <td>
                    <b>{seconds(g.seconds, en)}</b>
                  </td>
                  <td>
                    {g.low == null ? (
                      <span className="hc-taken">
                        {fmt(g.taken)} <small>{en ? '×' + g.hits : g.hits + ' 次'}</small>
                      </span>
                    ) : (
                      <Low pct={g.low} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Rows>
      ) : (
        <div className="hc-clear">
          <p>
            <Check />
            {en ? 'Nothing matches the conditions' : '没有符合条件的时段'}
          </p>
          {low && (
            <div className="hc-facts">
              <Big name={en ? 'Lowest health, deaths aside' : '最低血量 · 不含阵亡'}>
                {Math.round(low.pct) + '%'}
                <small>
                  <span data-raw="name">{r.name(low.who)}</span> {clock(low.t)}
                </small>
              </Big>
              {low.healed != null && (
                <Big name={en ? 'Next heal cast after' : '随后获得治疗'}>{seconds(low.healed, en)}</Big>
              )}
            </div>
          )}
          {act}
        </div>
      )}
    </div>
  )
}
function Low({ pct }: { pct: number }) {
  const n = Math.round(pct)
  return (
    <span className={'hc-low' + (n < 50 ? ' is-red' : '')}>
      <i>
        <i style={{ width: Math.max(3, n) + '%' }} />
      </i>
      {n}%
    </span>
  )
}

function Deaths({
  r,
  care,
  rule,
  deaths,
  on,
  choose,
}: {
  r: Roster
  care: Care
  rule: GapRule
  deaths: DeathRow[]
  on?: DeathRow
  choose: (death: DeathRow) => void
}) {
  const en = language()
  const title = en ? 'Deaths' : '阵亡'
  return (
    <div className={'ct-card' + (deaths.length > DEATHS ? ' is-long' : '')}>
      <div className="ct-head">
        <Skull />
        <h3>{title}</h3>
        <small>{en ? deaths.length : deaths.length + ' 次'}</small>
        <span className="ct-push" />
        <small>{en ? 'By time' : '按时间'}</small>
      </div>
      <Rows label={title} rows={deaths} on={on} choose={choose} most={DEATHS} height={30}>
        <table className="ct-table hc-fell">
          <thead>
            <tr>
              <th scope="col">{en ? 'Time' : '时间'}</th>
              <th scope="col">{en ? 'Player' : '成员'}</th>
              {care.health && (
                <th scope="col">{en ? '3\u00a0s before' : <>3{'\u00a0'}秒前<wbr />血量</>}</th>
              )}
              <th scope="col">{en ? 'Last heal' : <>上次队友<wbr />治疗</>}</th>
              <th scope="col">{en ? 'Healers' : <>存活<wbr />治疗</>}</th>
            </tr>
          </thead>
          <tbody>
            {deaths.map((d) => (
              <tr
                key={d.who + d.event.t}
                className="fl-row"
                aria-current={d === on || undefined}
                onClick={() => choose(d)}
              >
                <th scope="row">{clock(d.event.t)}</th>
                <td>
                  <span className="hc-who">
                    <Who r={r} id={d.who} listed />
                    {d.gap ? (
                      <small className="is-red">{en ? 'Gap' : '断疗'}</small>
                    ) : (
                      d.oneHit != null && <small className="is-gold">{en ? 'One hit' : '一击'}</small>
                    )}
                  </span>
                </td>
                {care.health && (
                  <td className={d.before != null && Math.round(d.before) < 50 ? 'is-red' : ''}>
                    {d.before == null ? '—' : Math.round(d.before) + '%'}
                  </td>
                )}
                <td className={(d.help ?? Infinity) >= rule.min ? 'is-main' : 'is-muted'}>
                  {d.help == null ? (en ? 'none' : '无') : seconds(d.help, en) + (en ? '' : '前')}
                </td>
                <td className={d.healers ? '' : 'is-red'}>{d.healers}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Rows>
      {on?.oneHit != null && on.blow && (
        <div className="hc-hit">
          <AbilityIcon id={on.blow.spellId} name={on.blow.spell} size={22} />
          <div>
            {abilityName(on.blow.spell, on.blow.spellId)} <b>{fmt(on.blow.amount ?? 0)}</b>
            <small>
              {en
                ? `${Math.round(on.oneHit)}% health before it. One hit is no healing gap.`
                : `受击前血量 ${Math.round(on.oneHit)}%，一次伤害致死，不计入断疗`}
            </small>
          </div>
        </div>
      )}
    </div>
  )
}

// ---- the picked stretch ----

function Big({ name, tone, children }: { name: string; tone?: string; children: ReactNode }) {
  return (
    <div>
      <small>{name}</small>
      <b className={tone && 'is-' + tone}>{children}</b>
    </div>
  )
}

/** What happened, in one sentence without a word on whose fault it was. */
function sentence({ gap, death }: Focus, rule: GapRule, en: boolean) {
  if (gap) {
    const time = seconds(gap.seconds, en)
    const [least, most] = [gap.low, gap.high].map((n) => n != null && Math.round(n))
    const health = least === false
      ? en ? 'Took ' + gap.hits + ' hits.' : '受到 ' + gap.hits + ' 次伤害'
      : least === most
        ? en ? `Health stayed at ${least}%.` : `血量停在 ${least}%`
        : en ? `Health fell to ${least}%.` : `血量最低 ${least}%`
    if (gap.end === 'help')
      return en
        ? `${health} The next heal cast by a teammate came after ${time}.`
        : `${health}，${time}后才有队友对其施放治疗`
    const none = en ? `No teammate cast a heal on them for ${time}` : `${time}内没有队友对其施放治疗`
    const after = {
      death: en ? ', then they died.' : '，随后阵亡',
      recovered: en ? `, then health was back over ${rule.line}%.` : `，随后血量回到 ${rule.line}% 以上`,
      over: '',
    }[gap.end]
    return en ? health + ' ' + none + (after || '.') : health + '，' + none + after
  }
  return death?.help == null
    ? en ? 'No teammate had cast a heal on them before.' : '阵亡前没有队友对其施放治疗'
    : en
      ? `A teammate cast a heal on them ${seconds(death.help, en)} before the death.`
      : `阵亡前 ${seconds(death.help, en)}有队友对其施放治疗`
}

type ScenePage = Omit<CastsPage, 'modes'> & Focus & { care: Care; rule: GapRule }
function Verdict({
  r,
  seek,
  care,
  rule,
  gap,
  death,
  showDeath,
}: ScenePage & { showDeath?: (e: LogEvent) => void }) {
  const en = language()
  const who = gap?.who ?? death!.who
  const dead = !gap || gap.end === 'death'
  const at = gap ? period(gap.from, gap.to) : clock(death!.event.t)
  const tone = (pct: number) => (pct < 50 ? 'red' : 'gold')
  const recent = death
    ? care.patients.get(who)!.hits.filter((e) => e.t >= death.event.t - 3 && e.t <= death.event.t + 0.2)
    : []
  const hits = (n: number) => <small>{count(n, en, '次', 'hit')}</small>
  const people = (n: number) => (en ? n : n + ' 人')
  return (
    <div className="ct-card">
      <div className="hc-verdict">
        <span className={'hc-seal is-' + (dead ? 'red' : 'gold')}>
          {dead ? <Skull /> : <HeartPulse />}
        </span>
        <div>
          <h3>
            <Who r={r} id={who} />
            {at}
          </h3>
          <p>{sentence({ gap, death }, rule, en)}</p>
        </div>
        <span className="hc-acts">
          {gap ? (
            <ReplayButton at={gap.from} who={who} seek={seek} />
          ) : (
            <button
              type="button"
              className="ct-replay"
              onClick={() => watchDeath(seek, r, death!.event)}
            >
              <Play />
              {en ? 'Replay the death' : '回放阵亡'}
            </button>
          )}
          {death && showDeath && (
            <button type="button" className="ct-act" onClick={() => showDeath(death.event)}>
              <Skull />
              {en ? 'Death details' : '阵亡详情'}
            </button>
          )}
        </span>
      </div>
      {gap ? (
        <div className="hc-facts">
          {gap.low != null && (
            <Big name={en ? 'Health' : '期间血量'} tone={tone(Math.round(gap.low))}>
              {(Math.round(gap.low) === Math.round(gap.high!) ? '' : Math.round(gap.low) + '–') +
                Math.round(gap.high!) + '%'}
            </Big>
          )}
          <Big name={en ? 'Damage taken' : '期间承伤'}>
            {fmt(gap.taken)}
            {hits(gap.hits)}
          </Big>
          <Big name={en ? 'Own healing' : '自身回复'}>{fmt(gap.self)}</Big>
          <Big name={en ? 'Heals over time' : '持续治疗'}>
            {count(gap.ticks, en, '跳', 'tick')}
          </Big>
          {gap.procs > 0 && (
            <Big name={en ? 'Proc heals' : '触发治疗'}>{en ? '×' + gap.procs : gap.procs + ' 次'}</Big>
          )}
          {gap.absorbed > 0 && (
            <Big name={en ? 'Absorbed' : '护盾吸收'}>{fmt(gap.absorbed)}</Big>
          )}
          <Big name={en ? 'Other healers alive' : '其他治疗'}>
            {gap.healers[0] !== gap.healers[1] && (
              <>
                {gap.healers[0]}
                <ArrowRight aria-label={en ? 'to' : '到'} />
              </>
            )}
            {people(gap.healers[1])}
            {gap.lost.length > 0 && (
              <small>
                <span data-raw="name">{r.name(gap.lost[0].dst)}</span>{' '}
                {clock(gap.lost[0].t) + (en ? ' died' : ' 阵亡')}
                {gap.lost.length > 1 && ' +' + (gap.lost.length - 1)}
              </small>
            )}
          </Big>
        </div>
      ) : (
        death && (
          <div className="hc-facts">
            {death.before != null && (
              <Big
                name={en ? 'Health 3 s before' : '3 秒前血量'}
                tone={Math.round(death.before) < 50 ? 'red' : undefined}
              >
                {Math.round(death.before)}%
              </Big>
            )}
            <Big name={en ? 'Damage in the last 3 s' : '最后 3 秒承伤'}>
              {fmt(recent.reduce((n, e) => n + (e.amount ?? 0), 0))}
              {hits(recent.length)}
            </Big>
            {death.blow && (
              <Big name={en ? 'Killing blow' : '致死的一次'}>
                {fmt(death.blow.amount ?? 0)}
                <small>{abilityName(death.blow.spell, death.blow.spellId)}</small>
              </Big>
            )}
            <Big name={en ? 'Other healers alive' : '其他治疗'} tone={death.healers ? undefined : 'red'}>
              {people(death.healers)}
            </Big>
          </div>
        )
      )}
    </div>
  )
}

/** With no health above them the hits still need a line for the length of the stretch. */
const laneHeight = (health: boolean) => (health ? HEALTH : 20) + HITS

function Health({
  p,
  v,
  rule,
  gap,
  health,
}: {
  p: PatientCare
  v: View
  rule: GapRule
  gap?: HealingGap
  health: boolean
}) {
  const en = language()
  const { size, bars, hardest } = hitBars(p.hits, v)
  const height = laneHeight(health)
  const left = gap ? Math.max(0, xOf(v, gap.from)) : 0,
    right = gap ? Math.min(v.width, xOf(v, gap.to)) : 0
  const name = hardest ? abilityName(hardest.spell, hardest.spellId) : ''
  const amount = fmt(hardest?.amount ?? 0)
  const wide = name.length * (en ? 6 : 11) + amount.length * 7 + 4
  const side = hardest && besideHit(hardest, wide, bars, v)
  const x = hardest ? xOf(v, hardest.t) + 8 : 0
  return (
    <>
      <Dead dead={p.dead} v={v} />
      {gap && right > left && (
        <div
          className="hc-band"
          style={{ left, width: right - left, height: health ? HEALTH : height }}
        >
          {right - left > 44 && seconds(gap.seconds, en)}
        </div>
      )}
      <svg width={v.width} height={height} aria-hidden="true">
        {health && (
          <>
            <path className="hc-line" d={'M0 ' + heightOf(rule.line) + 'H' + v.width} />
            <path className="hc-health" d={healthPath(p, v)} />
          </>
        )}
        <path
          className="hc-hits"
          d={bars.map(([x, h]) => `M${x} ${height - 2 - h}h${size}v${h}h${-size}z`).join('')}
        />
      </svg>
      {side && (
        <span
          className="hc-hardest"
          style={side === 'left' ? { right: v.width - x + 16 } : { left: x }}
        >
          {name} <b>{amount}</b>
        </span>
      )}
    </>
  )
}

const MOST = 4
/** The part of the fight around the pick: the boss, the health of the member and every healer. */
function Scene({
  f,
  r,
  casts,
  seek,
  care,
  rule,
  who,
  gap,
  death,
  low,
  deaths,
  open,
  choose,
}: ScenePage & {
  who: string
  deaths: DeathRow[]
  open: (who: string, from: number, to: number) => void
  choose: (death: LogEvent) => void
}) {
  const en = language()
  const end = gap?.to ?? death?.event.t ?? low!.t
  // Without a stretch the last six seconds are what the healers are asked about.
  const start = gap?.from ?? Math.max(0, end - 6)
  const first = (): [number, number] =>
    gap ? [gap.from - 6, gap.to + 6] : [end - 12, end + 6]
  const stretch = useStretch(f.duration, first)
  const { from, to, full } = stretch
  const [area, width] = useWidth()
  const [picked, pick] = useState<number>()
  const v: View = { from, to, width }
  const p = care.patients.get(who)!

  const foes = useMemo(() => {
    const bosses = f.actors.filter((a) => a.kind === 'boss')
    const units = (bosses.length ? bosses : f.actors.filter((a) => a.kind === 'enemy')).map((a) => a.id)
    const aim = (s: CastSpan) => classIcon(r.actors.get(s.dst)?.spec)
    const spans = units.length ? castTimeline(f, units, casts).spans : []
    const lanes = foeLanes(f, spans, aim).filter((l) => l.tone !== 'quiet')
    const names = new Set(bosses.map((a) => r.name(a.id)))
    return { lanes, title: names.size === 1 ? ' · ' + [...names][0] : '' }
  }, [f, r, casts])
  const hurt = new Set(
    p.hits.filter((e) => e.t >= from && e.t <= to).map((e) => e.spell),
  )
  const spells = openLanes(foes.lanes, v)
    // What hit the member comes first.
    .sort((a, b) => Number(hurt.has(b.lane.first.spell)) - Number(hurt.has(a.lane.first.spell)))
    .slice(0, MOST)
  const fallen = useMemo(
    () => deaths.map(({ event }, i): Mark => ({
      id: -1 - i,
      start: event.t,
      end: event.t,
      at: event.t,
      look: event === death?.event ? 'fallen' : 'fall',
      event,
    })),
    [deaths, death],
  )
  const near = fallen.filter((m) => shown(m, v))
  const hits = useMemo(
    () => p.hits.map((event, i): Mark => ({
      id: -1000 - i,
      start: event.t,
      end: event.t,
      at: event.t,
      look: 'hit',
      event,
    })),
    [p],
  )
  const healers = useMemo(() => {
    const rows = care.healers.map((healer) => {
      const self = healer.actor.id === who
      const marks = [
        ...healer.casts.map((s) => {
          if (!self && (s.targets ?? [s.dst]).includes(who)) return markOf(s, 'given')
          return markOf(s, 'other', classIcon(r.actors.get(s.dst)?.spec))
        }),
        ...healer.lost.map((s) => markOf(s, s.status === 'interrupted' ? 'kick' : 'lost')),
      ].sort((a, b) => a.start - b.start)
      return { healer, self, marks }
    })
    // The question is about the others.
    return rows.sort((a, b) => Number(a.self) - Number(b.self))
  }, [care, who, r])
  const order = useMemo(
    () => healers.flatMap((h) => h.marks).sort((a, b) => a.at - b.at || a.id - b.id),
    [healers],
  )

  const groups: LaneGroup[] = []
  if (spells.length + near.length)
    groups.push({
      key: 'boss',
      title: spells.length ? (en ? 'Boss' : '首领') + foes.title : en ? 'Team' : '团队',
      lanes: [
        ...spells.map(({ lane, count }) => ({
          key: lane.key,
          marks: lane.marks,
          label: <SpellLabel lane={lane} count={count} />,
        })),
        ...(near.length
          ? [{
              key: 'deaths',
              marks: fallen,
              label: (
                <>
                  <span className="ct-lane-name is-plain">
                    <Skull />
                    {en ? 'Team deaths' : '团队阵亡'}
                  </span>
                  <small>{near.length}</small>
                </>
              ),
            }]
          : []),
      ],
    })
  groups.push({
    key: who,
    title: <span data-raw="name">{r.name(who)}</span>,
    lanes: [
      {
        key: 'health',
        height: laneHeight(care.health),
        marks: hits,
        label: (
          <div className="hc-scale">
            <span>{care.health ? (en ? 'Health' : '血量') : en ? 'Damage taken' : '承伤'}</span>
            {care.health && (
              <>
                <small>{en ? 'Red bars: damage taken' : '下方红条为承伤'}</small>
                {rule.line <= 75 && <i style={{ top: heightOf(100) - 7 }}>100%</i>}
                <i className="is-set" style={{ top: heightOf(rule.line) - 7 }}>{rule.line}%</i>
                <i style={{ top: heightOf(0) - 7 }}>0</i>
              </>
            )}
          </div>
        ),
        body: width > 0 && <Health {...{ p, v, rule, gap }} health={care.health} />,
      },
    ],
  })
  const healing = healers.map(({ healer, self, marks }): Lane => {
    const id = healer.actor.id
    const done = castsDuring(healer, start, end).length
    // The line across all lanes marks the death of the member.
    const skulls = self
      ? []
      : healer.dead.filter(([t]) => t >= from && t <= to).map(([t]) => xOf(v, t) + 9)
    return {
      key: id,
      marks,
      label: (
        <>
          <button
            type="button"
            className="hc-healer"
            title={en ? 'Show all casts of this healer' : '查看该治疗的全部施法'}
            onClick={() => open(id, from, to)}
          >
            <Who r={r} id={id} />
          </button>
          {self && <small>{en ? 'self' : '本人'}</small>}
          <small className="is-count">
            {gap
              ? en ? done + ' in gap' : '本段 ' + done + ' 次'
              : en ? done + ' in 6 s' : '6 秒内 ' + done + ' 次'}
          </small>
        </>
      ),
      under: (
        <>
          <Dead dead={healer.dead} v={v} />
          {skulls.map((x) => <Skull key={x} className="hc-skull" style={{ left: x - 6 }} />)}
        </>
      ),
      taken: skulls,
    }
  })
  if (healing.length)
    groups.push({ key: 'healers', title: en ? 'Heals cast' : '治疗的施法', lanes: healing })
  const { looks, aim } = seenIn(healing, v)
  const name = <span data-raw="name">{r.name(who)}</span>
  return (
    <div className="ct-card ct-time">
      <div className="ct-head hc-part">
        <Activity />
        <b>{period(from, to)}</b>
        <small>{Math.round(to - from) + (en ? ' s' : ' 秒')}</small>
        <span className="ct-push" />
        <button
          type="button"
          className="ct-act"
          onClick={() => (full ? stretch.set(...first()) : stretch.reset())}
        >
          {full ? <Minimize2 /> : <Maximize2 />}
          {full
            ? gap ? (en ? 'Back to the gap' : '回到断疗时段') : en ? 'Back to the moment' : '回到该时刻'
            : en ? 'Whole fight' : '显示全场'}
        </button>
      </div>
      <Axis v={v} />
      <Lanes
        label={en ? 'Heals cast' : '治疗的施法'}
        groups={groups}
        order={order}
        stretch={stretch}
        duration={f.duration}
        picked={picked}
        pick={(m) => (m.span ? pick(m.id) : m.event?.kind === 'death' && choose(m.event))}
        play={(m) => seek(Math.max(0, m.start - 2), m.span?.src ?? m.event?.dst, true)}
        say={(m) => (m.span ? sayCast(m.span, r, true, en) : m.event ? sayHit(m.event, r, en) : '')}
        over={death && end >= from && end <= to && <i className="ct-fall" style={{ left: xOf(v, end) }} />}
        area={area}
        width={width}
      />
      <div className="ct-legend">
        {looks.has('given') && (
          <span>
            <Sample look="given" />
            <span>{en ? 'Heal on ' : '治疗 '}{name}</span>
          </span>
        )}
        {looks.has('other') && (
          <span>
            <Sample look="other" />
            {aim && <img src={aim} alt="" />}
            {en
              ? 'Heal on somebody else' + (aim ? ', with their class' : '')
              : '治疗其他队友' + (aim ? '，旁边是目标职业' : '')}
          </span>
        )}
        {looks.has('kick') && (
          <span><Sample look="kick" />{en ? 'Interrupted' : '被打断'}</span>
        )}
        {looks.has('lost') && (
          <span><Sample look="lost" />{en ? 'Cancelled or cut short' : '取消或中断'}</span>
        )}
        {gap && gap.from < to && gap.to > from && (
          <span><i className="hc-band" />{en ? 'Gap' : '断疗时段'}</span>
        )}
        {[p, ...care.healers].some((x) => x.dead.some(([a, b]) => a < to && b > from)) && (
          <span><i className="ct-dead" />{en ? 'Dead' : '已阵亡'}</span>
        )}
      </div>
      <During
        {...{ r, care, who, start, end, picked, name }}
        title={
          gap
            ? en ? 'Heals cast in the gap' : '断疗期间的治疗施法'
            : death
              ? en ? 'Heals cast in the last 6 s' : '阵亡前 6 秒的治疗施法'
              : en ? 'Heals cast in the 6 s before' : '此前 6 秒的治疗施法'
        }
        pick={pick}
      />
    </div>
  )
}
function sayHit(e: LogEvent, r: Roster, en: boolean) {
  const time = clock(e.t, true) + ' '
  if (e.kind === 'death') return time + r.name(e.dst) + (en ? ' died' : ' 阵亡')
  const from = r.actors.has(e.src) && e.src !== e.dst ? ' · ' + r.name(e.src) : ''
  return time + abilityName(e.spell, e.spellId) + ' ' + fmt(e.amount ?? 0) + from
}

/** Every heal the healers cast meanwhile: the question the lanes are opened for. */
function During({
  r,
  care,
  who,
  start,
  end,
  picked,
  pick,
  title,
  name,
}: {
  r: Roster
  care: Care
  who: string
  start: number
  end: number
  picked?: number
  pick: (id: number) => void
  title: string
  name: ReactNode
}) {
  const en = language()
  const inside = (t: number) => t > start && t <= end
  const rows = care.healers
    .flatMap((h): { t: number; who: string; s?: CastSpan }[] => {
      const id = h.actor.id
      return [
        ...castsDuring(h, start, end).map((s) => ({ t: landing(s), who: id, s })),
        ...h.lost.filter((s) => inside(s.end)).map((s) => ({ t: s.end, who: id, s })),
        ...(id === who ? [] : h.dead.filter(([t]) => inside(t)).map(([t]) => ({ t, who: id }))),
      ]
    })
    // Of two in one tenth of a second a teammate's comes first, as in the lanes.
    .sort(
      (a, b) =>
        Math.floor(a.t * 10) - Math.floor(b.t * 10) ||
        Number(a.who === who) - Number(b.who === who) ||
        a.t - b.t,
    )
  const done = care.healers.flatMap((h) => castsDuring(h, start, end).map((s) => ({ h, s })))
  const given = done.filter(({ h, s }) => h.actor.id !== who && (s.targets ?? [s.dst]).includes(who))
  return (
    <div className="hc-during">
      <div>
        <h4>{title}</h4>
        <small>{en ? done.length : done.length + ' 次'}</small>
        <span className="ct-push" />
        <small>
          {en ? 'On ' : '给 '}
          <b style={{ color: nameColor(care.patients.get(who)!.actor) }}>{name}</b>
          {en ? ': ' + given.length : ' ' + given.length + ' 次'}
        </small>
      </div>
      {rows.length > 0 && (
        <div className="hc-scroll">
          <table className="ct-table hc-heals">
            <thead>
              <tr>
                <th scope="col">{en ? 'Time' : '时间'}</th>
                <th scope="col">{en ? 'Healer' : '治疗'}</th>
                <th scope="col">{en ? 'Spell' : '技能'}</th>
                <th scope="col">{en ? 'Target' : '目标'}</th>
                <th scope="col">{en ? 'Effective' : '有效'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ t, who: id, s }) => (
                <tr
                  key={id + t + (s?.id ?? '')}
                  className="fl-row"
                  aria-current={(s && s.id === picked) || undefined}
                  onClick={() => s && pick(s.id)}
                >
                  <th scope="row">
                    <Stamp at={t} places={1} />
                  </th>
                  <td>
                    <span className="hc-who">
                      <Who r={r} id={id} />
                      {id === who && <small>{en ? 'self' : '本人'}</small>}
                    </span>
                  </td>
                  <td>
                    {s ? (
                      <Spell spell={s.spell} spellId={s.spellId} size={18} />
                    ) : (
                      <span className="hc-fallen">
                        <Skull />
                        {en ? 'died' : '阵亡'}
                      </span>
                    )}
                  </td>
                  <td>
                    {s?.dst ? (
                      <Who r={r} id={s.dst} more={(s.targets?.length ?? 1) - 1} />
                    ) : (
                      <span className="is-faint">—</span>
                    )}
                  </td>
                  <td>
                    {!s ? (
                      <span className="is-faint">—</span>
                    ) : landed(s) ? (
                      fmt(s.amount ?? 0)
                    ) : (
                      <span
                        className={s.status === 'interrupted' ? 'is-red' : 'is-gold'}
                        title={lostReason(s, r, en) || undefined}
                      >
                        {statusWord(s, true, en)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
