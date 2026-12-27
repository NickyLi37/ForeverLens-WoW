// Addon · the overview of a report. The layout follows the outcome: after a wipe the order of the
// deaths leads and the rankings step back, after a kill the rankings lead.
import { C, ELIDE, lines, row, col, div, t, el, grow, icon, clock, full, short } from '../kit.mjs'
import {
  WINDOW, PAD, SPELL, addonWindow, deathLine, dot, fightHead, gameIcon, ink, link, me, memberRow, send,
  tint, verdict,
} from '../addon-kit.mjs'
import {
  ADVICE, BOSS, absorbs, attempts, avoidable, before, cluster, damage, deaths, dispels, fights, grown,
  healing, interrupts, pull, size, sum, victory,
} from '../addon-data.mjs'

// ---- headings and rows ----
const HEAD = {
  display: 'flex', alignItems: 'center', height: 24, gap: 6, width: '100%', boxSizing: 'border-box',
  flex: 'none',
}
/** A heading opens the tab of its metric. names: who did it, where one line tells everything. */
const heading = (sign, tone, title, figures, { names, padding = '0 6px 0 0' } = {}) => el('button', {
  ...HEAD, padding,
}, [
  icon(sign, 14, tone),
  row({ gap: 3, flex: 'none' }, [t(title, 14), icon('chevron-right', 10, 'faint')]),
  names,
  grow(),
  figures,
], 'type="button"')
const block = (sign, tone, title, figures, rows) => col({ flex: 'none' }, [
  heading(sign, tone, title, figures), rows,
])
const total = (list) => t(short(sum(list)), 13, 'muted')
const count = (list) => t(sum(list), 13, 'muted')
/** What the group did, and per second at the right, above the rates of the members. */
const paced = (list, length, word) => row({ gap: 4 }, [
  t(short(sum(list)), 13, 'muted', { marginRight: 8 }),
  t(word, 13, 'faint'),
  t(full(sum(list) / length), 13),
])
const COLUMN = 236
/**
 * The members by amount. length: the seconds of the fight, adds the rate. ranked: the place in
 * front of the name, for damage, healing and absorbs only. whole: a count and no amount. A figure
 * ends where the figure of the heading ends.
 */
const members = (list, { length, ranked, whole, width = COLUMN } = {}) => {
  const widths = length ? [46, 38] : [whole ? 26 : 46]
  const edge = width - 6 - widths.reduce((all, w) => all + w) - (length ? 6 : 0)
  return col({ flex: 'none' }, list.map((r, i) => el('button', { display: 'block', width: '100%' }, memberRow({
    rank: ranked && i + 1,
    cls: r.cls,
    name: r.name,
    mark: r.mine && me(),
    pct: (r.amount / list[0].amount) * 100,
    edge,
    cells: (length ? [short(r.amount), full(r.amount / length)] : [whole ? r.amount : short(r.amount)])
      .map((text, n) => [text, widths[n]]),
  }), 'type="button"')))
}
/** A row that is no member: icon, name and two figures that take what they need. */
const fact = (key, name, [before, last]) => row({ height: 20, padding: '0 6px 0 22px' }, [
  gameIcon(key, 16, { marginRight: 6 }), t(name, 13, 'text', { flex: '1 1 0', ...ELIDE }),
  t(before, 13, 'muted', { marginRight: 8 }), t(last),
])
/** Where the damage went, three enemies at most. */
const enemies = (list) => block('crosshair', 'gold', '怪物承伤', total(list), list.slice(0, 3).map((e) =>
  fact(e.key, e.name, [short(e.amount), Math.round((e.amount / sum(list)) * 100) + '%'])))
/** By ability: how many it hit and for how much. Nobody is named here. */
const avoided = (list) => block('flame', 'red', '可躲避', total(list), fact('spell/starfall', '星辰坠落', [
  list.length + ' 人', short(sum(list)),
]))
const rule = () => div({ width: 1, background: C.hair, margin: '0 10px', flex: 'none' })

