// Desktop, the mana of a fight: who gained how much from what, then one member in time.
import {
  C, rgba, outline, row, col, div, t, el, grow, icon, gameIcon, pill, full, clock, table, inCell,
} from '../kit.mjs'
import {
  TEAM, b, ink, member, card, checkbox, fact, keepNames, replay, sorting, fightBar, fightFooter,
  desktopWindow,
} from '../desk-kit.mjs'
import { LEADING, SOURCE, deskIcon } from '../mana-kit.mjs'

// every figure is the one the app shows for the last kill of its demo
const SECONDS = 96
const CAP = 3200
/** What each source gave as [gained, overflow], the lowest mana and when, the time of a death. */
const GAINS = {
  '祈风-铃兰': [{ potion: [1670, 80], wisdom: [696, 24], insight: [550, 50] }, '20.1%', '01:30'],
  '松果-橡木': [{ rune: [1120, 0], wisdom: [696, 24] }, '60.0%', '01:02'],
  '冬梨-不加冰': [{ wisdom: [708, 12] }, '73.6%', '00:30'],
  '弦月-照山河': [{ wisdom: [696, 24] }, '63.7%', '01:28'],
  '浅海-盐汽水': [{ wisdom: [696, 24] }, '63.6%', '00:58'],
  '星砂-猫薄荷': [{ wisdom: [276, 12] }, '82.4%', '00:18', '00:35'],
  '风栖-长弓': [{}, '41.1%', '01:34'],
  '弥光-远行者': [{}, '28.3%', '01:35'],
}
/** The recorder of the log is shown first. */
const [NAME, [MINE, LOWEST]] = Object.entries(GAINS)[0]
const [GAINED, OVERFLOW] = [0, 1]
const total = (sources, figure) => Object.values(sources).reduce((sum, source) => sum + source[figure], 0)
const given = {}
for (const [sources] of Object.values(GAINS))
  for (const [id, [gained, overflow]] of Object.entries(sources)) {
    given[id] ??= [0, 0]
    given[id][GAINED] += gained
    given[id][OVERFLOW] += overflow
  }
/** The sources of the fight, the largest first: their place decides their colour. */
const order = Object.keys(given).sort((x, y) => given[y][GAINED] - given[x][GAINED])
const tone = (id) => LEADING[order.indexOf(id)] || C.slate

// ---- the line under the tabs: both views of this tab, the total, and what leaves the app ----
const box = (children) => row({
  height: 34, boxSizing: 'border-box', padding: 3, gap: 3, borderRadius: 4, background: C.surface,
  boxShadow: outline(C.hair), flex: 'none',
}, children)
const action = (label, glyph, extra = {}, tint = 'secondary') => el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 10px', borderRadius: 2,
  fontSize: 12, whiteSpace: 'nowrap', ...extra,
}, [icon(glyph, 14, tint), label], 'type="button"')
const VIEW = { fontSize: 13, padding: '0 12px' }
const swatch = (colour) => div({ width: 8, height: 8, borderRadius: 2, background: colour, flex: 'none' })
/** A source to filter by. It is the key to its colour in the bars as well. */
const chip = (children, on) => el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 11px', borderRadius: 14,
  fontSize: 13, whiteSpace: 'nowrap', color: on ? C.text : C.muted, fontWeight: on && 650,
  background: on && C.surface, boxShadow: outline(on ? C.edge : C.line),
}, children, 'type="button"')
const rest = order.slice(LEADING.length).reduce((sum, id) => sum + given[id][GAINED], 0)
const head = col({ gap: 10 }, [
  row({ gap: 14 }, [
    box([
      action('消耗品', 'flask-conical', { ...VIEW, color: C.muted }, 'faint'),
      action('回蓝', 'droplet', { ...VIEW, fontWeight: 650, background: C.raised }, 'power'),
    ]),
    row({ gap: 8, alignItems: 'baseline' }, [
      t('有效回蓝', 13, 'muted'),
      t(full(total(given, GAINED)), 19, 'text', { fontWeight: 700 }),
      fact('溢出', full(total(given, OVERFLOW)), 13, 'secondary'),
    ]),
    grow(),
    // one box, one scope: the choice about the names is for both ways out
    box([
      keepNames({ padding: '0 4px 0 8px' }),
      div({ width: 1, height: 18, background: C.line, margin: '0 2px' }),
      action('CSV', 'download'),
      action('复制到插件', 'copy', {
        padding: '0 12px', fontWeight: 650, background: C.accent, color: C.onAccent,
      }, 'onAccent'),
    ]),
  ]),
  row({ gap: 6 }, [
    chip('全部回蓝来源', true),
    order.slice(0, LEADING.length).map((id) => chip([
      swatch(tone(id)), SOURCE[id].name, b(full(given[id][GAINED]), 12, 'secondary'),
    ])),
    chip([swatch(C.slate), '其他来源', b(full(rest), 12, 'secondary'), icon('chevron-down', 13, 'faint')]),
    grow(),
    // appears after a copy: what was copied and where it goes
    icon('check', 14, 'secondary'),
    t('已复制，不含姓名 · 脱战后在游戏里输入', 12, 'muted'),
    b('/fl mana team', 12),
    t('粘贴', 12, 'muted'),
  ]),
])

