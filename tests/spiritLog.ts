// Two wholly synthetic pulls with two spirits detonating on the same tick.
export function spiritLog() {
  const boss = 'Creature-0-1-2981-1-222222-AA,"荒野之王",0xa48,0'
  const spirit = (id: number) => 'Creature-0-1-2981-1-256654-0' + id + ',"荒野之灵",0xa48,0'
  const party = ['Aster', 'Birch', 'Coral', 'Dawn', 'Ember']
    .map((name, i) => 'Player-1-' + (i + 1) + ',"' + name + '-Oak-TestRealm-TestRegion",0x511,0')
  const [a, b, c, d, e] = party
  const summon = (id: number) => 'SPELL_SUMMON,' + boss + ',' + spirit(id) + ',1269510,"荒野之灵",1'
  const gaze = (id: number, who: string, kind = 'AURA_APPLIED') =>
    'SPELL_' + kind + ',' + spirit(id) + ',' + who + ',1327369,"凝视",1,DEBUFF'
  const boom = (id: number) =>
    'SPELL_INSTAKILL,' + spirit(id) + ',' + spirit(id) + ',1269508,"引爆",8'
  const hit = (id: number, who: string, n: number, excess = -1) =>
    'SPELL_DAMAGE,' + spirit(id) + ',' + who + ',1269508,"引爆",8,' + n + ',' + n +
    ',' + excess + ',8,0,0,0,nil,nil,nil,ST'
  const miss = (id: number, who: string) =>
    'SPELL_MISSED,' + spirit(id) + ',' + who + ',1269508,"引爆",8,RESIST,nil,500'
  const rows: string[] = []
  for (const minute of ['01', '03']) {
    const line = (s: string, event: string) => rows.push('12/1/2026 08:' + minute + ':' + s + '  ' + event)
    if (minute === '01') {
      line('00.0000', 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18')
      line('00.1000', 'ZONE_CHANGE,2981,"海加尔峰",243')
    }
    line('01.0000', 'ENCOUNTER_START,3349,"荒野之王",243,10,2981')
    for (const p of party) {
      line('02.0000', 'SPELL_DAMAGE,' + p + ',' + boss + ',123,"Test",4,2000,2000,-1,4,0,0,0,nil,nil,nil,ST')
    }
    for (let i = 1; i <= 5; i++) line('10.0000', summon(i))
    line('10.1000', gaze(1, a, 'CAST_SUCCESS'))
    line('10.1200', gaze(1, a))
    line('10.2000', gaze(2, c))
    line('10.3000', gaze(3, b))
    line('10.4000', gaze(4, e, 'CAST_SUCCESS'))
    line('11.0000', gaze(1, a, 'AURA_REMOVED'))
    line('11.1000', gaze(1, b))
    line('11.3000', gaze(3, b, 'AURA_REMOVED'))
    line('13.9800', gaze(1, b, 'AURA_REMOVED'))
    line('14.0000', boom(1))
    line('14.0000', boom(2))
    line('14.0000', hit(2, b, 605))
    line('14.0000', hit(1, a, 1903))
    line('14.0000', miss(1, c))
    line('14.0000', hit(1, a, 101))
    line('14.0000', hit(1, d, 1481, 62))
    line('14.0100', 'UNIT_DIED,0000000000000000,nil,0,0,' + d + ',0')
    line('14.0200', gaze(2, c, 'AURA_REMOVED'))
    if (minute === '03') {
      line('17.0000', boom(3))
      line('17.0000', miss(3, b))
      line('18.6000', hit(4, a, 0))
      line('18.7000', hit(4, e, 2345))
    }
    line('28.0000', 'ENCOUNTER_END,3349,"荒野之王",243,10,0,27000')
  }
  return rows.join('\r\n') + '\r\n'
}
