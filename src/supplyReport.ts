import { currentLocale, t } from './locale.ts'
import { traditional } from './traditional.ts'
import { spellLabels } from './spellLabels.ts'
import { fightName, fmt, type Roster } from './analysis.ts'
import type { Query } from './finder.ts'
import type { Fight } from './model.ts'
import {
  flaskSeconds,
  flaskSpells,
  supplyAliases,
  supplyName as canonical,
  supplyKinds,
  type SupplyKind,
} from './supplyCatalog.ts'
import {
  buffEvidence,
  kindsOf,
  openingCount,
  openingRoster,
  teamSupplies,
  timeLabel,
  useGroup,
  type MemberSupplies,
  type ItemUse,
  type UseGroup,
} from './supplies.ts'

/** In Traditional Chinese by the client, unless the spell is called otherwise than the item. Every
 * mana potion casts 「恢复法力」. */
export function supplyName(id: number, en: boolean) {
  const name = canonical(id, en)
  if (en || currentLocale() !== 'zh-TW') return name
  const [spell, taiwan] = spellLabels(id)
  return (spell === name && taiwan) || traditional(name)
}

export const labels = {
  opening: ['开战已带', 'At pull'],
  applied: ['战中获得', 'Gained'],
  partial: ['仅见变化', 'Partial'],
  cast: ['使用成功', 'Cast'],
  effect: ['仅见效果', 'Effect only'],
  prep: ['战前施放成功', 'Pre-pull cast'],
}
function resourceName(power: number | undefined, en: boolean) {
  const names: Record<number, string[]> = {
    0: ['法力', 'Mana'],
    1: ['怒气', 'Rage'],
    3: ['能量', 'Energy'],
  }
  return names[power ?? -1]?.[+en] ?? (en ? 'Resource' : '资源')
}
/** What the raid had on at the pull, as one line for the chat. It counts and names nobody. */
export function prepLine(f: Fight, rows: MemberSupplies[], en: boolean) {
  const counts = kindsOf(f, rows).flatMap((kind) => {
    const known = kind === 'team' ? [] : openingRoster(rows, kind)
    return known.length ? [`${supplyKinds[kind][+en]} ${openingCount(known, kind)}/${known.length}`] : []
  })
  if (!counts.length) return ''
  return t(fightName(f, en)) + (en ? ' at the pull: ' : ' 开战准备：') + counts.join(en ? ', ' : ' · ')
}
export function caption(u: ItemUse, en: boolean) {
  const effects: string[] = []
  if (u.evidence === 'prep' && u.t === 0)
    effects.push(en ? 'Same millisecond, logged before pull' : '与开怪同一毫秒，施放记录在前')
  if (u.resource != null)
    effects.push(
      '+' +
        fmt(u.resource) +
        ' ' +
        (en ? resourceName(u.power, en).toLowerCase() : resourceName(u.power, en)),
    )
  if (u.waste) effects.push(fmt(u.waste) + (en ? ' wasted' : ' 溢出'))
  if (u.ticks) effects.push(u.ticks + (en ? ' mana ticks' : ' 跳回蓝'))
  if (u.heal != null) effects.push('+' + fmt(u.heal) + (en ? ' HP' : ' 生命'))
  if (u.overheal) effects.push(fmt(u.overheal) + (en ? ' overheal' : ' 过量'))
  if (u.cost) effects.push('−' + fmt(u.cost) + (en ? ' HP' : ' 生命'))
  if (u.end != null) effects.push((en ? 'Ended ' : '结束 ') + timeLabel(u.end))
  return effects.join(' · ')
}
const prep = ['flask', 'elixir', 'food', 'world'] as const
const startsWith = (m: MemberSupplies, k: SupplyKind) =>
  m.buffs.filter((b) => b.kind === k && b.status === 'opening')

