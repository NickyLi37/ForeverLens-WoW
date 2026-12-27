// Generated teaching scenarios only. Encounter names select artwork. Events are invented.
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const table = (name) =>
  JSON.parse(readFileSync(new URL('./src/gear/' + name + '.json', import.meta.url), 'utf8'))
// Fictional two-part names exercise surname search and long roster rows.
const names = [
  '风栖-长弓 冬梨-不加冰 弦月-照山河 北辰-铁砧 祈风-铃兰',
  '松果-橡木 暗鸦-无声 浅海-盐汽水 弥光-远行者 星砂-猫薄荷',
  '夏末-晚风 雾潮-白帆 玉衡-北斗 晴川-一叶舟 寻鹿-枫林',
  '白芷-半夏 游隼-远山 织雪-小熊 朝露-风铃 云归-松间',
  '青崖-落日 白檀-山茶 萤火-南瓜灯 砚山-墨客 夏至-绿豆汤',
  '月影-银叶 松烟-青石 如昼-白塔 寒枝-橘子糖 拂晓-赤铜',
  '洛水-听潮 天青-旧书房 长风-白帆 北冥-纸鸢 石青-小铁匠',
  '星环-雪松 山雀-榛子 青苍-云杉 清泉-风铃 秋池-晚枫',
].join(' ').split(' ')
const spec = [1485, 1482, 1486, 1491, 1487, 1484, 1488, 1489, 1490, 1482]
const rotation = [
  [
    [19434, '瞄准射击'],
    [75, '自动射击'],
  ],
  [
    [116, '寒冰箭'],
    [133, '火球术'],
  ],
  [
    [20271, '审判'],
    [35395, '十字军打击'],
  ],
  [
    [78, '英勇打击'],
    [5308, '斩杀'],
  ],
  [
    [2061, '快速治疗'],
    [2050, '次级治疗术'],
  ],
  [
    [5185, '治疗之触'],
    [774, '回春术'],
  ],
  [
    [1752, '邪恶攻击'],
    [2098, '剔骨'],
  ],
  [
    [403, '闪电箭'],
    [8042, '地震术'],
  ],
  [
    [686, '暗影箭'],
    [172, '腐蚀术'],
  ],
  [
    [133, '火球术'],
    [2136, '火焰冲击'],
  ],
]
// Invented loadouts: one classic raid set per class and a legal 51-point build, so the
// gear and talent views have something to show without a real log.
const classSet = {
  1485: 206,
  1482: 201,
  1486: 208,
  1491: 209,
  1487: 202,
  1484: 205,
  1488: 204,
  1489: 207,
  1490: 203,
}
// neck, rings, trinkets, back, main hand, off hand, ranged
const extras = {
  caster: [228247, 288931, 228268, 228255, 12930, 17078, 228517, 228259, 0],
  healer: [228247, 288931, 18813, 18371, 228298, 228389, 289296, 0, 0],
  melee: [228685, 228286, 288927, 13965, 228722, 228290, 228511, 228701, 0],
  heavy: [228685, 228286, 288927, 13965, 228722, 228290, 228460, 0, 0],
  ranged: [228685, 228286, 288927, 13965, 228467, 228290, 228460, 0, 289303],
}
// class, role, main talent tab, second tab
const builds = [
  [1485, 'ranged', 1, 2],
  [1482, 'caster', 2, 0],
  [1486, 'heavy', 2, 0],
  [1491, 'heavy', 1, 0],
  [1487, 'healer', 1, 0],
  [1484, 'healer', 2, 0],
  [1488, 'melee', 1, 0],
  [1489, 'caster', 0, 2],
  [1490, 'caster', 2, 1],
  [1482, 'caster', 1, 0],
]
let gearTable, talentTable
function demoTalents(spec, main, second) {
  talentTable ??= table('talents')
  const tree = talentTable[spec]
  const rank = new Map()
  const parent = new Map(tree.arrows.map(([from, to]) => [to, from]))
  const max = new Map(tree.nodes.map((n) => [n[0], n[4]]))
  const spend = (tab, target) => {
    const nodes = tree.nodes.filter((n) => n[1] === tab)
    let spent = 0
    const open = (n) =>
      !parent.has(n[0]) || rank.get(parent.get(n[0])) === max.get(parent.get(n[0]))
    // Five points a tier first, so the build reaches the deep talents, then top up.
    for (const cap of [5, 99])
      for (let row = 0; row < 7 && spent < target; row++) {
        let inRow = nodes
          .filter((n) => n[2] === row)
          .reduce((sum, n) => sum + (rank.get(n[0]) || 0), 0)
        for (const n of nodes.filter((x) => x[2] === row)) {
          if (spent < row * 5 || !open(n)) continue
          const add = Math.min(n[4] - (rank.get(n[0]) || 0), target - spent, cap - inRow)
          if (add <= 0) continue
          rank.set(n[0], (rank.get(n[0]) || 0) + add)
          spent += add
          inRow += add
        }
      }
  }
  spend(main, 31)
  spend(second, 20)
  return '[' + [...rank].map(([node, n]) => '(' + node + ',' + node + ',' + n + ')').join(',') + ']'
}
function demoGear(i) {
  gearTable ??= table('items')
  const [spec, role] = builds[i % 10]
  const slotOf = { 1: 0, 3: 2, 5: 4, 20: 4, 6: 5, 7: 6, 8: 7, 9: 8, 10: 9 }
  const worn = Array(19).fill(0)
  for (const row of gearTable.items)
    if (row[7] === classSet[spec] && slotOf[row[4]] !== undefined) worn[slotOf[row[4]]] = row[0]
  const [neck, ring1, ring2, trinket1, trinket2, back, mainHand, offHand, ranged] = extras[role]
  Object.assign(worn, { 1: neck, 10: ring1, 11: ring2, 12: trinket1, 13: trinket2, 14: back })
  Object.assign(worn, { 15: mainHand, 16: offHand, 17: ranged })
  // The priest's demonstrated Sudden Insight and Blue Dragon have matching gear.
  if (i === 4) Object.assign(worn, { 0: 226947, 2: 226951, 4: 226945, 6: 226946, 12: 19288 })
  const magic = role === 'caster' || role === 'healer'
  const enchants = { 4: 1891, 6: 8489, 7: 1887, 8: 1886, 9: 927, 14: 1889, 15: magic ? 2504 : 1900 }
  // A few members show what a gap looks like.
  const skip = i % 7 === 3 ? [7, 8] : i % 9 === 5 ? [4, 6, 9] : i % 11 === 8 ? [15] : []
  const levelOf = (slot) => (slot < 10 && slot !== 1 ? 66 : 63 + ((i + slot) % 6)) + (i % 3)
  // The client logs one item level per player. Keep it in step with the listed pieces:
  // shirt and tabard never count, and a two-hander leaves no empty off hand to average in.
  const twoHanded = !worn[16] && gearTable.items.find((row) => row[0] === worn[15])?.[4] === 17
  let sum = 0
  worn.forEach((id, slot) => (sum += id ? levelOf(slot) : 0))
  gearLevels.set(i, Math.floor(sum / (twoHanded ? 16 : 17)))
  return (
    '[' +
    worn
      .map((id, slot) => {
        if (!id) return '(0,0,(),(),())'
        const enchant = skip.includes(slot) ? 0 : enchants[slot] || 0
        const temp = slot === 15 && i % 4 !== 2 ? (magic ? 2629 : 1643) : 0
        return '(' + id + ',' + levelOf(slot) + ',(' + enchant + ',' + temp + ',0),(),())'
      })
      .join(',') +
    ']'
  )
}
const gearLevels = new Map()
function demoLevel(i) {
  if (!gearLevels.has(i)) demoGear(i)
  return gearLevels.get(i)
}
const trials = [
  [1084, '奥妮克希亚', 10184, 40, 249, '奥妮克希亚的巢穴'],
  [3337, '班达拉尔，巅峰守卫', 249790, 20, 2981, '海加尔峰'],
  [3338, '老暮暗潜伏者', 250070, 20, 2981, '海加尔峰'],
  [3344, '腐朽古树', 250076, 20, 2981, '海加尔峰'],
  [3346, '鬼影缠身的卡斯里斯', 250077, 20, 2981, '海加尔峰'],
  [3341, '月蚀女祭司', 249787, 20, 2981, '海加尔峰'],
  [3491, '寒嚎', 259867, 10, 3052, '深穴'],
  [3486, '长者纠爪', 259904, 10, 3052, '深穴'],
  [3489, '恐网者卡利斯', 259902, 10, 3052, '深穴'],
  [3483, '悲伤之井', 259866, 10, 3052, '深穴'],
  [3484, '阿梅斯拉克斯', 259907, 10, 3052, '深穴'],
  [3485, '萨亚德的折磨', 259905, 10, 3052, '深穴'],
  [3490, '索尼娅·暗影之谷', 259912, 10, 3052, '深穴'],
  [3487, '德利纳尔·歌木', 259911, 10, 3052, '深穴'],
]
const zero = '0000000000000000',
  empty = zero + ',nil,0x80000000,0x0'
