import { useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight, Check, ChevronRight, Copy, Download, Droplets, Gem, Play, Sword, Target } from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { EnemyPortrait } from './EnemyPortrait.tsx'
import { ManaCurve } from './ManaCurve.tsx'
import { abilityName } from './abilityNames.ts'
import { barColor, clock, fmt, nameColor, type Roster } from './analysis.ts'
import { classIcon, gameIcon } from './art.ts'
import { downloadCsv } from './csv.ts'
import { currentLocale, language } from './locale.ts'
import { manaGearName, manaIcon, manaName, manaRanking, manaReport, manaTable, manaTransfer, type ManaReport, type ManaSource, type RegenWindow } from './mana.ts'
import type { Actor, Fight } from './model.ts'
import { monsterTargets, teamProfile, type DamageTarget } from './summary.ts'
import type { Seek } from './watch.ts'

type ReportProps = { f: Fight; r: Roster; seek: Seek }
const percent = (n: number, total: number) => total ? (100 * n / total).toFixed(1) + '%' : '—'

function Person({ r, actor }: { r: Roster; actor: Actor }) {
  const src = classIcon(actor.spec)
  const label = r.name(actor.id)
  return <span className="rs-person" style={{ color: nameColor(actor) }} data-raw="name" title={label}>
    {src && <img src={src} alt="" />}<span data-raw="name">{label}</span>
  </span>
}
function Rank({ index, amount, total, active, choose, color, children, note }: {
  index?: number; amount?: number; total: number; active: boolean; choose: () => void
  color?: string; children: ReactNode; note?: ReactNode
}) {
  return <button className="rs-rank" aria-pressed={active} onClick={choose}>
    <small>{index ?? '—'}</small>
    <span className="rs-who">{children}</span>
    <b>{amount != null ? fmt(amount) : '—'}</b>
    <span className="rs-over">{note}</span>
    <i aria-hidden><i style={{ width: (total ? (amount || 0) / total * 100 : 0) + '%', background: color }} /></i>
  </button>
}
function TimeLink({ time, seek, follow, children }: {
  time: number; seek: Seek; follow?: Actor; children?: ReactNode
}) {
  return <button className="rs-time" onClick={() => seek(Math.max(0, time - 2), follow?.samples.length ? follow.id : undefined, follow?.kind === 'enemy')}
    title={language() ? 'Replay from two seconds earlier' : '从此前两秒开始回放'}>
    <Play />{children}{clock(time, true)}
  </button>
}

function SourceIcon({ entry }: { entry: ManaSource | RegenWindow }) {
  const src = manaIcon(entry.id, entry.name)
  return src ? <img className="fl-ability" src={src} alt="" draggable={false} /> : <Droplets />
}

function hitsByPlayer(f: Fight, target: DamageTarget) {
  const players = new Map<string, Map<string | number, { id?: number; spell: string; hits: number; amount: number; first: number }>>()
  for (const e of f.events) {
    if (!e.damage || !target.ids.has(e.dst) || e.amount == null || e.extra === '即死') continue
    let spells = players.get(e.damage)
    if (!spells) players.set(e.damage, spells = new Map())
    const key = e.spellId || e.spell
    const group = spells.get(key) ?? { id: e.spellId, spell: e.spell, hits: 0, amount: 0, first: e.t }
    group.amount += e.amount
    group.hits++
    spells.set(key, group)
  }
  return players
}

