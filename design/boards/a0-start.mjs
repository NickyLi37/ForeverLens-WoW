// Addon · the report page while it has no numbers: the introduction on the first run, a character
// without fights, a raid before its first pull, and every other state of the page in small.
import {
  C, CLASS, rgba, outline, hairline, row, col, div, span, t, esc, el, grow, icon, clock,
} from '../kit.mjs'
import {
  WINDOW, PAD, RECORDING, WAITING, SMALL, addonWindow, button, gameIcon, iconBlock, link, pageHead, ring,
  scene, sheet, stateDot, tag, tint,
} from '../addon-kit.mjs'
import { BOSS, deaths, pull } from '../addon-data.mjs'
import { offer } from '../link-kit.mjs'
import { firstDeaths, head, verdictBox } from './a2-glance.mjs'

// ---- parts of these pages ----
const LINE = '18px'
const panel = (children, extra = {}) => div({
  position: 'relative', borderRadius: 6, background: C.panel, overflow: 'hidden', boxSizing: 'border-box',
  ...extra,
}, [children, ring()])
/** A sentence breaks after a comma or a full stop, never inside a clause. */
const sentence = (text, tone = 'secondary', extra = {}) => span({
  display: 'block', lineHeight: LINE, color: C[tone], whiteSpace: 'normal', ...extra,
}, text.split(/(?<=[，。])/).map((clause) =>
  span({ display: 'inline-block', whiteSpace: 'nowrap' }, esc(clause))))
const label = (text) => row({ height: 18, flex: 'none' }, t(text, 13, 'faint'))
/** The class of the character: the two pages about gear and talents open on it. */
const mage = (what, extra) => row({ gap: 4, flex: 'none', ...extra }, [
  gameIcon('class/MAGE', 14), t('法师', 13, CLASS.MAGE),
  what && t('·  ' + what, 13, 'muted', { whiteSpace: 'pre', marginLeft: 2 }),
])
/** A place that works without a fight. It is a control, so it has the corners and the edge of one. */
const entry = (style, children) => el('button', {
  display: 'flex', alignItems: 'center', borderRadius: 4, background: C.panel, boxShadow: outline(),
  boxSizing: 'border-box', ...style,
}, [children, grow(), icon('chevron-right', 13, 'faint')], 'type="button"')

/**
 * The sign of a state on a disc: green for all is well, gold for something the player has to do,
 * plain for what is neither. A dot stands for a log that is being written.
 */
const sign = (tone, glyph, size = 44) => {
  const unit = size / 22, colour = tone ? C[tone] : C.muted
  return div({
    width: size, height: size, borderRadius: size / 2, background: tone ? rgba(colour, 0.18) : C.surface,
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: Math.round(unit * 2),
    flex: 'none',
  }, glyph === 'dot'
    ? div({
      width: Math.round(unit * 6), height: Math.round(unit * 6), borderRadius: '50%', background: colour,
    })
    : glyph === 'pause'
      ? [0, 1].map(() => div({
        width: Math.round(unit * 2), height: Math.round(unit * 7), borderRadius: 1, background: colour,
      }))
      : icon(glyph, Math.round(size / 2), colour))
}
// ---- the three things a report needs ----
// A dot belongs to the log: green while one is written, gold when it waits for the player.
const MARK = {
  on: () => icon('check', 13, 'green', 2.4), warn: () => icon('triangle-alert', 13, 'gold'),
  log: () => stateDot('green'), wait: () => stateDot('gold'), idle: () => stateDot('faint'),
}
const asks = (mark) => mark === 'warn' || mark === 'wait'
const need = ([name, value, mark = 'on']) => row({ gap: 6, flex: 'none' }, [
  div({ width: 13, display: 'flex', justifyContent: 'center', flex: 'none' }, MARK[mark]()),
  t(name, 13, 'muted'),
  t(value, 13, asks(mark) ? 'gold' : 'secondary'),
])
const allSet = (log, mark) => [
  ['伤害统计', '已开启'],
  ['副本自动记录', log, mark],
  ['高级战斗日志', '已开启'],
]
/** The main card: the state, one sentence, what belongs under it, and the three needs at its foot. */
const FOOT = 40
const hero = ({ tone, glyph, title, text, under, needs, h = 336 }) => panel([
  scene({
    w: 511, h: h - FOOT - 1, position: '50% 62%', shade: [[1, 0], [0.82, 22], [0.3, 58], [0, 86]], veil: 96,
  }),
  col({ position: 'relative', height: '100%' }, [
    col({
      flex: '1 1 0', minHeight: 0, justifyContent: 'center', alignItems: 'flex-start', padding: '0 24px',
    }, [
      sign(tone, glyph),
      t(title, 26, 'text', { lineHeight: '34px', marginTop: 12 }),
      sentence(text, 'secondary', { marginTop: 2 }),
      under,
    ]),
    row({ height: FOOT, flex: 'none', padding: '0 24px', gap: 30, boxShadow: 'inset 0 1px 0 ' + C.hair }, [
      t('状态', 13, 'faint'), needs.map(need),
    ]),
  ]),
], { height: h, flex: 'none' })

