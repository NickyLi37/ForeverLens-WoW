import { useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight, Check, ChevronRight, Copy, Download, Play, Target } from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { EnemyPortrait } from './EnemyPortrait.tsx'
import { abilityName } from './abilityNames.ts'
import { barColor, clock, exportRoster, fmt, summarize, type Roster } from './analysis.ts'
import { csvName, downloadCsv } from './csv.ts'
import { KeepNames, useKeepNames } from './KeepNames.tsx'
import { language } from './locale.ts'
import { manaRanking, manaReport, manaTable, manaTransfer, type ManaReport } from './mana.ts'
import { ManaTeam, SourceFilter } from './ManaTeam.tsx'
import { manaTerms } from './manaTerms.ts'
import { MemberMana } from './MemberMana.tsx'
import type { Actor, Fight } from './model.ts'
import { Person } from './Person.tsx'
import { ResourceSwitch } from './ResourceSwitch.tsx'
import { monsterTargets, teamProfile, type DamageTarget } from './summary.ts'
import type { Seek } from './watch.ts'

type ReportProps = { f: Fight; r: Roster; seek: Seek }
const percent = (n: number, total: number) => total ? (100 * n / total).toFixed(1) + '%' : '—'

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

// The choice outlives a change of the fight.
let healersOnly = false

function useManaCopy(f: Fight, r: Roster, report: ManaReport, demo: boolean, hidden: boolean) {
  const names = useKeepNames(hidden)
  const who = useMemo(() => exportRoster(f, r, names.keep), [f, r, names.keep])
  const payload = manaTransfer(f, who, report, demo)
  // Whatever changes the text also ends what is said about the last copy.
  const [last, remember] = useState<{ payload: string; failed: boolean }>()
  const state = !payload || last?.payload !== payload ? '' : last.failed ? 'manual' : 'copied'
  async function copy() {
    if (!payload) return
    try {
      await navigator.clipboard.writeText(payload)
      remember({ payload, failed: false })
    } catch {
      remember({ payload, failed: true })
    }
  }
  return { names, who, payload, state, copy } as const
}

/** 补给与回蓝 · 回蓝: who gained how much from what, then one member in time. */
export function ManaPanel({ f, r, seek, demo, hidden, initial, open, back }: ReportProps & {
  demo: boolean; hidden: boolean; initial?: string
  open: (page: 'supplies' | 'mana') => void; back?: () => void
}) {
  const en = language()
  const report = useMemo(() => manaReport(f), [f])
  const [who, choose] = useState(initial || f.recorder)
  const [spell, filter] = useState(0)
  const [healing, heal] = useState(!initial && healersOnly)
  const { names, who: written, payload, state, copy } = useManaCopy(f, r, report, demo, hidden)
  const ranks = useMemo(() => manaRanking(report, spell), [report, spell])
  // Whoever healed more than he hit, as in a report without names.
  const healers = useMemo(() => {
    const { rows } = summarize(f)
    return ranks.filter(({ member }) => {
      const row = rows.get(member.actor.id)
      return !!row && row.heal > row.damage
    })
  }, [f, ranks])
  const mixed = healers.length > 0 && healers.length < ranks.length
  const listed = healing && mixed ? healers : ranks
  const total = report.sources.find((s) => s.id === spell) ?? report
  // Only a member asked for by name is shown without a row of his own.
  const without = who && who === initial && !report.members.some((m) => m.actor.id === who)
    ? r.actors.get(who) : undefined
  const row = without ? undefined : (listed.find((m) => m.member.actor.id === who) ?? listed[0])?.member
  const transferable = report.members.some((m) => m.sources.length || m.buffs.length)
  const note = !!report.members.length && !report.sources.length
    ? en ? 'No explicit mana gains were logged' : '未记录到直接回蓝事件'
    : transferable && !payload && (en ? 'Too large for the addon. Use the CSV.' : '本场超出插件容量，可导出 CSV')
  return <div className="mana-page">
    <div className="resource-bar">
      {back && <button className="resource-back" onClick={back}><ArrowLeft />{en ? 'Back to player' : '返回成员'}</button>}
      <ResourceSwitch page="mana" open={open} />
      {!!report.sources.length && <p>
        {manaTerms.gained[+en]} <strong>{fmt(total.amount)}</strong>
        <span>{manaTerms.waste[+en]} <b>{fmt(total.waste)}</b></span>
      </p>}
      {!!report.members.length && <div className="resource-export">
        <KeepNames {...names} en={en} />
        <button onClick={() => downloadCsv(csvName(en ? 'Mana' : '回蓝', f, names.keep), manaTable(written, report))}>
          <Download />CSV
        </button>
        {transferable && <button className="primary" disabled={!payload} onClick={copy}>
          <Copy />{en ? 'Copy to addon' : '复制到插件'}
        </button>}
      </div>}
    </div>
    {(!!report.sources.length || note || state) && <div className="resource-bar">
      {!!report.sources.length && <SourceFilter report={report} spell={spell} choose={filter} />}
      <p role="status">
        {state ? <>
          {state === 'copied' && <Check />}
          <span>
            {state === 'manual'
              ? en ? 'Copy the text below' : '请复制下方文字'
              : names.keep
                ? en ? 'Copied with names' : '已复制，含姓名'
                : en ? 'Copied without names' : '已复制，不含姓名'}
            {en ? ' · After combat, paste it in ' : ' · 脱战后在游戏里输入 '}
            <b>/fl mana team</b>
            {!en && ' 粘贴'}
          </span>
        </> : note}
      </p>
      {state === 'manual' && <textarea readOnly aria-label={en ? 'Mana data for the addon' : '插件回蓝数据'}
        value={payload} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()} />}
    </div>}
    {!report.tracked ? <p className="rs-empty">{en
      ? 'Import the original log again for mana details.'
      : '旧战报没有回蓝明细，请重新导入原始日志。'}</p>
    : !row && !without ? <p className="rs-empty">{en
      ? 'No mana gains, buffs or samples in this fight.'
      : '本场没有回蓝记录、相关增益或蓝量采样。'}</p>
    : <div className="mana-columns">
      {!!listed.length && <ManaTeam {...{ r, report, spell, selected: row, choose }} rows={listed}
        healers={mixed ? healing : undefined} heal={(on) => heal((healersOnly = on))} />}
      {row ? <MemberMana key={row.actor.id} {...{ f, r, row, spell, seek }} />
      : <section className="mana-card mana-member">
        <header><h3><Person r={r} actor={without!} /></h3></header>
        <p className="mana-none">{en ? 'No mana was recorded for this player.' : '本场没有这名成员的蓝量记录。'}</p>
      </section>}
    </div>}
  </div>
}
