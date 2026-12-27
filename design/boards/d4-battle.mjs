// Desktop, the fight: the ranking of the raid begins right under the tabs. The course of the fight and
// what to watch on this boss stand beside it, never above it.
import {
  C, CLASS, rgba, row, col, div, t, el, grow, icon, iconButton, gameIcon, full, tenth, bar, table, inCell,
} from '../kit.mjs'
import {
  TEAM, b, member, card, field, sorting, fightBar, fightFooter, desktopWindow,
} from '../desk-kit.mjs'

// every figure is the one the app shows for the last kill of its demo
const MEMBERS = [
  ['暗鸦-无声', 68095, '14.6%'],
  ['冬梨-不加冰', 63254, '14.6%'],
  ['风栖-长弓', 52516, '14.6%'],
  ['弥光-远行者', 47540, '14.6%'],
  ['浅海-盐汽水', 33527, '14.6%'],
  ['弦月-照山河', 31566, '14.6%'],
  ['北辰-铁砧', 21452, '12.5%'],
  ['星砂-猫薄荷', 14428, '11.1%', '00:35'],
  ['祈风-铃兰', 0, '—'],
  ['松果-橡木', 0, '—'],
]
const SECONDS = 96
const total = MEMBERS.reduce((sum, [, damage]) => sum + damage, 0)
const rate = (value) => tenth(value / SECONDS)

const ranking = card([
  row({ height: 48, padding: '0 18px', gap: 10 }, [
    icon('users', 16, 'muted'), b('团队成员', 16), t(MEMBERS.length + ' 人', 12, 'muted'), grow(),
    field('成员或职业', '', { width: 200 }),
  ]),
  div({ padding: '0 10px 8px' }, table([
    ['成员', 32],
    ['伤害占比', 27],
    ['总伤害', 11, 'right'],
    ['首领伤害', 11, 'right'],
    ['暴击率', 9, 'right'],
    [sorting('秒伤', true), 10, 'right'],
  ], MEMBERS.map(([name, damage, crit, died], i) => {
    const tone = damage ? 'secondary' : 'faint'
    return [
      inCell([
        t(damage ? i + 1 : '', 12, 'faint', { width: 16, textAlign: 'right' }),
        // why a member is low is told in the row itself
        member(name, {
          size: 14,
          face: 22,
          gap: 8,
          after: died && inCell([icon('skull', 12, 'red'), t(died + ' 阵亡', 11, 'red')], {
            gap: 3, marginLeft: 4,
          }),
        }),
      ], { gap: 8 }),
      row({ gap: 8 }, [
        bar((damage / MEMBERS[0][1]) * 100, CLASS[TEAM[name]], 8, { flex: '1 1 0' }),
        t(((damage / total) * 100).toFixed(1) + '%', 12, tone, { width: 40, textAlign: 'right' }),
      ]),
      t(full(damage), 13, damage ? 'text' : 'faint'),
      t(full(damage), 13, tone),
      t(crit, 13, tone),
      inCell([
        t(rate(damage), 14, damage ? 'text' : 'faint', { fontWeight: 700 }),
        icon('chevron-right', 13, 'faint'),
      ]),
    ]
  }), { rowH: 45, headH: 29, tone: 'muted' })),
], { flex: '999 1 660px', minWidth: 0 })

// ---- the course of the fight: damage of the raid per second, in steps of two seconds ----
const WIDTH = 306
const HEIGHT = 124
const DEATH = 35.63
const PACE = [
  4693, 4024, 4403, 5081, 4268, 3723, 4170, 3430, 2612, 3122, 2893, 2503, 2778, 3275, 3057, 3204, 3806,
  4268, 3194, 3337, 4221, 3855, 2902, 3603, 3127, 2157, 2933, 2964, 2723, 2895, 3172, 3135, 3438, 3753,
  4338, 4451, 3894, 4709, 4268, 3239, 3868, 3326, 2823, 3018, 2998, 2704, 2819, 3030,
]
const top = Math.max(...PACE)
const points = PACE.map((value, i) => [
  ((i + 0.5) / PACE.length) * WIDTH, HEIGHT - (value / top) * (HEIGHT - 8),
])
const curve = points.reduce((path, [x, y], i) => {
    if (!i) return 'M0 ' + y.toFixed(1) + ' H' + x.toFixed(1)
    const [px, py] = points[i - 1]
    const middle = (x + px) / 2
    return path + ' C' + [middle, py, middle, y, x, y].map((v) => v.toFixed(1)).join(' ')
  }, '') +
  ' H' + WIDTH
