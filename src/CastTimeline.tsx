import { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Download,
  HeartPulse,
  Play,
  RotateCcw,
  Skull,
  ZoomIn,
} from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { barColor, classes, clock, fmt, nameColor, type Roster } from './analysis.ts'
import { classIcon } from './art.ts'
import {
  buildCastTimeline,
  buildHealingGaps,
  defaultHealingTarget,
  type CastSpan,
  type CastStatus,
  type HealingGap,
} from './castTimeline.ts'
import { downloadCsv } from './csv.ts'
import { language } from './locale.ts'
import type { Fight } from './model.ts'
import type { Seek } from './watch.ts'

type Mode = 'actor' | 'gaps'
const statusLabels: Record<CastStatus, [string, string]> = {
  cast: ['读条完成', 'Cast'],
  instant: ['瞬发', 'Instant'],
  failed: ['取消/中断', 'Cancelled'],
  interrupted: ['被打断', 'Interrupted'],
  summon: ['召唤', 'Summon'],
  mana: ['回蓝', 'Mana'],
}

function spanTitle(s: CastSpan, r: Roster, en: boolean) {
  const name = abilityName(s.spell, s.spellId)
  const target = s.dst ? ' → ' + r.name(s.dst) : ''
  const dur = s.castTime > 0 ? ` (${s.castTime.toFixed(2)}s)` : ''
  const stat = statusLabels[s.status][+en]
  const amt =
    s.amount != null
      ? (en ? ' · Effective ' : ' · 有效 ') +
        fmt(s.amount) +
        (s.excess ? (en ? ' / Over ' : ' / 过量 ') + fmt(s.excess) : '')
      : ''
  const reason = s.reason ? ' · ' + abilityName(s.reason) : ''
  return `${clock(s.start, true)}${s.end > s.start ? '–' + clock(s.end, true) : ''} · ${name}${target}${dur} · ${stat}${amt}${reason}`
}

function niceTicks(from: number, to: number) {
  const span = Math.max(0.1, to - from)
  const step =
    [1, 2, 5, 10, 15, 20, 30, 60, 120, 300].find((s) => span / s <= 8) ?? Math.ceil(span / 6)
  const first = Math.ceil(from / step) * step
  const ticks: number[] = []
  for (let t = first; t <= to + 0.001; t += step) ticks.push(+t.toFixed(3))
  return ticks
}

