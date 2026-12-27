// What the addon boards show: the sample fight of the addon (addon/ForeverLens/Sample.lua) and an
// invented evening round it. No name, time or figure is from a real log. The figures belong
// together: every total on a board is the sum of its parts, so change them here and not on a board.
const party = [
  ['流光', 'MAGE'], ['橡木', 'WARRIOR'], ['雾行', 'ROGUE'], ['晨风', 'HUNTER'], ['拾穗', 'PRIEST'],
  ['林歌', 'DRUID'], ['霜火', 'WARLOCK'], ['远澜', 'SHAMAN'], ['铁砧', 'WARRIOR'], ['溪声', 'PRIEST'],
  ['垂柳', 'DRUID'], ['余烬', 'WARLOCK'], ['燧石', 'WARRIOR'], ['惊雷', 'SHAMAN'], ['渡鸦', 'ROGUE'],
  ['凝霜', 'MAGE'], ['枫红', 'HUNTER'], ['青岚', 'DRUID'], ['白露', 'MAGE'], ['云雀', 'HUNTER'],
].map(([name, cls], i) => ({ name, cls, mine: !i }))

// ---- the fight: a wipe after 01:44, the third attempt of the evening ----
export const BOSS = '月蚀女祭司'
/** The addon's own sentence for the ability that began the wipe. */
export const ADVICE = '星辰坠落锁定落点后，全团朝同一侧挪开。'
const amounts = (list) => list.map(([number, amount]) => ({ ...party[number - 1], amount }))
export const damage = amounts([
  [1, 84380], [16, 79960], [3, 68410], [15, 66120], [12, 61540], [17, 57730], [14, 52980], [4, 48360],
  [7, 46870], [19, 44290], [20, 41750], [18, 39410], [13, 37260], [8, 34820], [2, 30770], [9, 27480],
  [5, 9870], [10, 8420], [6, 7960], [11, 6310],
])
export const healing = amounts([[5, 57330], [6, 48190], [10, 44760], [11, 39850]])
export const absorbs = amounts([[5, 9420], [10, 7180]])
// Everyone 星辰坠落 killed is in this list with at least that hit. The three of the first cluster
// took two, and four members were hit without dying to it.
export const avoidable = amounts([
  [2, 10130], [1, 9165], [3, 8930], [4, 8695], [9, 7420], [15, 6240], [13, 5880], [7, 5260], [5, 5120],
  [17, 5010], [12, 4980], [6, 4880], [14, 4730], [8, 4620], [16, 4410], [10, 4350], [11, 4190], [19, 3890],
])
// The avoidable hits, one tick of 月光印记 and what the tanks took from the boss.
export const taken = amounts([
  [2, 54860], [9, 41320], [13, 12460], [1, 9585], [3, 9350], [4, 9115], [15, 6240], [7, 5680], [5, 5540],
  [17, 5430], [12, 5400], [6, 5300], [14, 5150], [8, 5040], [16, 4830], [10, 4770], [11, 4610], [19, 4310],
  [18, 420], [20, 420],
])
export const interrupts = amounts([[3, 3], [15, 2]])
export const dispels = amounts([[5, 6], [10, 4]])
/**
 * The deaths in their order: member, time, last hit, its amount, health before it in percent.
 * A death within eight seconds of the first counts to the first cluster, so the fourth waits nine.
 */
export const deaths = [
  [1, '01:17', '星辰坠落', 3725, 45],
  [3, '01:19', '星辰坠落', 3355, 43],
  [4, '01:21', '星辰坠落', 5535, 73],
  [12, '01:26', '星辰坠落', 4980, 61],
  [16, '01:27', '星辰坠落', 4410, 52],
  [5, '01:28', '星辰坠落', 5120, 58],
  [19, '01:29', '星辰坠落', 3890, 44],
  [7, '01:30', '星辰坠落', 5260, 66],
  [14, '01:31', '星辰坠落', 4730, 49],
  [10, '01:33', '星辰坠落', 4350, 51],
  [17, '01:34', '星辰坠落', 5010, 57],
  [8, '01:36', '星辰坠落', 4620, 47],
  [6, '01:37', '星辰坠落', 4880, 55],
  [13, '01:39', '近战攻击', 2940, 22],
  [11, '01:40', '星辰坠落', 4190, 46],
  [9, '01:42', '近战攻击', 3310, 19],
  [2, '01:44', '近战攻击', 3720, 16],
].map(([number, at, spell, hit, before], i) => ({
  ...party[number - 1], at, spell, hit, before, tail: i > 2,
}))
export const cluster = { from: '01:17', to: '01:21', count: 3, common: '星辰坠落', commonCount: 3 }
export const size = party.length
/**
 * The first death as the recap of the client tells it: the maximum of health and the last hits.
 * ago: seconds before the fall. hp: health when the hit landed. 1,810 came back before the last.
 */
