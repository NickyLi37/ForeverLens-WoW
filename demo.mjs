// Generated teaching scenarios only. Encounter names select artwork. Events are invented.
import { readFileSync } from 'node:fs'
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
export function exampleBattle() {
  const lines = []
  let start = Date.UTC(2026, 0, 3, 19, 0, 0)
  function add(t, body) {
    const iso = new Date(start + t).toISOString()
    lines.push(
      iso.slice(5, 7) +
        '/' +
        iso.slice(8, 10) +
        '/' +
        iso.slice(0, 4) +
        ' ' +
        iso.slice(11, 23) +
        '8  ' +
        body,
    )
  }
  const zero = '0000000000000000',
    empty = zero + ',nil,0x80000000,0x0'
  const players = names.map(
    (name, i) =>
      'Player-9900-' + String(i + 1).padStart(8, '0') + ',"' + name + '-PvP-CN",0x514,0x0',
  )
  add(-1900, 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18')
  for (const [enc, name, npc, n, map, zone] of trials) {
    const diff = n === 20 ? 242 : n === 10 ? 243 : 9
    add(-1000, 'ZONE_CHANGE,' + map + ',"' + zone + '",' + diff)
    for (const kill of [3487, 3346, 1084].includes(enc) ? [0, 1] : [1]) {
      const rounds = kill ? 46 + (enc % 17) : 25
      const boss =
        'Creature-0-9900-' + map + '-10000-' + npc + '-00000000AA,"' + name + '",0x10a48,0x0'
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
      const alive = (i, j) => i !== n - 1 || j < 18
      let max = 0
      for (let j = 0; j < rounds; j++)
        for (let i = 0; i < n; i++) if (alive(i, j) && ![4, 5].includes(i % 10)) max += points(i, j)
      if (!kill) max *= 2
      let bh = max
      function snap(unit, j, health, cap, i = -1) {
        const a = (i * Math.PI * 2) / n + Math.cos(j / 5) * 0.23,
          dist = i < 0 ? 0 : [2, 3, 6].includes(i % 10) ? 4 + (i % 4) : 15 + Math.sin(i + j / 4) * 4
        return (
          ',' +
          unit.split(',')[0] +
          ',' +
          zero +
          ',' +
          health +
          ',' +
          cap +
          ',400,0,1200,0,0,0,0,' +
          Math.round(1800 + Math.cos(j / 7 + i) * 1100) +
          ',3200,0,' +
          (150 + Math.cos(a) * dist + 4 * Math.sin(j / 7)).toFixed(2) +
          ',' +
          (-80 + Math.sin(a) * dist + 3 * Math.cos(j / 6)).toFixed(2) +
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
              i % 4 === 0 ? 22888 : 0,
              1243969,
              i === 0 ? 1251940 : 0,
            ]
              .filter(Boolean)
              .map((id) => players[i].split(',')[0] + ',' + id + ',1')
              .join(',') +
            '],1,0,0,0',
        )
      for (let j = 0; j < rounds; j++) {
        const t = 2000 * j + 200
        for (let i = 0; i < n; i++) {
          if (!alive(i, j)) continue
          const heal = [4, 5].includes(i % 10),
            who = players[i],
            k = (j + i) % 3 === 0 ? 1 : 0
          const [id, title] = rotation[i % 10][k],
            v = points(i, j)
          const target = heal ? hp.indexOf(Math.min(...hp.filter((x) => x > 0))) : -1
          const dst = heal ? players[target] : boss
          const key = who + ',' + dst + ',' + id + ',"' + title + '",0x1'
          const crit = (j * 3 + i) % 7 === 0 ? '1' : 'nil'
          const melee = [3, 6].includes(i % 10) && j % 4 === 0
          if (!melee) add(t + 18 * i, 'SPELL_CAST_SUCCESS,' + key + snap(who, j, hp[i], 3500, i))
          if (heal) {
            const extra = Math.max(0, hp[target] + v - 3500)
            hp[target] += v - extra
            add(
              t + 18 * i + 1,
              'SPELL_HEAL,' +
                key +
                snap(dst, j, hp[target], 3500, target) +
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
            bh -= v
            add(
              t + 18 * i + 1,
              (melee ? 'SWING_DAMAGE,' + who + ',' + dst : 'SPELL_DAMAGE,' + key) +
                snap(boss, j, bh, max) +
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
        // Sample uptime, gaps, refreshes and stack changes in the tutorial only.
        const aura = (from, to, spell, title, op, type = 'BUFF', stacks = '') => {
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
        add(t + 1300, 'SPELL_CAST_SUCCESS,' + key + snap(boss, j, bh, max))
        add(
          t + 1420,
          'SPELL_DAMAGE,' +
            key +
            snap(p, j, hp[idx], 3500, idx) +
            ',' +
            amount +
            ',' +
            amount +
            ',-1,1,0,0,0,nil,nil,nil,ST',
        )
        if (j === 17) add(t + 1430, 'UNIT_DIED,' + empty + ',' + p + ',0')
      }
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
      start += rounds * 2000 + 60000
    }
  }
  return lines.join('\r\n')
}
