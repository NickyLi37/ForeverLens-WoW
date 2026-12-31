import { useNavStrip } from './NavStrip.tsx'
import { stepTo } from './stepTo.ts'
import { traditional } from './traditional.ts'
import { memberMatches } from './playerNames.ts'
import type { Locale } from './locale.ts'
import { manaTerms } from './manaTerms.ts'
import { chord } from './platform.ts'
import { actorInk } from './palette.ts'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity,
  ArrowUpRight,
  PawPrint,
  Pin,
  Play,
  Search,
  Settings2,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Skull,
  ShieldAlert,
  ChartNoAxesColumn,
  Radio,
  Droplets,
  Gem,
  Sword,
} from 'lucide-react'
import type { QuickData } from './brief.ts'
import type { BriefLink, ViewTarget } from './feed.ts'
import type { Metric } from './model.ts'
import { watchErrors } from './reason.ts'
import { runUp } from './watch.ts'

type Pocket = {
  brief: QuickData | null
  pinned: boolean
  popSeq?: number
  watch: string
  en: boolean
  locale?: Locale
}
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
const full = (n: number) => Math.round(n).toLocaleString('en-US')
/** Shortened from five digits on, as in the addon. */
const short = (n: number) =>
  n < 10000 ? full(n) : n < 1e6 ? (n / 1000).toFixed(1) + 'k' : (n / 1e6).toFixed(2) + 'M'

type Tab = {
  b: QuickData
  t: (cn: string, us: string) => string
  /** Words that come with the report. They are in Simplified Chinese or English. */
  label: (text: string) => string
  /** Opens a page of the report in the main window. */
  go: (page: ViewTarget, to?: Pick<BriefLink, 'time' | 'section' | 'member'>) => void
}
/** Keeps its place without a picture, so that the names below each other stay in line. */
const Icon = ({ src }: { src?: string }) => (src ? <img src={src} alt="" /> : <i className="blank" />)
function Name({ b, t, member, children }: Pick<Tab, 'b' | 't'> & { member: number; children: string }) {
  return (
    <>
      <Icon src={b.classes[b.team[member]?.spec]} />
      <span className="name" title={children}>
        {children}
      </span>
      {member >= 0 && member === b.mana.recorder && <em className="fl-recorder">{t('记录者', 'Recorder')}</em>}
    </>
  )
}
function Replay({ t, time, who, watch }: Pick<Tab, 't'> & { time: number; who: string; watch: () => void }) {
  const name = t('回放 ', 'Replay ') + clock(time) + ' ' + who
  return (
    <button className="watch" title={name} aria-label={name} onClick={watch}>
      <Play />
      <span>{t('回放', 'Replay')}</span>
    </button>
  )
}

