// Desktop, the quick review: the small window that comes up after a boss fight. Head, tabs and foot
// stay where they are. The page between them scrolls and is drawn at its top.
import {
  C, CLASS, ELIDE, PAGE, rgba, outline, hairline, row, col, div, t, el, grow, icon, iconButton, gameIcon,
  portrait, bar, button, pill, clock, full, short, table,
} from '../kit.mjs'
import { b, field } from '../desk-kit.mjs'
import { SOURCE, deskIcon } from '../mana-kit.mjs'
import {
  BOSS, absorbs, attempts, avoidable, cluster, damage, deaths, dispels, healing, interrupts, pull, size,
  sum, taken,
} from '../addon-data.mjs'

const W = 460
const H = 584
/** The head, every page and the foot begin and end on this margin. */
const EDGE = 16
const HEAD = 64
const TABS = 34
const FOOT = 58
const VIEW = H - HEAD - TABS - FOOT
const strip = (height, extra, children) => row({
  height, boxSizing: 'border-box', flex: 'none', background: C.panel, ...extra,
}, children)
/** A box of a page. */
const BOX = { background: C.panel, boxShadow: outline(C.hair) }

// ---- the frame ----
const step = (name, on) => row({
  width: 24, height: 22, justifyContent: 'center', opacity: !on && 0.45,
}, icon(name, 14, on ? 'secondary' : 'faint'))
const head = strip(HEAD, { padding: '0 6px 0 ' + EDGE + 'px', gap: 8 }, [
  portrait('boss/eclipse', 40),
  col({ flex: '1 1 0', minWidth: 0, gap: 2 }, [
    row({ height: 28, gap: 6 }, [
      // the name is also the way to another fight
      row({ gap: 2 }, [b(BOSS, 16), icon('chevron-down', 14, 'faint')]),
      pill('未击杀'),
      grow(),
      row({}, [
        iconButton('pin', '取消置顶', 28, 'gold'),
        iconButton('settings-2', '设置', 28, 'muted'),
        iconButton('x', '隐藏', 28, 'muted'),
      ]),
    ]),
    // how far this attempt got, then the one before it
    row({ height: 22, gap: 6, paddingRight: 10 }, [
      t(clock(pull.length), 12, 'secondary'),
      t('·', 12, 'faint'),
      t('首领剩', 12, 'muted'),
      b('38.2%', 12),
      t('·', 12, 'faint'),
      t('上一次', 12, 'muted'),
      t('61.0%', 12, 'secondary'),
      grow(),
      row({ borderRadius: 4, boxShadow: outline() }, [
        step('chevron-left', true),
        b('第 ' + attempts.length + ' / ' + attempts.length + ' 次尝试', 12, 'text', { padding: '0 2px' }),
        step('chevron-right', false),
      ]),
    ]),
  ]),
])
const tabs = (active) => strip(TABS, { boxShadow: 'inset 0 -1px 0 ' + C.hair }, [
  ['团灭经过', 'shield-alert'],
  ['团队统计', 'chart-no-axes-column', size],
  ['回蓝', 'droplets'],
].map(([label, glyph, count]) => {
  const on = label === active
  return el('button', {
    position: 'relative', flex: '1 1 0', height: TABS, display: 'flex', alignItems: 'center',
    justifyContent: 'center', gap: 6, fontWeight: on ? 700 : 400, color: on ? C.accent : C.muted,
  }, [
    icon(glyph, 15, on ? 'accent' : 'faint'),
    label,
    count && t(count, 12, on ? 'accent' : 'faint', { fontWeight: 400 }),
    on && div({
      position: 'absolute', left: EDGE, right: EDGE, bottom: 0, height: 2, borderRadius: 2,
      background: C.accent,
    }),
  ], 'type="button"')
}))
const WAY = { flex: '1 1 0', height: 34, fontSize: 13, fontWeight: 650 }
const foot = strip(FOOT, { padding: '0 ' + EDGE + 'px', gap: 8, boxShadow: 'inset 0 1px 0 ' + C.hair }, [
  button(['完整战报', icon('arrow-up-right', 14, 'muted')], 'soft', WAY),
  button('机制复盘', 'primary', WAY, icon('shield-alert', 15, 'onAccent')),
])
/**
 * height: of the whole page. Where it is more than there is room for, the thumb shows the share in
 * view.
 */