const across = (y, tone) => '<path d="M0 ' + y + 'H' + WIDTH + '" stroke="' + tone + '"/>'
const deathX = (DEATH / SECONDS) * WIDTH
const course = div({ position: 'relative', height: HEIGHT + 24 }, [
  '<svg width="' + WIDTH + '" height="' + HEIGHT +
    '" fill="none" style="display:block;overflow:visible">' +
    [31, 62, 93].map((y) => across(y, C.hair)).join('') + '<path d="' + curve + ' V' + HEIGHT +
    ' H0Z" fill="' + rgba(C.secondary, 0.1) + '"/>' + '<path d="' + curve + '" stroke="' + C.secondary +
    '" stroke-width="1.5" stroke-linejoin="round"/>' + across(HEIGHT, C.line) + '<path d="M' +
    deathX.toFixed(1) + ' 2V' + (HEIGHT - 8) + '" stroke="' + C.red + '" stroke-dasharray="2 3"/></svg>',
  div({
    position: 'absolute', left: Math.round(deathX) - 8, top: HEIGHT - 8, width: 16, height: 16,
    borderRadius: 8, background: C.panel, display: 'grid', placeItems: 'center',
  }, icon('skull', 13, 'red')),
  row({
    position: 'absolute', left: 0, right: 0, bottom: -1, justifyContent: 'space-between',
    lineHeight: '14px',
  }, ['00:00', '00:32', '01:04', '01:36'].map((time) => t(time, 10, 'faint'))),
])
const pace = card([
  row({ padding: '14px 16px 12px', alignItems: 'flex-end' }, [
    col({ gap: 1 }, [
      t('团队秒伤', 12, 'muted'),
      t(rate(total), 26, 'text', { fontWeight: 700, lineHeight: 1.1 }),
    ]),
    grow(),
    col({ gap: 1, alignItems: 'flex-end' }, [t('总伤害', 12, 'muted'), b(full(total), 14, 'secondary')]),
  ]),
  div({ padding: '0 16px 10px' }, course),
  // the death and what caused it: it leads into the replay, as the skull on the curve does
  el('button', {
    display: 'flex', alignItems: 'center', gap: 8, height: 34, margin: '0 8px 8px', padding: '0 8px',
    borderRadius: 4, background: rgba(C.red, 0.08), fontSize: 12,
  }, [
    icon('skull', 14, 'red'),
    b('00:35', 12, 'red'),
    member('星砂-猫薄荷', { size: 12, face: 16, gap: 8 }),
    gameIcon('spell/advance', 16),
    t('无情推进', 12, 'secondary'),
    grow(),
    inCell([icon('play', 12, 'accent'), b('回放', 12, 'accent')], { gap: 4 }),
  ], 'type="button"'),
])

// ---- what to watch on this boss, from the guide: all of it can be read beside the ranking ----
const ALERTS = [
  '每颗奥术宝珠分三人依次挡，别让它带着 4 层炸进大团。',
  '挡过球会有 30 秒奥术易伤。再挡一次要多吃 500% 伤害。',
  '第二颗球炸完就朝对面墙跑，和传送过来的首领及影像保持 10 码。',
  '影像身边 8 码内每 2 秒就有一次奥术瀑流。它一闪现，附近的人就挪位。',
]
const alerts = card([
  row({ height: 40, padding: '0 8px 0 16px', gap: 8 }, [
    icon('triangle-alert', 15, 'gold'),
    b('特别注意', 13, 'gold'),
    t('共 ' + ALERTS.length + ' 条', 12, 'muted'),
    grow(),
    el('button', {
      display: 'inline-flex', alignItems: 'center', gap: 4, height: 22, padding: '0 8px', fontSize: 12,
      color: C.accent,
    }, ['首领图鉴', icon('chevron-right', 12, 'accent')], 'type="button"'),
    iconButton('chevron-up', '收起特别注意', 22, 'muted'),
  ]),
  col({ padding: '2px 16px 16px', gap: 12 }, ALERTS.map((text, i) => row({
    gap: 10, alignItems: 'flex-start',
  }, [
    t(i + 1, 11, 'faint', { width: 10, lineHeight: '19px', flex: 'none' }),
    t(text, 13, 'secondary', { lineHeight: '19px' }),
  ]))),
], { flex: '1 1 auto' })

export default [
  {
    id: 'd4-battle',
    title: '桌面端 · 战斗总览（伤害输出）',
    w: 1440,
    body: () => desktopWindow('战斗总览', [
      fightBar('伤害输出'),
      row({ gap: 16, alignItems: 'stretch' }, [
        ranking,
        col({ flex: '1 1 340px', maxWidth: 420, gap: 16 }, [pace, alerts]),
      ]),
      fightFooter('1,081'),
    ], { search: '查找本场战斗事件', assistant: true, recent: 0 }),
  },
]
