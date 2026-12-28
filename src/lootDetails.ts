import details from './gear/lootDetails.json' with { type: 'json' }
import extra from './gear/worn.json' with { type: 'json' }
import type { LootItem } from './loot.ts'
import { currentLocale, type Locale } from './locale.ts'

type Text = [cn: string, en: string, tw: string]
export type LootLine = {
  text: string
  right?: string
  tone?: 'normal' | 'muted' | 'gold' | 'green' | 'flavor' | 'header'
  gap?: boolean
}
export type LootFacts = {
  bind?: number
  requires?: number
  unique?: number
  limit?: number
  set?: number
  random?: boolean
  block?: number
  size?: number
  stack?: number
  profession?: [number, number]
  learn?: boolean
  quest?: number
  armor?: number
  durability?: number
  weapon?: [minimum: number, maximum: number, speed: number, dps: number]
  weaponModifier?: number
  ammoDps?: number
  school?: number
  classes?: string[]
  stats?: Record<string, number>
  effects?: [trigger: number, spell: number, milliseconds: number, charges?: number][]
}
export const lootFacts = details as unknown as {
  build: string
  items: Record<number, LootFacts>
  descriptions: Record<number, Text>
  limits: Record<number, Text>
  sets: Record<number, { name: Text; count: number; bonuses: [pieces: number, ...labels: Text][] }>
}

// Non-journal gear never contributes a boss link or a drop chance. Keep the
// extra records in compact rows and index them only when a member is opened.
type Wearable = LootFacts & { level: number; tw?: string }
const worn = extra as unknown as {
  build: string
  items: [number, Wearable][]
  sets: typeof lootFacts.sets
  descriptions: typeof lootFacts.descriptions
}
let byId: Map<number, Wearable> | undefined
export function wornFacts(id: number) {
  byId ??= new Map(worn.items)
  return byId.get(id)
}
export function gearFacts(id: number): LootFacts | undefined {
  return lootFacts.items[id] ?? wornFacts(id)
}
/** The same localized bonus text as the inspection tooltip, including non-journal sets. */
export function gearSet(id: number) {
  return lootFacts.sets[id] ?? worn.sets[id]
}
export function setBonusText(id: number, pieces: number) {
  // A separate six-piece Devout variant is missing from the inspection table.
  if (id === 1674 && pieces === 6) return currentLocale() === 'en'
    ? '5% chance to restore 200 mana on spellcast.'
    : currentLocale() === 'zh-TW' ? '施法時有 5% 機率恢復 200 點法力值。' : '施法时有 5% 的几率恢复 200 点法力值。'
  const set = gearSet(id)
  const index = currentLocale() === 'en' ? 2 : currentLocale() === 'zh-TW' ? 3 : 1
  return set?.bonuses.find(([n]) => n === pieces)?.[index] ?? ''
}
/** Source descriptions include restrictions such as terrain and limited target spells. */
export function gearEffectText(id: number) {
  const index = currentLocale() === 'en' ? 1 : currentLocale() === 'zh-TW' ? 2 : 0
  return gearFacts(id)?.effects?.flatMap(([, spell]) => {
    const words = lootFacts.descriptions[spell] ?? worn.descriptions[spell]
    return words?.[index] ? [words[index]] : []
  }).join(' ') ?? ''
}

// These are client SpellName records, useful for finding a drop even if its
// ItemSparse label is unavailable. Never substitute them for the item name.
const effectNames: Record<number, Text> = {
  1309241: ['聚焰护腿', 'Legwraps of Gathering Flame', '聚焰裹腿'],
  1309320: ['翁布里诺斯的左牙', 'Left Tusk of Umbrinoth', '奧里諾斯的左獠牙'],
  1309322: ['翁布里诺斯的右牙', 'Right Tusk of Umbrinoth', '奧里諾斯的右獠牙'],
  1309381: ['灰色德鲁伊驼鹿坐骑', 'Gray Druid Moose Mount', '灰色德魯伊麋鹿坐騎'],
}

export function lootAliases(id: number) {
  const f = lootFacts.items[id]
  if (!f) return ''
  const set = f.set ? lootFacts.sets[f.set].name : []
  const abilities = f.effects?.flatMap(([, spell]) => effectNames[spell] ?? []) ?? []
  return [...set, ...abilities].join('|')
}

