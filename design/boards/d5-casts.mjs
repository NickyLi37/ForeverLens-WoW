// Desktop, the casts of a fight: one member by spell under what the boss cast, on a stretch that the
// reader chose. The line above, the lanes and the list all speak about this stretch.
import {
  C, rgba, outline, row, div, t, el, grow, icon, iconButton, gameIcon, full, clock, bar, table, inCell,
} from '../kit.mjs'
import {
  TEAM, b, card, fact, ink, keepNames, member, picker, quiet, replay, fightBar, fightFooter, desktopWindow,
} from '../desk-kit.mjs'
import { KEY, SPELL, key, lanes, spellName, stamp, toolbar, upright } from '../lane-kit.mjs'

// ---- the data: every row is one of the app's demo, the last kill from 00:20 to 00:50 ----
const FIGHT = 96
const [FROM, TO] = [20, 50]
const NAME = '祈风-铃兰'
/** Second, spell, target, healed, overheal, critical. The potion heals nobody. */
const CASTS = [
  [20.272, '快速治疗', '北辰-铁砧', 719, 0],
  [20.935, '特效法力药水', NAME],
  [22.272, '次级治疗术', '冬梨-不加冰', 420, 0],
  [24.272, '快速治疗', '弥光-远行者', 1004, 0],
  [26.272, '快速治疗', '暗鸦-无声', 674, 77],
  [28.272, '次级治疗术', NAME, 911, 459],
  [30.272, '快速治疗', '弦月-照山河', 1137, 0, true],
  [32.272, '快速治疗', '风栖-长弓', 901, 0],
  [34.272, '次级治疗术', '弦月-照山河', 722, 788],
  [36.272, '快速治疗', '风栖-长弓', 0, 1238],
  [38.272, '快速治疗', '北辰-铁砧', 940, 0],
  [40.272, '次级治疗术', '冬梨-不加冰', 533, 937],
  [42.272, '快速治疗', '弥光-远行者', 770, 345],
  [44.272, '快速治疗', '暗鸦-无声', 739, 0, true],
  [46.272, '次级治疗术', NAME, 1206, 0],
  [48.272, '快速治疗', '弦月-照山河', 581, 232],
].map(([at, spell, to, healed, over, crit]) => ({ at, spell, to, healed, over, crit }))
const GAINS = [
  [20.936, '特效法力药水', 1670, 80],
  [38.946, '刹那洞见', 200, 0],
].map(([at, spell, gained, over]) => ({ at, spell, to: NAME, gained, over }))
/** In the whole fight she cast every other second. These are all her gains but the blessing. */
const EVERY = Array.from({ length: 48 }, (_, i) => 0.272 + 2 * i)
const ALL_GAINS = [4.946, 16.946, 20.936, 38.946]
/** What her shields took on this stretch. The log has no cast of them, so no row is about them. */
const SHIELD = 1746
const BOSS = {
  无情推进: [33.5, 35.5, 49.5],
  '演示·回响': [33.05],
  '演示·裂地': [21.5, 23.5, 25.5, 27.5, 29.5, 31.5, 37.5, 39.5, 41.5, 43.5, 45.5, 47.5],
}
const DEATH = { at: 35.63, name: '星砂-猫薄荷' }
const rows = [...CASTS, ...GAINS].sort((x, y) => x.at - y.at)
const total = (list, figure) => list.reduce((sum, r) => sum + (r[figure] || 0), 0)
const healed = total(CASTS, 'healed')
const over = total(CASTS, 'over')
const picked = CASTS.find((r) => r.at === 34.272)

// ---- the stretch in one line ----
const group = (children) => [upright({ margin: '6px 0' }), children]
const quietFact = (caption, value) => row({ gap: 6, alignItems: 'baseline' }, [
  t(caption, 12, 'muted'), t(value, 14, 'faint'),
])
const summary = card(row({ height: 44, padding: '0 8px 0 16px', gap: 16 }, [
  row({ gap: 8 }, [b(clock(FROM) + '–' + clock(TO), 14), t(TO - FROM + ' 秒', 12, 'muted')]),
  // the log of the demo has no starts of a cast, so nobody can tell what was cancelled
  group([fact('完成', CASTS.length, 14), quietFact('取消', '—'), quietFact('被打断', 0)]),
  group(row({ gap: 6, alignItems: 'baseline' }, [
    fact('有效治疗', full(healed), 14),
    t('过量 ' + ((over / (healed + over)) * 100).toFixed(1) + '% · 护盾 ' + full(SHIELD), 12, 'muted'),
  ])),
  group(row({ gap: 6, alignItems: 'baseline' }, [
    fact('回蓝', GAINS.length + ' 次', 14, 'power'),
    t('+' + full(total(GAINS, 'gained')) + ' · 溢出 ' + total(GAINS, 'over'), 12, 'muted'),
  ])),
  group(fact('最长空档', '2.0 秒', 14)),
  grow(),
  quiet('显示全场', 'maximize-2'),
]))