// ---- 1. the introduction, once for an account ----
const step = (number, title, text) => row({ gap: 12, alignItems: 'flex-start' }, [
  div({
    width: 22, height: 22, borderRadius: 11, background: C.surface, color: C.secondary, lineHeight: 1,
    display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none',
  }, number),
  col({ minWidth: 0, flex: '1 1 0', paddingTop: 2, gap: 2 }, [
    t(title, 14, 'text', { lineHeight: LINE }), sentence(text, 'muted'),
  ]),
])
const welcome = panel([
  // it has faded out before the text of the first step begins
  scene({
    w: 299, h: 131, position: '60% 52%', shade: [[1, 0], [0.7, 36], [0.2, 72], [0, 100]], veil: 100,
  }),
  col({ position: 'relative', height: '100%', boxSizing: 'border-box', padding: 20 }, [
    t('第一次使用', 13, 'gold', { lineHeight: LINE }),
    t('打完一场，战报就在这里', 26, 'text', { lineHeight: '34px', marginTop: 2 }),
    col({ position: 'relative', gap: 12, marginTop: 16 }, [
      div({ position: 'absolute', left: 10, top: 26, width: 2, height: 22, background: C.line }),
      step(1, '打完一场战斗', '脱战后战报出现在这个窗口，小怪也算。用 /fl 或小地图按钮打开'),
      step(2, '首领战后弹出速览卡', '在屏幕右侧，点它进完整战报'),
    ]),
    hairline({ margin: '16px 0 15px' }),
    // not a step: the report in the game works without it
    row({ height: 18, gap: 4 }, [t('桌面端', 14), t('·  可选', 13, 'faint', { whiteSpace: 'pre' })]),
    sentence('进副本会自动写战斗日志，桌面端用它看时间轴、站位回放、多次尝试对比', 'muted', {
      marginTop: 2,
    }),
    offer({ marginTop: 8 }),
    // many clients have it off, and the log of the first evening could not be replayed
    row({
      height: 34, gap: 8, padding: '0 6px 0 10px', marginTop: 12, borderRadius: 4, flex: 'none',
      ...tint('gold', 0.13, 0.36),
    }, [
      icon('triangle-alert', 14, 'gold'),
      t('高级战斗日志未开启，日志里没有站位', 13, 'gold'),
      grow(),
      button('开启', 'soft', { height: 22, padding: '0 10px', color: C.accent }),
    ]),
    grow(),
    row({ gap: 6, flex: 'none' }, [
      button('知道了', 'primary', { padding: '0 18px' }),
      grow(),
      // whoever is used to a live meter would take it for a fault
      icon('info', 14, 'faint'),
      t('战斗中没有数字，脱战后更新', 13, 'muted'),
    ]),
  ]),
], { flex: '1 1 0', minWidth: 0 })

/**
 * The card that comes after a boss, with the sample fight. It takes no clicks here, so it has no
 * buttons.
 */