function Attackers({ f, r, seek, target, focus }: ReportProps & { target: DamageTarget; focus?: () => void }) {
  const en = language()
  const unit = target.ids.size === 1 ? r.actors.get(target.ids.values().next().value!) : undefined
  const data = useMemo(() => teamProfile(f, r, 'damage', target), [f, r, target])
  const hits = useMemo(() => hitsByPlayer(f, target), [f, target])
  const shield = data.rows.reduce((n, row) => n + row.shield, 0)
  return <section className="rs-card rs-details">
    <div className="rs-title">
      <h3>{target.name}</h3>
      <TimeLink time={target.first} seek={seek} follow={unit}>{en ? 'First hit ' : '首次受击 '}</TimeLink>
      {unit && !unit.samples.length && <span>{en ? 'No coordinates · time only' : '无坐标，仅定位时间'}</span>}
      {focus && <button onClick={focus}>{en ? 'Damage chart' : '查看伤害曲线'}<ArrowUpRight /></button>}
    </div>
    <div className="rs-facts">
      <span>{en ? 'Damage taken' : '承受伤害'} <b>{fmt(target.total)}</b></span>
      <span>{en ? 'Health lost' : '扣血伤害'} <b>{fmt(target.total - shield)}</b></span>
      <span>{en ? 'To shields' : '打盾伤害'} <b>{fmt(shield)}</b></span>
      <span>{en ? 'Hits' : '受击次数'} <b>{fmt(target.hits)}</b></span>
    </div>
    <div className="rs-grid rs-labels">
      <span>{en ? 'Attacker' : '伤害来源'}</span>
      <span>{en ? 'Share' : '占比'}</span>
      <span>{en ? 'Incl. pets' : '其中宠物'}</span>
      <span>{en ? 'Damage' : '伤害量'}</span>
    </div>
    {data.rows.filter(({ actor }) => hits.has(actor.id)).map((row) => (
      <details className="rs-expand" key={row.actor.id}>
        <summary className="rs-grid">
          <span><ChevronRight /><Person r={r} actor={row.actor} /></span>
          <span>{percent(row.total, target.total)}</span>
          <span>{row.pet ? fmt(row.pet) : '—'}</span>
          <b>{fmt(row.total)}</b>
          <i style={{ width: percent(row.total, target.total), background: barColor(row.actor) }} />
        </summary>
        {[...hits.get(row.actor.id)!.values()].sort((a, b) => b.amount - a.amount).map((s) =>
          <div className="rs-grid rs-log" key={s.id || s.spell}>
            <span title={abilityName(s.spell, s.id)}><AbilityIcon id={s.id} name={s.spell} kind="damage" /><span>{abilityName(s.spell, s.id)}</span></span>
            <span>{fmt(s.hits)} ×</span>
            <TimeLink time={s.first} seek={seek} follow={row.actor} />
            <b>{fmt(s.amount)}</b>
          </div>)}
      </details>
    ))}
  </section>
}
export function EnemyReport({ f, r, seek, focus }: ReportProps & { focus: (key: string) => void }) {
  const en = language()
  const [individual, split] = useState(false)
  const [chronological, sortByTime] = useState(false)
  const [selected, select] = useState('')
  const grouped = useMemo(() => monsterTargets(f, r), [f, r])
  const { groups: byDamage, total } = useMemo(() => individual ? monsterTargets(f, r, true) : grouped, [f, r, individual, grouped])
  const groups = useMemo(() => chronological ? [...byDamage].sort((a,b) => a.first - b.first) : byDamage,
    [byDamage, chronological])
  const target = groups.find((g) => g.key === selected) ?? groups[0]
  const repeated = grouped.groups.some((g) => g.ids.size > 1)
  return <div className="rs-report rs-enemies">
    <div className="rs-head">
      <h2><Target />{en ? 'Enemy damage taken' : '怪物承伤'}</h2>
      <strong>{fmt(total)}</strong>
      <span>{en ? 'Includes shields and pet damage. Excludes overkill.' : '含打盾和宠物伤害，扣除过量伤害。'}</span>
      {repeated && <label>
        <input type="checkbox" checked={individual} onChange={() => {
          const first = target.ids.values().next().value!
          select(individual ? grouped.groups.find((g) => g.ids.has(first))!.key : first)
          split(!individual)
        }} />
        {en ? 'Separate spawns' : '同种怪物逐只查看'}
      </label>}
      {groups.length > 1 && <label>
        <input type="checkbox" checked={chronological} onChange={() => {
          select(target.key)
          sortByTime(!chronological)
        }} />
        {en ? 'Order by first hit' : '按首次受击排序'}
      </label>}
    </div>
    {target ? <div className="rs-columns">
      <section className="rs-card">
        <div className="rs-labels rs-left"><span>{en ? 'Enemy' : '怪物'}</span><span>{en ? 'Damage' : '承伤量'}</span><span>{en ? 'Share' : '占比'}</span></div>
        <div className="rs-rows">
          {groups.map((g, i) =>
            <Rank key={g.key} index={i + 1} active={g === target} choose={() => select(g.key)}
              amount={g.total} total={byDamage[0].total} note={percent(g.total, total)}>
              <span className="rs-portrait"><EnemyPortrait actor={r.actors.get(g.ids.values().next().value!)} /></span>
              <span title={g.name}>{g.name}</span>
              {g.ids.size > 1 && <small>×{g.ids.size}</small>}
            </Rank>)}
        </div>
      </section>
      <Attackers key={target.key} f={f} r={r} seek={seek} target={target}
        focus={individual ? undefined : () => focus(target.key)} />
    </div> : <p className="rs-empty">{en ? 'No damage to enemies was recorded in this fight.' : '本场没有记录到团队对怪物造成的伤害。'}</p>}
  </div>
}

