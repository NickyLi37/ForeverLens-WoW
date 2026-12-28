// Forever combat spells, not a whitelist. Unknown mana effects are still recorded by the parser.
// A talent, its listener and the resulting ENERGIZE often have three different IDs.
import { supplyInfo, isManaItem } from './supplyCatalog.ts'

export type ManaKind = 'talent' | 'set' | 'gear' | 'ability' | 'team' | 'item' | 'race' | 'other'
export const manaKinds = {
  talent: ['天赋', 'Talent'], set: ['套装', 'Set'], gear: ['装备', 'Gear'],
  ability: ['职业技能', 'Class ability'], team: ['团队效果', 'Group effect'],
  item: ['消耗品', 'Consumable'], race: ['种族技能', 'Racial'], other: ['其他', 'Other'],
} as const

type Effect = {
  title: [string, string, string?]
  kind: ManaKind
  /** Related spell IDs for lookup only. Never substitute one ID for another in totals. */
  links: number[]
}
export const effects = new Map<number, Effect>()
function effect(ids: number[], kind: ManaKind, zh: string, en: string, links: number[] = [], tw?: string) {
  for (const id of ids) effects.set(id, { kind, title: [zh, en, tw], links })
}
effect([1317007], 'talent', '圣光连祷', 'Litany of Light', [1317006], '聖光連禱')
effect([15271], 'talent', '精神分流', 'Spirit Tap', [15270])
effect([1326168], 'talent', '黑暗启发', 'Dark Inspiration', [1326159], '暗黑鼓舞')
effect([1277324, 1277325, 1277326, 1277327, 1277328], 'ability', '黑暗献祭', 'Dark Sacrifice')
effect([1310908], 'talent', '启发', 'Illumination', [20210])
effect([1310925], 'talent', '盾牌专精', 'Shield Specialization', [20150])
effect([1311077], 'talent', '神圣审判', 'Sanctified Judgement', [1311074])
effect([20168], 'ability', '智慧圣印', 'Seal of Wisdom', [20166])
effect([20350], 'ability', '智慧圣印', 'Seal of Wisdom', [20356])
effect([20351], 'ability', '智慧圣印', 'Seal of Wisdom', [20357])
effect([20268, 20186], 'team', '智慧审判', 'Judgement of Wisdom', [20186])
effect([20352, 20354], 'team', '智慧审判', 'Judgement of Wisdom', [20354])
effect([20353, 20355], 'team', '智慧审判', 'Judgement of Wisdom', [20355])
effect([25894, 25918], 'team', '强效智慧祝福', 'Greater Blessing of Wisdom')
effect([19742, 19850, 19852, 19853, 19854, 25290], 'team', '智慧祝福', 'Blessing of Wisdom')
effect([2800, 10310], 'ability', '圣疗术', 'Lay on Hands')
effect([29166], 'ability', '激活', 'Innervate', [], '啟動')
effect([12051], 'ability', '唤醒', 'Evocation')
effect([6117, 22782, 22783], 'ability', '魔甲术', 'Mage Armor')
effect([29442], 'talent', '魔法吸收', 'Magic Absorption', [29441])
effect([29077], 'talent', '元素大师', 'Master of Elements', [29074])
effect([1242512], 'talent', '急速恢复', 'Rapid Recuperation', [1223987])
effect([1242688], 'talent', '游刃有余', 'Resourcefulness', [440529])
effect([1238931], 'talent', '强化风暴打击', 'Improved Stormstrike', [1223031])
effect([408511, 408510], 'talent', '水之护盾', 'Water Shield', [408510])
effect([1323420], 'ability', '收回图腾', 'Totemic Recall')
for (const [cast, tick] of [[5675, 5677], [10495, 10491], [10496, 10493], [10497, 10494]])
  effect([tick], 'team', '法力之泉', 'Mana Spring', [cast])
effect([24853], 'gear', '法力之泉', 'Mana Spring', [24854])
for (const [cast, tick] of [[16190, 16191], [17354, 17355], [17359, 17360], [1325256, 1325257]])
  effect([cast, tick], 'team', '法力之潮', 'Mana Tide', [...new Set([cast, 16190])])