const quickReview = (active, page, height = 0) => col({
  ...PAGE, position: 'relative', width: W, height: H, background: C.ground, borderRadius: 6,
  overflow: 'hidden',
}, [
  head,
  tabs(active),
  div({ position: 'relative', height: VIEW, overflow: 'hidden' }, [
    col({ padding: '12px ' + EDGE + 'px' }, page),
    height > VIEW && div({
      position: 'absolute', right: 4, top: 4, width: 3, height: Math.round(((VIEW - 8) * VIEW) / height),
      borderRadius: 2, background: rgba(C.faint, 0.6),
    }),
  ]),
  foot,
  div({ position: 'absolute', inset: 0, borderRadius: 6, boxShadow: outline() }),
])
/**
 * Names are in the colour of the text everywhere in this window: the icon beside them tells the class.
 */
const recorder = (extra) => pill('记录者', 'power', extra)

// ---- how the wipe began: the verdict, the first deaths, what could be avoided, everyone else ----
// the sentence of the guide, longer than the one the addon has room for
const ADVICE = '读条结束全团朝同一方向挪出落点，不折返，也别踩进别人的圈。治疗提前把团血抬满。'
const first = deaths.filter((death) => !death.tail)
const rest = deaths.filter((death) => death.tail)
const ROW = 34
const fell = (death) => row({
  height: ROW, padding: '0 6px 0 12px', gap: 6, boxShadow: 'inset 0 1px 0 ' + C.hair,
}, [
  b(death.at, 13, 'red'),
  gameIcon('class/' + death.cls, 18),
  t(death.name),
  death.mine && recorder(),
  grow(),
  gameIcon('spell/starfall', 16),
  t(death.spell, 12, 'secondary'),
  t(full(death.hit), 13, 'text', { minWidth: 40, textAlign: 'right' }),
  // to the replay, and to what the healers did in these seconds
  row({ gap: 4, padding: '0 6px' }, [icon('play', 11, 'accent'), b('回放', 12, 'accent')]),
  row({ width: 24, marginLeft: -4, justifyContent: 'center' }, icon('activity', 14, 'muted')),
])
const wipe = [
  col({ borderRadius: 6, overflow: 'hidden', background: C.panel, boxShadow: outline(rgba(C.red, 0.22)) }, [
    row({ padding: 12, gap: 8, alignItems: 'flex-start', background: rgba(C.red, 0.13) }, [
      icon('skull', 16, 'red', 2, { marginTop: 2 }),
      col({ gap: 6 }, [
        row({ height: 20, gap: 6 }, [
          t(cluster.from + '–' + cluster.to, 14, 'text', { fontWeight: 700 }),
          t('·', 12, 'muted'),
          b(cluster.count + ' 人阵亡', 14),
          t('·', 12, 'muted'),
          t(cluster.commonCount + ' 人死于', 13, 'secondary'),
          gameIcon('spell/starfall', 16),
          b(cluster.common, 13),
        ]),
        t(ADVICE, 13, 'text', { whiteSpace: 'normal', textWrap: 'balance', lineHeight: '18px' }),
      ]),
    ]),
    first.map(fell),
  ]),
  row({ marginTop: 12, height: 36, padding: '0 12px', gap: 8, borderRadius: 6, ...BOX }, [
    t('可躲避', 12, 'muted'), gameIcon('spell/starfall', 18), b('星辰坠落', 13),
    t(avoidable.length + ' 人', 12, 'secondary'), grow(), b(short(sum(avoidable)), 13),
  ]),
  row({ marginTop: 16, height: 20, gap: 6 }, [
    t('减员过程', 12, 'secondary'),
    t('·', 12, 'faint'),
    t('其余 ' + rest.length + ' 人', 12, 'muted'),
    grow(),
    t('共 ' + deaths.length + ' 人', 12, 'muted'),
  ]),
  // three columns: names from the game are longer than the ones of this sample
  div({
    marginTop: 8, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8,
  }, rest.map((death) => row({ gap: 4, height: 22, padding: '0 6px', borderRadius: 4, ...BOX }, [
    t(death.at, 11, 'muted'), gameIcon('class/' + death.cls, 14), t(death.name, 13, 'text', ELIDE),
  ]))),
]

