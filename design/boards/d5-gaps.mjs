// Desktop, the healing check: who waited for a heal, and what the healers did meanwhile. A stretch
// begins when health is under the line and no teammate casts a heal on the member for the set time.
// It ends with such a cast, with health over the line, or with the death.
import {
  C, PAGE, TRACK, rgba, outline, row, col, div, t, grow, icon, gameIcon, full, clock, table, inCell,
} from '../kit.mjs'
import {
  TEAM, WIPE, b, ink, card, member, picker, quiet, replay, fightBar, fightFooter, desktopWindow,
} from '../desk-kit.mjs'
import { KEY, SPELL, key, lanes, link, spellName, stamp, toolbar } from '../lane-kit.mjs'

// ---- the data: the failed attempt of the app's demo, read with 70% and 3 seconds ----
const LINE = 70
const WAIT = 3
/** Member, seconds, the lowest health in it, whether it ended in a death. Those that did come first. */
const GAPS = [
  ['祈风-铃兰', 182.291, 188.3, 52, true],
  ['暗鸦-无声', 186.291, 191, 30, true],
  ['风栖-长弓', 189.5, 192.6, 19, true],
  ['暗鸦-无声', 182.5, 186.291, 27],
  ['北辰-铁砧', 180.6, 184.273, 31],
]
/**
 * Second, member, health three seconds before, seconds since the last heal of a teammate, healers
 * alive.
 */
const DEATHS = [
  [82.2, '暗鸦-无声', 87, 6, 2],
  [181.2, '弦月-照山河', 76, 0.9, 2],
  [186, '北辰-铁砧', 58, 1.7, 2],
  [187.41, '松果-橡木', 100, 47.1, 1],
  [188.3, '祈风-铃兰', 52, 6, 0],
  [189.4, '弥光-远行者', 82, 33.1, 0],
  [190.3, '星砂-猫薄荷', 15, 2, 0],
  [191, '暗鸦-无声', 48, 4.7, 0],
  [191.5, '浅海-盐汽水', 82, 13.2, 0],
  [192, '冬梨-不加冰', 79, 49.7, 0],
  [192.6, '风栖-长弓', 55, 8.3, 0],
]
// the first stretch is open: her health in percent, the hits she took, what both healers cast
const [NAME, BEGIN, END, LOW] = GAPS[0]
const HEALTH = [[176, 90], [179.5, 71.3], [180.5, 53], [181.5, 34.7], [182.291, 51.7], [END, 0]]
const HITS = [[179.5, 640], [180.5, 640], [181.5, 640], [END, 1810, '近战攻击']]
/** Healer, the second in which he fell, his casts: second, spell, target, healed. */
const HEALERS = [
  [
    '松果-橡木',
    187.41,
    [
      [176.291, '回春术', '北辰-铁砧', 783],
      [178.291, '治疗之触', '浅海-盐汽水', 850],
      [180.291, '治疗之触', '弦月-照山河', 897],
      [182.291, '回春术', NAME, 594],
      [184.291, '治疗之触', '风栖-长弓', 1033],
      [186.291, '治疗之触', '暗鸦-无声', 761],
    ],
  ],
  [
    NAME,
    END,
    [
      [176.273, '快速治疗', '弦月-照山河', 1045],
      [178.273, '次级治疗术', '弦月-照山河', 749],
      [180.273, '快速治疗', '弦月-照山河', 449],
      [182.273, '快速治疗', '风栖-长弓', 884],
      [184.273, '次级治疗术', '北辰-铁砧', 602],
      [186.273, '快速治疗', '星砂-猫薄荷', 337],
      [188.273, '快速治疗', '星砂-猫薄荷', 822],
    ],
  ],
]
const BOSS = [['强力踢击', 176, 176.2], ['暗影打击', 177.4, 178.4]]
const [OTHER, FELL] = HEALERS[0]