effect([31818], 'ability', '生命分流', 'Life Tap', [1454, 1455, 1456, 11687, 11688, 11689])
effect([18792], 'talent', '恶魔能量', 'Fel Energy', [18788])
effect([1242853], 'talent', '灵魂收割', 'Soul Harvest', [437032])
effect([5138, 6226, 11703, 11704], 'ability', '吸取法力', 'Drain Mana')
effect([20578], 'race', '食尸', 'Cannibalize', [20577])
effect([16599], 'gear', '沙赫拉姆的祝福', 'Blessing of Shahram')
effect([450554], 'set', '刹那洞见', 'Sudden Insight', [450576, 450527, 450577], '迅速洞察')
effect([27782], 'set', '自然的慷慨', "Nature's Bounty", [450608])
effect([1324315], 'set', '紫罗兰冥想', 'Violet Meditation')
effect([1299796], 'gear', '洞察', 'Insight', [1248758, 8216])
effect([23684, 23688, 1213421, 1213422], 'gear', '蓝龙光环', 'Aura of the Blue Dragon', [23688])
effect([15604], 'gear', '复苏之风', 'Second Wind')
effect([1297672], 'other', '回收能量', 'Recycled Power', [1297671])
effect([1303505], 'other', '法力流失', 'Mana Loss')
effect([1306613], 'gear', '法力之刃', 'Manablade', [8715])
effect([1309726], 'item', '恢复法力', 'Restore Mana')
effect([1230587], 'team', '强化法力回复', 'Boosted Mana Regeneration')
effect([24363], 'item', '魔血药剂', 'Mageblood Elixir')
effect([1328032], 'item', '无尽法力药剂', 'Elixir of Endless Mana')
effect([1291797], 'set', '毒蛇的拥抱', 'Embrace of the Viper')
effect([26975], 'set', '永恒的公正', 'Battlegear of Eternal Justice')
effect([28753], 'set', '激素刺激', 'Adrenaline Rush')
effect([28804], 'set', '显灵', 'Epiphany', [28802])
effect([28820], 'set', '闪电之盾', 'Lightning Shield')
effect([1219708], 'set', '回春术', 'Rejuvenation')
effect([28145], 'team', '守护者的力量', 'Power of the Guardian')
effect([27786], 'set', '猎人套装回蓝', 'Hunter Armor Energize', [27785])
effect([23064], 'gear', '重构', 'Recombobulate', [18637])
effect([408505], 'talent', '漩涡武器', 'Maelstrom Weapon', [408498])
effect([12536], 'talent', '节能施法', 'Clearcasting', [11213])
effect([16246], 'talent', '节能施法', 'Clearcasting', [16164])
effect([16870], 'ability', '节能施法', 'Clearcasting', [16864])
effect([14751], 'talent', '心灵专注', 'Inner Focus')
effect([400589], 'talent', '飞弹连射', 'Missile Barrage', [400588])
effect([1284536], 'talent', '神圣之意', 'Holy Purpose')
effect([18820], 'gear', '洞察法袍', 'Robes of Insight')
effect([15646], 'gear', '博学坠饰', 'Burst of Knowledge')
effect([27827], 'talent', '救赎之魂', 'Spirit of Redemption', [20711])

// Common names of the item, talent or totem that produced an effect.
export const manaSearchNames = new Map<number, string[]>([
  [1299796, ['洞察附魔', '附魔洞察', '武器附魔', 'Enchant Weapon - Insight']],
  [23684, ['蓝龙饰品', '藍龍飾品', '暗月卡片蓝龙', 'Darkmoon Card: Blue Dragon']],
  [18792, ['恶魔牺牲', '惡魔犧牲', 'Demonic Sacrifice']],
  [408511, ['水盾', '水之盾']],
])
for (const id of [5677, 10491, 10493, 10494])
  manaSearchNames.set(id, ['法力之泉图腾', '法力之泉圖騰', 'Mana Spring Totem'])
for (const id of [16191, 17355, 17360, 1325257])
  manaSearchNames.set(id, ['法力之潮图腾', '法力之潮圖騰', 'Mana Tide Totem'])
// Describes the set, never the wearer's class. Only used after a unique gear match.
export const setClassNames = new Map([
  [1675, '牧师'], [1674, '牧师'], [182, '牧师'], [525, '牧师'],
  [1671, '法师'], [181, '法师'], [1669, '猎人'], [186, '猎人'], [530, '猎人'],
  [1667, '德鲁伊'], [185, '德鲁伊'], [506, '圣骑士'],
])