// ---- the raid in figures: the three totals choose what the list ranks ----
const metric = (name, value, on) => col({
  flex: '1 1 0',
  justifyContent: 'center',
  gap: 1,
  height: 48,
  padding: '0 12px',
  borderRadius: 4,
  ...BOX,
  ...(on && { background: C.pick, boxShadow: outline(rgba(C.accent, 0.55)) }),
}, [t(name, 11, on ? 'accent' : 'faint'), t(value, 16, 'text', { fontWeight: 700, lineHeight: '20px' })])
/** Each leads to its page of the full report. */
const jump = (name, value, tone) => row({ flex: '1 1 0', justifyContent: 'center', gap: 6 }, [
  t(name, 12, 'muted'), b(value, 13, tone), icon('arrow-up-right', 12, 'faint'),
])
const upright = () => div({ width: 1, height: 12, background: C.line })
const PITCH = 24
/** The widths of the two figures. */
const COLUMNS = [50, 40]
const figure = (value, i) => t(value, 13, i ? 'text' : 'muted', {
  width: COLUMNS[i], textAlign: 'right', flex: 'none',
})
/** Rank, class, name, a bar in the class colour against the first one, and what the bar stands for. */
const ranked = ({ cls, name, mine, amount }, i, all) => row({
  height: PITCH - 2, margin: '1px 0', gap: 6, padding: '0 6px 0 2px',
}, [
  t(i + 1, 11, 'faint', { width: 16, textAlign: 'right', flex: 'none' }),
  gameIcon('class/' + cls, 18),
  row({ flex: '52 1 0', minWidth: 0, gap: 5 }, [
    t(name, 13, 'text', ELIDE), mine && recorder({ height: 16 }),
  ]),
  bar((amount / all[0].amount) * 100, CLASS[cls], 5, { flex: '48 1 0', minWidth: 16 }),
  [short(amount), full(amount / pull.length)].map(figure),
])
const rate = (list) => full(sum(list) / pull.length)
const team = [
  row({ gap: 8 }, [
    metric('秒伤', rate(damage), true),
    metric('含盾秒疗', rate([...healing, ...absorbs])),
    metric('总承伤', short(sum(taken))),
  ]),
  row({ marginTop: 12, height: 28, borderRadius: 4, ...BOX }, [
    jump('打断', sum(interrupts)), upright(), jump('驱散', sum(dispels)), upright(),
    jump('阵亡', deaths.length, 'red'),
  ]),
  row({ marginTop: 12, gap: 8 }, [
    field('查找成员', 'Ctrl F', { flex: '1 1 0', padding: '0 6px 0 12px', ...BOX }),
    button('增益与减益'),
    button('消耗品'),
  ]),
  // the heads follow the chosen total. The figures end where the boxes above end
  row({ marginTop: 12, height: PITCH, gap: 6, justifyContent: 'flex-end' }, [
    '总伤害', '秒伤',
  ].map((label, i) => t(label, 11, 'faint', { width: COLUMNS[i], textAlign: 'right' }))),
  col({ margin: '0 -6px 0 -4px' }, damage.map(ranked)),
]
const TEAM_HEIGHT = 12 + 48 + 12 + 28 + 12 + 28 + 12 + PITCH * (size + 1) + 12