const sample = col({ position: 'relative', borderRadius: 6, background: C.panel, flex: 'none' }, [
  head(false, clock(pull.length), '', tag('示例', 'gold', {
    height: 18, position: 'absolute', right: 12, top: 11,
  })),
  verdictBox('2px 12px 0'),
  row({ height: 40, padding: '2px 12px 0', gap: 7 }, [
    t('最先阵亡', 13, 'muted', { flex: 'none' }),
    firstDeaths(),
    t('共 ' + deaths.length + ' 人', 13, 'secondary', { flex: 'none' }),
  ]),
  ring(C.line),
])
const stage = col({
  width: 324, flex: 'none', boxSizing: 'border-box', padding: '20px 12px', borderRadius: 6,
  background: C.rail, boxShadow: outline(C.hair),
}, [
  grow(), row({ height: 18, flex: 'none' }, t('速览卡  ·  示例', 13, 'faint', { whiteSpace: 'pre' })),
  div({ height: 8, flex: 'none' }), sample, grow(), button('看示例战报'),
])
// what belongs to a sub-addon that is off is not drawn, and the rest share the width
const TILES = [
  ['library', '首领攻略'],
  ['package', '掉落图鉴'],
  ['crown', 'BiS 配装', mage('', { marginLeft: 2 })],
  ['network', '推荐天赋', mage('', { marginLeft: 2 })],
]
const introduction = () => addonWindow('战报', [
  pageHead('战报', '使用介绍', WAITING),
  col({ flex: '1 1 0', minHeight: 0, padding: PAD, gap: 16 }, [
    row({ gap: 12, alignItems: 'stretch', flex: '1 1 0', minHeight: 0 }, [welcome, stage]),
    col({ gap: 6, flex: 'none' }, [
      label('现在就能用'),
      row({ gap: 12 }, TILES.map(([name, title, cls]) => entry({
        gap: 8, flex: '1 1 0', minWidth: 0, height: 40, padding: '0 8px 0 6px',
      }, [iconBlock(name), t(title), cls]))),
    ]),
  ]),
])

// ---- 2. no fights yet: another character, or a visit after the client cleared its meter ----
const classCard = (name, title, what) => entry({
  gap: 12, width: '100%', height: 60, padding: '0 12px', flex: 'none',
}, [
  iconBlock(name, 36),
  col({ gap: 2 }, [t(title, 14, 'text', { lineHeight: LINE }), row({ height: 18 }, mage(what))]),
])
const desktop = panel(col({ padding: 12, height: '100%', boxSizing: 'border-box' }, [
  row({ gap: 12, height: 36, flex: 'none' }, [
    iconBlock('monitor', 36, 'secondary'),
    col({ gap: 2 }, [
      t('桌面端', 14, 'text', { lineHeight: LINE }),
      t('时间轴、站位回放、多次尝试对比', 13, 'muted', { lineHeight: LINE }),
    ]),
  ]),
  col({ flex: '1 1 0', paddingLeft: 48 }, [
    offer({ marginTop: 12 }),
    grow(),
    row({ gap: 16, flex: 'none' }, [link('日志文件'), link('团队回蓝导入')]),
  ]),
]), { flex: '1 1 0', minWidth: 0, height: 132 })
/** The page without a fight, also for the board that opens a pop-over over it. */
export const startPage = () => [
  pageHead('战报', '还没有战斗记录', WAITING),
  col({ flex: '1 1 0', minHeight: 0, padding: PAD, gap: 12 }, [
    hero({
      tone: 'green',
      glyph: 'check',
      title: '已就绪',
      text: '进团队副本和五人副本自动记录，打完一场战报在这里',
      under: row({ marginTop: 16, gap: 16 }, [
        button('看示例战报', 'soft', { padding: '0 14px' }), link('回蓝记录'), link('首领攻略'),
      ]),
      needs: allSet('等待进本', 'idle'),
    }),
    row({ gap: 12, alignItems: 'stretch', flex: 'none' }, [
      col({ flex: '1 1 0', minWidth: 0, gap: 12 }, [
        classCard('crown', 'BiS 配装', '毕业推荐'), classCard('network', '推荐天赋', '推荐加点'),
      ]),
      desktop,
    ]),
  ]),
]