// These are display values at the base level. A rating from a simulator is
// not a percentage, and flat damage and healing can be separate bonuses.
const names: Record<string, Text> = {
  3: ['敏捷', 'Agility', '敏捷'],
  4: ['力量', 'Strength', '力量'],
  5: ['智力', 'Intellect', '智力'],
  6: ['精神', 'Spirit', '精神'],
  7: ['耐力', 'Stamina', '耐力'],
  12: ['防御技能', 'Defense', '防禦技能'],
  38: ['攻击强度', 'Attack Power', '攻擊強度'],
  39: ['远程攻击强度', 'Ranged Attack Power', '遠程攻擊強度'],
  41: ['法术治疗', 'Healing', '法術治療'],
  42: ['法术伤害', 'Spell damage', '法術傷害'],
  43: ['每 5 秒回复法力值', 'Mana per 5 sec', '每 5 秒恢復法力'],
  45: ['法术伤害和治疗', 'Spell damage and healing', '法術傷害與治療'],
  46: ['每 5 秒回复生命值', 'Health per 5 sec', '每 5 秒恢復生命力'],
  47: ['法术穿透', 'Spell penetration', '法術穿透力'],
  48: ['格挡值', 'Block value', '格擋值'],
  50: ['额外护甲', 'Bonus armor', '額外護甲值'],
  51: ['火焰抗性', 'Fire Resistance', '火焰抗性'],
  52: ['冰霜抗性', 'Frost Resistance', '冰霜抗性'],
  54: ['暗影抗性', 'Shadow Resistance', '暗影抗性'],
  55: ['自然抗性', 'Nature Resistance', '自然抗性'],
  56: ['奥术抗性', 'Arcane Resistance', '秘法抗性'],
  83: ['武器伤害', 'Weapon damage', '武器傷害'],
  84: ['神圣法术伤害', 'Holy spell damage', '神聖法術傷害'],
  85: ['火焰法术伤害', 'Fire spell damage', '火焰法術傷害'],
  86: ['自然法术伤害', 'Nature spell damage', '自然法術傷害'],
  87: ['冰霜法术伤害', 'Frost spell damage', '冰霜法術傷害'],
  88: ['暗影法术伤害', 'Shadow spell damage', '暗影法術傷害'],
  89: ['奥术法术伤害', 'Arcane spell damage', '秘法法術傷害'],
  90: ['双手斧技能', 'Two-handed axes', '雙手斧技能'],
  91: ['双手锤技能', 'Two-handed maces', '雙手錘技能'],
  92: ['双手剑技能', 'Two-handed swords', '雙手劍技能'],
  93: ['单手斧技能', 'One-handed axes', '單手斧技能'],
  94: ['弓箭技能', 'Bows', '弓箭技能'],
  96: ['匕首技能', 'Daggers', '匕首技能'],
  98: ['拳套技能', 'Fist weapons', '拳套技能'],
  101: ['长柄武器技能', 'Polearms', '長柄武器技能'],
  100: ['锤类武器技能', 'Maces', '錘類武器技能'],
  103: ['剑类武器技能', 'Swords', '劍類武器技能'],
  112: ['草药学', 'Herbalism', '草藥學'],
  113: ['采矿', 'Mining', '採礦'],
  114: ['剥皮', 'Skinning', '剝皮'],
  117: ['钓鱼', 'Fishing', '釣魚'],
  119: ['火焰法术穿透', 'Fire spell penetration', '火焰法術穿透力'],
  121: ['冰霜法术穿透', 'Frost spell penetration', '冰霜法術穿透力'],
  124: ['所有抗性', 'All Resistances', '所有抗性'],
}
const chances: Record<string, Text> = {
  crit: ['爆击几率', 'Critical strike chance', '致命一擊機率'],
  hit: ['命中几率', 'Hit chance', '命中機率'],
  dodge: ['躲闪几率', 'Dodge chance', '閃躲機率'],
  parry: ['招架几率', 'Parry chance', '招架機率'],
  block: ['盾牌格挡几率', 'Shield block chance', '盾牌格擋機率'],
  haste: ['攻击和施法速度', 'Attack and casting speed', '攻擊與施法速度'],
  expertise: ['攻击被躲闪或招架的几率', 'Chance to be dodged or parried', '攻擊被閃躲或招架的機率'],
}
const targets: Text[] = [
  ['人形生物', 'Humanoids', '人形生物'], ['元素生物', 'Elementals', '元素生物'],
  ['恶魔', 'Demons', '惡魔'], ['亡灵', 'Undead', '不死族'],
  ['龙类', 'Dragonkin', '龍類'], ['巨人', 'Giants', '巨人'],
  ['野兽', 'Beasts', '野獸'], ['机械', 'Mechanical', '機械'],
]
const schools: Record<number, Text> = {
  1: ['神圣', 'Holy ', '神聖'], 2: ['火焰', 'Fire ', '火焰'],
  3: ['自然', 'Nature ', '自然'], 4: ['冰霜', 'Frost ', '冰霜'],
  5: ['暗影', 'Shadow ', '暗影'], 6: ['奥术', 'Arcane ', '秘法'],
}
const professions: Record<number, Text> = {
  129: ['急救', 'First Aid', '急救'], 164: ['锻造', 'Blacksmithing', '鍛造'],
  165: ['制皮', 'Leatherworking', '製皮'], 171: ['炼金术', 'Alchemy', '鍊金術'],
  182: names[112], 185: ['烹饪', 'Cooking', '烹飪'], 186: names[113],
  197: ['裁缝', 'Tailoring', '裁縫'], 202: ['工程学', 'Engineering', '工程學'],
  333: ['附魔', 'Enchanting', '附魔'], 356: names[117], 393: names[114], 2942: ['急救', 'First Aid', '急救'],
}
const classes: Record<string, Text> = {
  战士: ['战士', 'Warrior', '戰士'], 萨满: ['萨满祭司', 'Shaman', '薩滿'],
  术士: ['术士', 'Warlock', '術士'], 圣骑士: ['圣骑士', 'Paladin', '聖騎士'],
  潜行者: ['潜行者', 'Rogue', '盜賊'], 牧师: ['牧师', 'Priest', '牧師'],
  猎人: ['猎人', 'Hunter', '獵人'], 法师: ['法师', 'Mage', '法師'],
  德鲁伊: ['德鲁伊', 'Druid', '德魯伊'],
}
const bindings: Record<number, Text> = {
  1: ['拾取后绑定', 'Binds when picked up', '拾取後綁定'],
  2: ['装备后绑定', 'Binds when equipped', '裝備後綁定'],
  3: ['使用后绑定', 'Binds when used', '使用後綁定'],
  4: ['任务物品', 'Quest item', '任務物品'],
}
const triggers: Text[] = [
  ['使用', 'Use', '使用'], ['装备', 'Equip', '裝備'], ['击中时可能触发', 'Chance on hit', '擊中時可能觸發'],
]