// ---- the lanes ----
const NAMES = 184
/** A cast that landed is plain. Colour is for what differs: mana, the boss, a death. */
const CAST = C.secondary
const part = lanes({ from: FROM, to: TO, step: 5, names: NAMES })
const whole = lanes({ from: 0, to: FIGHT, step: FIGHT, names: NAMES })
const grip = (side) => div({
  position: 'absolute', [side]: -2, top: 8, width: 4, height: 14, borderRadius: 2, background: C.accent,
})
/** The whole fight. The frame is the open stretch: it is dragged by itself or by either end. */
const strip = row({ height: 30 }, [
  row({ width: NAMES, boxSizing: 'border-box', paddingRight: 12, flex: 'none' }, [
    t('全场', 12, 'muted'), grow(), t(clock(FIGHT), 11, 'faint'),
  ]),
  div({
    position: 'relative', flex: '1 1 0', height: 30, borderRadius: 4, background: C.ground,
    boxShadow: outline(C.hair),
  }, [
    EVERY.map((s) => whole.mark(s, rgba(CAST, 0.45), { w: 1, top: 9, h: 12 })),
    ALL_GAINS.map((s) => whole.mark(s, C.power, { w: 2, top: 9, h: 12 })),
    div({
      position: 'absolute', left: whole.x(DEATH.at), top: 3, bottom: 3,
      borderLeft: '1px dashed ' + rgba(C.red, 0.8),
    }),
    div({
      position: 'absolute', left: whole.x(FROM), width: whole.w(TO - FROM), top: 0, bottom: 0,
      borderRadius: 3, background: rgba(C.accent, 0.12), boxShadow: outline(C.accent),
    }, [grip('left'), grip('right')]),
  ]),
])
const healing = (spell) => {
  const casts = CASTS.filter((r) => r.spell === spell)
  return part.lane(spellName(spell, casts.length), casts.map((r) => [
    part.mark(r.at, CAST, { hollow: !r.healed, ring: r === picked }),
    part.target(r.at, r.to),
  ]))
}
/** Counts what the list counts: a potion is there twice, as a cast and as a gain. */
const mana = (spell) => {
  const seen = rows.filter((r) => r.spell === spell).length
  return part.lane(spellName(spell, seen, 'secondary'),
    GAINS.filter((r) => r.spell === spell).map((r) => part.mark(r.at, C.power)))
}
const boss = (spell, tone, draw) => part.lane(spellName(spell, BOSS[spell].length, tone), BOSS[spell].map(draw))
const flag = row({
  position: 'absolute', left: part.beside(DEATH.at, 6), top: 2, gap: 4, height: 18, padding: '0 6px',
  borderRadius: 2, background: C.panel, boxShadow: outline(rgba(C.red, 0.45)), whiteSpace: 'nowrap',
}, [icon('skull', 11, 'red'), t(clock(DEATH.at), 11, 'red'), t(DEATH.name + ' 阵亡', 11, 'secondary')])
const amount = (caption, value, tone, note) => row({ gap: 6 }, [
  t(caption, 12, 'muted'), t(value, 13, tone), note && t(note, 12, 'muted'),
])
const course = card([
  strip,
  div({ height: 10 }),
  part.axis(),
  div({ position: 'relative' }, [
    part.heading('首领 · 德利纳尔·歌木'),
    boss('无情推进', 'text', (s) => part.strike(s, s === 35.5 ? C.red : C.gold)),
    boss('演示·回响', 'secondary', (s) => part.cast(s, s + 0.25)),
    // what comes every other second stays quiet
    boss('演示·裂地', 'muted', (s) => part.mark(s, rgba(C.faint, 0.5), { w: 2, top: 9, h: 8 })),
    div({ height: 6 }),
    part.heading(NAME),
    healing('快速治疗'),
    healing('次级治疗术'),
    mana('刹那洞见'),
    mana('特效法力药水'),
    part.over(DEATH.at, flag),
  ]),
  // the picked cast in words, with a step to the one before and after it
  row({
    marginTop: 12, height: 40, padding: '0 6px 0 12px', gap: 12, borderRadius: 4, background: C.ground,
    boxShadow: outline(),
  }, [
    stamp(picked.at),
    row({ gap: 6 }, [gameIcon(SPELL[picked.spell], 18), t(picked.spell)]),
    icon('arrow-right', 13, 'faint'),
    member(picked.to),
    upright({ margin: '10px 0' }),
    amount('有效', full(picked.healed)),
    amount('过量', full(picked.over), 'gold', Math.round(
        (picked.over / (picked.healed + picked.over)) * 100,
      ) +
      '%'),
    grow(),
    row({ gap: 2 }, [
      iconButton('chevron-left', '上一次施法', 24, 'muted'),
      iconButton('chevron-right', '下一次施法', 24, 'muted'),
    ]),
    replay,
  ]),
  row({ marginTop: 10, gap: 18 }, [
    key(KEY.mark(CAST), '施法'),
    key(KEY.mark(CAST, true), '全部过量'),
    key(KEY.mark(C.power), '回蓝'),
    key(KEY.cast, '首领读条'),
    key(KEY.strike(C.gold), '首领技能'),
    key(KEY.strike(C.red), '致死的一次'),
    key(KEY.death, '阵亡'),
    key(gameIcon('class/PALADIN', 14), '施法目标的职业'),
    grow(),
    row({ gap: 6 }, [
      icon('info', 13, 'faint'),
      t('这份日志没有读条开始的记录，标记画在生效时刻', 12, 'muted'),
    ]),
  ]),
], { padding: '14px 18px' })