// ---- the lists: every stretch, and every death with the facts that tell a burst from a long wait ----
const span = (from, to) => clock(from) + '–' + clock(to)
const long = (from, to) => (to - from).toFixed(1) + ' 秒'
const NARROW = { headH: 28 }
const head = (glyph, title, count, right) => row({ height: 46, padding: '0 16px', gap: 8 }, [
  icon(glyph, 15, 'muted'), b(title, 14), t(count, 12, 'muted'), grow(), right,
])
/** Health in percent. Under a half it is red. */
const health = (share) => inCell([
  div({ width: 28, height: 6, borderRadius: 3, background: TRACK }, div({
    width: share + '%', height: 6, borderRadius: 3, background: share < 50 ? C.red : C.gold,
  })),
  t(share + '%', 13, share < 50 ? 'red' : 'secondary', { width: 32, textAlign: 'right' }),
])
const fatal = GAPS.filter((gap) => gap[4]).length
const gaps = card([
  head('heart-pulse', '断疗', GAPS.length + ' 段', t(fatal + ' 段以阵亡结束', 12, 'red')),
  div({ padding: '0 8px 8px' }, table([
    ['成员', 34],
    ['时段', 26],
    ['时长', 19, 'right'],
    ['最低血量', 21, 'right'],
  ], GAPS.map(([name, from, to, low, fatal]) => [
    member(name, { face: 20, after: fatal && icon('skull', 12, 'red') }),
    t(span(from, to), 13, 'secondary'),
    b(long(from, to), 13),
    health(low),
  ]), { rowH: 36, selected: 0, ...NARROW })),
])
const waited = ([at, name]) => GAPS.some(([who, , to, , fatal]) => fatal && who === name && to === at)
const fallen = card([
  head('skull', '阵亡', DEATHS.length + ' 次', t('按时间', 12, 'muted')),
  div({ padding: '0 8px 8px' }, table([
    ['时间', 12.5],
    ['成员', 36],
    ['3 秒前血量', 16.7, 'right'],
    ['上次队友治疗', 19.9, 'right'],
    ['存活治疗', 14.9, 'right'],
  ], DEATHS.map((death) => {
    const [at, name, before, ago, healers] = death
    return [
      t(clock(at), 13, 'secondary'),
      member(name, { after: waited(death) && t('断疗', 11, 'red') }),
      t(before + '%', 13, before < 50 ? 'red' : 'secondary'),
      t(ago.toFixed(1) + ' 秒前', 13, ago > WAIT ? 'text' : 'muted'),
      t(healers, 13, healers ? 'secondary' : 'red'),
    ]
  }), { selected: DEATHS.findIndex(([at]) => at === END), ...NARROW })),
], { flex: '1 1 auto' })

// ---- the open stretch in words ----
const figure = (caption, value, note, tone = 'text') => col({ gap: 2 }, [
  t(caption, 12, 'muted'),
  row({ gap: 6, alignItems: 'baseline' }, [
    t(value, 16, tone, { fontWeight: 700 }), note && t(note, 12, 'muted'),
  ]),
])
const verdict = card([
  row({ padding: '14px 18px 12px', gap: 12 }, [
    div({
      width: 36, height: 36, borderRadius: 4, display: 'grid', placeItems: 'center',
      background: rgba(C.red, 0.13), flex: 'none',
    }, icon('skull', 18, 'red')),
    col({ gap: 3 }, [
      row({ gap: 8 }, [member(NAME, { size: 16 }), b(span(BEGIN, END), 16)]),
      t('血量停在 ' + LOW + '%，' + long(BEGIN, END) + '内没有队友对其施放治疗，随后阵亡', 13, 'secondary'),
    ]),
    grow(),
    row({ gap: 8 }, [replay, quiet('阵亡详情', 'skull')]),
  ]),
  row({ padding: '12px 18px 14px', gap: 32, boxShadow: 'inset 0 1px 0 ' + C.hair }, [
    figure('期间血量', LOW + '%', '', 'gold'),
    figure('期间承伤', full(HITS.at(-1)[1]), '1 次'),
    figure('自身回复', 0),
    figure('持续治疗', '0 跳'),
    figure('其他治疗', '1 → 0 人', OTHER + ' ' + clock(FELL) + ' 阵亡'),
  ]),
])