// ---- deaths ----
const fell = (many) => row({ gap: 4 }, [t(many, 13, 'red'), t('/ ' + size + ' 人', 13, 'muted')])
const lane = (list, length, padding, group) => row({ height: 24, gap: 4, padding, flex: 'none' }, [
  t('00:00', 11, 'muted', { width: 36, flex: 'none' }), deathLine(list, length, { cluster: group }),
  t(clock(length), 11, 'muted', { width: 36, textAlign: 'right', flex: 'none' }),
])
// the last hit: its icon and five characters; the health before it: 100%
const HIT = 84, SHARE = 36
/** One death: when, who, the last hit and, where it is known, the health before it. */
const fall = (d, style) => el('button', {
  display: 'flex', alignItems: 'center', height: 28, boxSizing: 'border-box', flex: 'none', ...style,
}, [
  t(d.at, 13, d.tail ? 'muted' : 'red', { width: 36, flex: 'none' }),
  gameIcon('class/' + d.cls, 16, { margin: '0 6px' }),
  row({ gap: 6, minWidth: 0 }, [t(d.name, 13, ink(d.cls), ELIDE), d.mine && me()]),
  grow(),
  row({ gap: 5, width: d.before !== undefined && HIT, flex: 'none', marginLeft: 8 }, [
    gameIcon(SPELL[d.spell], 14), t(d.spell, 13, 'secondary', ELIDE),
  ]),
  d.before !== undefined && t(d.before + '%', 13, 'text', {
    width: SHARE, textAlign: 'right', flex: 'none', marginLeft: 8,
  }),
], 'type="button"')

// ---- after a wipe: what happened, what to do next time, then who fell in which order ----
const INSET = 14
const sign = (svg) => div({
  width: 18, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none',
  marginRight: 2,
}, svg)
const strip = col({
  margin: '10px ' + PAD + 'px 0', padding: '10px ' + INSET + 'px', gap: 4, borderRadius: 4, flex: 'none',
  ...tint('red'),
}, [
  // at the right this attempt against the one before, by the time at which the raid began to die
  row({ gap: 6, height: 22 }, [
    sign(icon('skull', 18, 'red', 1.8)),
    verdict(cluster),
    grow(),
    t('今晚第 ' + attempts.length + ' 次', 13, 'secondary'),
    dot(),
    t('集中减员', 13, 'muted'),
    t(clock(pull.fell), 13),
    dot(),
    t('上一次', 13, 'muted'),
    t(clock(before.fell), 13, 'secondary'),
  ]),
  row({ gap: 6, alignItems: 'flex-start' }, [
    sign(icon('lightbulb', 15, 'gold')),
    t(ADVICE, 13, 'text', {
      ...lines(2), lineHeight: '18px', padding: '2px 0', flex: '1 1 0', minWidth: 0,
    }),
    send({ marginLeft: 10, alignSelf: 'center' }),
  ]),
])
const SHOWN = 8
const first = deaths.filter((d) => !d.tail), later = deaths.slice(first.length, SHOWN)
const ROW = '0 ' + (INSET - 2) + 'px'
const order = col({ width: 306, flex: 'none' }, [
  heading('skull', 'red', '阵亡顺序', fell(deaths.length), { padding: '0 ' + INSET + 'px' }),
  lane(deaths, pull.length, '0 ' + INSET + 'px', cluster),
  // a heading ends where its column ends
  row({ height: 20, padding: '0 ' + INSET + 'px', flex: 'none' }, [
    grow(),
    t('最后一击', 13, 'faint', { width: HIT + 8 + SHARE - 65, flex: 'none' }),
    t('受击前生命', 13, 'faint', { flex: 'none' }),
  ]),
  // the first cluster is the answer, so it has a frame; the others follow from it
  col({ padding: 2, borderRadius: 4, flex: 'none', ...tint('red', 0.08, 0.28) }, first.map((d) => fall(d, {
    padding: ROW,
  }))),
  div({ height: 6, flex: 'none' }),
  later.map((d) => fall(d, { padding: ROW, margin: '0 2px' })),
  row({ height: 24, margin: '2px 0 0 56px', flex: 'none' }, link('还有 ' + (deaths.length - SHOWN) + ' 条')),
])
const TOP = 8
// a fifth of every member's damage went into the images of the boss
const mirrors = damage.reduce((all, r) => all + Math.floor(r.amount * 0.2), 0)
const targets = [
  { key: 'boss/eclipse', name: BOSS, amount: sum(damage) - mirrors },
  { key: 'spell/starfall', name: '镜像', amount: mirrors },
]
const tally = (glyph, tone, title, list) => heading(glyph, tone, title, count(list), {
  names: row({ gap: 6, minWidth: 0, overflow: 'hidden' }, list.map((r, i) => [
    i > 0 && dot(), row({ gap: 5 }, [t(r.name, 13, ink(r.cls)), t(r.amount, 13, 'secondary')]),
  ])),
})
const columns = (children) => row({
  flex: '1 1 0', minHeight: 0, alignItems: 'stretch', padding: '12px ' + PAD + 'px',
}, children)
const wipe = [
  strip,
  columns([
    order,
    rule(),
    col({ width: COLUMN, flex: 'none', gap: 12 }, [
      col({ flex: 'none' }, [
        block('swords', 'gold', '伤害', paced(damage, pull.length, '秒伤'), members(damage.slice(0, TOP), {
          length: pull.length, ranked: true,
        })),
        row({ height: 24, flex: 'none' }, link('全部 ' + damage.length + ' 人', { marginLeft: 28 })),
      ]),
      enemies(targets),
    ]),
    rule(),
    col({ flex: '1 1 0', minWidth: 0, gap: 12 }, [
      block('heart-pulse', 'green', '治疗', paced(healing, pull.length, '秒疗'), members(healing, {
        length: pull.length, ranked: true,
      })),
      avoided(avoidable),
      // an important cast that got through, or a debuff nobody removed, has its row here above 打断
      col({ flex: 'none' }, [
        tally('ban', 'accent', '打断', interrupts), tally('sparkles', 'teal', '驱散', dispels),
      ]),
    ]),
  ]),
]

