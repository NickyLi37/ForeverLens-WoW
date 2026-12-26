import { useNavStrip } from './NavStrip.tsx'
import { traditional } from './traditional.ts'
import { memberMatches } from './playerNames.ts'
import type { Locale } from './locale.ts'
import { chord } from './platform.ts'
import { actorInk } from './palette.ts'
import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  Pin,
  PinOff,
  Play,
  Settings2,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  FlaskConical,
  Skull,
  Lightbulb,
  ShieldAlert,
  ChartNoAxesColumn,
  Clock3,
  Radio,
  Droplets,
  Gem,
  Sword,
} from 'lucide-react'
import type { QuickData } from './brief.ts'
import type { ViewTarget, RaidSection } from './feed.ts'
import type { Metric } from './model.ts'
import { runUp } from './watch.ts'

type Pocket = {
  brief: QuickData | null
  pinned: boolean
  manaPop: boolean
  autoPop?: boolean
  popSeq?: number
  watch: string
  en: boolean
  locale?: Locale
}
declare const BRAND_URL: string
declare const BRIEF_SCENES: Record<string, { src: string; focus: number }>
const scenes = BRIEF_SCENES
declare global {
  interface Window {
    pocket: {
      listen: (cb: (d: Pocket) => void) => () => void
      command: (x: unknown) => Promise<Pocket>
    }
  }
}
const api = window.pocket
const clock = (time: number) =>
  String(Math.floor(time / 60)).padStart(2, '0') +
  ':' +
  String(Math.floor(time % 60)).padStart(2, '0')
const amount = (n: number, metric: Metric) =>
  n.toLocaleString('en-US', { maximumFractionDigits: metric === 'taken' ? 0 : 1 })