const creature = (map, npc, serial, name) =>
  'Creature-0-9900-' + map + '-10000-' + npc + '-00000000' + serial + ',"' + name + '",0x10a48,0x0'

// Sonya Darkhallow follows her real order and timing instead of the invented mechanics, so
// every part of her page has something to show. Who gets hit is made up.
const shadow = {
  kick: '1292753,"强力踢击",0x1',
  strike: '1292387,"暗影打击",0x20',
  blink: '1292467,"闪现术",0x40',
  fan: '1292396,"刀扇",0x1',
  dusk: '1292989,"笼罩之影",0x20',
  dark: '1293002,"暗影渐深",0x20',
  traps: '1295482,"黑夜陷阱",0x20',
  root: '1305350,"黑夜陷阱",0x20',
  barrage: '1305053,"暗影弹幕",0x20',
  pool: '1305343,"暗影之池",0x20',
  raven: '1308915,"渡鸦印记",0x40',
  mark: '1308908,"渡鸦印记",0x40',
  beam: '1310753,"渡鸦印记",0x40',
  avatar: '1295565,"复仇化身",0x20',
  ward: '1292836,"复仇化身",0x20',
  sphere: '1292604,"暗影法球",0x20',
}
const hammer = '10308,"制裁之锤",0x2',
  blow = '12809,"震荡猛击",0x1',
  kidney = '8643,"肾击",0x1',
  stomp = '20549,"战争践踏",0x1',
  fright = '24394,"胁迫",0x1',
  ice = '11958,"寒冰屏障",0x10',
  stone = '17624,"石化",0x8',
  shield = '17,"真言术：盾",0x2'