// ---- the open stretch on the lanes ----
const NAMES = 204
const part = lanes({ from: 176, to: 194, step: 3, names: NAMES })
const TALL = 64
const HIT = 22
const y = (share) => +(4 + (TALL - 8) * (1 - share / 100)).toFixed(1)
/** A sample holds until the next one: health is a line of steps. */
const steps = HEALTH
  .map(([s, share], i) =>
    (i ? 'H' : 'M0 ' + y(share) + 'H') + (((s - 176) / 18) * 1000).toFixed(1) + 'V' + y(share))
  .join('')
const scale = (share, tone = 'faint') => t(share ? share + '%' : 0, 11, tone, {
  position: 'absolute', right: 12, top: y(share) - 7, lineHeight: '14px',
})
const most = Math.max(...HITS.map(([, damage]) => damage))
const healthLane = row({ height: TALL + HIT }, [
  div({ position: 'relative', width: NAMES, height: '100%', flex: 'none' }, [
    col({ gap: 1, paddingTop: 2 }, [t('血量'), t('下方红条为承伤', 11, 'faint')]),
    scale(100),
    scale(LINE, 'secondary'),
    scale(0),
  ]),
  div({ position: 'relative', flex: '1 1 0', height: '100%', boxShadow: 'inset 0 -1px 0 ' + C.hair }, [
    part.dead(END),
    div({
      position: 'absolute', left: part.x(BEGIN), width: part.w(END - BEGIN), top: 0, height: TALL,
      boxSizing: 'border-box', padding: '3px 6px', lineHeight: '14px', background: rgba(C.red, 0.13),
      border: '0 solid ' + rgba(C.red, 0.55), borderWidth: '0 1px',
    }, t(long(BEGIN, END), 11, 'red')),
    '<svg width="100%" height="' + TALL + '" viewBox="0 0 1000 ' + TALL +
      '" preserveAspectRatio="none" fill="none" style="position:absolute;left:0;top:0">' + '<path d="M0 ' +
      y(LINE) + 'H1000" stroke="' + C.edge +
      '" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>' + '<path d="' + steps +
      '" stroke="' + C.green + '" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>',
    HITS.map(([s, damage, spell]) => {
      const h = Math.round((damage / most) * (HIT - 4))
      return [
        part.mark(s, C.red, { w: 4, top: TALL + HIT - 2 - h, h }),
        // only the hardest hit is named
        spell && row({
          position: 'absolute', right: 'calc(100% - ' + part.beside(s, -8) + ')', bottom: 3, gap: 4,
        }, [t(spell, 11, 'muted'), t(full(damage), 11, 'red')]),
      ]
    }),
  ]),
])
const during = ([s]) => s > BEGIN && s <= END
/**
 * Green for the one who is looked at. A heal for somebody else is hollow and has the class of its
 * target.
 */
const healer = ([name, fell, casts]) => part.lane([
  member(name),
  name === NAME && t('本人', 11, 'faint'),
  grow(),
  t('本段 ' + casts.filter(during).length + ' 次', 12, 'faint'),
], [
  part.dead(fell),
  casts.map(([s, , to]) =>
    (to === NAME && name !== NAME
      ? part.mark(s, C.green, { w: 4 })
      : [part.mark(s, rgba(C.muted, 0.7), { hollow: true }), part.target(s, to)])),
  name !== NAME && div({
    position: 'absolute', left: part.beside(fell, -6), top: 7, borderRadius: 2, background: C.panel,
  }, icon('skull', 12, 'red')),
])
const seen = DEATHS.filter(([at]) => part.has(at))
/**
 * What both healers cast in the stretch, with the death of the other one at its place. Within a tenth
 * of a second hers comes last.
 */