// ---- after a kill: the whole roster, and beside it everything else ----
const won = {
  damage: grown(damage), healing: grown(healing), absorbs: grown(absorbs), avoidable: grown(avoidable),
  interrupts: grown(interrupts), dispels: grown(dispels),
}
// The boss lost its whole health and no more: the wipe before had left 38.2 % of it. What the raid
// did beyond that went into the images.
const pool = Math.round(targets[0].amount / (1 - 0.382))
const wonTargets = [{ ...targets[0], amount: pool }, { ...targets[1], amount: sum(won.damage) - pool }]
const WIDE = 296, LAST = 246
const under = '0 6px 0 20px'
const kill = columns([
  col({ width: WIDE, flex: 'none' }, block('swords', 'gold', '伤害', paced(won.damage, victory.length, '秒伤'),
    members(won.damage, { length: victory.length, ranked: true, width: WIDE }))),
  rule(),
  col({ width: COLUMN, flex: 'none', gap: 12 }, [
    block('heart-pulse', 'green', '治疗', paced(won.healing, victory.length, '秒疗'), members(won.healing, {
      length: victory.length, ranked: true,
    })),
    block('shield', 'power', '吸收', total(won.absorbs), members(won.absorbs, { ranked: true })),
    enemies(wonTargets),
  ]),
  rule(),
  col({ flex: '1 1 0', minWidth: 0, gap: 12 }, [
    col({ flex: 'none' }, [
      heading('skull', 'red', '阵亡', fell(victory.deaths.length)),
      lane(victory.deaths, victory.length, under),
      victory.deaths.map((d) => fall(d, { padding: under })),
    ]),
    avoided(won.avoidable),
    block('ban', 'accent', '打断', count(won.interrupts), members(won.interrupts, {
      whole: true, width: LAST,
    })),
    block('sparkles', 'teal', '驱散', count(won.dispels), members(won.dispels, { whole: true, width: LAST })),
  ]),
])

const facts = ({ length, at }, attempt) => [
  '海加尔峰', size + ' 人', '用时 ' + clock(length), at, '第 ' + attempt + ' 次',
]
/** The report of the wipe, also for the board that opens a pop-over over it. */
export const reportPage = () => [
  fightHead({
    facts: facts(pull, attempts.length), place: [pull.no, fights], tab: '概览', deaths: deaths.length,
  }),
  wipe,
]
const killPage = () => [
  fightHead({
    killed: true, facts: facts(victory, victory.attempt), place: [victory.no, victory.no], tab: '概览',
    deaths: victory.deaths.length,
  }),
  kill,
]
export default [
  {
    id: 'a1-overview', title: '插件 · 战报概览（未击杀）', ...WINDOW,
    body: () => addonWindow('战报', reportPage()),
  },
  {
    id: 'a1-overview-kill', title: '插件 · 战报概览（击杀）', ...WINDOW,
    body: () => addonWindow('战报', killPage()),
  },
]
