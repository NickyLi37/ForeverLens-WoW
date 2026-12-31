// Generated records only. No real player, guild or realm identifiers.
const nobody = '0000000000000000'
const bossId = 'Creature-0-9000-9901-10001-91000-00000000AA'
const petId = 'Pet-0-9000-9901-10001-92000-00000000BB'
const specs = [1485, 1482, 1486, 1491, 1487, 1484, 1488, 1489]

function unit(id: string, name: string, flags: string) {
  const label = name ? `"${name}"` : 'nil'
  return `${id},${label},${flags},0x80000000`
}

// The first pull crosses midnight. Both pulls use the same boss name and
// encounter ID. Only the second ends with a kill.
export function raidLog(size: 20 | 40 = 20, advanced = true): string {
  const players = Array.from({ length: size }, (_, i) => {
    const realm = i === 1 ? '测试乙' : '测试甲'
    const name = i < 2 ? '同名' : `队员${i + 1}`
    const id = `Player-${i === 1 ? 9002 : 9001}-${String(i + 1).padStart(8, '0')}`
    return { id, row: unit(id, `${name}-${realm}-PvP-CN`, i === 0 ? '0x511' : '0x514') }
  })
  const boss = unit(bossId, '模拟首领', '0x10a48')
  const pet = unit(petId, '模拟宠物', '0x1111')
  const empty = unit(nobody, '', '0x80000000')
  const lines: string[] = []
  const base = Date.UTC(2026, 0, 1, 23, 59, 45)
  let pull = 0
  function record(ms: number, value: string) {
    const iso = new Date(base + pull * 60000 + ms).toISOString()
    const date = `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`
    lines.push(`${date} ${iso.slice(11, 23)}8  ${value}`)
  }
  function snapshot(id: string, hp: number, max: number, radius = 0, angle = 0) {
    if (!advanced) return ''
    const owner = id === petId ? players[0].id : nobody
    const x = (150 + Math.cos(angle) * radius).toFixed(2)
    const y = (-80 + Math.sin(angle) * radius).toFixed(2)
    const facing = ((angle + Math.PI) % (2 * Math.PI)).toFixed(4)
    return `,${id},${owner},${hp},${max},400,0,1200,0,0,0,0,3200,3200,0,${x},${y},0,${facing},60`
  }
  record(
    -1000,
    `COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,${Number(advanced)},BUILD_VERSION,1.60.1,PROJECT_ID,18`,
  )
  record(-900, 'ZONE_CHANGE,9901,"模拟大厅",9')
  for (pull = 0; pull < 2; pull++) {
    // Fifteen volleys. One player dies after the eighth. One pet hit per pull.
    const bossMax = (size * 15 - 7) * 100 + 35 + (pull ? 0 : 5000)
    let bossHp = bossMax
    const victim = players[size - 1]
    const bossState = () => snapshot(bossId, bossHp, bossMax)
    const playerState = (i: number, sec: number, hp = 3200) =>
      snapshot(
        players[i].id,
        hp,
        3200,
        9 + 7 * Math.floor(i / 12),
        ((i % 12) * Math.PI) / 6 + sec / 16,
      )
    record(0, `ENCOUNTER_START,9902,"模拟首领",9,${size},9901`)
    players.forEach(({ id }, i) => {
      const attributes = [
        0,
        120,
        95,
        152,
        101,
        82,
        ...Array(16).fill(0),
        1650,
        specs[i % specs.length],
      ]
      record(0, `COMBATANT_INFO,${id},${attributes.join(',')},[],(0,0,0,0),[],[],1,0,0,0`)
    })
    record(200, `SPELL_SUMMON,${players[0].row},${pet},883,"召唤宠物",0x1`)
    for (let sec = 2; sec <= 30; sec += 2) {
      const ms = sec * 1000
      players.forEach(({ row }, i) => {
        if (i === size - 1 && sec >= 18) return
        record(
          ms + i * 2,
          `SPELL_CAST_SUCCESS,${row},${boss},90001,"测试射线",0x40${playerState(i, sec)}`,
        )
        bossHp -= 100
        record(
          ms + i * 2 + 1,
          `SPELL_DAMAGE,${row},${boss},90001,"测试射线",0x40${bossState()},100,125,-1,64,0,0,0,nil,nil,nil,ST`,
        )
      })
      if (sec === 2) {
        const hit = ',35,47,-1,1,0,0,0,nil,nil,nil'
        record(2200, `SWING_DAMAGE,${pet},${boss}${snapshot(petId, 900, 900, 3)}${hit}`)
        bossHp -= 35
        if (advanced) record(2208, `SWING_DAMAGE_LANDED,${pet},${boss}${bossState()}${hit}`)
      }
      if (sec === 4) {
        record(4200, `SPELL_CAST_START,${boss},${empty},90002,"回响",0x20`)
        record(
          5100,
          `SPELL_INTERRUPT,${players[1].row},${boss},2139,"法术反制",0x40,90002,"回响",32`,
        )
      }
      if (sec === 8) {
        record(8500, `SPELL_CAST_SUCCESS,${boss},${victim.row},90003,"腐蚀",0x20${bossState()}`)
        record(8510, `SPELL_AURA_APPLIED,${boss},${victim.row},90003,"腐蚀",0x20,DEBUFF`)
        record(
          8700,
          `SPELL_DAMAGE,${boss},${victim.row},90003,"腐蚀",0x20${playerState(size - 1, 8.7, 2900)},300,320,-1,32,0,0,0,nil,nil,nil,ST`,
        )
        record(
          9200,
          `SPELL_DISPEL,${players[2].row},${victim.row},1152,"纯净术",0x2,90003,"腐蚀",32,DEBUFF`,
        )
        record(9210, `SPELL_AURA_REMOVED,${boss},${victim.row},90003,"腐蚀",0x20,DEBUFF`)
        record(
          9600,
          `SPELL_HEAL,${players[4].row},${victim.row},2061,"快速治疗",0x2${playerState(size - 1, 9.6)},500,500,200,0,nil`,
        )
      }
      if (sec === 16) {
        record(16200, `SPELL_CAST_START,${boss},${empty},90004,"裂地",0x1`)
        record(17200, `SPELL_CAST_SUCCESS,${boss},${victim.row},90004,"裂地",0x1${bossState()}`)
        record(
          17300,
          `SPELL_DAMAGE,${boss},${victim.row},90004,"裂地",0x1${playerState(size - 1, 17.3, 0)},3200,3500,-1,1,0,0,0,nil,nil,nil,ST`,
        )
        record(17350, `UNIT_DIED,${empty},${victim.row},0`)
      }
    }
    if (pull) record(30100, `UNIT_DIED,${empty},${boss},0`)
    record(31000, `ENCOUNTER_END,9902,"模拟首领",9,${size},${pull},31000`)
  }
  return lines.join('\r\n')
}

