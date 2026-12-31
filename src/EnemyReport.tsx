import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, ChevronRight, Copy, Play, Search, Target } from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { EnemyPortrait } from './EnemyPortrait.tsx'
import { Person } from './Person.tsx'
import { abilityName } from './abilityNames.ts'
import { enemyTransfer } from './addonTransfer.ts'
import { KeepNames, useKeepNames } from './KeepNames.tsx'
import { barColor, clock, exportRoster, fmt, type Roster } from './analysis.ts'
import { language } from './locale.ts'
import { traditional } from './traditional.ts'
import { combinedEnemies, enemyBreakdown, monsterTargets, type DamageTarget, type EnemyDirection, type EnemyPart } from './summary.ts'
import type { Actor, Fight } from './model.ts'
import type { Query } from './finder.ts'
import type { Seek } from './watch.ts'

type Props = { f: Fight; r: Roster; demo: boolean; seek: Seek; find: (q: Query) => void }
type Scope = 'all' | 'boss' | 'adds'
const percent = (n: number, total: number) => total ? (100 * n / total).toFixed(1) + '%' : '—'
const amount = (g: DamageTarget, dir: EnemyDirection) => dir === 'damage' ? g.total : g.incoming
const role = (f: Fight, g: DamageTarget, en: boolean) =>
  g.boss ? (f.guessed ? '≈ ' : '') + (en ? 'Boss' : '首领') : (en ? 'Add' : '小怪')

function TimeLink({ time, seek, follow, children }: {
  time: number; seek: Seek; follow?: Actor; children?: ReactNode
}) {
  return <button className="rs-time" onClick={() => seek(Math.max(0, time - 2), follow?.samples.length ? follow.id : undefined, follow?.kind === 'enemy')}
    title={language() ? 'Replay from two seconds earlier' : '从前 2 秒开始回放'}>
    <Play />{children}{clock(time, true)}
  </button>
}

function Subject({ r, part, spell }: { r: Roster; part: EnemyPart; spell: boolean }) {
  if (!spell) {
    const actor = r.actors.get(part.actor)
    return actor ? <Person r={r} actor={actor} listed /> : <span>{language() ? 'Unknown member' : '未知成员'}</span>
  }
  const name = abilityName(part.spell, part.id)
  return <span className="enemy-spell" title={name + (part.id ? ' #' + part.id : '')}>
    <AbilityIcon id={part.id} name={part.spell} kind="damage" /><span>{name}</span>
  </span>
}