// ---- the team: every bar split by source, and how low the mana of each member fell ----
const none = () => t('—', 13, 'muted')
const most = total(MINE, GAINED)
const mix = (sources) => row({ gap: 2, width: (total(sources, GAINED) / most) * 100 + '%' }, order
  .filter((id) => sources[id])
  .map((id) => div({
    flex: sources[id][GAINED] + ' 1 0', height: 12, borderRadius: 2, background: tone(id),
  })))
const team = card([
  row({ height: 48, padding: '0 18px', gap: 10 }, [
    icon('users-round', 16, 'muted'), b('团队回蓝', 16), grow(), checkbox('只看治疗'),
  ]),
  div({ padding: '0 10px 10px' }, table([
    ['成员', 38],
    ['来源构成', 17],
    [sorting('有效回蓝', true), 14, 'right'],
    [sorting('溢出'), 10.5, 'right'],
    [sorting('最低蓝量'), 20.5, 'right'],
  ], Object.entries(GAINS).map(([name, [sources, low, at, died]]) => {
    const gained = total(sources, GAINED)
    return [
      // why a bar is short is told in the row itself
      member(name, {
        size: 14,
        face: 22,
        gap: 8,
        after: died && inCell([icon('skull', 12, 'red'), t(died, 11, 'red')], { gap: 3 }),
      }),
      gained ? mix(sources) : '',
      gained ? t(full(gained), 14, 'text', { fontWeight: 700 }) : none(),
      gained ? t(full(total(sources, OVERFLOW)), 13, 'muted') : none(),
      inCell([b(low, 13), t(at, 12, 'muted')]),
    ]
  }), { rowH: 48, headH: 28, selected: 0 })),
], { minWidth: 0 })