// One record per visible use. A row with no timestamp preserves a visible
// member's preparation without fabricating an item or time.
export function suppliesTable(
  rows: MemberSupplies[],
  uses: ItemUse[],
  name: (id: string) => string,
  en: boolean,
) {
  const text = (zh: string, eng: string) => (en ? eng : zh)
  const header = [
    text('成员', 'Member'),
    text('开战快照', 'Pull snapshot'),
    ...prep.map((k) => supplyKinds[k][+en]),
    text('合剂开场依据', 'Flask evidence at pull'),
    text('团辅记录（全程）', 'Raid buffs seen (full pull)'),
    text('相对开怪秒数', 'Seconds from pull'),
    text('依据', 'Evidence'),
    text('用途', 'Category'),
    text('物品或效果', 'Item or effect'),
    text('技能 ID', 'Spell ID'),
    text('资源', 'Resource'),
    text('有效回复', 'Resource gained'),
    text('溢出', 'Wasted'),
    text('有效治疗', 'Healing'),
    text('过量治疗', 'Overhealing'),
    text('生命消耗', 'HP cost'),
    text('移除秒数', 'Removed at (s)'),
  ]
  const table: (string | number | undefined)[][] = [header]
  for (const m of rows) {
    const who = m.actor.id
    const known = !!m.actor.opening
    const label = (list: MemberSupplies['buffs']) =>
      list.map((b) => supplyName(b.id, en)).join(' / ') || text('未见', 'Unobserved')
    const intro = [
      name(who),
      known ? text('有', 'Present') : text('缺失', 'Missing'),
      ...prep.map((k) => {
        const buffs = startsWith(m, k)
        return known || buffs.length ? label(buffs) : text('未知', 'Unknown')
      }),
      startsWith(m, 'flask')
        .map((b) => '#' + b.id + ' · ' + buffEvidence(b, en))
        .join(' / '),
      label(m.buffs.filter((b) => b.kind === 'team')),
    ]
    const selected = uses.filter((u) => u.who === who)
    if (!selected.length) table.push([...intro, ...Array(header.length - intro.length).fill('')])
    for (const u of selected)
      table.push([
        ...intro,
        +u.t.toFixed(3),
        u.evidence === 'prep' && u.t === 0
          ? text('战前施放成功（与开怪同毫秒）', 'Pre-pull cast (same millisecond)')
          : labels[u.evidence][+en],
        supplyKinds[u.kind][+en],
        supplyName(u.id, en),
        u.id,
        u.resource == null ? '' : resourceName(u.power, en),
        u.resource,
        u.waste,
        u.heal,
        u.overheal,
        u.cost,
        u.end == null ? undefined : +u.end.toFixed(3),
      ])
  }
  // The first cell in data rows is a literal (possibly anonymized) player name.
  if (!en && currentLocale() === 'zh-TW')
    return table.map((row, i) => row.map((v, j) =>
      typeof v === 'string' && (!i || j) ? traditional(v) : v,
    ))
  return table
}
const checks: Record<(typeof prep)[number], RegExp> = {
  flask: /(?<!爆发)合剂|(?<!爆發)合劑|精煉藥劑|\bflasks?\b/i,
  elixir: /药剂|(?<!精煉)藥劑|\belixirs?\b/i,
  food: /食物|吃饭|进食|吃飯|進食|\bfood\b|well fed/i,
  world: /世界增益|世界buff|world buffs?/i,
}
const groups: Record<UseGroup, RegExp> = {
  burst:
    /爆發藥|爆發合劑|爆发药|爆发合剂|狂乱药|爆发水|法术爆破|offensive pot|burst pot|frenzy pot|spellblasting pot/i,
  health: /血藥|紅藥|治療藥|血药|红药|治疗药|回血药|回春药|health pot|healing pot|rejuvenation pot/i,
  mana: /藍藥|回藍藥|藍水|法力藥|蓝药|回蓝药|法力药|mana pot/i,
  rune: /符文(?!风暴)|\b(?:dark |demonic )?runes?\b/i,
  flask: checks.flask,
  utility: /治疗石|糖吃|吃糖|法力宝石|防护药|\bhealthstones?\b|mana gem|protection pot/i,
}