function Breakdown({ f, r, demo, seek, find, target, direction, chart, spawns, pick, bySpell, groupBy }: Props & {
  target: DamageTarget; direction: EnemyDirection; chart?: () => void
  spawns: DamageTarget[]; pick: (key: string) => void
  bySpell: boolean; groupBy: (bySpell: boolean) => void
}) {
  const en = language()
  const taken = direction === 'taken'
  const unit = target.ids.size === 1 ? r.actors.get(target.ids.values().next().value!) : undefined
  const outgoing = useMemo(() => enemyBreakdown(f, target, 'damage'), [f, target])
  const incoming = useMemo(() => enemyBreakdown(f, target, 'taken'), [f, target])
  const report = taken ? incoming : outgoing
  const names = useKeepNames(r.hidden)
  const payload = useMemo(() => enemyTransfer(f, exportRoster(f, r, names.keep), target, outgoing, incoming, demo),
    [demo, f, r, names.keep, target, outgoing, incoming])
  const [copied, save] = useState<{ text: string; manual: boolean }>()
  async function copy() {
    if (!payload) return
    try {
      await navigator.clipboard.writeText(payload)
      save({ text: payload, manual: false })
    } catch {
      save({ text: payload, manual: true })
    }
  }
  const rows = bySpell ? report.spells : report.members
  const total = amount(target, direction)
  const most = rows.reduce((n, row) => Math.max(n, row.amount), 0)
  const member = taken ? en ? 'Players hit' : '承伤成员' : en ? 'Attackers' : '输出成员'
  return <section className="rs-card rs-details">
    <div className="rs-title">
      <h3 data-raw title={target.name}>{target.name}</h3>
      <span>{target.key === '@combined' ? (en ? target.ids.size + ' enemies' : target.ids.size + ' 个敌人') : role(f, target, en)}
        {target.npc && !target.name.endsWith(' · NPC ' + target.npc) && ' · NPC ' + target.npc}
      </span>
      {spawns.length > 1 && <select className="enemy-pick" aria-label={en ? 'Select a spawn' : '选择单只怪物'}
        value={unit?.id || ''} onChange={(e) => pick(e.target.value)}>
        <option value="">{en ? 'All ' + spawns.length + ' spawns' : '合计 ' + spawns.length + ' 只'}</option>
        {spawns.map((g) => <option key={g.key} value={g.key} data-raw>
          {g.name + ' · ' + clock(g.first, true)}
        </option>)}
      </select>}
    </div>
    <div className="rs-facts enemy-facts">
      {taken ? <>
        <span>{en ? 'Damage to team' : '团队承伤'} <b>{fmt(total)}</b></span>
        <span>{en ? 'Players hit' : '承伤人数'} <b>{report.members.length}</b></span>
        <span>{en ? 'Largest hit' : '单次峰值'} <b>{fmt(report.peak)}</b></span>
      </> : <>
        <span>{en ? 'Damage to enemy' : '对敌伤害'} <b>{fmt(total)}</b></span>
        <span>{en ? 'Health lost' : '扣血伤害'} <b>{fmt(total - report.shield)}</b></span>
        <span>{en ? 'To shields' : '打盾伤害'} <b>{fmt(report.shield)}</b></span>
        <span>{en ? 'From pets' : '其中宠物'} <b>{fmt(report.pet)}</b></span>
      </>}
      <span>{en ? 'Hits' : '命中次数'} <b>{fmt(taken ? target.incomingHits : target.hits)}</b></span>
    </div>
    <div className="enemy-actions">
      <div className="enemy-switch fl-switch" role="group" aria-label={en ? 'Group by' : '分组方式'}>
        <button aria-pressed={!bySpell} onClick={() => groupBy(false)}>{member}</button>
        <button aria-pressed={bySpell} onClick={() => groupBy(true)}>{en ? 'Abilities' : '技能构成'}</button>
      </div>
      <TimeLink time={target.first} seek={seek} follow={unit}>{en ? 'First contact ' : '首次交战 '}</TimeLink>
      {unit && !unit.samples.length && <span>{en ? 'Time only' : '无坐标，仅定位时间'}</span>}
      {chart && <button className="enemy-link fl-link" onClick={chart}>{en ? 'Damage chart' : '伤害曲线'}<ArrowUpRight /></button>}
      {unit && <button className="enemy-link fl-link" onClick={() => find(taken
        ? { kind: 'taken', src: unit.id } : { kind: 'out', dst: unit.id })}>
        {en ? 'Events' : '伤害事件'}<ArrowUpRight />
      </button>}
    </div>
    <div className="enemy-export">
      {payload ? <>
        <KeepNames {...names} en={en} />
        <button className="enemy-link" onClick={copy}
          title={en ? 'Copy both directions for this selection' : '复制当前目标的双向伤害明细'}>
          <Copy />{en ? 'Copy to addon' : '复制到插件'}
        </button>
        {copied?.text === payload && <>
          <span role="status">
            {copied.manual ? en ? 'Copy the text below.' : '请复制下方文字。'
              : names.keep ? en ? 'Copied with names.' : '已复制，含姓名。'
              : en ? 'Copied without names.' : '已复制，不含姓名。'}
            {en ? ' After combat, open ' : '脱战后输入 '}<b>/fl enemies import</b>
            {en ? ', paste and press Enter.' : '，粘贴后按回车。'}
          </span>
          {copied.manual && <textarea readOnly aria-label={en ? 'Enemy data for the addon' : '插件敌人明细'}
            value={payload} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()} />}
        </>}
      </> : <span>{en ? 'Select fewer enemies to copy to the addon.' : '明细条目过多，超出插件导入上限，请缩小筛选范围。'}</span>}
    </div>
    {rows.length ? <>
      <div className="rs-grid rs-labels">
        <span>{bySpell ? (en ? 'Ability' : '技能') : member}</span>
        <span>{en ? 'Share' : '占比'}</span>
        <span>{taken ? en ? 'Peak' : '单次峰值' : en ? 'From pets' : '其中宠物'}</span>
        <span>{en ? 'Damage' : '伤害量'}</span>
      </div>
      {rows.map((row) => {
        const actor = r.actors.get(row.actor)
        return <details className="rs-expand" key={bySpell ? row.id || row.spell : row.actor}>
          <summary className="rs-grid">
            <span><ChevronRight /><Subject r={r} part={row} spell={bySpell} /></span>
            <span>{percent(row.amount, total)}</span>
            <span>{taken ? fmt(row.peak) : row.pet ? fmt(row.pet) : '—'}</span>
            <b>{fmt(row.amount)}</b>
            <i style={{ width: most ? percent(row.amount, most) : '0%', background: !bySpell && actor ? barColor(actor) : undefined }} />
          </summary>
          {row.parts.map((part) =>
            <div className="rs-grid rs-log" key={bySpell ? part.actor : part.id || part.spell}>
              <span><Subject r={r} part={part} spell={!bySpell} /></span>
              <span>{fmt(part.hits)} ×</span>
              <TimeLink time={part.first} seek={seek} follow={unit || r.actors.get(part.actor)} />
              <b>{fmt(part.amount)}</b>
            </div>)}
        </details>
      })}
    </> : <p className="enemy-note">{taken
      ? en ? 'No hits on the team from this enemy.' : '本场未记录到该目标对团队造成的伤害。'
      : en ? 'No hits on this enemy by the team.' : '本场未记录到团队对该目标造成的伤害。'}</p>}
  </section>
}