/** How a wipe began, or what the review found in a kill, and who died when. */
function Cause({ b, t, label, go }: Tab) {
  const { verdict, signals, deaths } = b
  const wipe = b.result === 'wipe'
  // The deaths that decided the pull stand apart. In a large raid the row of names takes the rest.
  const told = deaths.filter((d) => d.first).slice(0, 6)
  const rest = deaths.filter((d) => !told.includes(d))
  const avoidable = wipe ? signals.filter((s) => s.kind === 'position').slice(0, 3) : []
  const people = (n: number) => t(n + ' 人', n + (n === 1 ? ' player' : ' players'))
  const times = (n: number) => t(n + ' 次', n + '×')
  const kinds = {
    interrupt: t('漏断', 'Missed kick'),
    position: t('可躲避', 'Avoidable'),
    spread: t('波及', 'Splash'),
    dispel: t('驱散', 'Dispel'),
    raid: t('协作', 'Coordination'),
    death: '',
  }
  // Whoever died twice is counted twice.
  const all = new Set(deaths.map((d) => d.member)).size < deaths.length ? t(' 次', '') : t(' 人', '')
  return (
    <main className="cause">
      {verdict && (
        <section className="box verdict" data-lone={verdict.lone || undefined}>
          <div className="verdict-head">
            <Skull />
            <div>
              {verdict.before > 0 && (
                <p className="before">
                  {t('此前 ' + verdict.before + ' 人阵亡 · ', verdict.before + ' died before · ')}
                  {verdict.before > 1 && t('最早 ', 'first at ')}
                  {clock(verdict.earliest)}
                </p>
              )}
              <h2>
                <span>
                  <time>
                    {[...new Set([clock(verdict.from), clock(verdict.to)])].join('–')}
                  </time>
                  <i>·</i>
                  {verdict.lone && b.deathCount > 1
                    ? t('最先阵亡', 'First death')
                    : t(verdict.count + ' 人阵亡', verdict.count + ' died')}
                </span>
                {verdict.killer && (
                  <span>
                    <small>
                      {verdict.tally
                        ? label(verdict.tally)
                        : verdict.lone
                          ? t('死于', 'killed by')
                          : t(verdict.killer.count + ' 人死于', verdict.killer.count + ' to')}
                    </small>
                    <span>
                      {verdict.killer.icon && <img src={verdict.killer.icon} alt="" />}
                      <b>{label(verdict.killer.spell)}</b>
                    </span>
                  </span>
                )}
              </h2>
              {verdict.advice && <p>{label(verdict.advice)}</p>}
            </div>
          </div>
          {told.map((d) => (
            <div className="line" key={d.at + d.name}>
              <time>{clock(d.at)}</time>
              <Name b={b} t={t} member={d.member}>
                {d.name}
              </Name>
              {d.hit && (
                <>
                  <Icon src={d.hit.icon} />
                  <span className="hit" title={label(d.hit.spell)}>
                    {label(d.hit.spell)}
                  </span>
                  {/* An instant kill names no damage. */}
                  <b>{d.hit.amount ? full(d.hit.amount) : t('即死', 'Instant')}</b>
                </>
              )}
              <Replay t={t} time={d.at} who={d.name}
                watch={() => go('battle', { time: Math.max(0, d.at - runUp), member: d.member })} />
              <button
                className="gaps"
                title={t('断疗排查 · ', 'Healing gaps · ') + d.name}
                onClick={() => go('casts', { time: d.at, member: d.member })}
              >
                <Activity />
              </button>
            </div>
          ))}
        </section>
      )}
      {avoidable.length > 0 && (
        <section className="box avoidable">
          {avoidable.map((s, i) => (
            <div key={s.spell}>
              <small>{!i && kinds.position}</small>
              <Icon src={s.icon} />
              <b title={label(s.spell)}>{label(s.spell)}</b>
              <span>{people(s.people)}</span>
              <strong>{short(s.amount)}</strong>
            </div>
          ))}
        </section>
      )}
      {!wipe && signals.length > 0 && (
        <section className="box">
          {signals.map((s, i) => (
            <div key={s.kind + s.spell}>
              <div className="line">
                <time>{clock(s.time)}</time>
                <Icon src={s.icon} />
                <span className="name" title={label(s.spell)}>
                  {label(s.spell)}
                </span>
                <small>{kinds[s.kind]}</small>
                <span className="many">
                  {s.kind === 'interrupt' || s.kind === 'raid' ? times(s.times) : people(s.people)}
                </span>
                <b>{s.amount ? short(s.amount) : '—'}</b>
                <Replay t={t} time={s.time} who={label(s.spell)}
                  watch={() => go('battle', { time: Math.max(0, s.time - 4), member: s.member })} />
              </div>
              {!i && s.advice && <p>{label(s.advice)}</p>}
            </div>
          ))}
        </section>
      )}
      {(wipe ? !deaths.length : !signals.length) && (
        <p className="none">
          {wipe ? t('没有阵亡记录', 'No recorded deaths') : t('没有机制线索', 'No mechanic signals')}
        </p>
      )}
      {rest.length > 0 && (
        <section className="loss">
          <h3>
            {t('减员过程', 'Deaths')}
            {told.length > 0 && (
              <>
                <i>·</i>
                <small>{t('其余 ', '') + rest.length + all + t('', ' more')}</small>
              </>
            )}
            <small>{t('共 ', '') + b.deathCount + all + t('', ' in all')}</small>
          </h3>
          <div>
            {rest.map((d) => (
              <button
                key={d.at + d.name}
                className={d.given && 'given'}
                title={t('回放 ', 'Replay ') + clock(d.at) + ' ' + d.name}
                onClick={() => go('battle', { time: Math.max(0, d.at - runUp), member: d.member })}
              >
                <time>{clock(d.at)}</time>
                <Icon src={b.classes[d.spec]} />
                <span>{d.name}</span>
                {d.given && <em className="pill given">{t('主动牺牲', 'Sacrifice')}</em>}
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}

/** The three totals of the raid. The chosen one ranks the members. */
function Team({ b, t, label, go, metric, choose, query, filter }: Tab & {
  metric: Metric
  choose: (metric: Metric) => void
  query: string
  filter: (query: string) => void
}) {
  const strip = useNavStrip<HTMLDivElement>(metric + b.id)
  const rate = (total: number) => full(total / Math.max(0.001, b.duration))
  // The tile names one figure, the two heads of the list the sum and the figure for each second.
  const words: Record<Metric, [tile: string, sum: string, each: string]> = {
    damage: [t('秒伤', 'DPS'), t('总伤害', 'Damage'), t('秒伤', 'DPS')],
    heal: [t('含盾秒疗', 'HPS + shields'), t('含盾治疗', 'Healing'), t('秒疗', 'HPS')],
    taken: [t('总承伤', 'Taken'), t('总承伤', 'Taken'), t('每秒', 'Per s')],
  }
  const ranked = [...b.team].sort((x, y) => y.values[metric] - x.values[metric])
  const max = Math.max(ranked[0]?.values[metric] ?? 0, b.others?.values[metric] ?? 0) || 1
  const visible = query.trim() ? ranked.filter((x) => memberMatches(x.name, query)) : ranked
  return (
    <main className="team">
      <div {...strip} className="totals" role="group" aria-label={t('团队统计', 'Team stats')}>
        {(['damage', 'heal', 'taken'] as const).map((m) => (
          <button key={m} className="fl-pick" aria-pressed={metric === m} onClick={() => choose(m)}>
            <small>{words[m][0]}</small>
            <strong>{m === 'taken' ? short(b.totals.taken) : rate(b.totals[m])}</strong>
          </button>
        ))}
      </div>
      <div className="jumps">
        {(
          [
            ['interrupt', t('打断', 'Interrupts'), b.tools.interrupt],
            ['dispel', t('驱散', 'Dispels'), b.tools.dispel],
            ['death', t('阵亡', 'Deaths'), b.deathCount],
          ] as const
        ).map(([section, name, n]) => (
          <button key={section} data-section={section} onClick={() => go('summary', { section })}>
            {name}
            <b>{n}</b>
            <ArrowUpRight />
          </button>
        ))}
      </div>
      <div className="roster-filter">
        <label>
          <Search />
          <input
            className="quick-search"
            type="search"
            aria-keyshortcuts="Control+f Meta+f"
            aria-label={t('筛选成员', 'Filter players')}
            placeholder={t('查找成员', 'Find player')}
            value={query}
            onChange={(e) => filter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) {
                e.preventDefault()
                filter('')
              }
            }}
          />
          <kbd>{chord('F')}</kbd>
        </label>
        <button className="soft" data-section="aura" onClick={() => go('summary', { section: 'aura' })}>
          {t('增益与减益', 'Buffs & debuffs')}
        </button>
        <button
          className="soft"
          data-section="supplies"
          onClick={() => go('summary', { section: 'supplies' })}
        >
          {t('消耗品', 'Consumables')}
        </button>
      </div>
      {visible.length ? (
        <div className="players">
          <div>
            <small>{words[metric][1]}</small>
            <small>{words[metric][2]}</small>
          </div>
          {visible.map((x) => (
            <button
              key={x.member}
              title={t('查看个人明细', 'Player details') + ' · ' + x.name}
              onClick={() => go('summary', { section: metric, member: x.member })}
            >
              {/* As in the full report, damage taken has no first and no last. */}
              <i className="rank">{metric !== 'taken' && x.values[metric] > 0 && ranked.indexOf(x) + 1}</i>
              <span className="who">
                <Name b={b} t={t} member={x.member}>
                  {x.name}
                </Name>
              </span>
              <i className="meter">
                {x.values[metric] > 0 && (
                  <i
                    style={{
                      width: (x.values[metric] / max) * 100 + '%',
                      background: actorInk(x.spec, x.color, true),
                    }}
                  />
                )}
              </i>
              <small>{short(x.values[metric])}</small>
              <b>{rate(x.values[metric])}</b>
            </button>
          ))}
          {/* Part of the total above. */}
          {!query.trim() && !!b.others?.values[metric] && (
            <p title={t('日志未记录这些宠物的主人', 'The log does not name the owners of these pets')}>
              <i className="rank" />
              <span className="who">
                <PawPrint />
                <span className="name">{label(b.others.name)}</span>
              </span>
              <i className="meter">
                <i style={{ width: (b.others.values[metric] / max) * 100 + '%', background: 'var(--slate)' }} />
              </i>
              <small>{short(b.others.values[metric])}</small>
              <b>{rate(b.others.values[metric])}</b>
            </p>
          )}
        </div>
      ) : (
        <p className="none">
          {query ? t('未找到匹配成员', 'No matching players') : t('未见成员统计', 'No player data')}
        </p>
      )}
    </main>
  )
}

/** What the log says a member gained, what his bar did, and the buffs that were up. */
function Mana({ b, t, label, go }: Tab) {
  const { mana, team } = b
  const page = useRef<HTMLElement>(null)
  // Without a row of his own the recorder has nothing to look at here.
  const [selected, select] = useState(
    mana.rows.some((x) => x.member === mana.recorder) ? mana.recorder : -1,
  )
  useEffect(() => {
    page.current?.scrollTo(0, 0)
  }, [selected])
  const row = mana.rows.find((x) => x.member === selected)
  const gains = row ?? mana
  const recorded = row ? row.sources.length > 0 : mana.rows.some((x) => x.sources.length)
  const observed = row?.observed
  const mp5 = row?.gear.reduce((n, g) => n + g.mp5, 0) ?? 0
  const known = (n?: number) => (n === undefined ? '—' : full(n))
  const mine = (member: number) => (member === mana.recorder ? t('记录者 · ', 'Recorder · ') : '')
  const figure = (value: string, name: readonly [string, string]) => (
    <div>
      <dt>{t(...name)}</dt>
      <dd>{value}</dd>
    </div>
  )
  const table = (heads: string[], rows: ReactNode) => (
    <table>
      <thead>
        <tr>
          {heads.map((head) => (
            <th scope="col" key={head}>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{rows}</tbody>
    </table>
  )
  const spell = (id: number, name: string) => (
    <>
      {mana.icons[id] ? <img src={mana.icons[id]} alt="" /> : <Droplets />}
      <span className="name">{label(name)}</span>
    </>
  )
  return (
    <main className="quick-mana" ref={page}>
      {mana.rows.length > 0 && (
        <div className="mana-picker">
          <div>
            {row ? (
              <Name b={b} t={t} member={selected}>
                {team[selected].name}
              </Name>
            ) : (
              <span className="name">{t('团队排行', 'Team ranking')}</span>
            )}
            <ChevronDown />
            <select
              aria-label={t('查看回蓝成员', 'Mana recipient')}
              value={selected}
              onChange={(e) => select(+e.target.value)}
            >
              <option value={-1}>{t('团队排行', 'Team ranking')}</option>
              {mana.rows.map(({ member }) => (
                <option key={member} value={member}>
                  {mine(member) + team[member].name}
                </option>
              ))}
            </select>
          </div>
          <button
            className="soft"
            data-section="mana"
            onClick={() => go('summary', { section: 'mana', member: selected })}
          >
            {t('明细', 'Details')}
            <ArrowUpRight />
          </button>
        </div>
      )}
      {(recorded || observed) && (
        <div className="figures">
          <dl>
            {figure(recorded ? full(gains.amount) : '—', manaTerms.gained)}
            {figure(recorded ? full(gains.waste) : '—', manaTerms.waste)}
          </dl>
          {observed && (
            <dl title={t(...manaTerms.sampled) + ' ' + clock(observed.seconds) + ' / ' + clock(b.duration)}>
              {figure(known(observed.total), manaTerms.total)}
              {figure(known(observed.rest), manaTerms.rest)}
            </dl>
          )}
        </div>
      )}
      {recorded && observed?.total !== undefined && <p className="apart">{t(...manaTerms.apart)}</p>}
      {!mana.tracked ? (
        <p className="none">
          {t('旧战报没有回蓝明细，请重新导入原始日志。', 'Import the original log again for mana details.')}
        </p>
      ) : (
        !recorded && <p className="none">{t('未记录到直接回蓝事件。', 'No explicit mana gains were logged.')}</p>
      )}
      {!row && mana.rows.length > 0 && table(
        [t('成员', 'Player'), t(...manaTerms.lowest), t(...manaTerms.gained), t(...manaTerms.waste)],
        mana.rows.map((x) => (
          <tr key={x.member} onClick={() => select(x.member)}>
            <th scope="row">
              <button>
                <Name b={b} t={t} member={x.member}>
                  {team[x.member].name}
                </Name>
              </button>
            </th>
            <td>{x.low ?? '—'}</td>
            <td>
              <b>{x.sources.length ? full(x.amount) : '—'}</b>
            </td>
            <td>{x.sources.length ? full(x.waste) : '—'}</td>
          </tr>
        )),
      )}
      {!!row?.sources.length && table(
        [t(...manaTerms.source), t(...manaTerms.count), t(...manaTerms.gained), t(...manaTerms.waste)],
        row.sources.map((s) => (
          <tr
            key={s.id}
            onClick={() => go('battle', { time: Math.max(0, s.at - 2), section: 'mana', member: selected })}
          >
            <th scope="row">
              <button title={label(s.name) + ' · ' + t('提前 2 秒回放首次回蓝 ', 'Replay first gain (−2 s) ') + clock(s.at)}>
                {spell(s.id, s.name)}
                <Play />
              </button>
            </th>
            <td>{s.count}</td>
            <td>
              <b>{full(s.amount)}</b>
            </td>
            <td>{full(s.waste)}</td>
          </tr>
        )),
      )}
      {!!row?.buffs.length && table(
        [t('增益覆盖', 'Buff uptime'), t(...manaTerms.uptime), t(...manaTerms.during), t(...manaTerms.restShort)],
        row.buffs.map((s) => (
          <tr key={s.id}>
            <th scope="row" title={label(s.name)}>
              <span>{spell(s.id, s.name)}</span>
            </th>
            <td title={s.incomplete ? t('起止不全', 'Partial') : undefined}>
              {(s.incomplete ? '≈' : '') + Math.round(s.seconds) + t(' 秒', ' s')}
            </td>
            <td>{known(s.observed?.total)}</td>
            <td>{known(s.observed?.rest)}</td>
          </tr>
        )),
      )}
      {!!row?.gear.length && (
        <details>
          <summary>
            <span className="name">
              {t(
                '开战装备 · 共 +' + mp5 + ' 每 5 秒回蓝（不计入有效回蓝）',
                'Gear at the pull · +' + mp5 + ' mana per 5 s (not counted)',
              )}
            </span>
            <ChevronDown />
          </summary>
          {row.gear.map((g) => (
            <p key={g.slot}>
              {mana.icons[-g.id] ? <img src={mana.icons[-g.id]} alt="" /> : g.slot >= 15 ? <Sword /> : <Gem />}
              <span className="name">{label(g.name)}</span>
              <b>+{g.mp5}</b>
            </p>
          ))}
        </details>
      )}
      {!!row?.mechanisms.length && (
        <details>
          <summary>
            <span className="name">{t('其他机制 · 不计入有效回蓝', 'Other evidence · excluded from gains')}</span>
            <ChevronDown />
          </summary>
          {row.mechanisms.map((m, i) => (
            <p key={i} title={label(m.name) + ' · ' + m.status}>
              <span className="name">{label(m.name)}</span>
              <small>{m.status}{m.count ? ' ×' + m.count : ''}</small>
            </p>
          ))}
        </details>
      )}
    </main>
  )
}

function App() {
  const [host, update] = useState<Pocket>()
  const [tab, setTab] = useState<'cause' | 'team' | 'mana'>('cause')
  const [metric, choose] = useState<Metric>('damage')
  const [error, fail] = useState(false)
  const [query, filter] = useState('')
  const b = host?.brief
  const nav = useNavStrip<HTMLElement>(tab + b?.id)
  const en = b?.en ?? host?.en
  const tw = !en && host?.locale === 'zh-TW'
  const label = (s: string) => (tw ? traditional(s) : s)
  const t = (cn: string, us: string) => (en ? us : label(cn))
  const result = ({ result, inferred }: Pick<QuickData, 'result' | 'inferred'>) =>
    result === 'kill'
      ? inferred
        ? t('击杀（推定）', 'Kill (inferred)')
        : t('击杀', 'Kill')
      : result === 'wipe'
        ? t('未击杀', 'Wipe')
        : result === 'pack'
          ? t('小怪', 'Trash')
          : t('未结束', 'Incomplete')
  const reset = t('疑似重置', 'Suspected reset')
  const send = (type: string, detail?: object) =>
    api.command({ type, ...detail }).catch(() => fail(true))
  const go: Tab['go'] = (page, { member = -1, ...to } = {}) =>
    send('open', { link: { id: b?.id, page, ...to, member: member < 0 ? undefined : member } })
  useEffect(() => {
    const remove = api.listen(update)
    const keys = (e: KeyboardEvent) => {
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
    window.addEventListener('keydown', keys)
    api
      .command({ type: 'ready' })
      .then(update)
      .catch(() => fail(true))
    return () => {
      remove()
      window.removeEventListener('keydown', keys)
    }
  }, [])
  // A window that opens by itself says first how the fight went. Whoever pages on by hand
  // compares, and keeps the tab, the ranking and the name in the search.
  useEffect(() => {
    if (!host?.popSeq) return
    setTab('cause')
    choose('damage')
    filter('')
  }, [host?.popSeq])
  useEffect(() => {
    document.documentElement.dataset.theme = b?.light ? 'light' : 'dark'
    document.documentElement.lang = en ? 'en' : tw ? 'zh-TW' : 'zh-CN'
    document.title = t('无限战纪 · 战后速览', 'ForeverLens · Quick review')
  }, [b?.light, en, tw])
  const tools = (
    <div className="tools">
      <button
        title={host?.pinned ? t('取消置顶', 'Unpin') : t('窗口置顶', 'Pin on top')}
        className="fl-pick"
        aria-pressed={!!host?.pinned}
        onClick={() => send('pin')}
      >
        <Pin />
      </button>
      <button title={t('设置', 'Settings')} onClick={() => send('settings')}>
        <Settings2 />
      </button>
      <button title={t('隐藏 (Esc)', 'Hide (Esc)')} onClick={() => send('hide')}>
        <X />
      </button>
    </div>
  )
  const notes = (
    <>
      {error && <p role="alert">{t('请重新打开主窗口。', 'Reopen the main window.')}</p>}
      {host?.watch === 'held' && (
        <p role="status">
          <Radio />
          {t('游戏还没写完最新一场日志，落盘后会自动显示。', 'Waiting for the rest of the latest pull.')}
        </p>
      )}
    </>
  )
  if (!b)
    return (
      <>
        <header>
          <strong>{t('战后速览', 'Quick review')}</strong>
          {tools}
        </header>
        {notes}
        <div className="empty">
          <Radio />
          <h2>{t('等待战报', 'Waiting for a report')}</h2>
          <p>
            {t(
              '在主窗口选择一场战斗，或在设置中开启本机日志监控。',
              'Pick a fight in the main window or enable live log watching.',
            )}
          </p>
          <button className="soft" onClick={() => send('main')}>
            {t('打开主窗口', 'Open main window')}
            <ArrowUpRight />
          </button>
        </div>
      </>
    )
  const shared = { b, t, label, go }
  const { pull, reach, before } = b
  const step = (id: string | undefined, title: string, icon: ReactNode) => (
    <button title={title} {...stepTo(!!id && (() => send('select', { id })))}>
      {icon}
    </button>
  )
  return (
    <>
      <header>
        {b.portrait ? (
          <img className="face" src={b.portrait} alt="" />
        ) : (
          <span className="face">
            <ShieldAlert />
          </span>
        )}
        <div>
          <div>
            <div className="fight" title={label(b.name) + ' · ' + label(b.zone)}>
              <h1>{label(b.name)}</h1>
              <ChevronDown />
              <select
                aria-label={t('切换战斗', 'Switch fight')}
                value={b.id}
                onChange={(e) => send('select', { id: e.target.value })}
              >
                {b.fights.map((x) => (
                  <option key={x.id} value={x.id}>
                    {label(x.attempt)}　{label(x.name)} · {x.reset ? reset : result(x)}
                  </option>
                ))}
              </select>
            </div>
            <em className={'pill ' + b.result}>{result(b)}</em>
            {b.example && <em className="pill demo">{t('演示', 'Demo')}</em>}
            {tools}
          </div>
          <div>
            <p className="progress">
              <span>
                <time>{b.duration > 0 && b.duration < 1 ? t('<1 秒', '<1 s') : clock(b.duration)}</time>
                {reach && (
                  <>
                    <i>·</i>
                    {reach.who
                      ? label(reach.who) + t(' 剩', ' at')
                      : reach.value.endsWith('%')
                        ? t('首领剩', 'Boss at')
                        : t('首领剩', 'Bosses left')}
                    <b>{reach.value}</b>
                  </>
                )}
              </span>
              {before && (
                <span>
                  <i>·</i>
                  {t('上一次', 'Last pull')}
                  {before.who && ' ' + label(before.who)}
                  <time>{before.value}</time>
                </span>
              )}
            </p>
            {(pull.total > 1 || pull.prev || pull.next) && (
              <div className="quick-pull">
                {step(pull.prev, t('上一次尝试', 'Previous pull'), <ChevronLeft />)}
                <span>
                  {pull.at
                    ? t('第 ', 'Pull ') + pull.at + ' / ' + pull.total + t(' 次尝试', '')
                    : reset}
                </span>
                {step(pull.next, t('下一次尝试', 'Next pull'), <ChevronRight />)}
              </div>
            )}
          </div>
        </div>
      </header>
      <nav {...nav} className="fl-tabs" aria-label={t('战后速览', 'Quick review')}>
        <button aria-pressed={tab === 'cause'} data-tab="cause" onClick={() => setTab('cause')}>
          <ShieldAlert />
          {b.result === 'wipe' ? t('团灭经过', 'Wipe summary') : t('机制回顾', 'Mechanics')}
        </button>
        <button aria-pressed={tab === 'team'} data-tab="team" onClick={() => setTab('team')}>
          <ChartNoAxesColumn />
          {t('团队统计', 'Team stats')} <small>{b.team.length}</small>
        </button>
        <button aria-pressed={tab === 'mana'} data-tab="mana" onClick={() => setTab('mana')}>
          <Droplets />
          {t('回蓝', 'Mana')}
        </button>
      </nav>
      {notes}
      {tab === 'mana' ? (
        <Mana key={b.id} {...shared} />
      ) : tab === 'team' ? (
        <Team key={b.id} {...shared} {...{ metric, choose, query, filter }} />
      ) : (
        <Cause key={b.id} {...shared} />
      )}
      <footer>
        <button className="soft" onClick={() => go('summary')}>
          {t('完整战报', 'Full report')}
          <ArrowUpRight />
        </button>
        <button className="primary" onClick={() => go('review')}>
          <ShieldAlert />
          {t('机制复盘', 'Review')}
        </button>
      </footer>
    </>
  )
}
watchErrors((error) => void api.command({ type: 'error', error }).catch(() => {}))
createRoot(document.getElementById('brief')!).render(<App />)