// Effects on equipment. The key is the mana event when known, not the equip/listener spell.
// Some also have a successful cast without a corresponding energize.
export const sourceItems = new Map([
  [18385, 14152], [15604, 11819], [23684, 19288], [9253, 7515], [17252, 13143],
  [17447, 11808], [27860, 17780], [24853, 20503], [24865, 20512], [24884, 20525],
  [28760, 23027], [28848, 23004], [28850, 23005], [29471, 22194], [1302521, 249441],
  [1292707, 273041], [1294025, 9397], [1294666, 274651], [21951, 17943],
  [1302191, 18321], [1302205, 18371], [1302350, 18483], [1305426, 17064], [1322305, 271217],
  [24405, 20035], [1292598, 273827], [1293700, 274290], [1307288, 278229],
  [1291103, 272439], [1321504, 284042],
])
export const manaEnchants = new Map([[8216, 1299796], [8715, 1306613]])
// Tooltip-only conditions: never fold a terrain bonus, a pet's mana or a resurrection into MP5.
export const gearModifiers = new Set([13503, 18469, 18470, 18472, 19290, 249396, 271903, 271905, 272059, 272061, 278253, 279892])
export const savingGearProcs = new Map([
  [940, 18820], [11832, 15646], [19340, 23724], [19955, 24542], [19958, 24546], [19992, 24353], [274425, 1294058],
])
export const gearSavings = new Set([...savingGearProcs.keys(), 16403, 16530, 19609, 20534,
  22345, 22400, 22402, 249442, 263411, 263412, 272431, 272436, 276632, 278238])
// Inventory IDs are searchable aliases. Several supplies use the same generic log name.
export const manaItems = new Map([
  [437, 2455], [438, 3385], [2023, 3827], [2370, 2456], [11387, 9144],
  [11903, 6149], [17530, 13443], [17531, 13444], [21395, 17351], [21396, 17352],
  [22729, 18253], [1312702, 282013], [15701, 11952], [18832, 14894],
  [16666, 12662], [27869, 20520], [5405, 5514], [10052, 5513], [10057, 8007], [10058, 8008],
  [15822, 12190], [24360, 20002], [21955, 17747],
])
export const manaKind = (id: number): ManaKind =>
  effects.get(id)?.kind ?? (sourceItems.has(id) ? 'gear' : setProcs.some((p) => p.gain === id) ? 'set'
    : isManaItem(id) || ['food', 'elixir'].includes(supplyInfo(id)?.[0] ?? '') || id === 25941 ? 'item' : 'other')

// Piece thresholds from the Forever set bonuses (gear/worn.json and gear/lootDetails.json).
// Set 1674 is the separate six-piece proc, not the regular five-piece Devout set.
export const setProcs = [
  { set: 1675, pieces: 4, gain: 450554, trigger: 450576 },
  { set: 182, pieces: 5, gain: 450554, trigger: 450576 },
  { set: 1674, pieces: 6, gain: 450554, trigger: 450576 },
  { set: 1671, pieces: 4, gain: 450554, trigger: 450527 },
  { set: 181, pieces: 5, gain: 450554, trigger: 450527 },
  { set: 1669, pieces: 4, gain: 450554, trigger: 450577 },
  { set: 186, pieces: 5, gain: 450554, trigger: 450577 },
  { set: 1667, pieces: 4, gain: 27782, trigger: 450608 },
  { set: 185, pieces: 5, gain: 27782, trigger: 450608 },
  { set: 162, pieces: 4, gain: 1291797 },
  { set: 506, pieces: 3, gain: 26975 },
  { set: 525, pieces: 8, gain: 28804, trigger: 28802 },
  { set: 530, pieces: 6, gain: 28753 },
  { set: 2133, pieces: 4, gain: 1321558 },
  { set: 2134, pieces: 4, gain: 1324315 },
]
export const setMp5 = [
  ...[181, 182, 183, 185, 186, 187, 188].map((set) => ({ set, pieces: 6, mp5: 8 })),
  ...[1667, 1669, 1671, 1673, 1675, 1679, 1681].map((set) => ({ set, pieces: 3, mp5: 8 })),
  { set: 443, pieces: 3, mp5: 12 }, { set: 490, pieces: 2, mp5: 3 },
  ...[475, 476, 479].map((set) => ({ set, pieces: 2, mp5: 4 })),
]
export const extraGearMp5 = new Map([
  [22632, 11], [271903, 5], [272061, 5], [271905, 3], [272059, 3],
])
// Passive modifiers, target-side procs and discounts don't necessarily produce a self ENERGIZE.
export const setModifiers = [
  [490, 3], [521, 2], [521, 8], [527, 4], [527, 8], [2100, 5],
  [2104, 2], [2107, 2], [2109, 2], [2112, 2], [2134, 3],
]
export const setSavings = [
  [482, 3], [499, 5], [509, 3], [521, 4], [525, 2], [527, 2], [530, 8], [2112, 3],
]