// Players by index and seconds: `nights` from the pull, `roots` and `pools` from the start of
// the given night, the rest from the Avatar. `barrages` is who stood in each of the nine, a
// mark is a player, how often the beam hit him and whom it swept.
const sonyaWipe = {
  nights: [30, 75, 120],
  fans: [[8], [5, 6], [0, 1, 9], [7]],
  barrages: [[], [7], [0], [6], [8], [], [], [5], []],
  // Dies to the barrage in the second night and is brought back.
  lost: 6,
  roots: [[0, 10, 7], [1, 4.6, 6]],
  pools: [[0, 19.6, 9], [1, 5, 6]],
  marks: [[[0, 0]], [[9, 2], [7, 1, 4]], [[4, 1], [0, 0]]],
  stuns: [[2.6, 2, hammer, 6], [9.2, 3, blow, 5], [13.8, 6, kidney, 6], [24, 5, stomp, 2]],
  guards: [[14, 24, 1, ice], [27, 33, 8, stone]],
  strike: 33.4,
  end: 49,
}
const sonyaKill = {
  nights: [28, 71, 114],
  fans: [[7], [8], [0, 9], [5]],
  barrages: [[], [], [9], [], [], [], [], [7], []],
  roots: [[1, 10, 5]],
  pools: [[0, 19.6, 6]],
  marks: [[[8, 0]], [[0, 1], [4, 0]], [[7, 0], [9, 1]]],
  stuns: [
    [3, 2, hammer, 6],
    [9.4, 3, blow, 5],
    [18.4, 6, kidney, 6],
    [24, 5, stomp, 2],
    [26.2, 0, fright, 3],
  ],
  guards: [[9, 19, 1, ice], [18.6, 25, 8, stone], [24.6, 34.6, 9, ice]],
  strike: 18,
  down: 31.4,
  end: 45,
}
function sonyaPull(kill) {
  const plan = kill ? sonyaKill : sonyaWipe
  const { nights } = plan
  // The Avatar appears 25 s after the third night begins.
  const up = nights[2] + 25,
    down = kill ? up + plan.down : Infinity,
    end = up + plan.end
  const avatar = creature(3052, 261108, 'B0', '复仇化身')
  // From, until, player and spell, now counted from the pull.
  const roots = plan.roots.map(([n, s, who]) => [nights[n] + s, nights[n] + s + 6, who])
  const guards = plan.guards.map(([s, e, ...who]) => [up + s, Math.min(up + e, down), ...who])
  const during = (t, list) => list.find(([from, to]) => t >= from && t < to)
  return {
    end,
    avatar,
    // When the root or the guard began that keeps player i in place.
    since: (i, t) => during(t, [...roots, ...guards].filter(([, , who]) => who === i))?.[0],
    // Health of the two as a multiple of what the raid deals to them.
    health: kill ? [1, 1] : [1.16, 1.5],
    // Whom player i attacks in round j, 0 for Sonya, and how hard. At night they mostly run.
    attack(i, j) {
      const t = 2 * j + 0.2
      if (during(t, guards.filter(([, , who]) => who === i))) return [0, 0]
      if (nights.some((n) => t > n && t < n + 22) && (i + j) % 3) return [0, 0]
      if (t < up + 2.4) return [0, 1]
      if (t > down) return [0, 1.2]
      return i === 2 ? [0, 0.01] : [1, 1]
    },
    script({ add, players, boss, hp, snap, away }) {
      // In order of time, also when a step adds another one.
      const steps = []
      const at = (t, run) => {
        let k = steps.length
        while (k && steps[k - 1][0] > t) k--
        if (t < end) steps.splice(k, 0, [t, run])
      }
      const unit = (who) => players[who] ?? who
      const put = (t, ...parts) => add(Math.round(t * 1000), parts.join(','))
      const say = (t, event, src, dst, ...rest) =>
        at(t, () => hp[dst] !== 0 && put(t, event, unit(src), unit(dst), ...rest))
      const cast = (t, src, spell, wait = 0, dst = empty) => {
        if (wait) say(t - wait, 'SPELL_CAST_START', src, empty, spell)
        say(t, 'SPELL_CAST_SUCCESS', src, dst, spell)
      }
      const aura = (from, to, src, dst, spell, type = 'DEBUFF') => {
        say(from, 'SPELL_AURA_APPLIED', src, dst, spell, type)
        say(to, 'SPELL_AURA_REMOVED', src, dst, spell, type)
      }
      // Only a hit of Infinity kills, others leave a little. No spell means a melee swing.
      const hit = (t, src, who, spell, amount, { tick, soaked = 0 } = {}) =>
        at(t, () => {
          const dies = amount === Infinity
          const loss = dies ? hp[who] : Math.min(hp[who] - 140, amount)
          if (loss <= 0) return
          hp[who] -= loss
          const over = dies ? 180 : 0,
            full = loss + over
          const key = [unit(src), players[who], ...(spell ? [spell] : [])].join(',')
          if (soaked)
            put(t, 'SPELL_ABSORBED', key, players[4], shield, soaked, full + soaked, 'nil')
          put(
            t,
            !spell ? 'SWING_DAMAGE' : tick ? 'SPELL_PERIODIC_DAMAGE' : 'SPELL_DAMAGE',
            key + snap(players[who], t / 2, hp[who], 3500, who),
            [full, full + soaked, over || -1, spell ? 32 : 1, 0, 0, soaked, 'nil,nil,nil,ST'],
          )
          if (dies) put(t + 0.01, 'UNIT_DIED', empty, players[who], 0)
        })

      // Players 3 and 2 tank. They trade her on every Shadow Strike, only not on the last one
      // of the wipe.
      const strikes = [12, nights[0] + 27, nights[1] + 27, up + plan.strike]
      const struck = (n) => (n % 2 ? 2 : 3)
      const holds = [[0, 3]]
      const taunt = (t, who, foe) => {
        const spell = who === 3 ? '355,"嘲讽",0x1' : '62124,"清算之手",0x2'
        cast(t, who, spell, 0, foe)
        aura(t, t + 3, who, foe, spell)
      }
      for (const [n, t] of strikes.entries()) {
        const who = struck(n)
        cast(t - 2.2, boss, shadow.kick, 0.5, who)
        hit(t - 2.18, boss, who, shadow.kick, 260)
        cast(t, boss, shadow.strike, 1, who)
        aura(t + 0.02, t + 14, boss, who, shadow.strike)
        hit(t + 0.03, boss, who, shadow.strike, 640)
        for (let s = 2; s < 14; s += 2)
          hit(t + s + 0.05, boss, who, shadow.strike, 190, { tick: 1 })
        if (n === 3 && !kill) continue
        taunt(t + 0.9, 5 - who, boss)
        if (n === 3) taunt(t + 1.4, who, avatar)
        holds.push([t + 1, 5 - who])
      }
      const swing = (t, src, who, amount, more) => {
        const bare = strikes.some((s, n) => t > s && t < s + 14 && struck(n) === who)
        hit(t, src, who, '', Math.round((amount + ((t * 37) % 90)) * (bare ? 2.6 : 1)), more)
      }
      for (let t = 1.2; t < (kill ? end : up + 36); t += 2) {
        const busy = nights.some((n) => t > n - 3 && t < n + 22) || (t > down && t < down + 10)
        const who = holds.filter(([from]) => from <= t).at(-1)[1]
        if (!busy) swing(t, boss, who, 430, !kill && t > up + plan.strike ? { soaked: 620 } : {})
      }

      for (const [n, t] of [18, nights[0] + 40, nights[1] + 40, up + 17].entries()) {
        cast(t - 1, boss, shadow.blink)
        cast(t, boss, shadow.fan, 0.5)
        for (const who of plan.fans[n]) {
          hit(t + 0.01, boss, who, shadow.fan, 820)
          aura(t + 0.01, t + 15.02, boss, who, shadow.fan)
          for (let s = 3; s <= 15; s += 3) hit(t + s, boss, who, shadow.fan, 210, { tick: 1 })
        }
      }

      for (const [n, night] of nights.entries()) {
        cast(night, boss, shadow.dusk, 3)
        cast(night + 0.01, boss, shadow.dark)
        cast(night + 0.7, boss, shadow.traps)
        for (let who = 0; who < 10; who++) {
          aura(night + 0.02, night + 22, boss, who, shadow.dark)
          for (let s = 1; s <= 21; s++)
            hit(night + s + who / 100, boss, who, shadow.dark, 52 + ((s * 7 + who * 5) % 24), {
              tick: 1,
            })
        }
        for (const [k, s] of [7.2, 13.3, 19.4].entries()) {
          cast(night + s, boss, shadow.barrage, 3)
          for (const who of plan.barrages[n * 3 + k])
            hit(night + s + 0.02, boss, who, shadow.barrage, who === plan.lost ? Infinity : 1950)
        }
      }
      for (const [from, to, who] of roots) aura(from, to, boss, who, shadow.root)
      for (const [n, s, who] of plan.pools) {
        aura(nights[n] + s, nights[n] + s + 2.4, boss, who, shadow.pool)
        for (const more of [0.9, 1.9])
          hit(nights[n] + s + more, boss, who, shadow.pool, 240, { tick: 1 })
      }

      const statues = ['C0', 'C1'].map((n, k) => creature(3052, 272552 + k, n, '守卫雕像'))
      for (const [n, from] of [nights[0] + 30, nights[1] + 30, up + 8].entries())
        for (const [k, [who, ticks, swept]] of plan.marks[n].entries()) {
          // Right after a round, so the log has a position for the start.
          const t = 2 * Math.ceil(from / 2) + 0.4
          cast(t + 3, statues[k], shadow.raven, 3)
          cast(t + 0.01, empty, shadow.mark, 0, who)
          // The marked player leads the beam outward.
          for (const [s, yards] of [[0.4, 7], [2.4, 14], [7, 0]])
            at(t + s, () => (away[who] = yards))
          at(t + 2.9, () => {
            const heal = Math.min(130, 3500 - hp[who])
            hp[who] += heal
            const key = [players[4], players[who], '139,"恢复",0x2'].join(',')
            const seen = snap(players[who], t / 2 + 1.45, hp[who], 3500, who)
            put(t + 2.9, 'SPELL_PERIODIC_HEAL', key + seen, 130, 130, 130 - heal, 0, 'nil')
          })
          aura(t + 3.1, t + 4 + ticks, statues[k], who, shadow.beam)
          for (let s = 1; s <= ticks; s++)
            hit(t + 3.1 + s, statues[k], who, shadow.beam, 520, { tick: 1 })
          if (swept === undefined) continue
          aura(t + 4.3, t + 5.4, statues[k], swept, shadow.beam)
          hit(t + 5.3, statues[k], swept, shadow.beam, 520, { tick: 1 })
        }

      cast(up, boss, shadow.avatar)
      cast(up + 0.01, boss, shadow.ward)
      aura(up + 0.02, down, boss, boss, shadow.ward, 'BUFF')
      taunt(up + 1.4, 3, avatar)
      for (const [s, who, spell, long] of plan.stuns) {
        cast(up + s, who, spell, 0, avatar)
        aura(up + s, up + s + long, who, avatar, spell)
      }
      for (let t = 1.6; up + t < Math.min(down, up + 41); t += 2)
        if (!plan.stuns.some(([s, , , long]) => t >= s && t < s + long))
          swing(up + t, avatar, kill && t > plan.strike + 1.4 ? 2 : 3, 300)
      for (const [from, to, who, spell] of guards) {
        cast(from, who, spell, 0, who)
        aura(from, to, who, who, spell, 'BUFF')
      }
      // Every five seconds one more spirit. Each shoots at whoever stands closest.
      const spirits = Array.from({ length: 9 }, (_, n) =>
        creature(3052, 264530, 'D' + n, '复仇之魂'),
      )
      const safe = (t) => during(t, guards)?.[2]
      const shoot = (t, n, who) => {
        const spot = [150 + 19 * Math.cos(n * 2.4), -80 + 19 * Math.sin(n * 2.4)]
        const key = [spirits[n], players[who], shadow.sphere].join(',')
        put(t, 'SPELL_CAST_SUCCESS', key + snap(spirits[n], t / 2, 9000, 9000, -1, spot))
        if (who === safe(t + 0.5))
          say(t + 0.5, 'SPELL_MISSED', spirits[n], who, shadow.sphere, 'IMMUNE,nil,ST')
        else hit(t + 0.5, spirits[n], who, shadow.sphere, 640)
      }
      for (const n of spirits.keys())
        for (let t = up + 6 + 5 * n, k = n; t < Math.min(down, end) - 0.6; t += 3, k++)
          at(t, () => {
            const guard = safe(t) === safe(t + 0.5) ? safe(t) : undefined
            const near = [2, 8, 7, 0, 4, 6, 9, 5, 1, 3].filter((i) => hp[i]).slice(0, 7)
            const who = guard && k % 4 ? guard : near[(k + n) % near.length]
            if (near.length) shoot(t, n, who)
          })

      if (kill) at(down, () => put(down, 'UNIT_DIED', empty, avatar, 0))
      else {
        const back = nights[1] + 15
        at(back, () => {
          hp[plan.lost] = 1900
          put(back, 'SPELL_RESURRECT', players[5], players[plan.lost], '20748,"复生",0x8')
        })
        cast(up + 34, 6, kidney, 0, avatar)
        say(up + 34, 'SPELL_MISSED', 6, avatar, kidney, 'IMMUNE,nil,ST')
        // The struck tank keeps her and falls, then the other one has both.
        for (const [s, n] of [[33.5, 1], [34.4, 0], [35, 3]]) at(up + s, () => shoot(up + s, n, 2))
        hit(up + 36.2, boss, 2, '', Infinity)
        aura(up + 37.4, up + 47.4, 3, 3, '871,"盾墙",0x1', 'BUFF')
        for (const s of [38.2, 40.2]) swing(up + s, boss, 3, 900)
        hit(up + 41, avatar, 3, '', Infinity)
        hit(up + 42.4, boss, 5, '', Infinity)
        hit(up + 43.3, avatar, 4, '', Infinity)
        // Without healers whoever is lowest goes next.
        for (const [k, s] of [44.4, 45.3, 46, 46.5, 47, 47.6].entries())
          at(up + s, () => {
            const low = Math.min(...hp.filter((x) => x > 0))
            const src = low < 800 ? spirits[k] : k % 2 ? avatar : boss
            hit(up + s, src, hp.indexOf(low), low < 800 ? shadow.sphere : '', Infinity)
          })
      }
      return (ms) => {
        while (steps.length && steps[0][0] * 1000 <= ms) steps.shift()[1]()
      }
    },
  }
}
// Rank 25894 restores 36 mana every five seconds. A round covers two seconds, so the ticks
// alternate between even and odd offsets. Every now and then the bar has no room for all of it.
const blessed = [1, 2, 4, 5, 7, 9, 14, 15]
const blessing = (i, j) =>
  j % 5 === 0 || j % 5 === 2
    ? { at: 2000 * j + 941 + (j % 5 === 2 ? 1000 : 0), gain: (j + i * 3) % 11 ? 36 : 24 }
    : undefined