export function lootDetails(item: Pick<LootItem, 'id' | 'original'>, locale: Locale = currentLocale()): LootLine[] {
  const f = gearFacts(item.id)
  const lines: LootLine[] = []
  if (!f) return lines
  const lang = locale === 'en' ? 1 : locale === 'zh-TW' ? 2 : 0
  const t = (...s: Text) => s[lang]
  const sep = t('，', ', ', '，')
  const lead = t('：', ': ', '：')
  if (item.original) {
    for (const [, spell] of f.effects ?? []) {
      if (effectNames[spell]) {
        lines.push({ text: t('效果名', 'Effect name', '效果名稱') + lead + effectNames[spell][lang], tone: 'gold' })
      }
    }
  }
  if (item.original && locale !== 'en') lines.push({ text: item.original, tone: 'muted' })
  if (item.original && item.id === 249523 && locale !== 'en') lines.push({
    text: locale === 'zh-TW' ? '中文名稱依配方效果翻譯。' : '中文名按配方效果翻译。',
    tone: 'muted',
  })
  const bind = f.bind && bindings[f.bind]?.[lang]
  const unique = f.limit || f.unique === -1
    ? t('装备唯一', 'Unique-Equipped', '裝備唯一')
    : f.unique ? t('唯一', 'Unique', '唯一') + (f.unique > 1 ? ' (' + f.unique + ')' : '') : ''
  if (bind || (unique && !f.limit)) lines.push({ text: [bind, !f.limit && unique].filter(Boolean).join(' · ') })
  if (f.limit) lines.push({ text: unique + lead + lootFacts.limits[f.limit][lang] + ' (1)' })
  if (f.size) lines.push({ text: f.size + t(' 格容量', ' slots', ' 格容量') })
  if (f.stack) lines.push({ text: t('最多堆叠 ', 'Stacks up to ', '最多堆疊 ') + f.stack })
  if (f.quest) lines.push({ text: t('可接受任务 ', 'Starts quest ', '可接受任務 ') + '#' + f.quest, tone: 'gold' })
  if (f.weapon) {
    const [min, max, speed, dps] = f.weapon
    const school = f.school ? schools[f.school]?.[lang] ?? '' : ''
    lines.push({
      text: min + ' – ' + max + ' ' + school + t('伤害', 'Damage', '傷害'),
      right: t('速度 ', 'Speed ', '速度 ') + speed.toFixed(2),
      gap: true,
    })
    lines.push({
      text: t('每秒伤害 ' + dps.toFixed(2), dps.toFixed(2) + ' damage per second', '每秒傷害 ' + dps.toFixed(2)),
      tone: 'muted',
    })
  }
  if (f.ammoDps) lines.push({
    text: t('每秒伤害提高 ' + f.ammoDps + ' 点', 'Adds ' + f.ammoDps + ' damage per second', '每秒傷害提高 ' + f.ammoDps + ' 點'),
    tone: 'green',
  })
  if (f.armor) lines.push({ text: f.armor + t(' 点护甲', ' Armor', ' 點護甲值'), gap: true })
  if (f.block) lines.push({ text: f.block + t(' 点格挡', ' Block', ' 點格擋') })
  const bonuses: string[] = []
  for (const [key, value] of Object.entries(f.stats ?? {})) {
    const amount = (value > 0 ? '+' : '') + value
    const stat = names[key]?.[lang]
    if (stat) {
      if (+key <= 7 || (+key >= 50 && +key <= 56) || +key === 124) lines.push({ text: amount + ' ' + stat })
      else bonuses.push(amount + ' ' + stat)
    } else if (chances[key]) {
      const pct = key === 'expertise' ? -value : value
      bonuses.push((pct > 0 ? '+' : '') + pct + '% ' + chances[key][lang])
    } else {
      const attack = +key < 133
      const target = targets[+key - (attack ? 125 : 133)]?.[lang]
      if (target) {
        const bonus = names[attack ? 38 : 42][lang]
        bonuses.push(amount + ' ' + t('对' + target + '的' + bonus, bonus + ' vs. ' + target, '對' + target + '的' + bonus))
      }
    }
  }
  if (f.random) lines.push({
    text: t('随机附加属性以实际掉落为准。', 'Random bonuses vary by drop.', '隨機附加屬性以實際掉落為準。'),
    tone: 'green',
  })
  if (f.profession) {
    const [skill, rank] = f.profession
    lines.push({ text: t('需要', 'Requires ', '需要') + professions[skill][lang] + (rank ? ' (' + rank + ')' : '') })
  }
  // ItemSparse 249523 on 1.60.1.71619 describes the learned enchant in
  // zhCN even though both the item and spell titles are in English.
  if (item.id === 249523 && f.learn) {
    lines.push({ text: t(
      '学会为双手近战武器永久附魔，使力量提高 25 点。',
      'Teaches you to permanently enchant a two-handed melee weapon with +25 Strength.',
      '學會為雙手近戰武器永久附魔，使力量提高 25 點。',
    ), tone: 'green' })
  } else if (f.learn && !f.profession) {
    lines.push({ text: t('使用后可学习', 'Use to learn', '使用後可學習'), tone: 'green' })
  }
  if (f.classes) lines.push({
    text: t('职业', 'Classes', '職業') + lead + f.classes.map((c) => classes[c]?.[lang]).join(t('、', ', ', '、')),
  })
  const durability = f.durability && t('耐久度 ', 'Durability ', '耐久度 ') + f.durability + ' / ' + f.durability
  const required = f.requires && t('需要等级 ', 'Requires level ', '需要等級 ') + f.requires
  if (durability || required) lines.push({ text: [durability, required].filter(Boolean).join(' · '), tone: 'muted', gap: true })
  if (bonuses.length) lines.push({ text: bonuses.join(t('，', ', ', '，')), tone: 'green', gap: true })
  for (const [trigger, spell, cd, count] of f.effects ?? []) {
    const content = (lootFacts.descriptions[spell] ?? worn.descriptions[spell])?.[lang]
    if (!content) continue
    lines.push({ text: triggers[trigger][lang] + lead + content, tone: 'green', gap: true })
    const limits: string[] = []
    if (count) limits.push(t('可使用 ' + count + ' 次', count + ' charges', '可使用 ' + count + ' 次'))
    if (cd > 0) {
      const duration = cd % 86400000 === 0 ? cd / 86400000 + t(' 天', cd === 86400000 ? ' day' : ' days', ' 天')
        : cd % 3600000 === 0 ? cd / 3600000 + t(' 小时', ' hr', ' 小時')
        : cd % 60000 === 0 ? cd / 60000 + t(' 分钟', ' min', ' 分鐘')
        : cd < 1000 ? cd + t(' 毫秒', ' ms', ' 毫秒')
        : cd / 1000 + t(' 秒', ' sec', ' 秒')
      limits.push(t('冷却时间 ', 'Cooldown ', '冷卻時間 ') + duration)
    }
    if (limits.length) lines.push({ text: limits.join(sep), tone: 'muted' })
  }
  const set = f.set && (lootFacts.sets[f.set] ?? worn.sets[f.set])
  if (set) {
    lines.push({
      text: set.name[lang],
      right: set.count + t(' 件套', ' pieces', ' 件套'),
      gap: true,
      tone: 'gold',
    })
    for (const [pieces, ...bonus] of set.bonuses) {
      lines.push({ text: pieces + t(' 件', ' pieces', ' 件') + lead + bonus[lang] })
    }
  }
  return lines
}