// ---- 3. inside a raid, before the first pull ----
// The bosses in their order, with what the last visit left: killed, or how many wipes.
const RAID = [
  ['bandalar', '班达拉尔，巅峰守卫', 'kill'],
  ['gloom', '老暮暗潜伏者', 'kill'],
  ['battalion', '迷时军团', 'kill'],
  ['sylvestris', '希尔维斯翠丝与风暴怨灵', 'kill'],
  ['eclipse', BOSS, 3],
  ['aralo', '阿拉罗的复苏'],
  ['strider', '追踪者静风'],
  ['decay', '腐朽古树'],
  ['galaris', '深渊者加拉里斯'],
  ['kathris', '鬼影缠身的卡斯里斯'],
  ['council', '荆棘议会'],
  ['nythus', '缚梦者尼苏斯'],
  ['wilds', '荒野之王'],
]
const killed = RAID.filter(([, , last]) => last === 'kill').length
const [, stuck, wiped] = RAID.find(([, , last]) => last > 0)
/** A boss opens its guide. */
const face = ([key, name, last]) => el('button', {
  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, width: 52, flex: 'none',
}, [
  gameIcon('boss/' + key, 52),
  row({ height: 16 }, last === 'kill'
    ? icon('check', 14, 'green', 2.4)
    : last && t(last + ' 次', 13, 'red', { lineHeight: '16px' })),
], 'type="button" aria-label="' + name +
  (last === 'kill' ? '，上次已击杀' : last ? '，上次 ' + last + ' 次未击杀' : '') + '"')
const zone = () => addonWindow('战报', [
  pageHead('战报', '海加尔峰', RECORDING),
  col({ flex: '1 1 0', minHeight: 0, padding: PAD }, [
    hero({
      tone: 'green',
      glyph: 'dot',
      title: '记录中',
      text: '打完一场，战报在这里',
      // the reports of that evening are gone, so these are words and no link
      under: col({ marginTop: 16, gap: 4 }, [
        t('上次 12 月 26 日：击杀 ' + killed + '，' + stuck + ' ' + wiped + ' 次未击杀', 13, 'text', {
          lineHeight: LINE,
        }),
        t('游戏进新副本时会清空统计，完整记录在战斗日志里', 13, 'muted', { lineHeight: LINE }),
        row({ gap: 16, height: 22, marginTop: 4 }, [link('日志文件'), link('回蓝记录')]),
      ]),
      needs: allSet('记录中', 'log'),
    }),
    div({ height: 12, flex: 'none' }),
    label('海加尔峰的首领'),
    div({ height: 6, flex: 'none' }),
    panel(row({ padding: '16px 24px', gap: 8, alignItems: 'flex-start' }, RAID.map(face)), { flex: 'none' }),
  ]),
])

// ---- 4. every state of the page as its main card in small, in the order of its decisions ----
const TIGHT = { ...SMALL, padding: '0 10px' }
const soft = (text) => button(text, 'soft', TIGHT)
const primary = (text) => button(text, 'primary', TIGHT)
const READY = { tone: 'green', glyph: 'check', title: '已就绪' }
/**
 * needs: the one need the state is about. actions: what mends it, or the ways on where no need is. The
 * page itself also names 副本自动记录 before 仅团本, for which a small card has no room.
 */
