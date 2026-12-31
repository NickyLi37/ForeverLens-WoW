import { abilityName } from './abilityNames.ts'
import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  FilterX,
  History,
  Play,
  Search,
  ShieldAlert,
  Sparkles,
  UsersRound,
  X,
} from 'lucide-react'
import { AbilityIcon, abilityHint } from './Ability.tsx'
import { useForgetName } from './KeepNames.tsx'
import type { Fight } from './model.ts'
import type { Query } from './finder.ts'
import type { Roster } from './analysis.ts'
import { nameColor, clock } from './analysis.ts'
import { classIcon } from './art.ts'
import { activeAt, campingAura, effectsFor, intervalsByMember, spansFor, stackAt, type Effect } from './auras.ts'
import { auraOrigin, displayNames, type Span } from './insights.ts'
import { language } from './locale.ts'
import { Recorder, recorderNote } from './Person.tsx'
import { TimeScale } from './TimeScale.tsx'

const tr = (zh: string, en: string) => (language() ? en : zh)
const typeName = (kind: Span['aura']) =>
  kind === 'debuff'
    ? tr('减益', 'Debuff')
    : kind === 'buff'
      ? tr('增益', 'Buff')
      : tr('待确认', 'Unknown')
const coverage = (seconds: number, length: number) =>
  length > 0 ? ((100 * seconds) / length).toFixed(1) + '%' : '—'
const time = (seconds: number) => seconds.toFixed(1) + 's'
const limits = (s: Span) =>
  (s.missingStart ? '≈' : '') +
  clock(s.first, true) +
  ' – ' +
  (s.missingEnd ? '≈' : '') +
  clock(s.last, true)