// ---- the mana of one member: what the log says, what the bar did, and the buffs that were up ----
const GAINS = [
  { id: 'potion', count: 1, gained: 1850, overflow: 0 },
  { id: 'rune', count: 1, gained: 1250, overflow: 0 },
  { id: 'insight', count: 3, gained: 550, overflow: 50 },
  { id: 'wisdom', count: 15, gained: 522, overflow: 18 },
]
const all = (key) => GAINS.reduce((total, gain) => total + gain[key], 0)
/** What rose between the samples and has no gain in the log. All rises are this and the gains. */
const OTHER = 2880
const BUFFS = [
  { id: 'innervate', seconds: 20, rise: 2586, other: 2442 },
  { id: 'dragon', seconds: 15, rise: 386, other: 128 },
]
const total = (value, name) => col({ gap: 4 }, [
  t(value, 16, 'text', { fontWeight: 700, lineHeight: 1 }),
  t(name, 11, 'faint', { lineHeight: '14px' }),
])
const named = (id, after) => row({ gap: 8 }, [gameIcon(deskIcon(id), 18), t(SOURCE[id].name), after])
const block = (heads, rows) => div({ marginTop: 12 }, table(heads.map((label, i) => [
  label, [47, 14, 20, 19][i], i > 0 && 'right',
]), rows, { headH: 24, pad: 0 }))
const mana = [
  row({ gap: 8 }, [
    row({ flex: '1 1 0', height: 28, padding: '0 8px 0 6px', gap: 8, borderRadius: 4, ...BOX }, [
      gameIcon('class/' + damage[0].cls, 18), t(damage[0].name), recorder(), grow(),
      icon('chevron-down', 14, 'faint'),
    ]),
    button(['明细', icon('arrow-up-right', 13, 'muted')]),
  ]),
  row({ marginTop: 16, gap: 20, alignItems: 'flex-end' }, [
    // the large figure stands on the line of the small ones
    col({ gap: 4 }, [
      t(full(all('gained')), 26, 'text', { fontWeight: 700, lineHeight: 1, marginBottom: -2 }),
      t('有效回蓝', 11, 'faint', { lineHeight: '14px' }),
    ]),
    total(full(all('overflow')), '溢出'),
    div({ width: 1, alignSelf: 'stretch', background: C.hair }),
    total(full(all('gained') + OTHER), '法力回升总计'),
    total(full(OTHER), '自然回蓝及其他'),
  ]),
  t('法力回升总计与有效回蓝不能相加', 11, 'muted', { marginTop: 6, lineHeight: '14px' }),
  // a source leads into the replay, to the first time it gave mana
  block(['回蓝来源', '次数', '有效回蓝', '溢出'], GAINS.map(({ id, count, gained, overflow }) => [
    named(id, icon('play', 11, 'accent')), t(count, 13, 'secondary'), b(full(gained), 13),
    t(overflow, 13, 'secondary'),
  ])),
  // what rose while a buff was up is measured and never credited to it: quieter than a gain
  block(['增益覆盖', '持续', '期间回升', '自然及其他'], BUFFS.map(({ id, seconds, rise, other }) => [
    named(id), t(seconds + ' 秒', 13, 'secondary'), t(full(rise), 13, 'secondary'),
    t(full(other), 13, 'secondary'),
  ])),
  hairline({ marginTop: 8 }),
  row({ height: 28 }, [
    t('开战装备 · 共 +12 每 5 秒回蓝（不计入有效回蓝）', 12, 'muted'),
    grow(),
    icon('chevron-down', 14, 'faint'),
  ]),
]

const board = (id, tab, page, height) => ({
  id, title: '桌面端 · 战后速览窗口（' + tab + '）', w: W, h: H, body: () => quickReview(tab, page, height),
})
export default [
  board('d3-brief-wipe', '团灭经过', wipe, 446),
  board('d3-brief-team', '团队统计', team, TEAM_HEIGHT),
  board('d3-brief-mana', '回蓝', mana),
]