const STATES = [
  {
    tone: 'gold', glyph: 'swords', title: '战斗中', text: ['战斗中没有数字，脱战后更新'],
    actions: row({ gap: 16 }, [link('回蓝记录'), link('首领攻略')]),
  },
  // the sentence is the answer of the client
  {
    tone: 'gold', glyph: 'triangle-alert', title: '读不到伤害统计', text: ['暂时读不到战斗分段'],
    needs: ['伤害统计', '不可用', 'warn'], actions: soft('刷新统计'),
  },
  {
    glyph: 'circle-help', title: '这一场没有统计', text: ['没有匹配到这一场的统计。'],
    actions: [primary('全部场次'), soft('刷新统计')],
  },
  {
    ...READY, text: ['进团队副本和五人副本自动记录，打完一场战报在这里'],
    needs: ['副本自动记录', '等待进本', 'idle'], actions: soft('看示例战报'),
  },
  {
    ...READY, text: ['只在团队副本自动记录，打完一场战报在这里'], needs: ['仅团本', '等待进本', 'idle'],
    actions: soft('看示例战报'),
  },
  {
    tone: 'green', glyph: 'dot', title: '记录中', text: ['打完一场，战报在这里'],
    needs: ['副本自动记录', '记录中', 'log'], actions: link('日志文件'),
  },
  // a log keeps the format it began with, so turning it on begins a new one
  {
    tone: 'gold', glyph: 'triangle-alert', title: '高级战斗日志未开启',
    text: ['日志里没有站位，桌面端回放不了', '开启后另起一份日志'],
    needs: ['高级战斗日志', '未开启', 'warn'], actions: primary('开启'),
  },
  {
    tone: 'gold', glyph: 'dot', title: '记录中 · 无站位',
    text: ['这份日志是手动开始的，停止后重新开始才有站位'],
    needs: ['副本自动记录', '记录中 · 无站位', 'wait'],
  },
  {
    ...READY, text: ['游戏内战报照常，不写战斗日志'],
    needs: ['副本自动记录 · 已关闭', '未在记录', 'idle'], actions: soft('开启'),
  },
  {
    ...READY, text: ['只在团队副本自动记录，打完一场战报在这里'],
    needs: ['仅团本', '当前五人本未记录', 'idle'], actions: soft('设置'),
  },
  {
    tone: 'gold', glyph: 'pause', title: '已暂停记录', text: ['副本内的日志已停止'],
    needs: ['副本自动记录', '已暂停记录', 'wait'], actions: soft('开启'),
  },
  {
    glyph: 'ban', title: '战场和竞技场', text: ['PvP 不自动记录'],
    needs: ['副本自动记录', 'PvP 不自动记录', 'idle'],
  },
]
const card = ({ tone, glyph, title, text, needs, actions }) => {
  const asking = needs && asks(needs[2])
  return panel(col({ height: '100%' }, [
    col({ padding: '16px 16px 0', flex: '1 1 0', minHeight: 0 }, [
      row({ gap: 10, height: 28, flex: 'none' }, [
        sign(tone, glyph, 28), t(title, 16, 'text', { lineHeight: '20px' }),
      ]),
      col({ marginTop: 8 }, text.map((words, i) => sentence(words, i ? 'muted' : 'secondary'))),
    ]),
    row({
      height: 40,
      padding: needs ? '0 8px 0 16px' : '0 16px',
      gap: 8,
      justifyContent: needs && 'space-between',
      flex: 'none',
      background: asking && rgba(C.gold, 0.13),
      boxShadow: needs && 'inset 0 1px 0 ' + (asking ? rgba(C.gold, 0.26) : C.hair),
    }, needs ? [need(needs), actions] : actions),
  ]), { height: 144 })
}
const states = () => sheet({
  width: WINDOW.w, padding: PAD, background: C.ground, display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, borderRadius: 6, boxShadow: outline(),
}, STATES.map(card))

export default [
  { id: 'a0-start', title: '插件 · 使用介绍（首次打开）', ...WINDOW, body: introduction },
  {
    id: 'a0-start-again', title: '插件 · 没有战斗记录（小号、回访）', ...WINDOW,
    body: () => addonWindow('战报', startPage()),
  },
  { id: 'a0-start-zone', title: '插件 · 进本后、开打前', ...WINDOW, body: zone },
  { id: 'a0-start-states', title: '插件 · 战报页没有数字时的十二种状态', ...WINDOW, h: 644, body: states },
]