// Called with a masked roster for both the local answer and the optional
// model preview. Never include roles, judgments, raw log names or actor IDs.
export function supplyAnswer(
  f: Fight,
  r: Roster,
  question: string,
  who: string[],
  query: Query,
  en: boolean,
) {
  const text = (zh: string, eng: string) => (en ? eng : zh)
  const all = /消耗品|消耗情况|补给|消耗情況|補給|consumables?|supplies/i.test(question)
  const lower = question.toLowerCase()
  const ids = new Set([...question.matchAll(/#(\d+)/g)].map((m) => +m[1]))
  const namedIds = flaskSpells.filter((id) => ids.has(id))
  const specific = namedIds.length
    ? namedIds
    : flaskSpells.filter((id) =>
        [canonical(id, false), canonical(id, true), ...(supplyAliases[id] ?? [])].some((name) =>
          lower.includes(name.toLowerCase()),
        ),
      )
  const asksFor = (k: (typeof prep)[number] | UseGroup) => k === 'flask' && specific.length > 0
  const matches = (id: number) => !specific.length || specific.includes(id)
  const wanted = prep.filter((k) => checks[k].test(question) || asksFor(k))
  const opening =
    wanted.length > 0 ? wanted : all || /开怪准备|开战准备|開怪準備|開戰準備|pull prep/i.test(question) ? prep : []
  const kinds = (Object.keys(groups) as UseGroup[]).filter(
    (k) => groups[k].test(question) || asksFor(k),
  )
  const usage = kinds.length > 0 || all || /药水|喝药|用药|吃药|藥水|喝藥|用藥|吃藥|\bpot(?:ion)?s?\b/i.test(question)
  if (!usage && !opening.length) return ''
  const rows = teamSupplies(f).filter((m) => !who.length || who.includes(m.actor.id))
  const readable = rows.filter((m) => m.actor.opening)
  const out: string[] = []
  const members = (group: MemberSupplies[]) =>
    group.map((m) => r.name(m.actor.id)).join(en ? ', ' : '、')
  if (opening.length) {
    out.push(
      text('可读开战快照 ', 'Readable pull snapshots ') + readable.length + ' / ' + rows.length,
    )
    for (const k of opening) {
      const known = openingRoster(rows, k)
      if (!known.length) continue
      const relevant = (m: MemberSupplies) =>
        startsWith(m, k).filter((b) => k !== 'flask' || matches(b.id))
      const absent = known.filter((m) => !relevant(m).length)
      const count = known.length - absent.length
      const inferred = known.filter((m) =>
        relevant(m).some((b) => b.origin === 'aura' || b.origin === 'previous'),
      )
      const label = asksFor(k)
        ? specific.map((id) => supplyName(id, en)).join(' / ')
        : supplyKinds[k][+en]
      out.push(
        label +
          ' · ' +
          count +
          ' / ' +
          known.length +
          (inferred.length
            ? text(' · 快照 ', ' · Snapshots ') +
              (count - inferred.length) +
              text(' · 推定 ', ' · Inferred ') +
              inferred.length
            : '') +
          (absent.length
            ? text(' · 开场未见 ', ' · Unobserved at pull for ') + members(absent)
            : ''),
      )
      if (k === 'flask') {
        for (const m of who.length || specific.length ? known : inferred)
          for (const b of relevant(m))
            out.push(
              [r.name(m.actor.id), supplyName(b.id, en), '#' + b.id, buffEvidence(b, en)].join(
                ' · ',
              ),
            )
      }
    }
    if (readable.length !== rows.length)
      out.push(
        text('缺快照，其余未见项目未知 · ', 'Unknown (missing snapshot) for unobserved buffs · ') +
          members(rows.filter((m) => !m.actor.opening)),
      )
  }
  if (usage) {
    const list = rows
      .flatMap((m) => m.uses)
      .filter(
        (u) =>
          (u.evidence !== 'prep' || query.from == null || query.from < 0) &&
          u.t >= (query.from ?? -flaskSeconds) &&
          u.t <= (query.to ?? f.duration) &&
          (u.kind !== 'flask' || matches(u.id)) &&
          (!kinds.length || kinds.includes(useGroup(u.kind))),
      )
      .sort((a, b) => a.t - b.t)
    out.push(
      text('使用记录 ', 'Recorded uses ') +
        list.length +
        (list.length > 40 ? text(' · 仅列前 40 条', ' · First 40 shown') : ''),
    )
    for (const u of list.slice(0, 40))
      out.push(
        [
          u.evidence === 'prep' && u.t === 0 ? '' : timeLabel(u.t, true),
          r.name(u.who),
          supplyName(u.id, en),
          labels[u.evidence][+en],
          caption(u, en),
        ]
          .filter(Boolean)
          .join(' · '),
      )
  }
  return out.join('\n')
}
