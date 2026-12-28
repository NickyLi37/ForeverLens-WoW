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
/** Writes a log for ten invented raiders. The clock stands at `now` and moves with the fights. */
function scribe(now: number) {
  const lines: string[] = []
  const raiders = Array.from({ length: 10 }, (_, i) => {
    const id = 'Player-9001-' + String(i + 1).padStart(8, '0')
    return { id, row: unit(id, `队员${i + 1}-测试甲-PvP-CN`, i ? '0x514' : '0x511') }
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
  /** `early` is when one of the last two raiders falls, long before the others. */
  function pull([id, name, units, , seconds, left, spells]: Pull, spawn: number, early?: number) {
    record(`ENCOUNTER_START,${id},"${name}",9,10,${map}`)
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
    const falls = Array.from({ length: spells.length ? (left ? 8 : 1) : 0 }, (_, i) => seconds - 14 + i)
    if (early != null) falls.push(early)
    falls.forEach((second, i) => {
      const [spell, label] = spells[i % spells.length]
      const { id, row } = raiders[9 - i]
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
    record(`ENCOUNTER_END,${id},"${name}",9,10,${Number(!left)},${seconds * 1000}`)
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
    pull,
    reset,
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