// ---- the list of the same stretch, scrolled to the picked cast ----
const chip = (label, count, on) => el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 6, height: 24, padding: '0 10px', borderRadius: 4,
  fontSize: 12, fontWeight: on && 650, color: on ? C.text : C.muted, background: on && C.raised,
  boxShadow: !on && outline(C.hair),
}, [label, t(count, 12, on ? 'secondary' : 'faint', { fontWeight: 400 })], 'type="button"')
/** The faintest grey is too weak on the ground of the picked row. */
const quietest = (r) => (r === picked ? 'muted' : 'faint')
const none = (r) => t('—', 13, quietest(r))
/** What was too much. All of it: the cast helped nobody. */
const wasted = (r) => inCell([
  t((r.healed ? '' : '全部 ') + full(r.over), 12, r.healed ? 'muted' : 'gold'),
  bar((r.over / (r.healed + r.over)) * 100, rgba(C.gold, r.healed ? 0.6 : 1), 4, { width: 44 }),
], { gap: 8 })
const listed = rows.filter((r) => r.at > 28 && r.at < 45)
const list = card([
  row({ height: 46, padding: '0 18px', gap: 8 }, [
    icon('list', 15, 'muted'),
    b('施法记录', 14),
    t(clock(FROM) + '–' + clock(TO) + ' · ' + rows.length + ' 条', 12, 'muted', { marginRight: 16 }),
    chip('全部', rows.length, true),
    chip('施法', CASTS.length),
    chip('回蓝', GAINS.length),
    grow(),
    picker(t('全部技能', 12, 'secondary'), { height: 24 }),
    picker(t('全部目标', 12, 'secondary'), { height: 24 }),
  ]),
  div({ padding: '0 10px 8px' }, table([
    ['时间', 11], ['技能', 22], ['目标', 22], ['读条', 10], ['有效', 12, 'right'], ['过量', 16, 'right'],
    ['', 7, 'right'],
  ], listed.map((r) => [
    stamp(r.at, 3, quietest(r)),
    inCell([gameIcon(SPELL[r.spell], 20), t(r.spell)], { gap: 8 }),
    member(r.to),
    none(r),
    r.gained
      ? inCell([icon('droplet', 12, 'power'), t('+' + full(r.gained), 13, 'power')], { gap: 4 })
      : inCell([r.crit && t('暴击', 11, 'gold'), t(full(r.healed), 13, r.healed ? 'text' : 'faint')]),
    r.over ? wasted(r) : none(r),
    iconButton('play', '提前 2 秒回放', 24, r === picked ? 'accent' : 'faint'),
  ]), { rowH: 34, headH: 28, selected: listed.indexOf(picked) })),
])

export default [
  {
    id: 'd5-casts',
    title: '桌面端 · 施法时间线（个人 / 首领施法）',
    w: 1440,
    body: () => desktopWindow('战斗总览', [
      fightBar('施法时间线'),
      toolbar('个人 / 首领施法', picker(inCell([
        gameIcon('class/' + TEAM[NAME], 18), b(NAME, 13, ink(TEAM[NAME])), t('牧师', 12, 'muted'),
      ])), [
        keepNames(),
        quiet(['导出 CSV', t(rows.length + ' 条', 12, 'muted', { fontWeight: 400 })], 'download'),
      ]),
      summary,
      course,
      list,
      fightFooter('1,081'),
    ], { search: '查找本场战斗事件', assistant: true, recent: 0 }),
  },
]