// Only effects that change regen or Spirit. Direct gains and cost reductions are separate.
export const regenDuration = new Map([
  [29166, 20], [12051, 8], [23684, 15], [23688, 15], [1213421, 15], [1213422, 15],
  [1299796, 10], [15271, 15], [1326168, 10], [1242512, 15], [1242688, 30], [1238931, 15],
  [1242853, 10], [1324315, 15],
  [1292598, 15], [1293700, 10], [1291103, 15], [1321504, 20], [28804, 30],
])
export const mageArmor = new Set([6117, 22782, 22783])
export const meditation = new Map([
  [105843, [17, 33, 50]], [104920, [17, 33, 50]], [105803, [17, 33, 50]],
  [104734, [17, 33, 50]], [104963, [25, 50]], [110871, [15, 30]],
])
// node in COMBATANT_INFO -> effect in the event stream
export const talentEffects = new Map([
  [105855, 1317007], [105833, 15271], [105823, 1326168], [105811, 29442], [105785, 29077],
  [105329, 1310908], [110874, 1310925], [105701, 1311077], [104732, 408511], [104742, 1238931],
  [104999, 1242512], [104983, 1242688], [105922, 1242853],
])
export const passiveTalents = new Set([104911, 104730, 104737, 105920, 105921])
// The recipient may be a group member, or the effect may require a specific pet.
export const conditionalTalents = new Set([104728, 105900])
// Mana-saving talents by class, keyed by COMBATANT_INFO node rather than the first spell rank.
export const savingProcs = new Map([
  [105810, 12536], [105809, 400589], [105844, 14751], [104768, 16246], [104741, 408505], [105895, 18708],
  [105854, 27827],
])
export const savingTalents = new Set([
  ...savingProcs.keys(), 105805, 105772, 104923, 104925, 104919, 104915, 104972, 104968, 105009,
  105327, 105704, 105706, 105842, 105839, 105858, 105857, 105819, 105817,
  104773, 104760, 104749, 104729, 104735, 105898, 105887, 104759,
])
// An observed discount is not a receipt, even when a spell is free.
export const savings = new Set([...savingProcs.values(), ...savingGearProcs.values(), 16870, 1284536])
// Flat regen on a buff is a tooltip rate. Keep it out of gear MP5 and receipts alike.
export const auraMp5 = new Map([
  [1250942, 3], [1250944, 6], [24363, 12], [1250948, 20], [28145, 11], [28820, 15],
  [1318477, 9], [1306632, 10], [1308531, 4], [1316053, 3], [1316054, 6], [1316055, 3],
  [1316056, 6], [1318124, 5], [1318125, 10], [1318131, 5], [1318132, 10],
])
// Known steady effects in an opening snapshot are evidence of presence only.
export const steady = new Set([...mageArmor, ...auraMp5.keys(), 1328032, 25941, 1230587,
  25894, 25918, 19742, 19850, 19852, 19853, 19854, 25290, 408510, 18792, 16599, 15604,
  17252, 17447, 24884, 1302205, 1291782, 1277324, 1277325, 1277326, 1277327, 1277328, 21955, 15822, 24360,
  5677, 10491, 10493, 10494, 16191, 17355, 17360, 1325257, 24853, 1291797, 1321558,
  833, 1135, 18140, 25990, 26263, 1269354, 1312719])
/** Only self-casts or spells with an explicit recipient are safe to match to a missing effect. */
export const castEffects = new Map<number, number>([
  ...effects.get(31818)!.links.map((id): [number, number] => [id, 31818]),
  [1323420, 1323420], [12051, 12051], [29166, 29166], [15604, 15604],
  [5138, 5138], [6226, 6226], [11703, 11703], [11704, 11704],
  [20577, 20578], [9253, 9253], [1294025, 1294025], [28760, 28760], [24865, 24865],
  [17447, 17447], [1302205, 1302205], [24884, 24884], [1322303, 1322305],
])
