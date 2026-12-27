// Addon · the player's own mana as a tab of the report: the fight in time, then every source in one
// table. The client decides for each fight whether an addon may read the mana bar. Both cases have
// the same places: the figures and the curve, or what was used and when.
import { C, rgba, outline, row, col, div, span, t, grow, icon, inCell, clock, full } from '../kit.mjs'
import {
  WINDOW, INNER, PAD, addonWindow, fightHead, gameIcon, seconds, segment, table,
} from '../addon-kit.mjs'
import { SOURCE, lowDot, shortName } from '../mana-kit.mjs'
import { attempts, deaths, fights, pull, size, uses } from '../addon-data.mjs'

const head = (fight) => fightHead({
  facts: [
    '海加尔峰',
    size + ' 人',
    '用时 ' + clock(fight.length),
    fight.at,
    '第 ' + (attempts.indexOf(fight) + 1) + ' 次',
  ],
  place: [fight.no, fights],
  tab: '回蓝',
  deaths: fight.deaths,
})
/** Whose mana. Which fight is chosen in the head alone. */
const whose = row({ height: 40, flex: 'none', padding: '0 ' + PAD + 'px' }, segment([
  ['我的回蓝', true], ['团队导入'],
]))
const panel = (children) => col({
  margin: '0 ' + PAD + 'px', background: C.panel, borderRadius: 6, boxShadow: outline(C.hair),
}, children)
const total = (list) => list.reduce((all, value) => all + value, 0)

// ---- the fight in time ----
// From what the addon can draw: blocks, and lines that are level or upright.
const LONG = INNER - PAD * 2
/** Above the plot stands what it shades, so that no name lies on the curve. */
const LANE = 18
/**
 * level: readings as [second, share], each holds until the next one. Without it the strip is bare.
 * bands: buffs, uses: [{ id, at }], low: the reading with the ring.
 */
function strip({ length, h, level, low, bands, uses: marks, death }) {
  const x = (s) => Math.round((s / length) * LONG * 10) / 10
  const y = (share) => Math.round((1 - share) * (h - 2) * 10) / 10 + 1
  const step = length > 150 ? 30 : 15
  const ticks = Array.from({ length: Math.floor(length / step) + 1 }, (_, i) => i * step)
  const block = (left, top, width, height, background, extra) => div({
    position: 'absolute', left, top, width, height, background, ...extra,
  })
  const label = (at, children) => row({
    position: 'absolute', top: 0, height: LANE - 3, gap: 4, lineHeight: 1, ...at,
  }, children)
  const beside = x(death) > LONG - 90 ? { right: LONG - x(death) + 7 } : { left: x(death) + 5 }
  const lane = [
    bands.map(({ id, from }) => [
      block(x(from), LANE - 5, 1, 5, rgba(SOURCE[id].tone, 0.55)),
      label({ left: x(from) + 5, gap: 3 }, [
        gameIcon(SOURCE[id].key, 12), t(SOURCE[id].name, 13, SOURCE[id].tone),
      ]),
    ]),
    label(beside, [icon('skull', 12, 'red'), t(clock(death) + ' 阵亡', 13, 'red')]),
  ]
  const curve = () => {
    const [[from], ...rest] = level
    const line = 'M' + x(from) + ' ' + y(level[0][1]) +
      rest.map(([s, share]) => ' H' + x(s) + ' V' + y(share)).join('')
    return '<svg aria-hidden="true" width="' + LONG + '" height="' + h +
      '" style="position:absolute;left:0;top:0;overflow:visible">' + '<path d="' + line + ' V' + h + ' H' +
      x(from) + ' Z" fill="' + rgba(C.power, 0.1) + '"/>' + '<path d="' + line + '" fill="none" stroke="' +
      C.power + '" stroke-width="1.6"/></svg>'
  }
  const plot = [
    level
      ? [0, 0.5, 0.8].map((share) => block(0, Math.round(h * share), LONG, 1, C.hair))
      : block(0, 0, LONG, h, 'rgba(255,255,255,.03)'),
    // through the plot where they help to read a level, below it where only buffs stand
    ticks.map((s) => level ? block(x(s), 0, 1, h + 4, C.hair) : block(x(s), h, 1, 4, C.line)),
    bands.map(({ id, from, length: span }) => {
      const edge = rgba(SOURCE[id].tone, 0.55)
      return block(x(from), 0, x(span), h, rgba(SOURCE[id].tone, 0.13), {
        boxShadow: 'inset 1px 0 0 ' + edge + ', inset -1px 0 0 ' + edge,
      })
    }),
    level && [
      curve(),
      [0.5, 0.2].map((share) => t(share * 100 + '%', 11, 'muted', {
        position: 'absolute', left: 4, top: Math.round(h * (1 - share)) - 13, lineHeight: '12px',
      })),
      lowDot({ position: 'absolute', left: x(low[0]) - 3, top: y(low[1]) - 3 }),
    ],
    block(x(death), -5, 1, h + 9, C.red),
    block(0, h, LONG, 1, C.line),
    // every use as its icon under the second in which it happened
    marks.map(({ id, at }) => [
      block(x(at), h - 5, 1, 10, SOURCE[id].tone),
      div({ position: 'absolute', left: x(at) - 8, top: h + 7 }, gameIcon(SOURCE[id].key, 16)),
    ]),
    ticks.map((s) => t(clock(s), 11, 'faint', {
      position: 'absolute', left: x(s), top: h + 28, lineHeight: 1, transform: s > 0 && 'translateX(-50%)',
    })),
  ]
  return div({ position: 'relative', height: LANE + h + 40, margin: '0 ' + PAD + 'px 11px' }, [
    lane,
    div({ position: 'absolute', left: 0, top: LANE, width: LONG, height: h + 40 }, plot),
  ])
}

