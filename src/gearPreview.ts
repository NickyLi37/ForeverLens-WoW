import type { TalentPlan } from './plans.ts'
import { routeFor, routeText } from './best.ts'
import { gameIcon } from './art.ts'
import { currentLocale, type Locale } from './locale.ts'
import { traditional } from './traditional.ts'
import { item, enchantName, expectsEnchant, type TalentNode } from './loadout.ts'
import { displayLoot } from './loot.ts'
import { lootRow } from './lootData.ts'
import { gearFacts, lootDetails, wornFacts, type LootLine } from './lootDetails.ts'
import type { PreviewItem } from './LootTooltip.tsx'
import type { Actor } from './model.ts'
import tips from './gear/talentTips.json' with { type: 'json' }

type TalentRow = [spell: number, taiwan: string, ...ranks: [string, string, string][]]
let talentIndex: Map<number, TalentRow> | undefined
const local = (locale: Locale, cn: string, en: string) =>
  locale === 'en' ? en : locale === 'zh-TW' ? traditional(cn) : cn

/** Stationary item facts and opening-pull data are deliberately kept separate. */
export function equipmentPreview(id: number, locale: Locale = currentLocale(), actor?: Actor, index = -1): PreviewItem {
  const en = locale === 'en'
  const t = (cn: string, english: string) => local(locale, cn, english)
  const snapshot = actor?.gear?.[index]
  const gear = snapshot?.id === id ? snapshot : undefined
  const base = item(id)
  const drop = lootRow(id)
  const f = drop ? undefined : wornFacts(id)
  const level = drop?.[5] ?? f?.level ?? 0
  const display = drop ? displayLoot(drop, locale) : base ? displayLoot([
    id, base.zh || null, base.en, f?.tw || (base.zh ? traditional(base.zh) : null),
    base.quality, level, base.type, 0, base.icon, Math.floor(base.kind / 100), base.kind % 100,
  ], locale) : undefined
  const result: PreviewItem = display ?? {
    id, name: '#' + id, terms: '#' + id, quality: 1, icon: '', group: 'gear', slot: '', level: 0,
  }
  const lines = lootDetails(result, locale)
  if (!lines.length && f && base?.type === 4) lines.push({
    text: t('衬衣 · 无战斗属性', 'Shirt · No combat attributes'), tone: 'muted',
  })
  if (!lines.length) lines.push({
    text: t('离线资料暂缺，请以游戏内物品为准。', 'No offline attributes available. Check the item in game.'),
    tone: 'muted',
  })
  if (gear?.ilvl) {
    result.level = gear.ilvl
    if (level && level !== gear.ilvl) lines.unshift({
      text: t('下列基础属性按装等 ' + level + ' 展示。', 'Base attributes shown at item level ' + level + '.'),
      tone: 'gold',
    })
  }
  if (gear?.enchant || gear?.temp || (gear && expectsEnchant(index, id))) {
    if (gear.enchant) lines.push({
      text: t('附魔 · ', 'Enchant · ') + enchantName(gear.enchant, en, locale), tone: 'green', gap: true,
    })
    else if (expectsEnchant(index, id)) lines.push({ text: t('未附魔', 'No enchant'), tone: 'gold', gap: true })
    if (gear.temp) lines.push({
      text: t('开战时的临时附魔 · ', 'Temporary enchant at pull · ') + enchantName(gear.temp, en, locale), tone: 'green',
    })
  }
  const set = gearFacts(id)?.set
  if (set && actor?.gear) {
    const n = actor.gear.filter((g) => g.id && (gearFacts(g.id)?.set ?? item(g.id)?.set) === set).length
    lines.push({ text: t('开战时已穿戴 ' + n + ' 件', 'Pieces equipped at pull · ' + n), tone: 'gold' })
  }
  const route = routeFor(id, locale)
  if (route) lines.push({ text: routeText(route, locale), tone: 'gold', gap: true })
  return { ...result, lines }
}

export function talentPreview(n: TalentNode, locale: Locale = currentLocale(), plan?: TalentPlan): PreviewItem {
  talentIndex ??= new Map((tips as TalentRow[]).map((row) => [row[0], row]))
  const data = talentIndex.get(n.spell)
  const lang = locale === 'en' ? 1 : locale === 'zh-TW' ? 2 : 0
  const t = (cn: string, en: string) => local(locale, cn, en)
  const name = lang === 2 && data?.[1] ? data[1] : t(n.zh || n.en, n.en)
  const lines: LootLine[] = []
  function describe(rank: number, next: boolean) {
    const value = data?.[1 + rank]
    if (!Array.isArray(value) || !value[lang]) return
    if (next) lines.push({ text: t('下一等级 ', 'Next rank ') + rank, tone: 'gold', gap: true })
    lines.push({ text: value[lang], tone: next ? 'muted' : 'normal' })
  }
  if (plan) {
    const step = plan.path.get(n.node)
    const range = step && (step.first === step.last ? String(step.first) : step.first + '–' + step.last)
    lines.push({ text: step
      ? t('第 ' + range + ' 点，投入 ' + n.rank + ' 点', (n.rank === 1 ? 'Point ' : 'Points ') + range + ' · Spend ' + n.rank)
      : t('这套方案不点此天赋', 'Skip this talent in this build'), tone: step ? 'gold' : 'muted' })
    if (n.row) lines.push({ text: t('本系先投入 ' + (n.row * 5) + ' 点', 'Requires ' + (n.row * 5) + ' points in this tree'), tone: 'muted' })
    for (const parent of plan.parents.get(n.node) ?? []) {
      const title = talentPreview(parent, locale).name
      lines.push({ text: t('先点满', 'Requires ') + title + ' ' + parent.max + '/' + parent.max, tone: 'muted' })
    }
    for (let rank = 1; rank <= n.max; rank++) {
      const value = data?.[1 + rank]
      if (!Array.isArray(value) || !value[lang]) continue
      const label = t('等级 ', 'Rank ') + rank + (rank === n.rank ? t(' · 推荐', ' · Recommended') : '')
      lines.push({ text: label, tone: rank === n.rank ? 'gold' : 'muted', gap: true }, { text: value[lang], tone: 'normal' })
    }
  } else {
    if (n.rank) describe(n.rank, false)
    if (n.rank < n.max) describe(n.rank + 1, true)
  }
  lines.push({ text: t('实际数值会随角色属性变化。', 'Values can change with your stats.'), tone: 'muted', gap: true })
  return {
    id: n.spell, name, terms: name, group: 'other', spell: true, quality: n.rank ? 2 : 1,
    icon: gameIcon(n.icon), level: 0, lines,
    slot: t('等级 ', 'Rank ') + n.rank + '/' + n.max + ' · ' + t('第 ' + (n.row + 1) + ' 层', 'Tier ' + (n.row + 1)),
  }
}