const manaValue = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 })
function ManaReview({ b, t, details, replay }: {
  b: QuickData
  t: (cn: string, us: string) => string
  details: (member?: number) => void
  replay: (member: number, at: number) => void
}) {
  const { mana, team } = b
  const [selected, select] = useState(mana.recorder)
  const row = mana.rows.find((x) => x.member === selected)
  const all = selected < 0
  const gains = all ? mana : row
  const recorded = all ? mana.rows.some((x) => x.sources.length) : !!row?.sources.length
  const who = (i: number) => (i === mana.recorder ? t('记录者 · ', 'Recorder · ') : '') + team[i].name
  const options = new Set([mana.recorder, ...mana.rows.map((x) => x.member)])
  const icon = (id: number, slot?: number) => mana.icons[id]
    ? <img src={mana.icons[id]} alt="" />
    : slot == null ? <Droplets /> : slot >= 15 ? <Sword /> : <Gem />
  useEffect(() => { document.querySelector('main')?.scrollTo(0, 0) }, [selected])
  return (
    <main className="quick-mana">
      <div className="mana-picker">
        <select aria-label={t('查看回蓝成员', 'Mana recipient')} value={selected} onChange={(e) => select(+e.target.value)}>
          <option value={-1}>{t('团队排行', 'Team ranking')}</option>
          {[...options].filter((i) => i >= 0).map((i) => <option key={i} value={i}>{who(i)}</option>)}
        </select>
        {(!all || mana.recorder >= 0) && <button onClick={() => select(all ? mana.recorder : -1)}>
          {all ? t('看记录者', 'Recorder') : t('团队排行', 'Team ranking')}
        </button>}
        <button data-section="mana" onClick={() => details(all ? mana.rows[0]?.member : selected)}>
          {t('明细', 'Details')}<ArrowUpRight />
        </button>
      </div>
      {all && mana.recorder < 0 && mana.rows.length > 0 &&
        <p>{t('未识别记录者，点选成员查看来源。', 'Recorder unknown. Choose a member to see sources.')}</p>}
      <div className="mana-amounts">
        <div>{t('有效回蓝', 'Mana gained')} <strong>{recorded && gains ? manaValue(gains.amount) : '—'}</strong></div>
        <div>{t('溢出', 'Overflow')} <b>{recorded && gains ? manaValue(gains.waste) : '—'}</b></div>
      </div>
      {row?.observed && <div className="mana-observed"
        title={t('可比较的采样覆盖 ', 'Time covered by mana samples ') + row.observed.seconds.toFixed(1) + 's'}>
        <span>{t('法力回升总计 ', 'Total rises ')}<b>{manaValue(row.observed.rise)}</b></span>
        <span>{t('自然回蓝及其他 ', 'Passive & other ')}<b>{manaValue(row.observed.unattributed)}</b></span>
      </div>}
      {!mana.tracked ? <p>{t('旧战报没有回蓝明细，请重新载入原始日志。', 'Reload the original log for mana details.')}</p>
        : !recorded && <p>{t('未记录到直接回蓝事件。', 'No explicit mana gains were logged.')}</p>}
      {(all ? mana.rows.length > 0 : recorded) && <div className="mana-table">
        <div>
          <span>{all ? t('成员', 'Player') : t('回蓝来源', 'Source')}</span>
          <span>{all ? t('来源数', 'Sources') : t('次数', 'Gains')}</span>
          <span>{t('有效回蓝', 'Gained')}</span><span>{t('溢出', 'Overflow')}</span>
        </div>
        {all ? mana.rows.map((x) => (
          <button key={x.member} onClick={() => select(x.member)}>
            <span title={who(x.member)}>{who(x.member)}</span>
            <span>{x.sources.length || '—'}</span>
            <b>{x.sources.length ? manaValue(x.amount) : '—'}</b>
            <span>{x.sources.length ? manaValue(x.waste) : '—'}</span>
          </button>
        )) : row?.sources.map((s) => (
          <button key={s.id} title={t(s.name, s.name) + ' · ' + t('提前 2 秒回放首次回蓝 ', 'Replay first gain (−2s) ') + clock(s.at)}
            onClick={() => replay(selected, Math.max(0, s.at - 2))}>
            <span className="mana-source">{icon(s.id)}<span>{t(s.name, s.name)}</span><Play className="mana-play" /></span>
            <span>{s.count}</span><b>{manaValue(s.amount)}</b><span>{manaValue(s.waste)}</span>
          </button>
        ))}
      </div>}
      {!!row?.buffs.length && <div className="mana-buffs">
        <h3>{t('增益覆盖', 'Buff uptime')}</h3>
        {row.buffs.map((s) => <div key={s.id}>
          <span className="mana-source">{icon(s.id)}{t(s.name, s.name)}</span>
          <small title={s.observed && t('蓝量快照覆盖 ', 'Time covered by mana samples ') + s.observed.seconds.toFixed(1) + 's'}>
            {s.incomplete && t('记录不全 · ', 'Partial · ')}{s.seconds.toFixed(1)}s
            {s.observed && ' · ' + t('期间回升 ', 'Rises ') + manaValue(s.observed.rise)
              + ' · ' + t('自然及其他 ', 'Passive/other ') + manaValue(s.observed.unattributed)}</small>
        </div>)}
      </div>}
      {!!row?.gear.length && <div className="mana-buffs">
        <h3>
          {t(
            `开战装备 · 共 +${row.gear.reduce((n, g) => n + g.mp5, 0)} 每 5 秒回蓝（不计入有效回蓝）`,
            `Starting gear · +${row.gear.reduce((n, g) => n + g.mp5, 0)} MP5 (excluded from gains)`,
          )}
        </h3>
        {row.gear.map((g) => <div key={g.slot}>
          <span className="mana-source">{icon(-g.id, g.slot)}{t(g.name, g.name)}</span><b>+{g.mp5}</b>
        </div>)}
      </div>}
      {mana.tracked && <p className="mana-note">{row?.observed ? t(
        '「自然回蓝及其他」已扣除同期日志回蓝；法力回升总计单独展示，不混入有效回蓝。',
        'Passive & other excludes logged gains per interval. Total rises are shown separately from logged mana gains.',
      ) : t(
        '有效回蓝只统计日志明确记录的回蓝，不含溢出、自然回复与增益估算。',
        'Only logged mana gains count. Overflow, passive regen and buff estimates are excluded.',
      )}</p>}
    </main>
  )
}
function App() {
  const [host, update] = useState<Pocket>()
  const [tab, setTab] = useState<'cause' | 'team' | 'mana'>('cause')
  const [lastPop, setLastPop] = useState(0)
  const [metric, choose] = useState<Metric>('damage')
  const [error, fail] = useState(false)
  const [query, filter] = useState('')
  const b = host?.brief
  const nav = useNavStrip<HTMLElement>(tab + b?.id)
  const totals = useNavStrip<HTMLDivElement>(metric + tab + b?.id)
  const scene = b?.sceneKey && Object.hasOwn(scenes, b.sceneKey) ? scenes[b.sceneKey] : undefined
  const en = b?.en ?? host?.en
  const tw = !en && host?.locale === 'zh-TW'
  const label = (s: string) => tw ? traditional(s) : s
  const t = (cn: string, us: string) => (en ? us : label(cn))
  const name = ({ result, inferred }: Pick<QuickData, 'result' | 'inferred'>) =>
    result === 'kill'
      ? inferred
        ? t('击杀（推定）', 'Kill (inferred)')
        : t('击杀', 'Kill')
      : result === 'wipe'
        ? t('未击杀', 'Wipe')
        : result === 'pack'
          ? t('小怪', 'Trash')
          : t('片段', 'Partial')
  const send = (type: string, detail?: object) =>
    api.command({ type, ...detail }).catch(() => fail(true))
  const go = (page: ViewTarget, time?: number, section?: RaidSection, member?: number) =>
    send('open', { link: { id: b?.id, page, time, section, member } })
  useEffect(() => {
    const remove = api.listen(update)
    const esc = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setTab('team')
        requestAnimationFrame(() => {
          const search = document.querySelector<HTMLInputElement>('.quick-search')
          search?.focus()
          search?.select()
        })
      }
      if (e.key === 'Escape' && !e.defaultPrevented) send('hide')
    }
    window.addEventListener('keydown', esc)
    api
      .command({ type: 'ready' })
      .then(update)
      .catch(() => fail(true))
    return () => {
      remove()
      window.removeEventListener('keydown', esc)
    }
  }, [])
  useEffect(() => {
    if (!b) return
    const seq = host?.popSeq || 0
    const autoPopped = seq > lastPop
    if (autoPopped) setLastPop(seq)
    if (autoPopped) {
      const preferMana =
        host?.manaPop &&
        b.mana.tracked &&
        (b.result === 'kill' || (b.result === 'wipe' && !host.autoPop))
      setTab(preferMana ? 'mana' : b.result === 'wipe' ? 'cause' : 'team')
    } else if (tab !== 'mana') {
      setTab(b.result === 'wipe' ? 'cause' : 'team')
    }
    choose('damage')
    filter('')
    document.querySelector('main')?.scrollTo(0, 0)
  }, [b?.id, host?.popSeq])
  useEffect(() => {
    document.querySelector('main')?.scrollTo(0, 0)
  }, [metric, tab])
  useEffect(() => {
    document.documentElement.dataset.theme = b?.light ? 'light' : 'dark'
    document.documentElement.lang = en ? 'en' : tw ? 'zh-TW' : 'zh-CN'
    document.title = t('无限战纪 · 战后速览', 'ForeverLens · Quick review')
  }, [b?.light, en, tw])
  // The quick view receives damage taken as a total, not a per-second rate.
  const metricLabels = {
    damage: t('秒伤', 'DPS'),
    heal: t('含盾秒疗', 'HPS + shields'),
    taken: t('总承伤', 'Taken'),
  }
  const rows = b ? [...b.team].sort((a, b) => b.values[metric] - a.values[metric]) : []
  const max = rows[0]?.values[metric] || 1
  const visible = query.trim()
    ? rows.filter((x) => memberMatches(x.name, query))
    : rows
  const wipe = b?.result === 'wipe',
    spot = b?.spot
  return (
    <>
      <header>
        <img alt="" src={BRAND_URL} />
        <strong>{t('无限战纪', 'ForeverLens')}</strong>
        <small>{t('战后速览', 'Quick review')}</small>
        <span className="space" />
        <button
          title={host?.pinned ? t('取消置顶', 'Unpin') : t('窗口置顶', 'Pin on top')}
          aria-pressed={host?.pinned}
          onClick={() => send('pin')}
        >
          {host?.pinned ? <Pin /> : <PinOff />}
        </button>
        <button title={t('设置', 'Settings')} onClick={() => send('settings')}>
          <Settings2 />
        </button>
        <button title={t('隐藏 (Esc)', 'Hide (Esc)')} onClick={() => send('hide')}>
          <X />
        </button>
      </header>
      {error && <p role="alert">{t('请重新打开主窗口。', 'Reopen the main window.')}</p>}
      {!b ? (
        <div className="empty">
          <Radio />
          <h2>{t('等待战报', 'Waiting for a report')}</h2>
          <p>
            {t(
              '在主窗口选择一场战斗，或在设置中开启本机日志监控。',
              'Pick a fight in the main window or enable live log watching.',
            )}
          </p>
          <button onClick={() => send('main')}>
            {t('打开主窗口', 'Open main window')}
            <ArrowUpRight />
          </button>
        </div>
      ) : (
        <>
          <section
            className={'lead' + (scene ? ' has-art' : '')}
            style={
              scene
                ? {
                    backgroundImage: 'url("' + scene.src + '")',
                    backgroundPosition: 'center ' + scene.focus + '%',
                  }
                : undefined
            }
          >
            {b.portrait ? (
              <img alt="" src={b.portrait} />
            ) : (
              <div className="blank">
                <ShieldAlert />
              </div>
            )}
            <div className="quick-title">
              <div className="subline">
                {b.example && <b>{t('演示', 'Demo')}</b>}
                <span title={label(b.zone)}>{label(b.zone)}</span> <Clock3 />
                {b.duration > 0 && b.duration < 1 ? t('<1 秒', '<1 s') : clock(b.duration)}{' '}
                <i className={b.result}>{name(b)}</i>
                {b.reach && <b>{label(b.reach)}</b>}
              </div>
              <h1 title={label(b.name)}>{label(b.name)}</h1>
            </div>
            {b.pull.total > 1 && (
              <div className="quick-pull">
                <button
                  title={t('上一次尝试', 'Previous pull')}
                  disabled={!b.pull.prev}
                  onClick={() => send('select', { id: b.pull.prev })}
                >
                  <ChevronLeft />
                </button>
                <span title={t('当前尝试', 'Current pull')}>
                  {b.pull.at}/{b.pull.total}
                </span>
                <button
                  title={t('下一次尝试', 'Next pull')}
                  disabled={!b.pull.next}
                  onClick={() => send('select', { id: b.pull.next })}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
            <label className="select" title={t('切换战斗', 'Switch fight')}>
              <ChevronDown />
              <select
                aria-label={t('切换战斗', 'Switch fight')}
                value={b.id}
                onChange={(e) => send('select', { id: e.target.value })}
              >
                {b.fights.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.attempt}　{label(x.name)} · {name(x)}
                  </option>
                ))}
              </select>
            </label>
          </section>
          <nav {...nav} aria-label={t('战后速览', 'Quick review')}>
            <button aria-pressed={tab === 'cause'} onClick={() => setTab('cause')}>
              <ShieldAlert />
              {wipe ? t('团灭经过', 'Wipe summary') : t('机制回顾', 'Mechanics')}
            </button>
            <button aria-pressed={tab === 'team'} onClick={() => setTab('team')}>
              <ChartNoAxesColumn />
              {t('团队统计', 'Team stats')} <small>{b.team.length}</small>
            </button>
            <button aria-pressed={tab === 'mana'} data-tab="mana" onClick={() => setTab('mana')}>
              <Droplets />
              {t('回蓝', 'Mana')}
            </button>
          </nav>
          {tab === 'mana' ? (
            <ManaReview key={b.id} b={b} t={t}
              details={(member) => go('summary', undefined, 'mana', member)}
              replay={(member, at) => go('battle', at, 'mana', member)} />
          ) : tab === 'cause' ? (
            <main className="cause" key="cause">
              <div className="headline">
                <h2>{label(b.label)}</h2>
                {b.hint && <p>{label(b.hint)}</p>}
              </div>
              {spot && (
                <div className="focus">
                  <button
                    className="focus-card"
                    onClick={() =>
                      go(
                        'battle',
                        Math.max(0, spot.time - 4),
                        undefined,
                        spot.member >= 0 ? spot.member : undefined,
                      )
                    }
                  >
                    {spot.icon ? (
                      <img src={spot.icon} />
                    ) : (
                      <div className="blank">
                        <ShieldAlert />
                      </div>
                    )}
                    <span>
                      <strong>
                        {label(spot.spell)}
                        {spot.subject ? ' · ' + spot.subject : ''}
                      </strong>
                      <small>{label(spot.status)}</small>
                    </span>
                    <time>{clock(spot.time)}</time>
                    <Play />
                  </button>
                  {spot.advice && (
                    <div className="tip">
                      <Lightbulb />
                      <div>
                        <b>{t('如何提升', 'How to improve')}</b>
                        <p>{label(spot.advice)}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {!!b.deaths.length && (
                <section className="loss">
                  <h3>
                    <Skull />
                    {t('减员过程', 'Deaths')} · {b.deathCount}
                  </h3>
                  <div>
                    {b.deaths.map((d, i) => (
                      <button
                        key={i}
                        onClick={() =>
                          go(
                            'battle',
                            Math.max(0, d.at - runUp),
                            undefined,
                            d.member >= 0 ? d.member : undefined,
                          )
                        }
                      >
                        <time>{clock(d.at)}</time>
                        {b.classes[d.spec] && <img src={b.classes[d.spec]} alt="" />}
                        {d.name}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </main>
          ) : (
            <main className="team" key="team">
              <div
                {...totals}
                className="totals"
                role="group"
                aria-label={t('团队统计', 'Team stats')}
              >
                {(['damage', 'heal', 'taken'] as const).map((m) => (
                  <button key={m} aria-pressed={metric === m} onClick={() => choose(m)}>
                    <small>{metricLabels[m]}</small>
                    <strong>{amount(b.totals[m], m)}</strong>
                  </button>
                ))}
              </div>
              <div className="utilities">
                <button data-tab="mana" onClick={() => setTab('mana')}>
                  <Droplets />{t('回蓝', 'Mana')}
                </button>
                {(
                  [
                    ['interrupt', t('打断', 'Interrupts'), b.tools.interrupt],
                    ['dispel', t('驱散', 'Dispels'), b.tools.dispel],
                    ['death', t('阵亡', 'Deaths'), b.deathCount],
                  ] as const
                ).map(([k, label, n]) => (
                  <button key={k} data-section={k} onClick={() => go('summary', undefined, k)}>
                    {label}
                    <b>{n}</b>
                    <ArrowUpRight />
                  </button>
                ))}
              </div>
              <div className="roster-filter">
                <input
                  className="quick-search"
                  type="search"
                  aria-keyshortcuts="Control+f Meta+f"
                  aria-label={t('筛选成员', 'Filter members')}
                  placeholder={t('查找成员  ·  ', 'Find member  ·  ') + chord('F')}
                  value={query}
                  onChange={(e) => filter(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && query) {
                      e.preventDefault()
                      filter('')
                    }
                  }}
                />
                <button data-section="aura" onClick={() => go('summary', undefined, 'aura')}>
                  <Sparkles />
                  {t('增益与减益', 'Auras')}
                </button>
                <button
                  data-section="supplies"
                  onClick={() => go('summary', undefined, 'supplies')}
                >
                  <FlaskConical />
                  {t('消耗品', 'Supplies')}
                </button>
              </div>
              {!visible.length && (
                <p className="quick-none">
                  {query
                    ? t('未找到匹配成员', 'No matching members')
                    : t('未见成员统计', 'No member data')}
                </p>
              )}
              <div className="players">
                {visible.map((x) => (
                  <button
                    key={x.member}
                    title={t('查看个人明细', 'Member details') + ' · ' + x.name}
                    onClick={() => go('summary', undefined, metric, x.member)}
                  >
                    {b.classes[x.spec] ? <img alt="" src={b.classes[x.spec]} /> : <i />}
                    <span title={x.name}>{x.name}</span>
                    <em>
                      <i
                        style={{
                          width: (x.values[metric] / max) * 100 + '%',
                          background: actorInk(x.spec, x.color, true),
                        }}
                      />
                    </em>
                    <b>{amount(x.values[metric], metric)}</b>
                  </button>
                ))}
              </div>
            </main>
          )}
          <footer>
            <button onClick={() => go('summary')}>
              {t('完整战报', 'Full report')}
              <ArrowUpRight />
            </button>
            <button className="primary" onClick={() => go('review')}>
              <ShieldAlert />
              {t('机制复盘', 'Review')}
            </button>
          </footer>
        </>
      )}
    </>
  )
}
createRoot(document.getElementById('brief')!).render(<App />)