// ---- the table ----
const none = () => t('—', 13, 'faint')
const source = (id) => inCell([gameIcon(SOURCE[id].key, 18), t(SOURCE[id].name)], { gap: 8 })
// a count ends and a time begins at this column's left edge, so the times stand apart from it
const AFTER = { paddingLeft: 12 }
const when = (children) => inCell(children, { gap: 10, ...AFTER })
const times = (list) => t(list.map(clock).join(' · '), 13, 'secondary')
const lasting = (from, length) => t(clock(from) + ' 起 ' + length + ' 秒', 13, 'secondary')
const WHEN = span(AFTER, '使用时间')
/** What the worn items give back on their own. Nobody can tell its share of the rises apart. */
const gear = [
  inCell([
    div({
      width: 18, height: 18, borderRadius: 2, background: C.surface, display: 'flex', alignItems: 'center',
      justifyContent: 'center',
    }, icon('gem', 12, 'muted')),
    t('开战装备 · 每 5 秒回蓝'),
  ], { gap: 8 }),
  none(),
  when(t('共 2 件 · 每 5 秒恢复 12 点法力', 13, 'muted')),
]
const sources = (columns, rows) => div({ padding: '9px ' + PAD + 'px 0' }, table(columns, rows, {
  rowH: 26, headH: 25, pad: PAD, tone: 'muted',
}))

// ---- the bar could be read ----
function readable() {
  const [fight] = attempts
  const death = 171
  /** Every rise of the bar from one reading to the next, added up. */
  const rise = 7480
  // each use with the rise that was matched to it: the fourth proc has none
  const used = [
    { id: 'potion', at: [37, 162], net: [1080, 1080], adjusted: 2760 },
    { id: 'rune', at: [83], net: [1050] },
    { id: 'insight', at: [19, 50, 73, 132], net: [200, 200, 200] },
  ]
  const gains = used.flatMap(({ at, net }) => net.map((amount, i) => ({ at: at[i], amount })))
  // other: what rose while the buff was up and belongs to no use
  const buffs = [
    { id: 'innervate', from: 77, length: 20, other: 1840 },
    { id: 'dragon', from: 60, length: 15, other: 272 },
  ]
  const inside = (buff, s) => s > buff.from && s <= buff.from + buff.length
  const during = (buff) =>
    buff.other + total(gains.filter(({ at }) => inside(buff, at)).map(({ amount }) => amount))
  // a bar of 9,000 that loses 78.75 a second beyond its own regeneration, and rises with the gains
  const POOL = 9000
  const curve = [1]
  for (let s = 1, mana = POOL; s <= death; s++) {
    mana += total(gains.filter(({ at }) => at === s).map(({ amount }) => amount)) - 78.75
    mana += total(buffs.filter((buff) => inside(buff, s)).map(({ other, length }) => other / length))
    curve.push(mana / POOL)
  }
  const low = Math.min(...curve), lowAt = curve.indexOf(low)
  // the addon has a reading whenever the bar moves: every third second here, and round each gain
  const read = new Set([lowAt, death, ...gains.flatMap(({ at }) => [at - 1, at])])
  const level = curve.map((share, s) => [s, share]).filter(([s]) => s % 3 === 0 || read.has(s))

  const percent = (share) => Math.round(share * 100) + '%'
  const figure = (value, unit, label, key) => col({ gap: 1, flex: 'none' }, [
    row({ gap: 4, alignItems: 'baseline' }, [
      t(value, 26, 'text', { lineHeight: 1.1 }), unit && t(unit, 13, 'secondary'),
    ]),
    row({ gap: 6 }, [key, t(label, 13, 'muted')]),
  ])
  const parts = [
    ...used.map(({ id, net }) => ({ name: shortName(id), value: total(net), tone: SOURCE[id].tone })),
    { name: '未归因', value: rise - total(gains.map(({ amount }) => amount)), tone: C.faint },
  ]
  /** What the rises were made of, as tall as a figure with its label. */
  const made = col({ flex: '1 1 0', minWidth: 0 }, [
    row({ gap: 8, height: 20, margin: '-1px 0 2px' }, [t('法力回升总计', 13, 'muted'), t(full(rise), 16, 'power')]),
    row({ gap: 2 }, parts.map(({ value, tone }) => div({ flex: value + ' 1 0', height: 8, background: tone }))),
    row({ gap: 15, height: 18, marginTop: 2 }, parts.map(({ name, value, tone }) => row({ gap: 6 }, [
      div({ width: 8, height: 8, borderRadius: 2, background: tone, flex: 'none', marginRight: -1 }),
      t(name, 13, 'muted'),
      t(full(value)),
    ]))),
  ])
  const net = (value, note, tone) => inCell([
    note && t(note, 13, tone), value ? t(full(value), 13, 'power') : none(),
  ], { gap: 12 })
  const columns = [
    ['回蓝来源', '205px'],
    ['次数', '64px', 'right'],
    [WHEN, '196px'],
    ['同期净增', 'auto', 'right'],
    ['匹配次数', '95px', 'right'],
  ]
  return [
    head(fight),
    whose,
    panel([
      row({ height: 60, padding: '12px ' + PAD + 'px 0', gap: 20, alignItems: 'flex-start' }, [
        figure(percent(low), clock(lowAt), '最低蓝量', lowDot({ marginLeft: 2 })),
        figure(percent(curve[death]), '', '阵亡时'),
        figure(curve.filter((share) => share < 0.2).length, '秒', '低于 20%'),
        div({ width: 1, height: 38, margin: '5px -2px 0 2px', background: C.hair, flex: 'none' }),
        made,
      ]),
      strip({
        length: fight.length, h: 64, level, low: [lowAt, low], death, bands: buffs,
        uses: used.flatMap(({ id, at }) => at.map((s) => ({ id, at: s }))),
      }),
    ]),
    sources(columns, [
      ...used.map(({ id, at, net: rises, adjusted }) => [
        source(id),
        t(at.length),
        when(times(at)),
        net(total(rises), adjusted && '耗蓝校正 ≈' + full(adjusted), 'gold'),
        t(rises.length + '/' + at.length, 13, 'secondary'),
      ]),
      // what rose while a buff was up is not its own gain, so it is never a figure of this column
      ...buffs.map((buff) => [
        source(buff.id),
        t(1),
        when(lasting(buff.from, buff.length)),
        net(0, '期间回升 ' + full(during(buff)) + ' · 未归因 ' + full(buff.other), 'muted'),
        none(),
      ]),
      [...gear, none(), none()],
    ]),
  ]
}