export const recap = {
  pool: 7400,
  events: [
    { ago: 4.1, name: '月光印记', hit: 420, hp: 7400 },
    { ago: 2.2, name: '星辰坠落', hit: 5440, hp: 6980 },
    { ago: 0, name: '星辰坠落', hit: 3725, over: 375, hp: 3350, fatal: true },
  ],
}
/**
 * What the player used for mana. The client hid the bar in this fight, so all that is certain is
 * the count and the time; low and high are what the tooltips promise. inferred: no event showed it
 * and one was missing from the bags. held: a buff from before the fight, which is no use.
 */
export const uses = [
  { id: 'innervate', count: 1, from: 29, length: 20, low: 3000, high: 3750 },
  { id: 'potion', count: 1, at: [54], low: 1350, high: 2250 },
  { id: 'rune', count: 1, at: [72], low: 900, high: 1500, inferred: '背包里少了 1 个' },
  { id: 'insight', count: 3, at: [13, 28, 62], low: 600, high: 600 },
  { id: 'wisdom', from: 0, length: 77, low: 540, high: 576, held: true },
  { id: 'dragon', count: 1, from: 6, length: 15, low: 0, high: 281 },
]

// ---- the evening ----
/**
 * The attempts at this boss, oldest first. fell: the second at which the first cluster of deaths
 * began, by which attempts are compared. no: the place among all fights of the evening, which the
 * pager counts. first: the first death as time and ability.
 */
export const attempts = [
  { at: '20:18', length: 178, fell: 164, no: 27, deaths: 18, first: ['02:10', '月光印记'] },
  { at: '20:23', length: 80, fell: 52, no: 28, deaths: 19, first: ['00:41', '星辰坠落'] },
  {
    at: '20:30', length: 104, fell: 77, no: 29, deaths: deaths.length,
    first: [deaths[0].at, deaths[0].spell],
  },
]
export const pull = attempts[2], before = attempts[1]
const wipes = (...lengths) => lengths.map((length) => ({ length }))
const kill = (length) => ({ length, killed: true })
/** The bosses of the evening, newest first, each with its attempts from the oldest on. */
export const bosses = [
  { key: 'boss/eclipse', name: BOSS, attempts },
  {
    key: 'boss/sylvestris',
    name: '希尔维斯翠丝与风暴怨灵',
    attempts: [...wipes(95, 132, 118, 160, 74, 141, 152, 108, 166, 127, 171, 149, 158), kill(170)],
  },
  { key: 'boss/battalion', name: '迷时军团', attempts: [kill(221)] },
  { key: 'boss/gloom', name: '老暮暗潜伏者', attempts: [...wipes(70), kill(112)] },
  { key: 'boss/bandalar', name: '班达拉尔，巅峰守卫', attempts: [kill(102)] },
]
/** Fights that are not about a boss. */
export const others = 8
/** Every fight of the evening so far. */
export const fights = bosses.reduce((sum, boss) => sum + boss.attempts.length, others)

// ---- the kill that follows: each amount of the sample fight at its length, so the rates stay ----
export const victory = {
  at: '20:36', length: 206, no: fights + 1, attempt: 4,
  deaths: [{ ...party[2], at: '01:06', spell: '星辰坠落' }],
}
export const grown = (list) => list.map((r) => ({
  ...r, amount: Math.round((r.amount * victory.length) / pull.length),
}))
export const sum = (list) => list.reduce((total, r) => total + r.amount, 0)