const keyName = (e: Effect) => abilityHint({ id: e.id, name: e.name })
function memberStyle(r: Roster, id: string) {
  const a = r.actors.get(id)
  return { color: a ? nameColor(a) : 'var(--secondary)' }
}
type Props = {
  f: Fight
  r: Roster
  initial?: string
  back?: () => void
  seek: (t: number, id?: string) => void
  find: (q: Query) => void
  supplies: (actor: string) => void
}
type Mode = '' | 'buff' | 'debuff'
export function AuraPanel({ f, r, initial, back, seek, find, supplies }: Props) {
  const [scope, choose] = useState(initial || 'team')
  const [text, search] = useState('')
  useForgetName(r, text, () => search(''))
  const [kind, filter] = useState<Mode>('')
  const [selected, select] = useState('')
  const [narrow, show] = useState(false)
  const [include, expand] = useState(false)
  const [chronological, order] = useState(false)
  const all = useMemo(() => effectsFor(f, r, scope, text), [f, r, scope, text])
  const rows = kind ? all.filter((it) => it.aura === kind) : all
  const active = rows.find((row) => row.key === selected) || rows[0]
  const name = useMemo(() => displayNames(r), [r])
  const direct = r.actors.has(scope)
  const key = JSON.stringify([scope, text, kind])
  function onChoose(next: string) {
    choose(next)
    show(false)
    expand(false)
  }
  function reset() {
    onChoose('team')
    search('')
    filter('')
    select('')
  }
  return (
    <section className={'fl-auras' + (narrow && active ? ' is-open' : '')}>
      <div className="fl-auras-top">
        {back && (
          <button className="fl-link" onClick={back}>
            <ArrowLeft />
            {tr('返回个人', 'Back to member')}
          </button>
        )}
        <label className="fl-unit" style={direct ? memberStyle(r, scope) : undefined}>
          {direct && classIcon(r.actors.get(scope)?.spec) ? (
            <img alt="" src={classIcon(r.actors.get(scope)?.spec)} />
          ) : (
            <UsersRound />
          )}
          <select
            aria-label={tr('查看光环的目标', 'Aura target')}
            value={scope}
            onChange={(e) => onChoose(e.target.value)}
          >
            <option value="team">{tr('全部成员', 'All members')}</option>
            {f.actors.some((a) => a.kind === 'boss') && (
              <option value="boss">{tr('首领身上', 'On bosses')}</option>
            )}
            <option value="all">{tr('所有单位', 'All units')}</option>
            <optgroup label={tr('团队成员', 'Members')}>
              {r.team.map((a) => (
                <option key={a.id} value={a.id}>
                  {name(a.id)}
                  {recorderNote(r, a.id)}
                </option>
              ))}
            </optgroup>
            <optgroup label={tr('首领', 'Bosses')}>
              {f.actors
                .filter((a) => a.kind === 'boss')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {name(a.id)}
                  </option>
                ))}
            </optgroup>
          </select>
          <ChevronDown />
        </label>
        <div className="fl-kind fl-switch" role="group" aria-label={tr('光环类型', 'Aura type')}>
          {(['', 'buff', 'debuff'] as const).map((k) => (
            <button
              key={k}
              data-kind={k}
              aria-pressed={k === kind}
              onClick={() => {
                filter(k)
                show(false)
              }}
            >
              {k === 'buff' ? <Sparkles /> : k === 'debuff' ? <ShieldAlert /> : null}
              {k ? (k === 'buff' ? tr('增益', 'Buffs') : tr('减益', 'Debuffs')) : tr('全部', 'All')}
              <small>{k ? all.filter((x) => x.aura === k).length : all.length}</small>
            </button>
          ))}
        </div>
        <label className="fl-look">
          <Search />
          <input
            aria-label={tr('搜索光环', 'Find auras')}
            placeholder={tr('效果、技能编号、施法者或目标', 'Effect, ID, source or target')}
            value={text}
            onChange={(e) => {
              search(e.target.value)
              show(false)
            }}
          />
          {text && (
            <button title={tr('清除输入', 'Clear search')} onClick={() => search('')}>
              <X />
            </button>
          )}
        </label>
      </div>
      <div className="fl-auras-body">
        <div className="panel fl-effects">
          <div className="fl-effect-caption">
            <b>{tr('增益与减益', 'Buffs & debuffs')}</b>
            <small>{direct ? tr('个人覆盖率', 'Uptime') : tr('目标数', 'Targets')}</small>
          </div>
          <div className="fl-effect-list" key={key}>
            {rows.map((it) => (
              <button
                key={it.key}
                className="fl-row"
                data-kind={it.aura}
                aria-pressed={active === it}
                onClick={() => {
                  select(it.key)
                  show(true)
                }}
                title={keyName(it)}
              >
                <AbilityIcon name={it.name} id={it.id} kind={it.aura} size={33} />
                <span>
                  <b>{abilityName(it.name, it.id)}</b>
                  <small>
                    <em>{campingAura(it.id) ? tr('露营', 'Camping') : typeName(it.aura)}</em>
                    {it.id && ' · #' + it.id}
                  </small>
                </span>
                <strong>
                  {direct
                    ? (it.estimated ? '≈' : '') + coverage(it.longest, f.duration)
                    : it.targets.size}
                </strong>
                <ChevronRight />
              </button>
            ))}
            {!rows.length && (
              <div className="fl-nothing">
                <FilterX />
                {tr('没有匹配的光环记录', 'No matching auras')}
                <button className="fl-link" onClick={reset}>
                  {tr('重置筛选', 'Reset filters')}
                </button>
              </div>
            )}
          </div>
        </div>
        {active ? (
          <EffectDetails
            key={key + active.key}
            effect={active}
            f={f}
            r={r}
            scope={scope}
            name={name}
            seek={seek}
            find={find}
            supplies={supplies}
            exit={() => show(false)}
            include={include}
            expand={expand}
            chronological={chronological}
            order={order}
            choose={onChoose}
          />
        ) : (
          <div className="panel fl-nothing">
            <Sparkles />
            {tr(
              '选择一条记录，查看每位成员的覆盖时段。',
              'Choose an effect to see uptime by member.',
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function EffectDetails({
  effect: e,
  f,
  r,
  scope,
  name,
  seek,
  find,
  supplies,
  include,
  expand,
  chronological,
  order,
  choose,
  exit,
}: Props & {
  effect: Effect
  scope: string
  name: (id: string) => string
  include: boolean
  expand: (v: boolean) => void
  chronological: boolean
  order: (v: boolean) => void
  choose: (v: string) => void
  exit: () => void
}) {
  const [limit, more] = useState(60)
  const members = useMemo(
    () => intervalsByMember(e, r, scope === 'team' && include),
    [e, r, scope, include],
  )
  const direct = r.actors.has(scope)
  const fromPreparation = e.periods.some((s) => s.opening)
  const onlyTarget = e.targets.size === 1 ? e.periods[0].begin.dst : ''
  const hasEvents =
    !fromPreparation ||
    f.events.some((event) => event.spellId === e.id && (!onlyTarget || event.dst === onlyTarget))
  const spans = chronological || direct
  const dur = Math.max(0.001, f.duration)
  const locate = (s: Span) =>
    seek(s.first, r.actors.get(s.begin.dst)?.samples.length ? s.begin.dst : undefined)
  const findSpell = () => {
    const q: Query = { spell: String(e.id || e.name) }
    if (direct) q.dst = scope
    else if (e.targets.size === 1) q.dst = e.periods[0].begin.dst
    find(q)
  }
  const hint = tr(
    '虚线或 ≈ 表示起止时间不完整。',
    'Dashed bars and ≈ mark estimated boundaries.',
  )
  const axis = <TimeScale duration={f.duration} />
  const peek = (s: Span) =>
    (auraOrigin(s, language()) || name(s.begin.src)) +
    ' → ' +
    name(s.begin.dst) +
    ' · ' +
    limits(s) +
    ' · ' +
    time(s.last - s.first) +
    (s.stacks > 1 ? ' · ×' + s.stacks : '')
  function bar(s: Span, i: number) {
    const pos = (100 * s.first) / dur
    return (
      <button
        key={i}
        className={'fl-band' + (s.missingStart || s.missingEnd ? ' estimated' : '')}
        style={{ left: Math.min(pos, 99.7) + '%', width: (100 * (s.last - s.first)) / dur + '%' }}
        title={peek(s)}
        aria-label={peek(s)}
        onClick={() => locate(s)}
      />
    )
  }
  const mark = e.estimated ? '≈' : ''
  const camp = campingAura(e.id)
  const targetLabel = direct
    ? camp ? tr('光环覆盖', 'Aura uptime') : tr('覆盖率', 'Uptime')
    : tr('影响目标', 'Targets')
  const targetValue = direct
    ? mark + coverage(e.longest, f.duration)
    : e.targets.size + (scope === 'team' ? ' / ' + r.team.length : '')
  return (
    <article className="panel fl-effect-detail" data-kind={e.aura}>
      <div className="fl-effect-title">
        <button
          className="fl-mobile-back"
          onClick={exit}
          aria-label={tr('返回效果列表', 'Back to effects')}
        >
          <ArrowLeft />
        </button>
        <AbilityIcon id={e.id} name={e.name} kind={e.aura} size={39} />
        <div>
          <h2 title={keyName(e)}>{abilityName(e.name, e.id)}</h2>
          <small>
            {typeName(e.aura)}
            {e.id ? ' · #' + e.id : ''}
            {direct ? ' · ' + name(scope) : ''}
          </small>
        </div>
        {hasEvents ? (
          <button className="fl-link" onClick={findSpell}>
            {tr('查相关事件', 'Related events')}
            <ChevronRight />
          </button>
        ) : (
          <button className="fl-link" onClick={() => supplies(onlyTarget)}>
            {tr('查看消耗品', 'View supplies')}
            <ChevronRight />
          </button>
        )}
      </div>
      <div className="fl-metrics">
        {[
          [targetLabel, targetValue],
          [tr('来源', 'Sources'), e.sources.size || '—'],
          [tr('覆盖段数', 'Intervals'), e.periods.length],
          [tr('最高层数', 'Peak stacks'), e.stacks || '—'],
        ].map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {camp && (
        <p className="fl-camp-note">{tr(
          '这里只统计露营光环的持续时间。同类非露营增益存在时，露营加成暂时为零，直到该增益消失。',
          'This tracks aura uptime. Another source of the same buff suppresses the camping bonus until that buff ends.',
        )}</p>
      )}
      <div className="fl-lane-head">
        {direct ? (
          <b>{camp ? tr('光环记录', 'Aura history') : tr('生效记录', 'Effect history')}</b>
        ) : (
          <div className="fl-kind fl-switch" role="group">
            <button aria-pressed={!chronological} onClick={() => order(false)}>
              <UsersRound />
              {tr('按目标', 'By target')}
            </button>
            <button aria-pressed={chronological} onClick={() => order(true)}>
              <History />
              {tr('按时间', 'By time')}
            </button>
          </div>
        )}
        {!spans && scope === 'team' && (
          <label>
            <input type="checkbox" checked={include} onChange={(e) => expand(e.target.checked)} />
            {tr('显示未见记录的成员', 'Include members with no record')}
          </label>
        )}
        {spans && <small>{tr('点击记录回看站位', 'Click a row to replay')}</small>}
      </div>
      {spans ? (
        <div className="fl-period-wrap">
          <div className="fl-union">
            <div className="fl-band-box">{e.periods.map(bar)}</div>
            {axis}
          </div>
          <div className="fl-periods">
            {e.periods.slice(0, limit).map((s, i) => (
              <button className="fl-span" key={i} title={peek(s)} onClick={() => locate(s)}>
                <time>
                  {s.missingStart ? '≈' : ''}
                  {clock(s.first, true)}
                  <small>
                    {tr('至 ', 'to ')}
                    {s.missingEnd ? '≈' : ''}
                    {clock(s.last, true)}
                  </small>
                </time>
                <span>
                  <b style={memberStyle(r, s.begin.dst)}>{name(s.begin.dst)}</b>
                  <small>
                    {auraOrigin(s, language()) || tr('来源 ', 'From ') + name(s.begin.src)}
                  </small>
                </span>
                <span className="fl-stacks">
                  {s.stacks > 1 && <strong>×{s.stacks}</strong>}
                  {s.updates > 0 && (
                    <small>
                      {s.updates}
                      {tr(' 次更新', ' updates')}
                    </small>
                  )}
                </span>
                <strong>
                  {s.missingEnd || s.missingStart ? '≈' : ''}
                  {time(s.last - s.first)}
                </strong>
                <Play />
              </button>
            ))}
            {limit < e.periods.length && (
              <button className="fl-link" onClick={() => more(limit + 60)}>
                {tr('显示更多', 'Show more')}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="fl-lanes">
          <div className="fl-lane axis-head">
            <span>{tr('目标', 'Target')}</span>
            {axis}
            <span>{tr('覆盖率', 'Uptime')}</span>
            <span>{tr('时长', 'Time')}</span>
          </div>
          {members.slice(0, limit).map(({ id, periods, uptime, estimated }) => {
            const portrait = classIcon(r.actors.get(id)?.spec)
            const canSelect = ['boss', 'player'].includes(r.actors.get(id)?.kind || '')
            return (
              <div className="fl-lane" key={id}>
                <button
                  className="fl-lane-name"
                  disabled={!canSelect}
                  style={memberStyle(r, id)}
                  title={name(id)}
                  onClick={() => choose(id)}
                >
                  {portrait && <img src={portrait} alt="" />}
                  <b>{name(id)}</b>
                  <Recorder r={r} id={id} />
                </button>
                <div className="fl-band-box">
                  {periods.length ? periods.map(bar) : <small>{tr('未见记录', 'No record')}</small>}
                </div>
                <b>
                  {periods.length ? (estimated ? '≈' : '') + coverage(uptime, f.duration) : '—'}
                </b>
                <span>{periods.length ? time(uptime) : '—'}</span>
              </div>
            )
          })}
          {members.length > limit && (
            <button className="fl-link" onClick={() => more(limit + 60)}>
              {tr('显示更多', 'Show more')}
            </button>
          )}
        </div>
      )}
      <div className="fl-legend">
        <CircleHelp />
        {hint}
      </div>
    </article>
  )
}

export function ActiveEffects({
  f,
  r,
  id,
  t,
  seek,
}: {
  f: Fight
  r: Roster
  id: string
  t: number
  seek: (t: number) => void
}) {
  const spans = useMemo(() => spansFor(f).filter((s) => s.begin.dst === id), [f, id])
  const visible = activeAt(spans, t)
  return (
    <div className="fl-current">
      <b>
        <Sparkles />
        {tr('当前光环', 'Active effects')}
      </b>
      <div>
        {visible.map((s) => {
          const n = stackAt(s, t)
          const approximate = s.missingStart || s.missingEnd
          const text = [
            abilityName(s.begin.spell, s.begin.spellId) + (n > 1 ? ' ×' + n : ''),
            auraOrigin(s, language()) || r.name(s.begin.src),
            limits(s),
            tr('点击跳到起点', 'Jump to start'),
          ].join(' · ')
          return (
            <button
              key={JSON.stringify([s.first, s.begin.src, s.begin.spellId || s.begin.spell])}
              title={text}
              aria-label={text}
              onClick={() => seek(s.first)}
            >
              <AbilityIcon id={s.begin.spellId} name={s.begin.spell} kind={s.aura} size={25} />
              {n > 1 && <strong>{n}</strong>}
              {approximate && <small>≈</small>}
            </button>
          )
        })}
        {!visible.length && (
          <small>{tr('此时刻暂无可见光环', 'No recorded auras at this moment')}</small>
        )}
      </div>
    </div>
  )
}