// ---- the client hid the bar: what was used and when, and what the tooltips promise ----
function hidden() {
  const count = (use, large) => row({
    gap: large ? 1 : 2, alignItems: 'baseline', lineHeight: large && 1.1,
  }, [
    use.inferred && t('≈', large ? 19 : 13, 'gold'),
    t(use.count, large ? 26 : 13),
  ])
  const promise = ({ low, high }) => t(low === high ? full(low) : full(low) + '–' + full(high), 13, 'gold')
  const columns = [
    ['回蓝来源', '205px'], ['次数', '64px', 'right'], [WHEN, '305px'], ['理论回蓝 · 未计蓝量上限', 'auto', 'right'],
  ]
  return [
    head(pull),
    whose,
    panel([
      row({ height: 59, padding: '12px ' + PAD + 'px 0', gap: 16, alignItems: 'flex-start' }, [
        uses
          .filter((use) => !use.held)
          .map((use) => col({ gap: 2, flex: 'none', width: 64 }, [
            row({ gap: 8, height: 28 }, [gameIcon(SOURCE[use.id].key, 24), count(use, true)]),
            t(shortName(use.id), 13, 'muted'),
          ])),
        grow(),
        col({ gap: 2, alignItems: 'flex-end', flex: 'none' }, [
          row({ gap: 6, height: 28 }, [
            icon('eye-off', 14, 'muted'), t('这一场蓝条被客户端隐藏', 13, 'secondary'),
          ]),
          t('部分触发可能不可见，横线不代表零', 13, 'muted'),
        ]),
      ]),
      strip({
        length: pull.length,
        h: 20,
        death: seconds(deaths.find((d) => d.mine).at),
        bands: uses.filter((use) => use.length && !use.held),
        uses: uses.flatMap(({ id, at = [] }) => at.map((s) => ({ id, at: s }))),
      }),
    ]),
    sources(columns, [
      ...uses.map((use) => [
        source(use.id),
        use.count ? inCell(count(use)) : none(),
        when(
          use.at
            ? [times(use.at), use.inferred && t(use.inferred, 13, 'faint')]
            : lasting(use.from, use.length),
        ),
        promise(use),
      ]),
      [...gear, none()],
    ]),
  ]
}

export default [
  {
    id: 'a4-mana-live', title: '插件 · 我的回蓝（蓝条可读）', ...WINDOW,
    body: () => addonWindow('战报', readable()),
  },
  {
    id: 'a5-mana-locked', title: '插件 · 我的回蓝（蓝条被隐藏）', ...WINDOW,
    body: () => addonWindow('战报', hidden()),
  },
]
