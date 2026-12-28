// Use the same per-recipient receipts as the event finder. The caller supplies an
// anonymized roster. Never echo user-supplied combat log text in this summary.
import { clock, fmt, type Roster } from './analysis.ts'
import type { Query } from './finder.ts'
import { manaGearName, manaName, manaReport } from './mana.ts'
import { evidenceName, evidenceStatus } from './manaEvidence.ts'
import type { Actor, Fight, LogEvent } from './model.ts'

const asked = /回[蓝藍](?![药藥])|法力(?:回复|回復|恢复|恢復|返[还還]|溢出)|[圣聖]光[连連][祷禱]|[刹剎]那洞[见見]|[蓝藍][龙龍](?:光[环環]|[饰飾]品)|\b(?:mana (?:gains?|regen\w*|returns?|restored|overflow)|litany of light|sudden insight)\b/i
export function manaAnswer(f: Fight, r: Roster, q: Query, question: string, selected: Actor[], events: LogEvent[], en: boolean) {
  if (!asked.test(question)) return ''
  const text = (zh: string, us: string) => en ? us : zh
  if (!f.mana) return text('这份旧战报缺少回蓝明细，请重新导入原始战斗日志。', 'Reimport the original log for mana details.')
  if (q.kind && !['all', 'mana'].includes(q.kind))
    return text('当前筛选的事件类型不含回蓝。请切到「回蓝明细」，或在「增益」里直接点「查看全部回蓝」。',
      'This event type excludes mana gains. Choose Mana gains, or use All gains from the buff filter.')
  let recipients = selected
  if (q.dst) recipients = selected.filter((a) => a.id === q.dst)
  else if (q.src && !q.who && !q.credit) recipients = []
  if (!recipients.length && !q.src && !q.dst && /我的|我这场|我這場|\bmy\b/i.test(question)) {
    recipients = r.team.filter((a) => a.id === f.recorder)
    if (!recipients.length) return text('本场无法确定记录者，请先在上方选择目标成员。', 'No recorder was identified. Select a recipient.')
  }
  const one = recipients.length === 1 ? recipients[0] : undefined
  const allowed = new Set(recipients.map((a) => a.id))
  const groups = new Map<number, { count: number; amount: number; waste: number; ticks: number; first: number }>()
  let amount = 0, waste = 0, count = 0
  for (const e of events) {
    if (e.kind !== 'mana' || !e.spellId || (allowed.size && !allowed.has(e.dst))) continue
    const s = groups.get(e.spellId) ?? { count: 0, amount: 0, waste: 0, ticks: 0, first: e.t }
    s.count++
    s.ticks += Number(!!e.periodic)
    s.amount += e.amount ?? 0
    s.waste += e.excess ?? 0
    amount += e.amount ?? 0
    waste += e.excess ?? 0
    count++
    groups.set(e.spellId, s)
  }
  const totals = (n: number, gain: number, lost: number) =>
    fmt(n) + text(' 次 · 有效回蓝 ', ' events · Effective mana ') + fmt(gain) + text(' · 溢出 ', ' · Overflow ') + fmt(lost)
  const scope = one ? r.name(one.id) : text('当前筛选', 'Current selection')
  const lines = [scope + ' · ' + clock(q.from ?? 0, true) + '–' + clock(q.to ?? f.duration, true),
    count ? totals(count, amount, waste) : text('当前筛选条件下没有匹配的回蓝记录。', 'No matching mana gains.')]
  for (const [id, s] of [...groups].sort((a, b) => b[1].amount - a[1].amount)) {
    const name = manaName({ id, name: '' }, one)
    lines.push(clock(s.first, true) + '  ' + name + (name === '#' + id ? '' : ' #' + id) + ' · ' +
      totals(s.count, s.amount, s.waste) + (s.ticks ? text(' · 周期 ', ' · Ticks ') + s.ticks : ''))
  }
  if (q.src) lines.push(text('当前限定了来源；点「查看全部回蓝」可把队友和图腾给的回蓝一起算进来。',
    'The source is filtered. All gains also includes effects from other players.'))
  // A whole-fight absence or a buff duration cannot be stated for a narrowed event list.
  const full = !q.src && !q.credit && !q.spell && !q.free && !q.mode && !q.amount &&
    !q.from && (q.to == null || q.to >= f.duration)
  if (full && one) {
    const row = manaReport(f).members.find((m) => m.actor.id === one.id)
    if (row && (row.buffs.length || row.mechanisms.length || row.gear.length)) {
      lines.push(text('其他机制 · 不计入有效回蓝', 'Other evidence · excluded from effective mana'))
      for (const b of row.buffs)
        lines.push(manaName(b, one) + ' · ' + (b.incomplete ? '≈' : '') + +b.seconds.toFixed(1) + text(' 秒', ' s'))
      for (const g of row.gear)
        lines.push(manaGearName(g, en) + text(' · 每 5 秒 +', ' · MP5 +') + g.mp5)
      for (const m of row.mechanisms)
        lines.push(evidenceName(m) + ' · ' + evidenceStatus(m))
    }
  }
  if (!one) lines.push(text('选中具体某名成员后，可同时核对他的套装、天赋与回蓝增益。', 'Select a recipient to check sets, talents and mana buffs.'))
  return lines.join('\n')
}