// ---- one member in time ----
/** Her mana every two seconds. The log has twelve samples more, which do not change the line. */
const FIRST = 0.272
const MANA = [
  3192, 3131, 3070, 2765, 2109, 2363, 2630, 2896, 2602, 2311, 1725, 3081, 2902, 2723, 2544, 2365, 2319,
  2349, 2380, 2410, 2646, 2686, 2726, 2623, 2439, 2295, 2408, 2520, 2633, 2745, 2857, 2970, 3082, 3165,
  2955, 2745, 2535, 2324, 2114, 1904, 1694, 1484, 1274, 1063, 853, 643, 695, 751,
]
const BUFFS = [
  { id: 'innervate', from: 6.96, to: 26.96, giver: '松果-橡木', rise: 2753, rest: 751 },
  { id: 'dragon', from: 30.96, to: 44.96, rise: 412, rest: 140 },
]
const USES = [['insight', 4.946], ['insight', 16.946], ['potion', 20.936], ['insight', 38.946]]
const WIDTH = 562
const AXIS = 36
const PLOT = WIDTH - AXIS
/** The names of the buffs have a lane of their own above the plot, so that none lies on the curve. */
const LANE = 18
const HEIGHT = 100
const x = (s) => +((s / SECONDS) * PLOT).toFixed(1)
const y = (mana) => +((1 - mana / CAP) * HEIGHT).toFixed(1)
const at = (style, children) => div({ position: 'absolute', ...style }, children)
const points = MANA.map((mana, i) => [FIRST + 2 * i, mana])
const low = points.reduce((least, point) => (point[1] < least[1] ? point : least))
const line = points.map(([s, mana], i) => (i ? 'L' : 'M') + x(s) + ' ' + y(mana)).join('')
const picked = (extra) => div({
  width: 8, height: 8, borderRadius: 4, background: C.ground, boxShadow: '0 0 0 2px ' + C.accent,
  flex: 'none', ...extra,
})
const chart = div({ position: 'relative', width: WIDTH, height: LANE + HEIGHT + 44 }, [
  BUFFS.map(({ id, from, to }) => row({
    position: 'absolute', left: AXIS + x(from), top: 0, height: LANE - 3, gap: 4,
  }, [
    gameIcon(deskIcon(id), 13),
    b(SOURCE[id].name, 11, 'secondary'),
    t(Math.round(to - from) + ' 秒', 11, 'muted'),
  ])),
  [100, 75, 50, 25, 0].map((share) => [
    t(share + '%', 10, 'faint', {
      position: 'absolute', left: 0, top: LANE + HEIGHT - share - 7, width: AXIS - 8, textAlign: 'right',
      lineHeight: '14px',
    }),
    at({
      left: AXIS, top: LANE + HEIGHT - share, width: PLOT, height: 1, background: share ? C.hair : C.line,
    }),
  ]),
  at({ left: AXIS, top: LANE, width: PLOT, height: HEIGHT }, [
    BUFFS.map(({ from, to }) => at({
      left: x(from), top: 0, width: x(to - from), height: HEIGHT, boxSizing: 'border-box',
      background: rgba(C.faint, 0.12), border: '0 solid ' + rgba(C.faint, 0.5), borderWidth: '0 1px',
    })),
    '<svg width="' + PLOT + '" height="' + HEIGHT +
      '" fill="none" style="position:absolute;left:0;top:0;overflow:visible">' + '<path d="' + line + 'V' +
      HEIGHT + 'H' + x(FIRST) + 'Z" fill="' + rgba(C.power, 0.1) + '"/>' + '<path d="' + line +
      '" stroke="' + C.power +
      '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    // the picked point: the line below the plot tells it in words, at first the lowest one
    at({ left: x(low[0]), top: 0, height: HEIGHT, borderLeft: '1px dashed ' + rgba(C.accent, 0.8) }),
    picked({ position: 'absolute', left: x(low[0]) - 3.5, top: y(low[1]) - 4 }),
    // every use as its icon under the second in which it happened
    USES.map(([id, s]) => [
      at({ left: x(s), top: HEIGHT - 5, width: 1, height: 11, background: C.edge }),
      at({ left: x(s) - 8, top: HEIGHT + 7 }, gameIcon(deskIcon(id), 16)),
    ]),
    // the last label is the end of the fight, so the tick beside it has none
    [0, 15, 30, 45, 60, 75, SECONDS].map((s) => t(clock(s), 10, 'faint', {
      position: 'absolute',
      top: HEIGHT + 30,
      lineHeight: '14px',
      ...(s === SECONDS ? { right: 0 } : { left: x(s), transform: s > 0 && 'translateX(-50%)' }),
    })),
  ]),
])
const figure = (value, note, caption) => col({ gap: 3 }, [
  row({ gap: 5, alignItems: 'baseline', lineHeight: 1.2 }, [
    t(value, 16, 'text', { fontWeight: 700 }), note && t(note, 12, 'secondary'),
  ]),
  t(caption, 12, 'muted'),
])
const opening = (open, children) => inCell([
  icon(open ? 'chevron-down' : 'chevron-right', 14, 'faint'),
  children,
], { gap: 8 })
const named = (id) => [gameIcon(deskIcon(id), 20), t(SOURCE[id].name, 14)]
/** How often each source gave mana. The potion is open and shows when it was used. */
const TIMES = { potion: 1, wisdom: 20, insight: 3 }
const sourceRows = Object.entries(MINE).flatMap(([id, [gained, overflow]]) => [
  [
    opening(id === 'potion', named(id)),
    t(TIMES[id], 14),
    t(full(gained), 14, 'text', { fontWeight: 700 }),
    t(overflow, 13, 'muted'),
  ],
  ...(id === 'potion'
    ? [
      {
        h: 28,
        ground: rgba(C.ground, 0.5),
        cells: [
          inCell([
            inCell([icon('play', 11, 'accent'), b('00:20', 13, 'accent')], { gap: 4 }),
            t(NAME, 13, 'secondary'),
          ], { gap: 12, paddingLeft: 22 }),
          '',
          t(full(gained), 13, 'secondary'),
          t(overflow, 12, 'muted'),
        ],
      },
    ]
    : []),
])
const block = (columns, rows) => div({ padding: '12px 10px 0' }, table(columns, rows, {
  rowH: 36, headH: 28,
}))
const mine = card([
  row({ height: 48, padding: '0 18px', gap: 10 }, [
    member(NAME, { size: 16, face: 26, gap: 8 }),
    pill('记录者', 'power'),
    grow(),
    row({ gap: 14, alignItems: 'baseline' }, [
      row({ gap: 6, alignItems: 'baseline' }, [
        t('有效回蓝', 12, 'muted'),
        t(full(most), 16, 'text', { fontWeight: 700 }),
      ]),
      fact('溢出', total(MINE, OVERFLOW), 13, 'secondary'),
    ]),
  ]),
  row({ padding: '4px 18px 13px', gap: 24 }, [
    figure('4,617', '', '法力回升总计'),
    figure('1,701', '', '自然回蓝及其他'),
    grow(),
    figure('23.5%', '01:34', '最后采样'),
    figure('01:34', '/ ' + clock(SECONDS), '采样覆盖'),
  ]),
  col({ padding: '0 18px' }, [
    row({ height: 28, gap: 8 }, [
      b('蓝量曲线', 13),
      t('60 个采样点', 12, 'muted'),
      grow(),
      checkbox('标记溢出', { gap: 6 }),
      div({ width: 5, height: 5, borderRadius: 3, background: C.gold }),
    ]),
    chart,
    row({
      height: 40, marginTop: 8, padding: '0 6px 0 14px', gap: 10, borderRadius: 4, background: C.ground,
      boxShadow: outline(),
    }, [
      picked(),
      b('01:30', 14),
      t('最低蓝量', 13, 'secondary'),
      t(full(low[1]) + ' / ' + full(CAP) + ' (' + LOWEST + ')'),
      grow(),
      replay,
    ]),
  ]),
  block([
    ['回蓝来源', 42],
    ['次数', 12, 'right'],
    ['有效回蓝', 30, 'right'],
    ['溢出', 16, 'right'],
  ], sourceRows),
  // what rose while a buff was up is measured and never credited to it
  block([
    ['增益 · 不计入有效回蓝', 42],
    ['次数', 12, 'right'],
    ['持续', 12, 'right'],
    ['期间回升', 18, 'right'],
    ['自然及其他', 16, 'right'],
  ], BUFFS.map(({ id, from, to, giver, rise, rest: other }) => [
    opening(false, [
      named(id),
      giver && inCell([gameIcon('class/' + TEAM[giver], 16), t(giver, 12, ink(TEAM[giver]))], {
        gap: 5, marginLeft: 4,
      }),
    ]),
    t(1, 14),
    t(Math.round(to - from) + ' 秒', 13, 'secondary'),
    t(full(rise), 14, 'text', { fontWeight: 700 }),
    t(other, 13, 'muted'),
  ])),
  block([['开战装备 · 共 +12', 70], ['每 5 秒回蓝', 30, 'right']], [
    [
      inCell([gameIcon('spell/staff', 20), t('主手 · 祈福 · 卓越法力之油', 14)], {
        gap: 8, paddingLeft: 22,
      }),
      t('+12', 13, 'secondary'),
    ],
  ]),
  row({ padding: '12px 18px 16px', gap: 8 }, [
    icon('info', 14, 'faint'),
    t('期间回升含同期的其他回复，耗蓝会抵消部分回升。法力回升总计与有效回蓝不能相加。', 12, 'muted'),
  ]),
], { minWidth: 0 })

export default [
  {
    id: 'd2-mana',
    title: '桌面端 · 回蓝',
    w: 1440,
    body: () => desktopWindow('战斗总览', [
      fightBar('补给与回蓝'),
      head,
      div({ display: 'grid', gridTemplateColumns: '54fr 60fr', gap: 16 }, [team, mine]),
      fightFooter('1,081'),
    ], { search: '查找本场战斗事件', assistant: true, recent: 0 }),
  },
]
