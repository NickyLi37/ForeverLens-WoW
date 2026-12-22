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