function ManaCopy({ f, r, report, demo, hidden }: {
  f: Fight; r: Roster; report: ManaReport; demo: boolean; hidden: boolean
}) {
  const en = language()
  const [state, update] = useState<'ready' | 'copied' | 'manual'>('ready')
  const payload = manaTransfer(f, r, report, demo)
  const canImport = report.members.some((row) => row.sources.length || row.buffs.length)
  async function copy() {
    if (!payload) return
    try {
      await navigator.clipboard.writeText(payload)
      update('copied')
      setTimeout(() => update((cur) => (cur === 'copied' ? 'ready' : cur)), 2200)
    } catch {
      update('manual')
    }
  }
  return <div className="rs-copy">
    <div>
      <button onClick={() => downloadCsv('ForeverLens-Mana-' + f.started.replace(/[^0-9]/g, '') + '.csv', manaTable(r, report))}>
        <Download />CSV
      </button>
      {canImport && <button className="rs-primary" disabled={!payload} onClick={copy}>
        {state === 'copied' ? <Check /> : <Copy />}
        {state === 'copied'
          ? en ? 'Copied' : '已复制'
          : en ? 'Copy to addon' : '复制到插件'}
      </button>}
    </div>
    <span role="status">
      {!canImport ? en ? 'Mana snapshots only' : '仅有蓝量快照' : !payload
        ? en ? 'Too large for the addon. Use CSV for this fight.' : '本场超出插件容量，可导出 CSV。'
        : state === 'copied'
          ? en ? 'Copied. Paste in /fl mana team after combat.' : '已复制。脱战后打开 /fl mana team 粘贴。'
          : state === 'manual'
            ? en ? 'Select and copy the text below, then paste in /fl mana team.' : '请复制下方文字，脱战后到 /fl mana team 粘贴。'
            : hidden ? en ? 'Whole fight · names hidden' : '复制整场战斗 · 已隐藏姓名'
              : en ? 'Whole fight · includes player names' : '复制整场战斗 · 含角色名'}
    </span>
    {payload && state === 'manual' && <textarea readOnly aria-label={en ? 'Mana data for addon' : '插件回蓝数据'}
      value={payload} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()} />}
  </div>
}

function ManaDetail({ entry, actor, r, seek, highlight }: {
  entry: ManaSource; actor: Actor; r: Roster; seek: Seek; highlight: boolean
}) {
  const [expanded, expand] = useState(false)
  const label = manaName(entry, actor)
  return <details className={'rs-expand' + (highlight ? ' rs-highlight' : '')}
    onToggle={(ev) => expand(ev.currentTarget.open)}>
    <summary className="rs-grid">
      <span title={label + ' · #' + entry.id}>
        <ChevronRight /><SourceIcon entry={entry} /><span>{label}</span>
      </span>
      <span>{fmt(entry.events.length)}</span><b>{fmt(entry.amount)}</b><span>{fmt(entry.waste)}</span>
    </summary>
    {expanded && <div className="rs-ticks">
      {entry.events.map((e, i) => <div className="rs-grid rs-log" key={i}>
        <TimeLink time={e.t} seek={seek} follow={actor} />
        <span data-raw="name" title={r.name(e.src)}>{r.name(e.src)}</span>
        <b>{fmt(e.amount)}</b><span>{fmt(e.waste)}</span>
      </div>)}
    </div>}
  </details>
}
function BuffDetail({ buff, actor, r, seek }: { buff: RegenWindow; actor: Actor; r: Roster; seek: Seek }) {
  const en = language()
  const label = manaName(buff)
  return <details className="rs-expand rs-buff">
    <summary className="rs-grid">
      <span title={label + ' · #' + buff.id}><ChevronRight /><SourceIcon entry={buff} /><span>{label}</span></span>
      <span>{buff.triggers || '—'}</span>
      <span>{buff.incomplete && '≈'}{buff.seconds.toFixed(1)} s</span>
      <b>{buff.observed ? fmt(buff.observed.rise) : '—'}
        {buff.observed && <small>{en ? 'Passive/other ' : '自然及其他 '}{fmt(buff.observed.unattributed)}</small>}
      </b>
    </summary>
    {buff.spans.map((span, i) =>
      <div className="rs-window" key={i}>
        <TimeLink time={span.first} seek={seek} follow={actor} />
        <span>– {clock(span.last, true)}</span>
        <span data-raw="name">{r.name(span.begin.src)}</span>
        {(span.missingStart || span.missingEnd) && <span>{en ? 'Partial window' : '起止不全'}</span>}
      </div>)}
    {buff.observed && <p className="rs-note">{en
      ? `Samples cover ${buff.observed.seconds.toFixed(1)}s. Logged gains account for up to ${fmt(buff.observed.rise - buff.observed.unattributed)} of the observed rises. The rest can include passive regen.`
      : `采样覆盖 ${buff.observed.seconds.toFixed(1)} 秒。已扣除与日志回蓝重叠的 ${fmt(buff.observed.rise - buff.observed.unattributed)} 点。未归因部分仍含自然回复。`}</p>}
    {buff.estimate && <p className="rs-note">{en
      ? 'Additional Spirit regen before overflow, estimated from starting Spirit and casting vs. idle time'
      : '按开战精神和施法状态估算的额外回蓝，未扣溢出'} · ≈{buff.estimate.map(fmt).join('–')}</p>}
  </details>
}