export function EnemyReport({ f, r, demo, seek, find, initial, focus }: Props & {
  initial?: { direction: EnemyDirection; key?: string }
  focus: (key: string) => void
}) {
  const en = language()
  const [individual, split] = useState(false)
  const [chronological, sortByTime] = useState(false)
  const [bySpell, groupBy] = useState(false)
  const [selected, select] = useState(initial?.key || '')
  const grouped = useMemo(() => monsterTargets(f, r), [f, r])
  const [preference, change] = useState<EnemyDirection>(initial?.direction || 'damage')
  const [scope, filter] = useState<Scope>('all')
  const [search, query] = useState('')
  const repeated = grouped.groups.some((g) => g.ids.size > 1)
  const singles = useMemo(() => repeated ? monsterTargets(f, r, true).groups : [], [f, r, repeated])
  const list = individual ? singles : grouped.groups
  const groups = useMemo(() => {
    const term = search.trim().toLowerCase()
    return list.filter((g) => (scope === 'all' || g.boss === (scope === 'boss')) &&
      (!term || [g.name, traditional(g.name), g.npc || ''].some((name) => name.toLowerCase().includes(term))))
      .sort((a, b) => chronological ? a.first - b.first : amount(b, preference) - amount(a, preference))
  }, [list, search, scope, chronological, preference])
  const aggregate = useMemo(() => combinedEnemies(groups, search.trim()
    ? (en ? 'Search results' : '搜索合计') : scope === 'adds'
      ? (en ? 'All adds' : '小怪合计') : scope === 'boss' ? (en ? 'All bosses' : '首领合计')
        : (en ? 'All enemies' : '全部敌人合计')), [groups, scope, search, en])
  const combined = !!aggregate && selected === aggregate.key
  const target = combined ? aggregate : groups.find((g) => g.key === selected) ?? groups[0]
  // Search results may include only creatures that never took a hit.
  // A manual direction change on an already selected enemy remains explicit.
  const direction = target && selected !== target.key
    ? !target.hits ? 'taken' : !target.incomingHits ? 'damage' : preference
    : preference
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const list = scroll.current
    const active = list?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!list || !active) return
    const box = list.getBoundingClientRect(), row = active.getBoundingClientRect()
    if (row.top < box.top) list.scrollTop += row.top - box.top
    else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom
  }, [target, groups])
  const max = groups.reduce((n, g) => Math.max(n, amount(g, direction)), 0)
  const spawns = target ? singles.filter((g) => g.group === target.group).sort((a,b) => a.first - b.first) : []
  const kinds: [Scope, string][] = [
    ['all', en ? 'All' : '全部'], ['boss', en ? 'Bosses' : '首领'], ['adds', en ? 'Adds' : '小怪'],
  ]
  const choose = (g: DamageTarget) => {
    select(g.key)
    if (!g.hits) change('taken')
    else if (!g.incomingHits) change('damage')
  }
  const pick = (id: string) => {
    split(!!id)
    const next = id ? singles.find(g => g.key === id) : grouped.groups.find(g => g.key === target.group)
    if (next) choose(next)
  }
  const taken = direction === 'taken'
  return <div className="rs-report rs-enemies" data-direction={direction}>
    <div className="rs-head">
      <h2><Target />{en ? 'Enemies' : '敌人明细'}</h2>
      <div className="enemy-switch enemy-direction fl-switch" role="group" aria-label={en ? 'Damage direction' : '伤害方向'}>
        <button data-side="damage" aria-pressed={!taken} onClick={() => { select(target?.key || ''); change('damage') }}>
          {en ? 'Team → Enemies' : '团队 → 敌人'} <b>{fmt(grouped.total)}</b>
        </button>
        <button data-side="taken" aria-pressed={taken} onClick={() => { select(target?.key || ''); change('taken') }}>
          {en ? 'Enemies → Team' : '敌人 → 团队'} <b>{fmt(grouped.incoming)}</b>
        </button>
      </div>
      {repeated && <label>
        <input type="checkbox" checked={individual} onChange={() => {
          if (target && !combined) pick(individual ? '' : spawns[0]?.key || '')
          else split(!individual)
        }} />
        {en ? 'Separate spawns' : '同种怪物逐只查看'}
      </label>}
      {list.length > 1 && <label>
        <input type="checkbox" checked={chronological} onChange={() => {
          select(target?.key || '')
          sortByTime(!chronological)
        }} />
        {en ? 'First contact order' : '按首次交战排序'}
      </label>}
    </div>
    {list.length ? <div className="rs-columns">
      <section className="rs-card">
        <div className="enemy-filters">
          <div className="enemy-switch fl-switch" role="group" aria-label={en ? 'Enemy type' : '敌人类型'}>
            {kinds.map(([k, name]) => <button key={k} aria-pressed={scope === k}
              onClick={() => filter(k)}>{name}</button>)}
          </div>
          <label className="roster-search">
            <Search /><input type="search" aria-label={en ? 'Find enemy' : '查找敌人'}
              placeholder={en ? 'Name or NPC ID' : '名称或 NPC 编号'}
              value={search} onChange={(e) => query(e.target.value)} />
          </label>
        </div>
        <div className="rs-labels rs-left">
          <span>{en ? 'Enemy' : '敌人'} · {groups.length}</span>
          <span>{en ? 'To enemy' : '对敌伤害'}</span><span>{en ? 'To team' : '团队承伤'}</span>
        </div>
        {aggregate && <button className="enemy-combined rs-left fl-row" aria-pressed={combined} onClick={() => choose(aggregate)}>
          <span>{aggregate.name}</span>
          <b>{aggregate.hits ? fmt(aggregate.total) : '—'}</b>
          <b>{aggregate.incomingHits ? fmt(aggregate.incoming) : '—'}</b>
        </button>}
        <div className="rs-rows" ref={scroll}>
          {groups.map((g, i) =>
            <button key={g.key} className="rs-rank fl-row" data-npc={g.npc} aria-pressed={g === target} onClick={() => choose(g)}>
              <small>{i + 1}</small>
              <span className="rs-who">
                <span className="rs-portrait"><EnemyPortrait actor={r.actors.get(g.ids.values().next().value!)} /></span>
                <span title={g.name}><span data-raw>{g.name}</span>
                  <small>{role(f, g, en)}{g.ids.size > 1 && ' ×' + g.ids.size} · {clock(g.first)}</small>
                </span>
              </span>
              <b>{g.hits ? fmt(g.total) : '—'}</b>
              <b>{g.incomingHits ? fmt(g.incoming) : '—'}</b>
              <i aria-hidden><i style={{ width: max ? percent(amount(g, direction), max) : '0%' }} /></i>
            </button>)}
        </div>
        <p className="enemy-note">{taken
          ? en ? 'Damage to players from identified enemies.' : '仅统计可归属敌人的团队承伤。'
          : en ? 'Includes pet and shield damage. Excludes overkill.' : '含宠物与打盾伤害，已扣除过量伤害。'}
          {taken && grouped.other > 0 && <> {en ? 'Other sources excluded' : '其他来源另计'} {fmt(grouped.other)}</>}
        </p>
      </section>
      {target ? <Breakdown key={target.key + direction + bySpell} {...{ f, r, demo, seek, find, target, direction, spawns, pick, bySpell, groupBy }}
        chart={!combined && !taken && !individual && target.hits ? () => focus(target.key) : undefined} />
        : <p className="rs-empty">{en ? 'No matching enemies.' : '没有符合条件的敌人。'}</p>}
    </div> : <p className="rs-empty">{en ? 'No enemy damage was recorded in this fight.' : '本场未记录到团队与敌人之间的伤害。'}</p>}
  </div>
}
