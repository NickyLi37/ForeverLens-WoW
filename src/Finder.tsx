import { abilityName } from './abilityNames.ts'
import { AbilityIcon, EventAbility } from './Ability.tsx'
import { KeepNames, useKeepNames } from './KeepNames.tsx'
import { language, t as say } from './locale.ts'
import { useState, useMemo } from 'react'
import {
  Search,
  RotateCcw,
  ArrowRight,
  Download,
  Play,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  Sparkles,
  ArrowUpDown,
} from 'lucide-react'
import type { LogEvent } from './model.ts'
import type { Replay } from './Battle.tsx'
import {
  clock,
  describe,
  exportRoster,
  fmt,
  kinds,
  nameColor,
  noSource,
  shieldNote,
} from './analysis.ts'
import { downloadCsv } from './csv.ts'
import { eventName, eventTable, findEvents, manaAliases, manaAsEvents, moreConditions, near, receivedMana, relatedManaEvent, type Query } from './finder.ts'
import { recorderNote } from './Person.tsx'
import { stepTo } from './stepTo.ts'
import { watchDeath } from './watch.ts'
const shortcuts: Record<string, string> = {
  all: '全部事件',
  boss: '首领施法与减益',
  last: '阵亡前 8 秒',
  taken: '成员承伤',
  critical: '打断 / 驱散 / 复活',
  over: '过量治疗',
  absorb: '护盾吸收',
  mana: '回蓝明细',
  out: '团队输出',
}
// Whoever works with the fields wants them there the next time as well.
let fields = false
export function Finder({
  f,
  r,
  t,
  seek,
  query,
  setQuery,
  hidden,
  ask,
  mana,
}: Replay & { query: Query; setQuery: (p: Query) => void; hidden: boolean; ask?: () => void; mana: (who?: string) => void }) {
  const names = useKeepNames(hidden)
  const [page, turn] = useState(0),
    [by, order] = useState('time'),
    [picked, pick] = useState<LogEvent>(),
    [wide, widen] = useState(fields)
  const update = (p: Query, reset = false) => {
    setQuery(reset ? p : { ...query, ...p })
    turn(0)
    pick(undefined)
  }
  const found = useMemo(() => {
    const list = findEvents(f, r, query)
    if (by === 'amount') list.sort((a, b) => (b.amount || 0) - (a.amount || 0))
    return list
  }, [f, r, query, by])
  const event = picked && found.includes(picked) ? picked : found[0]
  const en = language()
  const beneficiary = [query.dst, query.credit, query.who, query.src].find((id) =>
    id && r.actors.get(id)?.kind === 'player')
  const links = event?.spellId && relatedManaEvent(event)
    ? [...manaAliases(event.spellId, r.actors.get(event.dst)).ids] : []
  const totals = useMemo(() => {
    if (query.kind !== 'mana' || !found.length) return
    let amount = 0, waste = 0
    for (const e of found) {
      amount += e.amount ?? 0
      waste += e.excess ?? 0
    }
    return { amount, waste }
  }, [found, query.kind])
  const pages = Math.max(1, Math.ceil(found.length / 75)),
    idx = Math.min(pages - 1, page)
  const actors = f.actors
    .filter((a) => a.name && a.name !== '未知单位')
    .sort((a, b) => Number(b.kind === 'player') - Number(a.kind === 'player'))
  const who = (key: 'who' | 'src' | 'dst', label: string) => (
    <label>
      {label}
      <select value={query[key] || ''} onChange={(e) => update({ [key]: e.target.value })}>
        <option value="">不限</option>
        {key === 'src' && <option value="@none">{noSource()}</option>}
        {actors.map((a, i) => (
          <option value={a.id} key={a.id}>
            {r.name(a.id)}
            {recorderNote(r, a.id)}
            {a.kind === 'boss'
              ? ' · 首领'
              : a.kind === 'enemy'
                ? ' · 敌方 ' + (i + 1)
                : a.owner
                  ? ' · ' + r.name(a.owner)
                  : ''}
          </option>
        ))}
      </select>
    </label>
  )
  const number = (key: 'from' | 'to' | 'amount', label: string, ph: string) => (
    <label>
      {label}
      <input
        type="number"
        min="0"
        step="any"
        placeholder={ph}
        value={query[key] ?? ''}
        onChange={(e) =>
          update({ [key]: e.target.value ? Math.max(0, +e.target.value) : undefined })
        }
      />
    </label>
  )
  const more = moreConditions(query, shortcuts)
  const active = Object.values(query).some((x) => x !== '' && x != null && x !== 'all')
  const nearby = event ? near(f, event) : []
  const eventText = (e: LogEvent) => r.origin(e) + ' → ' + r.name(e.dst)
  const play = (e: LogEvent) => (e.kind === 'death' ? watchDeath(seek, r, e) : seek(e.t))
  return (
    <section className="findview">
      <div className="panel finder">
        <div className="findbar">
          <Search />
          <input
            id="fastsearch"
            aria-keyshortcuts="Control+k Meta+k"
            aria-label="快速查找"
            placeholder="输入技能、角色或技能编号，多个关键词用空格分隔"
            value={query.free || ''}
            onChange={(e) => update({ free: e.target.value })}
          />
          <button
            className="more"
            onClick={() => {
              update({}, true)
              order('time')
            }}
          >
            <RotateCcw />
            清空条件
          </button>
          {ask && <button className="lensAi" onClick={ask}>
            <Sparkles />
            问助手
          </button>}
        </div>
        <div className="qchips fl-filter">
          {query.credit && (
            <button
              aria-pressed
              title="清除归属成员限制"
              onClick={() => update({ credit: undefined })}
            >
              归属成员 · {r.name(query.credit)} ×
            </button>
          )}
          {Object.entries(shortcuts).map(([key, label]) => (
            <button
              aria-pressed={(query.kind || 'all') === key}
              key={key}
              onClick={() => update({ kind: key })}
            >
              {label}
            </button>
          ))}
          <button
            onClick={() =>
              update({
                from: +Math.max(0, t - 5).toFixed(3),
                to: +Math.min(t + 5, f.duration).toFixed(3),
              })
            }
          >
            {clock(t)} ±5 秒
          </button>
          <button
            className="more-conditions"
            aria-expanded={wide}
            aria-controls="conditions"
            onClick={() => widen((fields = !wide))}
          >
            {en ? 'More filters' : '更多条件'}
            {more > 0 && <b>{more}</b>}
            <ChevronDown />
          </button>
        </div>
        <div className="conditions" id="conditions" hidden={!wide}>
          {who('who', '关联单位')}
          {who('src', '来源')}
          {who('dst', '目标')}
          <label>
            事件类型
            <select value={query.kind || 'all'} onChange={(e) => update({ kind: e.target.value })}>
              {Object.entries({ ...shortcuts, ...kinds }).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            技能 / 编号
            <input
              type="text"
              value={query.spell || ''}
              placeholder="名称或编号"
              onChange={(e) => update({ spell: e.target.value })}
            />
          </label>
          <label>
            结算方式
            <select value={query.mode || ''} onChange={(e) => update({ mode: e.target.value })}>
              <option value="">不限</option>
              <option value="crit">暴击</option>
              <option value="direct">{en ? 'Direct damage / healing / mana' : '直接伤害 / 治疗 / 回蓝'}</option>
              <option value="dot">周期效果</option>
            </select>
          </label>
          {number('from', '开始秒数', '0')}
          {number('to', '结束秒数', String(f.duration))}
          {number('amount', '最低有效值', '0')}
        </div>
        {(query.kind === 'mana' || query.kind === 'buff') && (
          <div className="find-mana">
            <span>{!f.mana
              ? en ? 'Reimport the original log for mana details.' : '这份旧战报缺少回蓝明细，请重新导入原始战斗日志。'
              : query.kind === 'buff'
              ? en ? 'Potions and mana procs are recorded as mana gains.' : '大蓝、符文、套装和天赋的直接回蓝记在「回蓝明细」里，不在增益页。'
              : en ? 'Search by name or related ID. Use # for the exact log ID.' : '支持搜药水/套装/天赋名或关联编号；加 # 精确匹配日志原始编号（如 #1317007）。'}</span>
            {totals && <strong>{en ? 'Effective mana ' : '有效回蓝 '}{fmt(totals.amount)}
              {en ? ' · Overflow ' : ' · 溢出 '}{fmt(totals.waste)}</strong>}
            {f.mana && (beneficiary || query.kind === 'buff') && (
              <button className="fl-link" onClick={() => update(receivedMana(beneficiary), true)}
                title={en ? 'Clear other filters and include all sources' : '清空其他筛选条件，汇总该成员全部回蓝（含队友与图腾提供）'}>
                {beneficiary
                  ? <>{en ? 'All gains for ' : '查看全部回蓝 · '}<span data-raw="name">{r.name(beneficiary)}</span></>
                  : en ? 'All mana gains' : '查看全部回蓝'}
              </button>
            )}
            <button className="fl-link" onClick={() => mana(beneficiary)}>
              {en ? 'Mana analysis' : '回蓝分析'}
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className="resultLayout">
        <div className="panel">
          <div className="panelhead">
            <h2>
              <ListFilter />
              匹配 {fmt(found.length)} 条
            </h2>
            <small>共 {fmt(f.events.length + manaAsEvents(f).length)} 条</small>
            <span className="grow" />
            <button
              className="more"
              onClick={() => {
                order(by === 'time' ? 'amount' : 'time')
                turn(0)
                pick(undefined)
              }}
            >
              <ArrowUpDown />
              {by === 'time' ? '按时间' : '有效值从高到低'}
            </button>
            <KeepNames {...names} en={language()} />
            <button
              className="more"
              disabled={!found.length}
              onClick={() =>
                downloadCsv(say('ForeverLens-事件.csv'), eventTable(found, exportRoster(f, r, names.keep)))
              }
            >
              <Download />
              导出 CSV
            </button>
          </div>
          <div className="frow fhead">
            <span>相对时间</span>
            <span>类型</span>
            <span>来源</span>
            <i />
            <span>目标</span>
            <span>技能 / 效果</span>
            <span>有效值</span>
          </div>
          <div className="ftable" key={JSON.stringify(query) + idx + by}>
            {found.slice(idx * 75, idx * 75 + 75).map((e, i) => {
              const a = r.actors.get(e.src),
                b = r.actors.get(e.dst)
              return (
                <button
                  className="frow fl-row"
                  aria-pressed={event === e}
                  key={i}
                  onClick={() => pick(e)}
                  onDoubleClick={() => play(e)}
                  title={describe(e, r, eventName(e, r))}
                >
                  <time>{clock(e.t, true)}</time>
                  <span className={'type ' + e.kind}>{kinds[e.kind]}</span>
                  <span style={{ color: a ? nameColor(a) : undefined }}>{r.origin(e)}</span>
                  <ArrowRight />
                  <span style={{ color: b ? nameColor(b) : undefined }}>{r.name(e.dst)}</span>
                  <EventAbility e={e} label={eventName(e, r)} />
                  <b>
                    {e.crit ? '✦ ' : ''}
                    {e.amount == null ? '—' : fmt(e.amount)}
                  </b>
                </button>
              )
            })}
            {!found.length && (
              <div className="empty">
                {(query.from || 0) > (query.to ?? f.duration)
                  ? '开始时间晚于结束时间'
                  : '没有符合这些条件的事件'}
                {active && (
                  <button className="fl-link" onClick={() => update({}, true)}>
                    清空筛选
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="footnote pageNav">
            <span className="grow" />
            <button
              className="square"
              aria-label="上一页"
              {...stepTo(idx > 0 && (() => {
                turn(idx - 1)
                pick(found[(idx - 1) * 75])
              }))}
            >
              <ChevronLeft />
            </button>
            {idx + 1} / {pages}
            <button
              className="square"
              aria-label="下一页"
              {...stepTo(idx + 1 < pages && (() => {
                turn(idx + 1)
                pick(found[(idx + 1) * 75])
              }))}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        <aside className="panel eventCard">
          {!!event ? (
            <>
              <div className="panelhead">
                <h2>
                  <AbilityIcon
                    id={event.spellId}
                    name={event.spell}
                    kind={event.aura || event.kind}
                  />
                  {eventName(event, r)}
                </h2>
                <small>{event.spellId && '#' + event.spellId}</small>
                {window.lens && !!event.spellId && event.spellId > 0 && (
                  <>
                    <div className="grow" />
                    <button
                      title="在系统浏览器打开 Wowhead 无限版技能资料"
                      className="fl-link"
                      onClick={() => window.lens?.reference('spell=' + event.spellId)}
                    >
                      Wowhead ↗
                    </button>
                  </>
                )}
              </div>
              <p>{eventText(event)}</p>
              {relatedManaEvent(event) && (
                <p>{[
                  event.spell !== eventName(event, r) && (en ? 'Log name · ' : '日志原名 · ') + event.spell,
                  !!links.length && (en ? 'Related IDs ' : '关联编号 ') + links.join(' / '),
                ].filter(Boolean).join(' · ')}</p>
              )}
              <div className="facts">
                {[
                  kinds[event.kind],
                  event.crit ? '暴击' : '',
                  event.periodic ? '周期' : '',
                  event.amount != null ? '有效 ' + fmt(event.amount) : '',
                  event.excess
                    ? (event.kind === 'heal'
                        ? '过量 '
                        : event.kind === 'mana'
                          ? '溢出 '
                          : '过杀 ') + fmt(event.excess)
                    : '',
                  event.blocked ? '格挡 ' + fmt(event.blocked) : '',
                  event.resisted ? '抵抗 ' + fmt(event.resisted) : '',
                  event.shield && shieldNote(event.shield),
                  event.extra && abilityName(event.extra, event.extraId),
                ]
                  .filter(Boolean)
                  .map((x, i) => (
                    <span key={i}>{x}</span>
                  ))}
              </div>
              <button className="gold" onClick={() => play(event)}>
                <Play />
                {event.kind === 'death' ? '回放阵亡' : '回放 ' + clock(event.t, true)}
              </button>
              <div className="nearHead">关联事件 · 前后 2 秒</div>
              <div
                className="nearList"
                key={event.t}
                ref={(el) => {
                  if (el) {
                    const active = el.querySelector<HTMLElement>('[aria-current]')
                    if (active) el.scrollTop = active.offsetTop - el.clientHeight / 2
                  }
                }}
              >
                {nearby.map((e, i) => (
                  <button
                    key={i}
                    className="fl-row"
                    aria-current={e === event || undefined}
                    onClick={() => play(e)}
                    title={describe(e, r, eventName(e, r))}
                  >
                    <time>{clock(e.t, true)}</time>
                    <span>{describe(e, r, eventName(e, r))}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="empty">选择事件可查看上下文</div>
          )}
        </aside>
      </div>
    </section>
  )
}