const answers = [
  ...HEALERS.flatMap(([name, , casts]) => casts.filter(during).map((cast) => [name, ...cast])),
  [OTHER, FELL],
].sort((one, two) => Math.floor(one[1] * 10) - Math.floor(two[1] * 10))
const healed = answers.filter(([, , spell]) => spell)
const course = card([
  row({ height: 44, padding: '0 10px 0 18px', gap: 10 }, [
    icon('activity', 15, 'muted'), b('02:56–03:14', 14), t('18 秒', 12, 'muted'), grow(),
    quiet('显示全场', 'maximize-2'),
  ]),
  div({ padding: '0 18px' }, [
    part.axis(),
    div({ position: 'relative' }, [
      part.heading('首领 · 索尼娅·暗影之谷'),
      BOSS.map(([spell, start, end]) => part.lane(spellName(spell, 1), [
        part.cast(start, end), part.target(end, '弦月-照山河'),
      ])),
      part.lane([
        row({ width: 18, justifyContent: 'center' }, icon('skull', 15, 'muted')),
        t('团队阵亡', 13, 'secondary'),
        grow(),
        t(seen.length, 12, 'faint'),
      ], seen.map(([at]) => part.mark(at, at === END ? C.red : rgba(C.red, 0.55), { w: 2 }))),
      div({ height: 6 }),
      part.heading(NAME),
      healthLane,
      div({ height: 6 }),
      part.heading('治疗的施法'),
      HEALERS.map(healer),
      part.over(END),
    ]),
    row({ marginTop: 10, gap: 18 }, [
      key(KEY.mark(C.green, false, 4), '治疗 ' + NAME),
      key(row({ gap: 3 }, [
        KEY.mark(rgba(C.muted, 0.7), true), gameIcon('class/HUNTER', 14),
      ]), '治疗其他队友，旁边是目标职业'),
      key(div({
        width: 14, height: 12, boxSizing: 'border-box', background: rgba(C.red, 0.13),
        border: '0 solid ' + rgba(C.red, 0.55), borderWidth: '0 1px',
      }), '断疗时段'),
      key(KEY.dead, '已阵亡'),
    ]),
    div({
      margin: '12px 0 16px', padding: '0 4px 4px', borderRadius: 4, background: C.ground,
      boxShadow: outline(),
    }, [
      row({ height: 38, padding: '0 8px', gap: 8 }, [
        b('断疗期间的治疗施法', 13),
        t(healed.length + ' 次', 12, 'muted'),
        grow(),
        row({ gap: 4 }, [
          t('给', 12, 'muted'),
          t(NAME, 12, ink(TEAM[NAME])),
          t(healed.filter(([, , , to]) => to === NAME).length + ' 次', 12, 'muted'),
        ]),
      ]),
      table([
        ['时间', 14], ['治疗', 28], ['技能', 22], ['目标', 24], ['有效', 12, 'right'],
      ], answers.map(([name, s, spell, to, amount]) => [
        stamp(s, 1),
        member(name, { after: name === NAME && t('本人', 11, 'muted') }),
        spell
          ? inCell([gameIcon(SPELL[spell], 18), t(spell)])
          : inCell([icon('skull', 12, 'red'), t('阵亡', 12, 'red')], { gap: 4 }),
        spell ? member(to) : t('—', 13, 'faint'),
        spell ? t(full(amount)) : t('—', 13, 'faint'),
      ])),
    ]),
  ]),
])