// Hits that name no source: falls and Phasic Rend. In the first pull a shield is up from
// the start and its last hit takes exactly what is left, the boss heals once, and three
// members fall to their death. The second pull is a kill with none of that.
export function hazardLog(): string {
  const members = [1, 2, 3, 4, 5].map((n) =>
    unit(`Player-9001-0000001${n}`, `旅人${n}-测试丙-PvP-CN`, n === 1 ? '0x511' : '0x514'),
  )
  const boss = unit('Creature-0-9000-2981-10001-261790-00000000AA', '阿斯特蕾亚', '0x10a48')
  const empty = unit(nobody, '', '0x80000000')
  const shield = '1291149,"棱彩神盾",0x7f'
  const spell = '90001,"测试射线",0x40'
  const lines: string[] = []
  let pull = 0
  function record(sec: number, value: string) {
    const iso = new Date(Date.UTC(2026, 0, 3, 20, pull * 2) + sec * 1000).toISOString()
    lines.push(`${iso.slice(5, 7)}/${iso.slice(8, 10)}/2026 ${iso.slice(11, 23)}8  ${value}`)
  }
  function hit(sec: number, who: number, amount: number, taken = 0) {
    const blow = `${members[who]},${boss},${spell}`
    if (taken) record(sec, `SPELL_ABSORBED,${blow},${boss},${shield},${taken},${taken},nil`)
    record(
      sec,
      amount
        ? `SPELL_DAMAGE,${blow},${amount},${amount + taken},-1,64,0,0,${taken},nil,nil,nil,ST`
        : `SPELL_MISSED,${blow},ABSORB,nil,${taken},${taken},nil,ST`,
    )
  }
  const strike = (sec: number, src: string, who: number, ability: string, amount: number) =>
    record(
      sec,
      `SPELL_DAMAGE,${src},${members[who]},${ability},${amount},${amount},-1,64,0,0,0,nil,nil,nil,ST`,
    )
  const fall = (sec: number, who: number, amount: number) =>
    record(
      sec,
      `ENVIRONMENTAL_DAMAGE,${empty},${members[who]},Falling,${amount},${amount},0,1,0,0,0,nil,nil,nil`,
    )
  record(-60, 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18')
  record(-59, 'ZONE_CHANGE,2981,"海加尔峰",9')
  record(-30, `SPELL_AURA_APPLIED,${boss},${boss},${shield},BUFF,1000`)
  for (; pull < 2; pull++) {
    record(0, 'ENCOUNTER_START,3339,"迷时军团",9,20,2981')
    members.forEach((_, i) => hit(1 + i, i, 500))
    for (const who of [1, 2]) {
      strike(6, empty, who, '1294938,"相位撕裂",0x40', 700)
      strike(7, boss, who, '90004,"裂地",0x1', 400)
    }
    fall(8, 1, 90)
    if (!pull) {
      hit(10, 0, 0, 600)
      hit(20, 3, 0, 400)
      record(20, `SPELL_AURA_REMOVED,${boss},${boss},${shield},BUFF,0`)
      record(25, `SPELL_HEAL,${boss},${boss},90005,"愈合",0x8,300,300,0,0,nil`)
      for (const who of [1, 2, 3]) {
        fall(30 + who, who, 3000)
        record(30.05 + who, `UNIT_DIED,${empty},${members[who]},0`)
      }
    }
    record(40, `ENCOUNTER_END,3339,"迷时军团",9,20,${pull},40000`)
  }
  return lines.join('\r\n')
}

// encounter, name, its units, map, seconds, health left in percent, what kills in turn. Without
// a number it is the environment.
type Pull = [number, string, [number, string][], number, number, number, [number, string][]]
const well: Pull[2] = [[259866, '悲伤之井']]
const amethrax: Pull[2] = [[259907, '阿梅斯拉克斯']]
const pair: Pull[2] = [
  [259905, '拉弗斯'],
  [259906, '达莉莎'],
]
const songwood: Pull[2] = [[259911, '德利纳尔·歌木']]
const darkhallow: Pull[2] = [[259912, '索尼娅·暗影之谷']]
const swell: Pull[6] = [[1293604, '狂暴巨浪']]
// Two parts of one ability: the same name under two numbers.
const expulsion: Pull[6] = [
  [1305127, '紫水晶爆发'],
  [1305128, '紫水晶爆发'],
]
const cascade: Pull[6] = [
  [1295641, '奥术瀑流'],
  [1297898, '无情推进'],
]
const shadows: Pull[6] = [
  [1305327, '暗影之池'],
  [1292387, '暗影打击'],
  [1305327, '暗影之池'],
  [1308915, '渡鸦印记'],
]
const nightPulls: Pull[] = [
  [1084, '奥妮克希亚', [[10184, '奥妮克希亚']], 249, 204, 0, []],
  [3491, '寒嚎', [[259867, '寒嚎']], 3052, 172, 0, []],
  [3483, '悲伤之井', well, 3052, 96, 61, swell],
  [3483, '悲伤之井', well, 3052, 228, 0, []],
  [3484, '阿梅斯拉克斯', amethrax, 3052, 143, 44, expulsion],
  [3484, '阿梅斯拉克斯', amethrax, 3052, 219, 12, expulsion],
  [3484, '阿梅斯拉克斯', amethrax, 3052, 261, 0, []],
  [3485, '萨亚德的折磨', pair, 3052, 187, 30, swell],
  [3485, '萨亚德的折磨', pair, 3052, 246, 0, []],
  [3486, '长者纠爪', [[259904, '长者纠爪']], 3052, 233, 0, []],
  [3487, '德利纳尔·歌木', songwood, 3052, 61, 88, cascade],
  [3487, '德利纳尔·歌木', songwood, 3052, 214, 35, cascade],
  [3487, '德利纳尔·歌木', songwood, 3052, 302, 0, cascade],
  ...[92, 71, 74, 55, 58, 41, 37, 44, 29, 31, 18, 22, 9.6, 3.2].map((left): Pull => {
    const seconds = Math.round(400 - 3.4 * left)
    return [3490, '索尼娅·暗影之谷', darkhallow, 3052, seconds, left, shadows]
  }),
]
const ten = Array.from({ length: 10 }, (_, i) => `队员${i + 1}-测试甲`)
/** Writes a log for invented raiders. The clock stands at `now` and moves with the fights. */
function scribe(now: number, team = ten) {
  const lines: string[] = []
  const raiders = team.map((name, i) => {
    const id = 'Player-9001-' + String(i + 1).padStart(8, '0')
    return { id, row: unit(id, name + '-PvP-CN', i ? '0x514' : '0x511') }
  })
  const creature = (npc: number, spawn: number) =>
    `Creature-0-9000-3052-10001-${npc}-${String(spawn).padStart(10, '0')}`
  const record = (value: string, after = 0) => {
    const iso = new Date(now + after).toISOString()
    lines.push(
      `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)} ${iso.slice(11, 23)}8  ${value}`,
    )
  }
  const state = (id: string, hp: number, max: number) =>
    `,${id},${nobody},${hp},${max},400,0,1200,0,0,0,0,3200,3200,0,150.00,-80.00,0,0.0000,60`
  const hit = (from: string, to: string, spell: string, amount: number, after: number, at = '') =>
    record(`SPELL_DAMAGE,${from},${to},${spell},0x20${at},${amount},${amount},-1,32,0,0,0,nil,nil,nil,ST`, after)
  const start = () =>
    record('COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18')
  let map = 0
  const enter = (next: number, name: string) => {
    if (map !== next) record(`ZONE_CHANGE,${(map = next)},"${name}",9`)
  }
  function trash(seconds: number, spawn: number) {
    const mob = unit(creature(260001, spawn), '模拟小怪', '0xa48')
    for (let t = 0; t <= seconds; t += 6)
      hit(raiders[(t / 6) % 10].row, mob, '116,"寒冰箭"', 400, t * 1000)
    now += seconds * 1000
  }
  /** `early` is when one of the last two raiders falls, long before the others. `course` says when
   * everybody falls, from the last raider to the first. */
  function pull([id, name, units, , seconds, left, spells]: Pull, spawn: number, early?: number, course?: number[]) {
    record(`ENCOUNTER_START,${id},"${name}",9,${team.length},${map}`)
    raiders.forEach(({ id }, i) => {
      const stats = [0, 120, 95, 152, 101, 82, ...Array(16).fill(0), 1650, specs[i % specs.length]]
      record(`COMBATANT_INFO,${id},${stats.join(',')},[],(0,0,0,0),[],[],1,0,0,0`)
    })
    const bosses = units.map(([npc, label]) => {
      const guid = creature(npc, spawn)
      return { guid, row: unit(guid, label, '0x10a48') }
    })
    const max = 200000
    for (let t = 4; t < seconds; t += 4)
      bosses.forEach(({ guid, row }, i) => {
        const share = 1 - (1 - left / 100) * (t / (seconds - 1))
        const at = state(guid, Math.round(max * Math.min(1, share)), max)
        hit(raiders[(t / 4 + i) % 10].row, row, '116,"寒冰箭"', 400, t * 1000, at)
      })
    for (const { guid, row } of bosses)
      hit(raiders[0].row, row, '116,"寒冰箭"', 400, seconds * 1000 - 500, state(guid, max * left / 100, max))
    // A wipe takes eight of ten, a kill one of them.
    const falls = course ?? Array.from({ length: spells.length ? (left ? 8 : 1) : 0 }, (_, i) => seconds - 14 + i)
    if (early != null) falls.push(early)
    falls.forEach((second, i) => {
      const [spell, label] = spells[i % spells.length]
      const { id, row } = raiders[team.length - 1 - i]
      const after = second * 1000
      const empty = unit(nobody, '', '0x80000000')
      const at = state(id, 0, 3200)
      if (spell) hit(bosses[0].row, row, `${spell},"${label}"`, 3200, after, at)
      else
        record(
          `ENVIRONMENTAL_DAMAGE,${empty},${row}${at},${label},3200,3200,0,1,0,0,0,nil,nil,nil`,
          after,
        )
      record(`UNIT_DIED,${empty},${row},0`, after + 40)
    })
    now += seconds * 1000
    record(`ENCOUNTER_END,${id},"${name}",9,${team.length},${Number(!left)},${seconds * 1000}`)
  }
  /** Interrupts and dispels in the first seconds of the pull that comes next. */
  function tools(npc: number, spawn: number, kicks: number, cleanses: number) {
    const boss = unit(creature(npc, spawn), '首领', '0x10a48')
    for (let i = 0; i < kicks; i++)
      record(`SPELL_INTERRUPT,${raiders[i % 10].row},${boss},2139,"法术反制",0x40,90002,"回响",32`, 5000 + i * 900)
    for (let i = 0; i < cleanses; i++)
      record(
        `SPELL_DISPEL,${raiders[2].row},${raiders[i % 10].row},1152,"纯净术",0x2,90003,"腐蚀",32,DEBUFF`,
        5400 + i * 900,
      )
  }
  // Somebody hit the boss by mistake. Three seconds later it was back in its place.
  function reset([id, name, [[npc, label]]]: Pull, spawn: number) {
    record(`ENCOUNTER_START,${id},"${name}",9,10,${map}`)
    const boss = unit(creature(npc, spawn), label, '0x10a48')
    record(`SPELL_MISSED,${raiders[0].row},${boss},116,"寒冰箭",0x20,RESIST,nil,ST`, 500)
    now += 3000
    record(`ENCOUNTER_END,${id},"${name}",9,10,0,3000`)
  }
  return {
    start,
    enter,
    trash,
    tools,
    pull,
    reset,
    raiders,
    creature,
    record,
    state,
    wait: (seconds: number) => (now += seconds * 1000),
    until: (time: number) => (now = time),
    text: () => lines.sort((a, b) => a.slice(0, 23).localeCompare(b.slice(0, 23))).join('\r\n'),
  }
}

/** An invented evening in two raids, with trash, wipes and one boss that stays up.
 * Three quarters of an hour after midnight on the day before last there was a short one. */
export function nightLog() {
  const log = scribe(Date.UTC(2026, 0, 6, 0, 45))
  log.start()
  log.enter(249, '奥妮克希亚的巢穴')
  log.pull([1084, '奥妮克希亚', [[10184, '奥妮克希亚']], 249, 151, 38, [[18392, '火球术']]], 1)
  log.wait(240)
  log.pull(nightPulls[0], 2)
  log.until(Date.UTC(2026, 0, 7, 19, 30))
  let last = 0
  nightPulls.forEach((next, i) => {
    log.enter(next[3], next[3] === 249 ? '奥妮克希亚的巢穴' : '深穴')
    if (next[0] !== last) {
      log.wait(45)
      log.trash(next[3] === 249 ? 60 : 150, 100 + i)
      log.wait(50)
    } else log.wait(165)
    log.pull(next, 10 + i)
    last = next[0]
  })
  return log.text()
}

/** Two days later: two dungeons, an hour that nobody logged, and a boss of the raid that a
 * second group does not get down. */
export function laterLog() {
  const spells: Pull[6] = [...expulsion, [0, 'Falling']]
  const log = scribe(Date.UTC(2026, 0, 9, 20, 0))
  log.start()
  log.enter(90, '诺莫瑞根')
  log.pull([2770, '电刑器6000型', [[6235, '电刑器6000型']], 90, 95, 0, []], 1)
  log.wait(540)
  log.enter(2998, '挖掘场：湿地')
  log.trash(210, 2)
  log.wait(60)
  log.pull([3482, '遗迹守卫者', [[260326, '遗迹守卫者']], 2998, 175, 0, []], 3)
  log.until(Date.UTC(2026, 0, 9, 21, 20))
  log.start()
  log.enter(3052, '深穴')
  for (const [i, left] of [44, 0, 25, 5].entries()) {
    log.wait(180)
    log.pull([3484, '阿梅斯拉克斯', amethrax, 3052, 260 - left, left, spells], 4 + i)
  }
  return log.text()
}

const summit: [number, string, number][] = [
  [3337, '班达拉尔，巅峰守卫', 249790],
  [3338, '老暮暗潜伏者', 250070],
  [3339, '迷时军团', 250081],
  [3340, '希尔维斯翠丝与风暴怨灵', 257638],
  [3341, '月蚀女祭司', 249787],
  [3342, '阿拉罗的复苏', 253861],
  [3343, '追踪者静风', 250074],
  [3344, '腐朽古树', 250076],
  [3345, '深渊者加拉里斯', 250075],
  [3346, '鬼影缠身的卡斯里斯', 250077],
  [3347, '荆棘议会', 250082],
  [3348, '缚梦者尼苏斯', 250078],
  [3349, '荒野之王', 250079],
]
/** An evening against all thirteen bosses of the largest raid. The last one stays up. Boss number
 * n is interrupted n times in every pull and has n + 20 dispels. */
export function summitLog() {
  const log = scribe(Date.UTC(2026, 0, 10, 19, 0))
  log.start()
  log.enter(2981, '海加尔峰')
  let spawn = 0
  for (const [i, [id, name, npc]] of summit.entries())
    for (const left of i === 12 ? Array<number>(14).fill(20.5) : i % 2 ? [40, 0] : [0]) {
      log.wait(90)
      log.tools(npc, ++spawn, i + 1, i + 21)
      log.pull([id, name, [[npc, name]], 2981, 300, left, shadows], spawn)
    }
  return log.text()
}

/** Forty raiders with the longest names there are, and all of them fall: two early, seven within
 * five seconds, the others one after the other. */
export function fallenLog() {
  const letters = 'abcdefghij'
  const team = Array.from({ length: 40 }, (_, i) => {
    const [tens, ones] = [letters[Math.floor(i / 10)], letters[i % 10]]
    return i % 2 ? `霜语者大法${'甲乙丙丁'[Math.floor(i / 10)]}-暮光传人${'子丑寅卯辰巳午未申酉'[i % 10]}` : `Wilhelmina${tens}${ones}-Moonwhispers`
  })
  const course = [40, 72, ...Array.from({ length: 7 }, (_, i) => 100 + i * 0.8), ...Array.from({ length: 31 }, (_, i) => 110 + i * 1.6)]
  const log = scribe(Date.UTC(2026, 0, 16, 20, 0), team)
  log.start()
  log.enter(2981, '海加尔峰')
  const spells: Pull[6] = [[1272606, '箭雨'], [1272606, '箭雨'], [1269532, '同化'], [1305127, '紫水晶爆发']]
  log.pull([3340, '希尔维斯翠丝与风暴怨灵', [[257638, '希尔维斯翠丝·暮歌']], 2981, 162, 37.5, spells], 1, undefined, course)
  return log.text()
}

/** One druid against the boss, in the last ten seconds of her life: ticks, a shield that gives out, two
 * healers, a defensive, a healthstone, and a blow too many. She drank her stone at 54 s and dies at 60 s. */
export function lastStandLog() {
  const log = scribe(Date.UTC(2026, 0, 17, 20, 0))
  log.start()
  log.enter(3052, '深穴')
  const boss = unit(log.creature(259912, 1), '索尼娅·暗影之谷', '0x10a48')
  const [paladin, priest, druid] = [2, 4, 5].map((i) => log.raiders[i])
  const empty = unit(nobody, '', '0x80000000')
  const max = 4000
  let hp = 3600
  const at = () => log.state(druid.id, hp, max)
  const hurt = (second: number, amount: number, spell = '1308915,"渡鸦印记"', over = 0) => {
    hp = Math.max(0, hp - amount)
    log.record(
      `SPELL_DAMAGE,${boss},${druid.row},${spell},0x20${at()},${amount + over},${amount + over},${over || -1},32,0,0,0,nil,nil,nil,ST`,
      second * 1000,
    )
  }
  const mend = (second: number, from: { row: string }, spell: string, amount: number, over = 0) => {
    hp += amount
    log.record(`SPELL_HEAL,${from.row},${druid.row},${spell},0x2${at()},${amount + over},${amount + over},${over},0,nil`, second * 1000)
  }
  const bark = (from: number, to: number) => {
    log.record(`SPELL_CAST_SUCCESS,${druid.row},${empty},22812,"树皮术",0x8${at()}`, from * 1000)
    log.record(`SPELL_AURA_APPLIED,${druid.row},${druid.row},22812,"树皮术",0x8,BUFF`, from * 1000)
    log.record(`SPELL_AURA_REMOVED,${druid.row},${druid.row},22812,"树皮术",0x8,BUFF`, to * 1000)
  }
  bark(10, 25)
  hurt(49.5, 100)
  log.record(`SPELL_AURA_APPLIED,${priest.row},${druid.row},10901,"真言术：盾",0x2,BUFF,600`, 49800)
  // The shield takes a whole tick, then what it still can of a swing.
  log.record(`SPELL_ABSORBED,${boss},${druid.row},1308915,"渡鸦印记",0x20,${priest.row},10901,"真言术：盾",0x2,100,100,nil`, 50400)
  log.record(`SPELL_MISSED,${boss},${druid.row},1308915,"渡鸦印记",0x20,ABSORB,nil,100,100,nil,ST`, 50400)
  hp -= 700
  log.record(`SPELL_ABSORBED,${boss},${druid.row},${priest.row},10901,"真言术：盾",0x2,500,1200,nil`, 51000)
  log.record(`SWING_DAMAGE_LANDED,${boss},${druid.row}${at()},700,1200,-1,1,0,0,500,nil,nil,nil`, 51000)
  log.record(`SPELL_AURA_REMOVED,${priest.row},${druid.row},10901,"真言术：盾",0x2,BUFF,0`, 51000)
  for (const second of [51.5, 52]) hurt(second, 100)
  bark(52.2, 60)
  for (const second of [52.5, 53, 53.5, 54]) hurt(second, 100)
  log.record(`SPELL_CAST_SUCCESS,${druid.row},${empty},11732,"特效治疗石",0x20${at()}`, 54200)
  mend(54.2, druid, '11732,"特效治疗石"', 500)
  for (const second of [54.5, 55]) hurt(second, 100)
  mend(55.6, priest, '10917,"快速治疗"', 600)
  mend(55.8, paladin, '19943,"圣光闪现"', 300)
  mend(55.9, priest, '10917,"快速治疗"', 400, 200)
  // All of this one went over.
  mend(55.95, paladin, '19943,"圣光闪现"', 0, 300)
  for (const second of [56, 56.5, 57, 57.5, 58, 58.5]) hurt(second, 150)
  mend(59.1, paladin, '19943,"圣光闪现"', 200)
  hurt(60, hp, '1292387,"暗影打击"', 900)
  log.record(`UNIT_DIED,${empty},${druid.row},0`, 60040)
  log.pull([3490, '索尼娅·暗影之谷', [[259912, '索尼娅·暗影之谷']], 3052, 90, 55, []], 1, undefined, [])
  return log.text()
}

/** A short evening whose first pull was reset at once. */
export function resetLog() {
  const log = scribe(Date.UTC(2026, 0, 12, 20, 0))
  log.start()
  log.enter(3052, '深穴')
  log.reset(nightPulls[2], 1)
  log.wait(240)
  log.pull(nightPulls[1], 2)
  return log.text()
}

/** A kill in which one ability lands three times and hits seven raiders each time. Nobody dies. */
export function volleyLog() {
  const log = scribe(Date.UTC(2026, 0, 18, 20, 0))
  log.start()
  log.enter(2981, '海加尔峰')
  const boss = unit(log.creature(249787, 1), '月蚀女祭司', '0x10a48')
  for (const second of [40, 80, 120])
    for (const [i, { id, row }] of log.raiders.slice(0, 7).entries())
      log.record(
        `SPELL_DAMAGE,${boss},${row},1294728,"星辰坠落",0x20${log.state(id, 1500, 3200)},900,900,-1,64,0,0,0,nil,nil,nil,ST`,
        second * 1000 + i * 40,
      )
  log.pull([3341, '月蚀女祭司', [[249787, '月蚀女祭司']], 2981, 200, 0, []], 1, undefined, [])
  return log.text()
}

/** One failed pull and nothing else. One raider falls a minute before the others. */
export function loneLog() {
  const log = scribe(Date.UTC(2026, 0, 14, 20, 0))
  log.start()
  log.enter(3052, '深穴')
  log.pull(nightPulls[2], 1, 22)
  return log.text()
}

/** One boss, two summoned waves with the same NPC ID, a namesake of a
 * different type, a ranged attacker untouched by the raid and a passive target. */
export function enemyLog() {
  const raw = raidLog(20, false).split(/\r?\n/)
  const lines = [...raw.slice(0, 2), ...raw.slice(raw.map((s) => s.includes(' ENCOUNTER_START,')).lastIndexOf(true))]
  const added: string[] = []
  const mage = unit('Player-9001-00000001', '同名-测试甲-PvP-CN', '0x511')
  const hunter = unit('Player-9002-00000002', '同名-测试乙-PvP-CN', '0x514')
  const pet = unit(petId, '模拟宠物', '0x1111')
  const mob = (npc: number, key: number, name = '守卫') =>
    unit('Creature-0-9000-9901-10001-' + npc + '-00000000A' + key, name, '0xa48')
  const one = mob(70001, 1)
  const two = mob(70001, 2)
  const other = mob(70002, 3)
  const hit = (src: string, dst: string, amount: number, id = 99009, spell = '猛击') => {
    const when = '01/02/2026 00:00:50.' + String(200 + added.length * 40) + '8  '
    added.push(when + 'SPELL_DAMAGE,' + src + ',' + dst + ',' + id + ',"' + spell +
      '",0x1,' + amount + ',' + amount + ',-1,1,0,0,0,nil,nil,nil,ST')
  }
  hit(one, mage, 100)
  hit(mage, one, 1000, 133, '火球术')
  hit(hunter, one, 250, 75, '自动射击')
  hit(pet, one, 250, 17253, '撕咬')
  hit(one, hunter, 320, 116, '寒冰箭')
  hit(hunter, two, 500, 75, '自动射击')
  hit(two, mage, 780)
  hit(other, mage, 200)
  hit(mage, other, 800, 133, '火球术')
  hit(mob(70003, 4, '远处的弓手'), hunter, 755, 75, '自动射击')
  hit(mage, mob(70004, 5, '图腾'), 280, 133, '火球术')
  lines.splice(lines.findIndex((s) => s.includes(' 00:00:51.')), 0, ...added)
  return lines.join('\r\n')
}

/** A raid that no list knows: its map, its two bosses and every one of their abilities are
 * invented. The first boss takes three pulls, the last one is a kill. */
export function newRaidLog(): string {
  const members = Array.from({ length: 20 }, (_, i) =>
    unit(`Player-9001-${String(700 + i).padStart(8, '0')}`, `新兵${i + 1}-测试服-PvP-CN`, i ? '0x514' : '0x511'),
  )
  const guid = (npc: number, n = 'AA') => `Creature-0-9000-4001-10001-${npc}-00000000${n}`
  const guard = unit(guid(990001), '试炼守卫', '0x10a48')
  const lord = unit(guid(990002), '试炼领主', '0x10a48')
  const squire = unit(guid(990003), '试炼侍从', '0xa48')
  const beast = unit(guid(990004), '路过的野兽', '0xa48')
  const empty = unit(nobody, '', '0x80000000')
  const lines: string[] = []
  let start = 0
  function record(sec: number, value: string) {
    const iso = new Date(Date.UTC(2026, 0, 4, 20) + (start + sec) * 1000).toISOString()
    lines.push(`${iso.slice(5, 7)}/${iso.slice(8, 10)}/2026 ${iso.slice(11, 23)}8  ${value}`)
  }
  const stand = (who: string, i: number, hp = 3000) =>
    `,${who.split(',')[0]},${nobody},${hp},3000,400,0,1200,0,0,0,0,3200,3200,0,${(150 + 9 * Math.cos(i)).toFixed(2)},${(-80 + 9 * Math.sin(i)).toFixed(2)},0,1.5000,60`
  const hurt = (sec: number, src: string, who: number, ability: string, amount: number, type = 'SPELL_DAMAGE') =>
    record(
      sec,
      `${type},${src},${members[who]},${ability}${stand(members[who], who)},${amount},${amount},-1,8,0,0,0,nil,nil,nil,ST`,
    )
  const start_ = (sec: number, src: string, ability: string) =>
    record(sec, `SPELL_CAST_START,${src},${empty},${ability}`)
  const cast = (sec: number, src: string, ability: string, dst = empty) =>
    record(sec, `SPELL_CAST_SUCCESS,${src},${dst},${ability}${stand(src, 0, 90000)}`)
  const kick = (sec: number, who: number, dst: string, ability: string) =>
    record(sec, `SPELL_INTERRUPT,${members[who]},${dst},2139,"法术反制",0x40,${ability.replace(/0x/, '')}`)
  const quake = '1700001,"雷鸣震击",0x8'
  const mark = '1700002,"灼热标记",0x4'
  const bolt = '1700003,"暗影飞箭",0x20'
  const lava = '1700004,"熔火池",0x4'
  const rage = '1700005,"狂怒",0x1'
  const mend = '1700006,"治疗波",0x8'
  function pull(id: number, name: string, boss: string, length: number, kill: boolean) {
    record(0, `ENCOUNTER_START,${id},"${name}",9,20,4001`)
    for (let sec = 1; sec < length; sec += 2)
      members.forEach((who, i) => {
        if (i % 4 !== (sec >> 1) % 4) return
        record(
          sec + i / 100,
          `SPELL_DAMAGE,${who},${boss},90001,"测试射线",0x40${stand(boss, 0, 90000)},300,300,-1,64,0,0,0,nil,nil,nil,ST`,
        )
      })
    // Every twenty seconds on everybody.
    for (let sec = 10; sec < length; sec += 20) {
      cast(sec, boss, quake)
      members.forEach((_, i) => hurt(sec + 0.05, boss, i, quake, 400))
    }
    if (boss !== guard) return record(length, `ENCOUNTER_END,${id},"${name}",9,20,${+kill},${length * 1000}`)
    // A cast of two seconds. Two in three are interrupted, the third one hits.
    for (let n = 0, sec = 8; sec + 2 < length; n++, sec += 12) {
      start_(sec, boss, bolt)
      if (n % 3 < 2) kick(sec + 1, 3, boss, bolt)
      else {
        cast(sec + 2, boss, bolt, members[5])
        hurt(sec + 2.1, boss, 5, bolt, 1200)
      }
    }
    // Three members at a time. The first of them is dispelled.
    for (let sec = 15; sec < length; sec += 30)
      for (const who of [6, 7, 8]) {
        record(sec, `SPELL_AURA_APPLIED,${boss},${members[who]},${mark},DEBUFF`)
        if (who === 6)
          record(sec + 3, `SPELL_DISPEL,${members[9]},${members[who]},988,"驱散魔法",0x2,${mark.replace(/0x/, '')},DEBUFF`)
        record(sec + (who === 6 ? 3 : 8), `SPELL_AURA_REMOVED,${boss},${members[who]},${mark},DEBUFF`)
      }
    // It lies on the ground and names no source.
    for (const sec of [31, 32, 33]) hurt(sec, empty, 10, lava, 200, 'SPELL_PERIODIC_DAMAGE')
    // An add that heals and is hit.
    start_(40, squire, mend)
    kick(41, 3, squire, mend)
    record(
      41.5,
      `SPELL_DAMAGE,${members[1]},${squire},90001,"测试射线",0x40${stand(squire, 1, 9000)},300,300,-1,64,0,0,0,nil,nil,nil,ST`,
    )
    // Next to the room, never part of the fight. And a marker of the developers.
    record(42, `SPELL_AURA_APPLIED,${beast},${beast},1700007,"树皮术",0x8,BUFF`)
    cast(43, boss, '1700008,"[DNT] Line of Sight",0x1')
    if (length > 90) record(90, `SPELL_AURA_APPLIED,${boss},${boss},${rage},BUFF`)
    if (!kill)
      for (const who of [5, 11, 12]) {
        hurt(length - 3 + who / 10, boss, who, quake, 3000)
        record(length - 3 + who / 10 + 0.05, `UNIT_DIED,${empty},${members[who]},0`)
      }
    if (kill) record(length - 0.1, `UNIT_DIED,${empty},${boss},0`)
    record(length, `ENCOUNTER_END,${id},"${name}",9,20,${+kill},${length * 1000}`)
  }
  record(-60, 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18')
  record(-59, 'ZONE_CHANGE,4001,"春季新团本",9')
  for (const [at, length] of [[0, 70], [300, 100], [600, 100]] as const) {
    start = at
    pull(3990, '试炼守卫', guard, length, at === 600)
  }
  start = 1000
  pull(3991, '试炼领主', lord, 60, false)
  // Written ability by ability, read by time.
  return lines.sort((a, b) => a.slice(0, 24).localeCompare(b.slice(0, 24))).join('\r\n')
}