const fullMana = 3200
// How much mana a player has, as [second, level] with straight lines in between. Two levels at one
// second are a step: the snapshots have to contain the gains that the script logs, and the bar is
// full wherever one of them overflows.
const manaCourses = {
  4: [
    [0, 3200], [4.946, 3050], [4.946, 3200], [8.3, 2100], [14.3, 2900], [16.946, 2500], [16.946, 2700],
    [20.936, 1530], [20.936, 3200], [31, 2300], [38.946, 2420], [38.946, 2620], [45, 2740], [50, 2280],
    [65.941, 3176], [65.941, 3200], [90.3, 640], [96, 800], [130.941, 3176], [130.941, 3200],
    [150, 1800], [175.941, 3176], [175.941, 3200], [194, 1500],
  ],
  5: [
    [0, 3200], [8, 2650], [15.941, 3176], [15.941, 3200], [24.936, 1900], [24.936, 3020], [50, 2100],
    [62, 1900], [80.941, 3176], [80.941, 3200], [110, 2300], [125.941, 3176], [125.941, 3200],
    [160, 1900], [190.941, 3176], [190.941, 3200], [194, 3100],
  ],
}
/** Everybody else spends at a steady pace and has recovered in time for the next overflow. */
function manaCourse(i) {
  if (manaCourses[i]) return manaCourses[i]
  const full = [0]
  if (blessed.includes(i))
    for (let j = 0; j < 100; j++) if (blessing(i, j)?.gain === 24) full.push(blessing(i, j).at / 1000)
  const pace = 20 + ((i * 7) % 5) * 4
  const course = full.flatMap((from, k) => {
    const to = full[k + 1]
    if (to === undefined) return [[from, fullMana]]
    const middle = (from + to) / 2
    return [[from, fullMana], [middle, fullMana - (middle - from) * pace], [to, fullMana - 24]]
  })
  return [...course, [full.at(-1) + (fullMana - 300) / pace, 300]]
}
function manaAt(i, seconds) {
  const course = (manaCourses[i] ??= manaCourse(i))
  const k = course.findLastIndex(([t]) => t <= seconds)
  const [from, level] = course[k]
  const [to, next] = course[k + 1] ?? [Infinity, level]
  return Math.round(level + ((next - level) * (seconds - from)) / (to - from))
}
export function exampleBattle() {
  const lines = []
  let start = Date.UTC(2026, 0, 3, 19, 0, 0)
  let rows = []
  function add(t, body) {
    rows.push([start + t, body])
  }
  // Scripted events come with the round they fall in, not in order.
  function flush() {
    rows.sort((a, b) => a[0] - b[0])
    for (const [time, body] of rows) {
      const iso = new Date(time).toISOString()
      const day = [iso.slice(5, 7), iso.slice(8, 10), iso.slice(0, 4)].join('/')
      lines.push(day + ' ' + iso.slice(11, 23) + '8  ' + body)
    }
    rows = []
  }
  const players = names.map(
    (name, i) =>
      'Player-9900-' + String(i + 1).padStart(8, '0') + ',"' + name + '-PvP-CN",' +
      (i === 4 ? '0x511' : '0x514') + ',0x0',
  )
  add(-1900, 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18')
  for (const [enc, name, npc, n, map, zone] of trials) {
    const diff = n === 20 ? 242 : n === 10 ? 243 : 9
    add(-1000, 'ZONE_CHANGE,' + map + ',"' + zone + '",' + diff)
    for (const kill of [3490, 3487, 3346, 1084].includes(enc) ? [0, 1] : [1]) {
      const pull = enc === 3490 ? sonyaPull(kill) : undefined
      const rounds = pull ? pull.end / 2 : kill ? 46 + (enc % 17) : 25
      const boss = creature(map, npc, 'AA', name)
      const hp = Array(n).fill(3500)
      const points = (i, j) =>
        Math.round(
          (i % 10 === 4 || i % 10 === 5
            ? 805
            : [990, 1210, 615, 420, 0, 0, 1280, 650, 940, 795][i % 10]) *
            (0.55 +
              Math.sin(j * 0.38 + i * 0.15) * 0.23 +
              0.18 * Math.cos(i + j * 0.15) +
              ((i * 59 + j * 73 + enc) % 113) / 106) *
            (kill ? 1 : 0.85),
        )
      const alive = (i, j) => (pull ? hp[i] > 0 : i !== n - 1 || j < 18)
      // Only on Sonya there is a second foe, her Avatar.
      const foes = [boss, ...(pull ? [pull.avatar] : [])].map((unit) => ({ unit, max: 0 }))
      const attack = (i, j) => {
        const [to, force] = pull ? pull.attack(i, j) : [0, 1]
        return [foes[to], Math.round(points(i, j) * force)]
      }
      for (let j = 0; j < rounds; j++)
        for (let i = 0; i < n; i++)
          if (alive(i, j) && ![4, 5].includes(i % 10)) {
            const [foe, v] = attack(i, j)
            foe.max += v
          }
      for (const [k, foe] of foes.entries())
        foe.hp = foe.max = Math.round(foe.max * (pull ? pull.health[k] : kill ? 1 : 2))
      const away = Array(n).fill(0)
      function snap(unit, j, health, cap, i = -1, spot, time = 2000 * j) {
        const at = (pull?.since(i, 2 * j) ?? 2 * j) / 2
        const a = (i * Math.PI * 2) / n + Math.cos(at / 5) * 0.23,
          dist =
            i < 0
              ? 0
              : ([2, 3, 6].includes(i % 10) ? 4 + (i % 4) : 15 + Math.sin(i + at / 4) * 4) + away[i]
        const [x, y] = spot ?? [
          150 + Math.cos(a) * dist + 4 * Math.sin(at / 7),
          -80 + Math.sin(a) * dist + 3 * Math.cos(at / 6),
        ]
        // The mana report also displays rises without a named source.
        // Keep the warrior's rage and the rogue's energy out of that list.
        const resource = spec[i % 10] === 1491 ? 1 : spec[i % 10] === 1488 ? 3 : 0
        const maxPower = resource ? 100 : fullMana
        const power = resource || i < 0
          ? Math.round((1800 + Math.cos(j / 7 + i) * 1100) * maxPower / 3200)
          : manaAt(i, time / 1000)
        return (
          ',' +
          unit.split(',')[0] +
          ',' +
          zero +
          ',' +
          health +
          ',' +
          cap +
          ',400,0,1200,0,0,0,' +
          resource + ',' + power + ',' + maxPower + ',0,' +
          x.toFixed(2) +
          ',' +
          y.toFixed(2) +
          ',0,' +
          ((a + Math.PI) % (2 * Math.PI)).toFixed(4) +
          ',' +
          (i < 0 ? 60 : demoLevel(i))
        )
      }
      // The demo hunter has a pre-pull flask missing from the next snapshot.
      if (enc === 3487 && kill) {
        const flask = players[0] + ',' + players[0] + ',1293741,"自然侵攻合剂",1'
        add(-47000, 'SPELL_AURA_APPLIED,' + flask + ',BUFF')
        add(-47000, 'SPELL_CAST_SUCCESS,' + flask)
      }
      add(-160, 'SPELL_CAST_SUCCESS,' + players[0] + ',' + players[0] + ',1251940,"特效狂乱药水",1')
      add(0, 'ENCOUNTER_START,' + enc + ',"' + name + '",' + diff + ',' + n + ',' + map)
      for (let i = 0; i < n; i++)
        add(
          0,
          'COMBATANT_INFO,' +
            players[i].split(',')[0] +
            ',' +
            [0, 120, 95, 152, 101, 82, ...Array(16).fill(0), 1650, spec[i % 10]].join(',') +
            ',' +
            demoTalents(...[0, 2, 3].map((k) => builds[i % 10][k])) +
            ',(0,0,0,0),' +
            demoGear(i) +
            ',[' +
            [
              i % 3 ? 17628 : 0,
              i % 2 === 0 ? 17538 : 0,
              i % 5 !== 2 ? (i % 2 ? 1249520 : 1248420) : 0,
              1243969,
              i === 0 ? 1251940 : 0,
            ]
              .filter(Boolean)
              .map((id) => players[i].split(',')[0] + ',' + id + ',1')
              .join(',') +
            '],1,0,0,0',
        )
      const due = pull?.script({ add, players, boss, hp, snap, away })
      for (let j = 0; j < rounds; j++) {
        const t = 2000 * j + 200
        for (let i = 0; i < n; i++) {
          due?.(t + 18 * i)
          if (!alive(i, j)) continue
          const heal = [4, 5].includes(i % 10),
            who = players[i],
            k = (j + i) % 3 === 0 ? 1 : 0
          const [id, title] = rotation[i % 10][k]
          const [foe, v] = heal ? [undefined, points(i, j)] : attack(i, j)
          if (!v) continue
          const target = heal ? hp.indexOf(Math.min(...hp.filter((x) => x > 0))) : -1
          const dst = heal ? players[target] : foe.unit
          const key = who + ',' + dst + ',' + id + ',"' + title + '",0x1'
          const crit = (j * 3 + i) % 7 === 0 ? '1' : 'nil'
          const melee = [3, 6].includes(i % 10) && j % 4 === 0
          if (!melee)
            add(t + 18 * i, 'SPELL_CAST_SUCCESS,' + key + snap(who, j, hp[i], 3500, i, undefined, t + 18 * i))
          if (heal) {
            const extra = Math.max(0, hp[target] + v - 3500)
            hp[target] += v - extra
            add(
              t + 18 * i + 1,
              'SPELL_HEAL,' +
                key +
                snap(dst, j, hp[target], 3500, target, undefined, t + 18 * i + 1) +
                ',' +
                v +
                ',' +
                v +
                ',' +
                extra +
                ',0,' +
                crit,
            )
          } else {
            foe.hp -= v
            add(
              t + 18 * i + 1,
              (melee ? 'SWING_DAMAGE,' + who + ',' + dst : 'SPELL_DAMAGE,' + key) +
                snap(foe.unit, j, foe.hp, foe.max, -1, foe.unit === boss ? undefined : [161, -88]) +
                ',' +
                v +
                ',' +
                v +
                ',-1,1,0,0,0,' +
                crit +
                ',nil,nil,ST',
            )
          }
        }
        due?.(t + 730)
        // Synthetic supplies. The same use has both a cast and an effect.
        if (j === 1 || j === 10 || j === 12 || j === 20) {
          const slot = j === 1 ? 1 : j === 10 ? 4 : j === 12 ? 5 : 3
          const item =
            j === 1
              ? '1251932,"特效法术爆破药水",1'
              : j === 10
                ? '17531,"特效法力药水",1'
                : j === 12
                  ? '27869,"黑暗符文",1'
                  : '17534,"特效治疗药水",1'
          const source = players[slot] + ',' + players[slot] + ',' + item
          add(t + 735, 'SPELL_CAST_SUCCESS,' + source)
          if (j === 10 || j === 12) {
            add(
              t + 736,
              'SPELL_ENERGIZE,' + source + (j === 10 ? ',1670,80,0,3200' : ',1120,0,0,3200'),
            )
            if (j === 12) {
              hp[slot] -= 660
              add(t + 737, 'SPELL_DAMAGE,' + source + ',660,660,-1,32,0,0,0,nil,nil,nil,ST')
            }
          } else if (j === 20) {
            const amount = Math.min(1390, 3500 - hp[slot])
            hp[slot] += amount
            add(t + 736, 'SPELL_HEAL,' + source + ',1390,1390,' + (1390 - amount) + ',0,nil')
          } else add(t + 736, 'SPELL_AURA_APPLIED,' + source + ',BUFF')
        }
        for (const i of blessed) {
          const tick = blessing(i, j)
          if (!tick || i >= n || !alive(i, j)) continue
          add(tick.at, 'SPELL_PERIODIC_ENERGIZE,' + players[2] + ',' + players[i] +
            ',25894,"强效智慧祝福",2,' + tick.gain + ',' + (36 - tick.gain) + ',0,3200')
        }
        if (alive(4, j) && (j === 2 || j === 8 || j === 19))
          add(t + 746, 'SPELL_ENERGIZE,' + players[4] + ',' + players[4] +
            ',450554,"刹那洞见",2,' + (j === 2 ? '150,50' : '200,0') + ',0,3200')
        // Sample uptime, gaps, refreshes and stack changes in the tutorial only.
        const aura = (from, to, spell, title, op, type = 'BUFF', stacks = '') => {
          if ([from, to].some((unit) => hp[players.indexOf(unit)] === 0)) return
          add(
            t + 760,
            'SPELL_AURA_' +
              op +
              ',' +
              from +
              ',' +
              to +
              ',' +
              spell +
              ',"' +
              title +
              '",0x2,' +
              type +
              stacks,
          )
        }
        if (j === 3 || j === 13)
          aura(players[5], players[4], 29166, '激活', j === 3 ? 'APPLIED' : 'REMOVED')
        if (j === 15 || j === 22)
          aura(players[4], players[4], 23684, '蓝龙光环', j === 15 ? 'APPLIED' : 'REMOVED')
        for (let i = 0; i < n; i++) {
          if (!alive(i, j)) continue
          if (i % 7 !== 4) {
            const at = (j + 24 - (i % 6)) % 24
            if (at === 0 || at === 14)
              aura(players[4], players[i], 139, '恢复', at ? 'REMOVED' : 'APPLIED')
          }
          if (i % 3 === 0 && (j === 0 || j === 29))
            aura(players[1], players[i], 1459, '奥术智慧', j ? 'REFRESH' : 'APPLIED')
          if (i % 4 === 2 && (j === 3 || j === 15 || j === 29 || j === 40))
            aura(
              players[4],
              players[i],
              17,
              '真言术：盾',
              j === 3 || j === 29 ? 'APPLIED' : 'REMOVED',
            )
          if (i % 4 === 2 && (j === 4 || j === 12 || j === 30 || j === 38))
            aura(
              players[4],
              players[i],
              6788,
              '虚弱灵魂',
              j === 4 || j === 30 ? 'APPLIED' : 'REMOVED',
              'DEBUFF',
            )
        }
        if (j === 6 || j === 14)
          aura(players[4], players[1], 10060, '能量灌注', j === 6 ? 'APPLIED' : 'REMOVED')
        if (j === 2 || j === 25)
          aura(players[0], boss, 1130, '猎人印记', j === 2 ? 'APPLIED' : 'REMOVED', 'DEBUFF')
        if (j === 7 || j === 21)
          aura(players[3], boss, 7386, '破甲攻击', j === 7 ? 'APPLIED' : 'REMOVED', 'DEBUFF')
        if (j === 9 || j === 11 || j === 18)
          aura(
            players[3],
            boss,
            7386,
            '破甲攻击',
            j === 18 ? 'REMOVED_DOSE' : 'APPLIED_DOSE',
            'DEBUFF',
            j === 11 ? ',3' : ',2',
          )
        if (pull) continue
        const avoidable = enc === 3487 && [6, 16, 17, 24].includes(j)
        const idx = j === 17 ? n - 1 : avoidable ? 2 : (j * 7 + 3) % (n - 1),
          p = players[idx]
        if (j % 13 === 3) {
          add(t + 850, 'SPELL_CAST_START,' + boss + ',' + empty + ',90002,"演示·回响",0x20')
          if (j === 16)
            add(t + 1100, 'SPELL_CAST_SUCCESS,' + boss + ',' + empty + ',90002,"演示·回响",0x20')
          else
            add(
              t + 1100,
              'SPELL_INTERRUPT,' +
                players[1] +
                ',' +
                boss +
                ',2139,"法术反制",0x40,90002,"演示·回响",32',
            )
        } else if (j % 9 === 2) {
          add(t + 880, 'SPELL_AURA_APPLIED,' + boss + ',' + p + ',90003,"演示·腐蚀",0x20,DEBUFF')
          add(
            t + 1160,
            'SPELL_DISPEL,' +
              players[2] +
              ',' +
              p +
              ',1152,"纯净术",0x2,90003,"演示·腐蚀",32,DEBUFF',
          )
          add(t + 1161, 'SPELL_AURA_REMOVED,' + boss + ',' + p + ',90003,"演示·腐蚀",0x20,DEBUFF')
        }
        const amount = Math.min(
          hp[idx] - (j === 17 ? 0 : 1),
          j === 17 ? 3500 : 530 + ((j * 237) % 900),
        )
        hp[idx] -= amount
        const key =
          boss + ',' + p + (avoidable ? ',1297898,"无情推进",0x40' : ',90004,"演示·裂地",0x1')
        add(t + 1300, 'SPELL_CAST_SUCCESS,' + key + snap(boss, j, foes[0].hp, foes[0].max))
        // While the priest's shield is up it takes its share before the hit lands.
        const shielded = idx % 4 === 2 && ((j > 3 && j <= 15) || (j > 29 && j <= 40))
        const soaked = shielded ? 640 + ((j * 131) % 420) : 0
        if (soaked)
          add(
            t + 1419,
            'SPELL_ABSORBED,' +
              key +
              ',' +
              players[4] +
              ',17,"真言术：盾",0x2,' +
              soaked +
              ',' +
              (amount + soaked) +
              ',nil',
          )
        add(
          t + 1420,
          'SPELL_DAMAGE,' +
            key +
            snap(p, j, hp[idx], 3500, idx, undefined, t + 1420) +
            ',' +
            amount +
            ',' +
            (amount + soaked) +
            ',-1,1,0,0,' +
            soaked +
            ',nil,nil,nil,ST',
        )
        if (j === 17) add(t + 1430, 'UNIT_DIED,' + empty + ',' + p + ',0')
      }
      due?.(Infinity)
      if (kill) add(rounds * 2000 - 120, 'UNIT_DIED,' + empty + ',' + boss + ',0')
      add(
        rounds * 2000,
        'ENCOUNTER_END,' +
          enc +
          ',"' +
          name +
          '",' +
          diff +
          ',' +
          n +
          ',' +
          kill +
          ',' +
          rounds * 2000,
      )
      flush()
      start += rounds * 2000 + 60000
    }
  }
  return lines.join('\r\n')
}

export function packedBattle() {
  const packed = gzipSync(exampleBattle())
  // Byte 9 names the operating system. 255 means unknown, so every system builds the same page.
  packed[9] = 255
  return packed.toString('base64')
}