// ---- the check without such a stretch, after a single blow, and without health ----
const state = (label, children) => col({ flex: '1 1 0', gap: 8 }, [
  t(label, 12, 'muted'), card(children, { flex: '1 1 auto' }),
])
const inside = (columns, cells, rowH) => div({ padding: '0 8px' }, table(columns, [cells], {
  rowH, ...NARROW,
}))
const clear = state('没有断疗', [
  head('heart-pulse', '断疗', '0 段'),
  row({ gap: 10, padding: '2px 16px 16px' }, [
    div({
      width: 28, height: 28, borderRadius: 14, display: 'grid', placeItems: 'center',
      background: rgba(C.green, 0.14),
    }, icon('check', 15, 'green', 2.4)),
    t('没有符合条件的时段', 14),
  ]),
  // how close it came, so that an empty page is an answer as well
  row({ gap: 28, padding: '0 16px 18px' }, [
    figure('最低血量 · 不含阵亡', '60%', '风栖-长弓 00:31'),
    figure('随后获得治疗', '0.7 秒'),
  ]),
])
const blow = state('满血被一击致死', [
  head('skull', '阵亡', '1 次'),
  inside([['时间', 14], ['成员', 44], ['3 秒前血量', 22, 'right'], ['存活治疗', 20, 'right']], {
    ground: C.pick,
    cells: [
      t('00:35', 13, 'secondary'),
      member('星砂-猫薄荷', { after: t('一击', 11, 'gold') }),
      t('100%', 13, 'secondary'),
      t(2, 13, 'secondary'),
    ],
  }, 30),
  row({
    margin: '10px 16px 18px', padding: '10px 12px', gap: 10, alignItems: 'flex-start', borderRadius: 4,
    background: C.ground, boxShadow: outline(),
  }, [
    gameIcon('spell/advance', 22),
    col({ gap: 3 }, [
      row({ gap: 6 }, [t('无情推进'), t('3,500', 13, 'red')]),
      t('受击前血量 100%，一次伤害致死，不计入断疗', 12, 'muted'),
    ]),
  ]),
])
const blind = state('日志没有血量', [
  head('heart-pulse', '断疗', '按承伤列出', link('开启高级战斗日志')),
  col({ padding: '0 16px 10px', gap: 2 }, [
    row({ gap: 6 }, [icon('info', 13, 'gold'), t('这份日志没有血量记录')]),
    t('列出连续受伤 2 次以上、超过 ' + WAIT + ' 秒没有队友施放治疗的时段', 12, 'muted', {
      paddingLeft: 19, lineHeight: '18px',
    }),
  ]),
  inside([['成员', 31], ['时段', 31], ['时长', 15, 'right'], ['期间承伤', 23, 'right']], [
    member('北辰-铁砧'),
    t('02:56–03:04', 13, 'secondary'),
    b('8.0 秒', 13),
    inCell([t('2,248'), t('5 次', 11, 'muted')], { gap: 5 }),
  ], 32),
  div({ height: 12 }),
])

const choice = (caption, value) => picker(row({ gap: 6 }, [t(caption, 12, 'muted'), t(value)]))
export default [
  {
    id: 'd5-gaps',
    title: '桌面端 · 施法时间线（断疗排查）',
    w: 1440,
    body: () => desktopWindow('战斗总览', [
      fightBar('施法时间线', WIPE),
      toolbar('断疗排查', [choice('血量低于', LINE + '%'), choice('队友未施放治疗超过', WAIT + ' 秒')]),
      row({ gap: 16, alignItems: 'stretch' }, [
        col({ flex: '0 0 400px', gap: 16 }, [gaps, fallen]),
        col({ flex: '1 1 0', gap: 16 }, [verdict, course]),
      ]),
      fightFooter('2,754'),
    ], { search: '查找本场战斗事件', assistant: true, recent: 3 }),
  },
  {
    id: 'd5-gaps-states',
    title: '桌面端 · 断疗排查（没有断疗、一击致死、没有血量）',
    w: 1110,
    h: 260,
    body: () => row({
      ...PAGE, boxSizing: 'border-box', padding: '20px 24px 24px', gap: 16, alignItems: 'stretch',
      background: C.ground, whiteSpace: 'normal',
    }, [clear, blow, blind]),
  },
]