export function CastTimelinePanel({
  f,
  r,
  seek,
  initial,
  back,
}: {
  f: Fight
  r: Roster
  seek: Seek
  initial?: string
  back?: () => void
}) {
  const en = language()
  const bosses = useMemo(() => f.actors.filter((a) => a.kind === 'boss'), [f])
  const players = r.team
  const [mode, setMode] = useState<Mode>('actor')
  const [actorId, setActorId] = useState(
    () => initial || f.recorder || players[0]?.id || bosses[0]?.id || '',
  )
  const [targetId, setTargetId] = useState(() => initial || defaultHealingTarget(f))
  const [gapSeconds, setGapSeconds] = useState(3)
  const [showOtherTargets, setShowOtherTargets] = useState(true)
  const [statusFilter, setStatusFilter] = useState<CastStatus | 'all'>('all')
  const [spellFilter, setSpellFilter] = useState('')
  const [dstFilter, setDstFilter] = useState('')
  const [includeMana, setIncludeMana] = useState(true)
  const [windowRange, setWindowRange] = useState<[number, number]>([0, f.duration])
  const [selectedSpan, setSelectedSpan] = useState<number>()
  const chooseActor = (id: string) => {
    setActorId(id)
    setSpellFilter('')
    setDstFilter('')
    setStatusFilter('all')
    setSelectedSpan(undefined)
  }

  const from = Math.max(0, Math.min(windowRange[0], f.duration))
  const to = Math.max(from + 0.1, Math.min(windowRange[1], Math.max(0.1, f.duration)))
  const zoomed = from > 0.05 || to < f.duration - 0.05
  const pctX = (t: number) => Math.max(0, Math.min(100, ((t - from) / (to - from)) * 100))

  const timeline = useMemo(
    () => (mode === 'actor' && actorId ? buildCastTimeline(f, actorId, { includeMana }) : undefined),
    [f, actorId, mode, includeMana],
  )
  const healing = useMemo(
    () => (mode === 'gaps' && targetId ? buildHealingGaps(f, targetId, gapSeconds) : undefined),
    [f, targetId, mode, gapSeconds],
  )

  const filteredSpans = useMemo(() => {
    if (!timeline) return []
    return timeline.spans.filter((s) => {
      if (s.end < from || s.start > to) return false
      if (statusFilter !== 'all' && s.status !== statusFilter) return false
      if (spellFilter && (s.spellId ? '#' + s.spellId : s.spell) !== spellFilter) return false
      if (dstFilter && s.dst !== dstFilter && !s.targets?.includes(dstFilter)) return false
      return true
    })
  }, [timeline, from, to, statusFilter, spellFilter, dstFilter])

  const distinctTargets = useMemo(() => {
    if (!timeline) return []
    const ids = new Set<string>()
    for (const s of timeline.spans) {
      if (s.dst) ids.add(s.dst)
      for (const id of s.targets ?? []) ids.add(id)
    }
    return [...ids]
  }, [timeline])

  const ticks = useMemo(() => niceTicks(from, to), [from, to])
  const zoomTo = (a: number, b: number) => {
    const lo = Math.max(0, a)
    const hi = Math.min(f.duration, Math.max(lo + 4, b))
    setWindowRange([lo, hi])
  }
  const zoomGap = (g: HealingGap) => zoomTo(g.from - 4, g.to + 2.5)
  const resetZoom = () => setWindowRange([0, f.duration])

  const exportCsv = () => {
    if (!timeline) return
    const actorName = r.name(actorId)
    const header = en
      ? ['Start (s)', 'End (s)', 'Cast (s)', 'Actor', 'Spell', 'Spell ID', 'Target', 'Status', 'Effective', 'Overheal/Waste', 'Note']
      : ['开始秒', '结束秒', '读条时长', '施法者', '技能', '技能 ID', '目标', '状态', '有效值', '过量/溢出', '备注']
    downloadCsv(
      `ForeverLens-Casts-${f.started.replace(/[^0-9]/g, '')}.csv`,
      [
        header,
        ...filteredSpans.map((s) => [
          s.start,
          s.end,
          s.castTime,
          s.status === 'mana' ? r.name(s.src) : actorName,
          abilityName(s.spell, s.spellId),
          s.spellId ?? '',
          s.dst ? r.name(s.dst) : '',
          statusLabels[s.status][+en],
          s.amount ?? '',
          s.excess ?? '',
          s.reason ? abilityName(s.reason) : '',
        ]),
      ],
    )
  }

  const currentActor = r.actors.get(mode === 'actor' ? actorId : targetId)

  return (
    <section className="ct" aria-label={en ? 'Cast timeline' : '施法时间线与断疗排查'}>
      <div className="ct-head">
        {back && (
          <button type="button" className="ct-btn" onClick={back}>
            <ArrowLeft size={15} />
            {en ? 'Back to player' : '返回成员'}
          </button>
        )}
        <h2>
          <Activity size={18} />
          {en ? 'Cast timeline' : '施法时间线'}
        </h2>
        <div className="ct-mode" role="group" aria-label={en ? 'Timeline view' : '分析模式'}>
          <button type="button" aria-pressed={mode === 'actor'} onClick={() => setMode('actor')}>
            {en ? 'Player / Boss casts' : '个人 / 首领施法'}
          </button>
          <button type="button" aria-pressed={mode === 'gaps'} onClick={() => setMode('gaps')}>
            <HeartPulse size={14} />
            {en ? 'Healing gaps' : '断疗排查（按目标）'}
          </button>
        </div>
        <div className="ct-spacer" />
        {zoomed && (
          <button type="button" className="ct-btn" onClick={resetZoom}>
            <RotateCcw size={14} />
            {en ? 'Full fight' : '显示全场'} ({clock(from)}–{clock(to)})
          </button>
        )}
        {mode === 'actor' && (
          <button type="button" className="ct-btn" disabled={!filteredSpans.length} onClick={exportCsv}>
            <Download size={14} />
            CSV
          </button>
        )}
      </div>

      <div className="ct-toolbar">
        {mode === 'actor' ? (
          <>
            <label className="ct-field">
              <span>{en ? 'Actor' : '查看对象'}</span>
              <select
                value={actorId}
                onChange={(e) => chooseActor(e.target.value)}
              >
                {!!bosses.length && (
                  <optgroup label={en ? 'Bosses' : '首领'}>
                    {bosses.map((b) => (
                      <option key={b.id} value={b.id}>
                        {r.name(b.id)}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label={en ? 'Raid members' : '团队成员'}>
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {r.name(p.id)}
                      {classes[p.spec || 0]?.[0] ? ' · ' + classes[p.spec || 0][0] : ''}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label className="ct-field">
              <span>{en ? 'Spell' : '技能'}</span>
              <select value={spellFilter} onChange={(e) => setSpellFilter(e.target.value)}>
                <option value="">{en ? 'All spells' : '全部技能'}</option>
                {(timeline?.spells ?? []).map((s) => (
                  <option key={s.key} value={s.key}>
                    {abilityName(s.spell, s.spellId)} ({s.count})
                  </option>
                ))}
              </select>
            </label>
            <label className="ct-field">
              <span>{en ? 'Target' : '目标'}</span>
              <select value={dstFilter} onChange={(e) => setDstFilter(e.target.value)}>
                <option value="">{en ? 'All targets' : '全部目标'}</option>
                {distinctTargets.map((id) => (
                  <option key={id} value={id}>
                    {r.name(id)}
                  </option>
                ))}
              </select>
            </label>
            <label className="ct-check">
              <input
                type="checkbox"
                checked={includeMana}
                onChange={(e) => {
                  setIncludeMana(e.currentTarget.checked)
                  if (!e.currentTarget.checked) chooseActor(actorId)
                }}
              />
              {en ? 'Show mana gains' : '标注回蓝/吃药'}
            </label>
          </>
        ) : (
          <>
            <label className="ct-field">
              <span>{en ? 'Target (Tank / Victim)' : '排查目标（坦克 / 阵亡者）'}</span>
              <select
                value={targetId}
                onChange={(e) => {
                  setTargetId(e.target.value)
                  resetZoom()
                }}
              >
                {players.map((p) => {
                  const died = r.deaths.some((d) => d.dst === p.id)
                  return (
                    <option key={p.id} value={p.id}>
                      {r.name(p.id)}
                      {died ? (en ? ' · Died' : ' · 曾阵亡') : ''}
                    </option>
                  )
                })}
              </select>
            </label>
            <label className="ct-field">
              <span>{en ? 'Gap threshold' : '断疗阈值'}</span>
              <select value={gapSeconds} onChange={(e) => setGapSeconds(+e.target.value)}>
                {[2, 3, 4, 5].map((s) => (
                  <option key={s} value={s}>
                    ≥ {s} {en ? 's' : '秒'}
                  </option>
                ))}
              </select>
            </label>
            <label className="ct-check">
              <input
                type="checkbox"
                checked={showOtherTargets}
                onChange={(e) => setShowOtherTargets(e.currentTarget.checked)}
              />
              {en ? 'Show casts on other players' : '显示治疗对其他队友的施法'}
            </label>
          </>
        )}
      </div>

      {mode === 'actor' && timeline && (
        <>
          <div className="ct-kpis">
            <div>
              <small>{en ? 'Actor' : '当前对象'}</small>
              <strong style={{ color: currentActor ? nameColor(currentActor) : undefined }}>
                {currentActor?.kind === 'player' && classIcon(currentActor.spec) && (
                  <img className="ct-class" src={classIcon(currentActor.spec)} alt="" />
                )}
                <span data-raw="name">{r.name(actorId)}</span>
              </strong>
            </div>
            <div>
              <small>{en ? 'Completed casts' : '完成施法'}</small>
              <strong>{fmt(timeline.counts.cast + timeline.counts.instant)}</strong>
            </div>
            <div>
              <small>{en ? 'Cancelled / Interrupted' : '取消 / 被打断'}</small>
              <strong>{fmt(timeline.counts.failed + timeline.counts.interrupted)}</strong>
            </div>
            <div>
              <small title={en ? 'Completed casts occupy at least 1.5 seconds. Deaths are excluded.' : '完成施法按至少 1.5 秒估算，扣除阵亡时间。'}>
                {en ? 'Est. casting activity' : '施法活跃率估算'}
              </small>
              <strong>{timeline.activePercent.toFixed(1)}%</strong>
            </div>
            <div>
              <small>{en ? 'Longest idle' : '最长停手'}</small>
              <strong>{timeline.longestIdle ? timeline.longestIdle.toFixed(1) + ' s' : '—'}</strong>
            </div>
          </div>

          <div className="ct-chips" role="group" aria-label={en ? 'Filter by status' : '按状态筛选'}>
            {(['all', 'cast', 'instant', 'failed', 'interrupted', 'summon', 'mana'] as const).map(
              (k) => {
                const count = k === 'all' ? timeline.spans.length : timeline.counts[k]
                if (k !== 'all' && !count) return null
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={statusFilter === k}
                    onClick={() => setStatusFilter(k)}
                  >
                    {k === 'all' ? (en ? 'All' : '全部') : statusLabels[k][+en]}
                    <b>{count}</b>
                  </button>
                )
              },
            )}
            {timeline.deaths.map((dt, i) => (
              <button
                key={'d' + i}
                type="button"
                className="ct-jump-death"
                onClick={() => zoomTo(dt - 12, dt + 3)}
              >
                <Skull size={13} />
                {en ? 'Death' : '阵亡'} {clock(dt)}
              </button>
            ))}
          </div>

          <div className="ct-card">
            <div className="ct-axis">
              {ticks.map((tk) => (
                <span key={tk} style={{ left: pctX(tk) + '%' }}>
                  {clock(tk)}
                </span>
              ))}
            </div>
            <div className="ct-lane ct-lane-single">
              {timeline.deadSpans.map(([a, b], i) => {
                if (b < from || a > to) return null
                const l = pctX(a),
                  w = Math.max(0.4, pctX(b) - l)
                return (
                  <div
                    key={'dead' + i}
                    className="ct-dead"
                    style={{ left: l + '%', width: w + '%' }}
                    title={en ? 'Dead' : '阵亡期间'}
                  />
                )
              })}
              {timeline.idleGaps.map((g, i) => {
                if (g.to < from || g.from > to) return null
                const l = pctX(g.from),
                  w = Math.max(0.4, pctX(g.to) - l)
                return (
                  <button
                    key={'gap' + i}
                    type="button"
                    className="ct-idle"
                    style={{ left: l + '%', width: w + '%' }}
                    title={
                      (en ? 'Idle gap ' : '停手间隔 ') +
                      `${clock(g.from)}–${clock(g.to)} (${g.duration.toFixed(1)}s)`
                    }
                    onClick={() => zoomTo(g.from - 3, g.to + 3)}
                  />
                )
              })}
              {filteredSpans.map((s) => {
                const l = pctX(s.start)
                const endPct = pctX(Math.max(s.end, s.start))
                const isBar = s.castTime > 0.08
                const w = isBar ? Math.max(0.6, endPct - l) : 0.7
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={
                      'ct-bar ct-' +
                      s.status +
                      (selectedSpan === s.id ? ' ct-selected' : '')
                    }
                    style={{ left: l + '%', width: w + '%' }}
                    title={spanTitle(s, r, en)}
                    onClick={() => setSelectedSpan(s.id)}
                    onDoubleClick={() => seek(Math.max(0, s.start - 2), actorId, true)}
                  />
                )
              })}
            </div>
            <p className="ct-hint">
              {en
                ? 'Click an idle gap to zoom in. Double-click any cast bar to jump into replay (−2s). Targets on cast-bar spells are backfilled from the landed heal or hit.'
                : '点击琥珀色停手区可放大时段，双击任意施法条提前 2 秒进入回放。读条法术目标已根据结算事件自动回填。'}
            </p>
          </div>

          <div className="ct-table-wrap">
            <table className="ct-table">
              <thead>
                <tr>
                  <th>{en ? 'Time' : '时间'}</th>
                  <th>{en ? 'Spell' : '技能'}</th>
                  <th>{en ? 'Cast' : '读条'}</th>
                  <th>{en ? 'Target' : '目标'}</th>
                  <th>{en ? 'Status' : '状态'}</th>
                  <th>{en ? 'Amount' : '有效值'}</th>
                  <th aria-label={en ? 'Replay' : '回放'} />
                </tr>
              </thead>
              <tbody>
                {filteredSpans.slice(0, 400).map((s) => {
                  const dstActor = s.dst ? r.actors.get(s.dst) : undefined
                  return (
                    <tr
                      key={s.id}
                      className={selectedSpan === s.id ? 'ct-row-selected' : undefined}
                      onClick={() => setSelectedSpan(s.id)}
                    >
                      <td className="ct-mono">
                        {clock(s.start, true)}
                        {s.castTime > 0 && <small> → {clock(s.end, true)}</small>}
                      </td>
                      <td>
                        <span className="ct-spell">
                          <AbilityIcon id={s.spellId} name={s.spell} size={18} />
                          <span>{abilityName(s.spell, s.spellId)}</span>
                        </span>
                      </td>
                      <td className="ct-mono">
                        {s.castTime > 0 ? s.castTime.toFixed(2) + 's' : en ? 'Instant' : '瞬发'}
                      </td>
                      <td>
                        {s.dst ? (
                          <span
                            data-raw="name"
                            style={{ color: dstActor ? nameColor(dstActor) : undefined }}
                          >
                            {r.name(s.dst)}
                            {(s.targets?.length ?? 0) > 1 && (
                              <small> +{s.targets!.length - 1}</small>
                            )}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <span className={'ct-badge ct-b-' + s.status}>
                          {statusLabels[s.status][+en]}
                        </span>
                        {s.reason && <small className="ct-reason"> · {abilityName(s.reason)}</small>}
                      </td>
                      <td className="ct-mono">
                        {s.amount != null ? (
                          <>
                            {s.crit ? '✦ ' : ''}
                            <b>{fmt(s.amount)}</b>
                            {!!s.excess && (
                              <small className="ct-excess">
                                {' '}
                                ({en ? 'over ' : '过量 '}
                                {fmt(s.excess)})
                              </small>
                            )}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="ct-play"
                          title={en ? 'Replay from −2s' : '提前 2 秒回放'}
                          onClick={(e) => {
                            e.stopPropagation()
                            seek(Math.max(0, s.start - 2), actorId, true)
                          }}
                        >
                          <Play size={13} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
                {!filteredSpans.length && (
                  <tr>
                    <td colSpan={7} className="ct-empty">
                      {en ? 'No matching casts in this time range.' : '当前筛选条件下没有施法记录。'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {filteredSpans.length > 400 && (
              <p className="ct-hint">
                {en
                  ? `Showing first 400 of ${filteredSpans.length} casts. Zoom in or filter by spell to narrow down.`
                  : `仅显示前 400 条（共 ${filteredSpans.length} 条），可缩小时间段或按技能筛选。`}
              </p>
            )}
          </div>
        </>
      )}

      {mode === 'gaps' && healing && (
        <>
          <div className="ct-gap-cards">
            {healing.gaps.length ? (
              healing.gaps.slice(0, 8).map((g, i) => (
                <div key={i} className={'ct-gap-card' + (g.endedInDeath ? ' ct-fatal' : '')}>
                  <div className="ct-gap-top">
                    <AlertTriangle size={15} />
                    <b>
                      {clock(g.from)} – {clock(g.to)} · {g.duration.toFixed(1)}s{' '}
                      {en ? 'gap' : '无直接治疗'}
                    </b>
                    {g.endedInDeath && (
                      <span className="ct-fatal-tag">
                        <Skull size={12} />
                        {en ? 'Died' : '随后阵亡'}
                      </span>
                    )}
                  </div>
                  <div className="ct-gap-meta">
                    <span>
                      {en ? 'Damage taken ' : '期间承伤 '}
                      <b>{fmt(g.damageTaken)}</b>
                    </span>
                    {g.lowestPct != null && (
                      <span>
                        {en ? 'Lowest HP ' : '最低血量 '}
                        <b>{g.lowestPct.toFixed(0)}%</b>
                      </span>
                    )}
                    {g.hotsCount > 0 && (
                      <span>
                        {en ? `${g.hotsCount} HoT ticks` : `期间持续治疗 ${g.hotsCount} 跳`}
                      </span>
                    )}
                  </div>
                  <div className="ct-gap-actions">
                    <button type="button" className="ct-btn" onClick={() => zoomGap(g)}>
                      <ZoomIn size={13} />
                      {en ? 'Zoom in' : '放大排查'}
                    </button>
                    <button
                      type="button"
                      className="ct-btn"
                      onClick={() => seek(Math.max(0, g.from - 2), targetId, true)}
                    >
                      <Play size={13} />
                      {en ? 'Replay' : '回放'}
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="ct-ok">
                {en
                  ? `No healing gap ≥ ${gapSeconds}s detected while ${r.name(targetId)} was in danger.`
                  : `${r.name(targetId)} 在本场未检测到 ≥ ${gapSeconds} 秒的危险断疗窗口。`}
              </p>
            )}
          </div>

          <div className="ct-card ct-swim">
            <div className="ct-swim-row ct-swim-axis">
              <div className="ct-swim-label">{en ? 'Track' : '泳道'}</div>
              <div className="ct-axis">
                {ticks.map((tk) => (
                  <span key={tk} style={{ left: pctX(tk) + '%' }}>
                    {clock(tk)}
                  </span>
                ))}
              </div>
            </div>

            <div className="ct-swim-row">
              <div className="ct-swim-label">
                <strong style={{ color: currentActor ? nameColor(currentActor) : undefined }} data-raw="name">
                  {r.name(targetId)}
                </strong>
                <small>{en ? 'HP% & hits' : '血线与承伤'}</small>
              </div>
              <div className="ct-lane ct-lane-hp">
                {healing.gaps.map((g, i) => {
                  if (g.to < from || g.from > to) return null
                  const l = pctX(g.from),
                    w = Math.max(0.5, pctX(g.to) - l)
                  return (
                    <button
                      key={i}
                      type="button"
                      className={'ct-gap-band' + (g.endedInDeath ? ' ct-fatal' : '')}
                      style={{ left: l + '%', width: w + '%' }}
                      title={`${clock(g.from)}–${clock(g.to)} (${g.duration}s)`}
                      onClick={() => zoomGap(g)}
                    />
                  )
                })}
                {healing.hpTrace.length > 1 && (
                  <svg className="ct-hp-svg" viewBox="0 0 1000 44" preserveAspectRatio="none">
                    <path
                      d={healing.hpTrace
                        .filter((p) => p.t >= from && p.t <= to)
                        .map(
                          (p, i) =>
                            (i === 0 ? 'M' : 'L') +
                            (((p.t - from) / (to - from)) * 1000).toFixed(1) +
                            ',' +
                            (42 - (p.pct / 100) * 38).toFixed(1),
                        )
                        .join('')}
                    />
                  </svg>
                )}
                {healing.deaths.map((dt, i) => {
                  if (dt < from || dt > to) return null
                  return (
                    <span
                      key={i}
                      className="ct-death-mark"
                      style={{ left: pctX(dt) + '%' }}
                      title={(en ? 'Death ' : '阵亡 ') + clock(dt, true)}
                    >
                      <Skull size={13} />
                    </span>
                  )
                })}
              </div>
            </div>

            {healing.lanes.map((lane) => {
              const icon = classIcon(lane.actor.spec)
              const spans = lane.spans.filter(
                (s) =>
                  s.end >= from &&
                  s.start <= to &&
                  (showOtherTargets || s.onTarget || s.status === 'failed' || s.status === 'interrupted'),
              )
              return (
                <div key={lane.actor.id} className="ct-swim-row">
                  <div className="ct-swim-label">
                    <button
                      type="button"
                      className="ct-healer-link"
                      style={{ color: nameColor(lane.actor) }}
                      title={en ? 'Inspect this healer timeline' : '切换查看该治疗完整施法时间线'}
                      onClick={() => {
                        chooseActor(lane.actor.id)
                        setMode('actor')
                      }}
                    >
                      {icon && <img className="ct-class" src={icon} alt="" />}
                      <span data-raw="name">{r.name(lane.actor.id)}</span>
                    </button>
                    <small>
                      {lane.totalOnTarget > 0
                        ? (en ? 'To target ' : '对目标 ') + fmt(lane.totalOnTarget)
                        : lane.overhealOnTarget > 0
                          ? (en ? 'Overheal ' : '过量治疗 ') + fmt(lane.overhealOnTarget)
                          : en ? '0 on target' : '未治疗目标'}
                    </small>
                  </div>
                  <div className="ct-lane">
                    {healing.gaps.map((g, i) => {
                      if (g.to < from || g.from > to) return null
                      const l = pctX(g.from),
                        w = Math.max(0.5, pctX(g.to) - l)
                      return (
                        <div
                          key={'bg' + i}
                          className={'ct-gap-band' + (g.endedInDeath ? ' ct-fatal' : '')}
                          style={{ left: l + '%', width: w + '%' }}
                        />
                      )
                    })}
                    {lane.deadSpans.map(([a, b], i) => {
                      if (b < from || a > to) return null
                      const l = pctX(a),
                        w = Math.max(0.4, pctX(b) - l)
                      return (
                        <div
                          key={'d' + i}
                          className="ct-dead"
                          style={{ left: l + '%', width: w + '%' }}
                          title={en ? 'Healer dead' : '该治疗阵亡'}
                        />
                      )
                    })}
                    {spans.map((s) => {
                      const l = pctX(s.start)
                      const endPct = pctX(Math.max(s.end, s.start))
                      const w = s.castTime > 0.08 ? Math.max(0.7, endPct - l) : 0.7
                      const cls =
                        s.status === 'failed' || s.status === 'interrupted'
                          ? 'ct-bar ct-' + s.status
                          : s.onTarget
                            ? 'ct-bar ct-on-target'
                            : 'ct-bar ct-other-target'
                      return (
                        <button
                          key={s.id}
                          type="button"
                          className={cls}
                          style={{
                            left: l + '%',
                            width: w + '%',
                            borderColor: s.onTarget ? undefined : barColor(lane.actor),
                          }}
                          title={spanTitle(s, r, en)}
                          onClick={() => seek(Math.max(0, s.start - 2), lane.actor.id, true)}
                        />
                      )
                    })}
                  </div>
                </div>
              )
            })}
            <p className="ct-hint">
              {en
                ? 'Green bars = heals targeting this player; muted bars = casts on other players; red dashed = cancelled/interrupted. Click any healer name to inspect their full cast log, or click any bar to replay.'
                : '绿色条＝对该目标施法；淡灰条＝对其他队友施法；红色虚线＝读条取消/打断。点治疗名字可看其完整施法明细，点任意施法条提前 2 秒回放。'}
            </p>
          </div>
        </>
      )}
    </section>
  )
}