export function ManaPanel({ f, r, seek, demo, hidden, initial, back }: ReportProps & {
  demo: boolean; hidden: boolean; initial?: string; back?: () => void
}) {
  const en = language()
  const report = useMemo(() => manaReport(f), [f])
  const [who, choose] = useState(initial || f.recorder)
  const [spell, filter] = useState(0)
  const ranks = useMemo(() => manaRanking(report, spell), [report, spell])
  const chosen = who ? r.actors.get(who) : undefined
  const row = chosen ? report.members.find(m => m.actor.id === chosen.id) : ranks[0]?.member
  const outside = !!spell && !!row && !row.sources.some(s => s.id === spell)
  const total = report.sources.find((s) => s.id === spell) ?? report
  return <div className="rs-report rs-mana">
    <div className="rs-head">
      {back && <button onClick={back}><ArrowLeft />{en ? 'Back to player' : '返回成员'}</button>}
      <h2><Droplets />{en ? 'Mana gains' : '回蓝排行'}</h2>
      {!!report.sources.length && <div className="rs-mana-total">
        <strong>{fmt(total.amount)}</strong>
        <span>{en ? 'Overflow' : '溢出'} {fmt(total.waste)}</span>
      </div>}
      {!!report.sources.length && <select aria-label={en ? 'Rank by mana source' : '按回蓝来源排行'}
        value={spell} onChange={(e) => filter(+e.target.value)}>
        <option value={0}>{en ? 'All sources' : '全部回蓝来源'}</option>
        {report.sources.map((s) => <option key={s.id} value={s.id}>
          {manaName(s)} · {fmt(s.amount)}
        </option>)}
      </select>}
      {!!report.members.length && <ManaCopy key={currentLocale()} {...{ f, r, demo, hidden, report }} />}
    </div>
    {!report.tracked ? <p className="rs-empty">{en
      ? 'This older report has no mana details. Reimport the original combat log.'
      : '旧战报未保存回蓝明细，请重新导入原始战斗日志。'}</p> : !row && chosen ? <section className="rs-card rs-details">
        <div className="rs-title"><h3><Person r={r} actor={chosen} /></h3>
          {chosen.id === f.recorder && <span>{en ? 'Recorder' : '记录者'}</span>}
          {!!ranks.length && <button onClick={() => choose(undefined)}>{en ? 'View team' : '查看团队'}</button>}
        </div>
        <p className="rs-note">{en ? 'No mana gains were recorded for this player.' :
          chosen.id === f.recorder ? '本场未记录到你的回蓝。' : '本场未记录到这名成员的回蓝。'}</p>
      </section> : !row ? <p className="rs-empty">{en
      ? 'No mana gains or relevant buffs were recorded in this fight.'
      : '本场未记录到回蓝事件或相关增益。'}</p> : <>
      <div className="rs-columns">
        <section className="rs-card">
          <div className="rs-labels rs-left"><span>{en ? 'Recipient' : '获得法力的成员'}</span><span>{en ? 'Gained' : '实际回蓝'}</span><span>{en ? 'Overflow' : '溢出'}</span></div>
          <div className="rs-rows">
            {ranks.map(({ member, amount, waste }, i) => {
              const measured = !!member.sources.length
              return <Rank key={member.actor.id} index={measured ? i + 1 : undefined}
                amount={measured ? amount : undefined} total={ranks[0].amount} color={barColor(member.actor)}
                active={row === member} choose={() => choose(member.actor.id)} note={measured ? fmt(waste) : '—'}>
                <Person r={r} actor={member.actor} />
              </Rank>
            })}
          </div>
        </section>
        <section className="rs-card rs-details" key={row.actor.id}>
          <div className="rs-title">
            <h3><Person r={r} actor={row.actor} /></h3>
            {row.actor.id === f.recorder && <span>{en ? 'Recorder' : '记录者'}</span>}
            {outside && <span>{en ? 'No gains from this source · showing all sources' : '未获得该来源的回蓝，以下为全场明细'}</span>}
            <span>{en ? 'Logged gains' : '有效回蓝'} <b>{row.sources.length ? fmt(row.amount) : '—'}</b></span>
            <span>{en ? 'Overflow' : '溢出'} <b>{row.sources.length ? fmt(row.waste) : '—'}</b></span>
          </div>
          {row.observed && <div className="rs-facts rs-observed">
            <span>{en ? 'Total observed rises' : '法力回升总计'} <b>{fmt(row.observed.rise)}</b></span>
            <span>{en ? 'Passive & other' : '自然回蓝及其他'} <b>{fmt(row.observed.unattributed)}</b></span>
            <span>{en ? 'Sampled' : '采样覆盖'} {row.observed.seconds.toFixed(1)} s</span>
          </div>}
          <ManaCurve f={f} row={row} spell={outside ? 0 : spell} seek={seek} />
          {!!row.sources.length && <>
            <div className="rs-grid rs-labels">
              <span>{en ? 'Mana source' : '回蓝来源'}</span><span>{en ? 'Gains' : '次数'}</span>
              <span>{en ? 'Gained' : '实际回蓝'}</span><span>{en ? 'Overflow' : '溢出'}</span>
            </div>
            {row.sources.map((s) => <ManaDetail key={s.id} entry={s} actor={row.actor} r={r} seek={seek} highlight={spell === s.id} />)}
          </>}
          {!!row.buffs.length && <>
            <div className="rs-grid rs-labels rs-buff">
              <span>{en ? 'Buffs · excluded' : '增益 · 不计入排行'}</span><span>{en ? 'Starts' : '次数'}</span>
              <span>{en ? 'Uptime' : '持续'}</span><span>{en ? 'Rises' : '期间回升'}</span>
            </div>
            {row.buffs.map((b) => <BuffDetail key={b.id} buff={b} actor={row.actor} r={r} seek={seek} />)}
            <p className="rs-note">{en
              ? 'Buff windows can include other gains. A dash means insufficient data. Expand for timing and Spirit estimates.'
              : '增益期间可能同时有其他回复。横线表示数据不足。展开查看时间和精神回蓝估算。'}</p>
          </>}
          {!!row.gear.length && <div className="rs-gear">
            <h4>
              {en
                ? `Opening gear · +${row.gear.reduce((n, g) => n + g.mp5, 0)} MP5`
                : `开战装备 · 共 +${row.gear.reduce((n, g) => n + g.mp5, 0)} 每 5 秒回蓝`}
            </h4>
            {row.gear.map((g) => <div key={g.slot} title={'#' + g.id}>
              {gameIcon(g.icon) ? <img alt="" src={gameIcon(g.icon)} /> : g.slot >= 15 ? <Sword /> : <Gem />}
              <span>{manaGearName(g, en)}</span><b>+{g.mp5}</b>
            </div>)}
            <p className="rs-note">{en ? 'Item, enchant and oil stats only. The log does not separate passive regen by item.'
              : '含装备、附魔与法力之油属性。日志未逐件拆分被动回蓝，不计入有效回蓝排行。'}</p>
          </div>}
          {row.observed && <p className="rs-note">{en
            ? 'Passive & other excludes logged gains in each sample interval. It can include passive regen and misses gains offset by spending. Keep it separate from logged gains.'
            : '「自然回蓝及其他」已逐段扣除同期日志回蓝，仍含精神/装备回蓝，耗蓝也会抵消部分回升；法力回升总计与有效回蓝不能相加。'}</p>}
        </section>
      </div>
      <p className="rs-note">{en
        ? 'Only recorded mana gains count. Passive regeneration and overflow are excluded. Expand a source to replay each gain.'
        : '按日志记录的实际回蓝排序，不含自然回复和溢出。展开来源可逐次查看，点击时间跳转回放。'}</p>
    </>}
  </div>
}
