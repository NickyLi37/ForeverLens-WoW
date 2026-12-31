// The desktop app around a page and the parts its pages share. The app is fluid: a page of it has a
// width and is as high as its content. Here weight carries a meaning, unlike in the game.
import { actorInk } from '../src/palette.ts'
import {
  C, CLASS, CLASS_ID, ELIDE, PAGE, TRACK, dark, rgba, outline, row, col, div, t, el, grow, icon, iconButton,
  img, backdrop, portrait, gameIcon, brandMark, pill, inCell,
} from './kit.mjs'

/** Text in the weight of titles, names and what is chosen. */
export const b = (text, size, tone, extra = {}) => t(text, size, tone, { fontWeight: 650, ...extra })
/** The colour of a name. */
export const ink = (cls) => dark(actorInk(CLASS_ID[cls], CLASS[cls]))
/** The raid of the demo with the classes. The names are invented. */
export const TEAM = {
  '暗鸦-无声': 'ROGUE', '冬梨-不加冰': 'MAGE', '风栖-长弓': 'HUNTER', '弥光-远行者': 'WARLOCK',
  '浅海-盐汽水': 'SHAMAN', '弦月-照山河': 'PALADIN', '北辰-铁砧': 'WARRIOR', '星砂-猫薄荷': 'MAGE',
  '祈风-铃兰': 'PRIEST', '松果-橡木': 'DRUID',
}
/**
 * A member: the class icon, then the name in the colour of the class. after: what belongs to the name.
 */
export const member = (name, { size = 13, face = size + 5, gap = 6, after } = {}) => inCell([
  gameIcon('class/' + TEAM[name], face), b(name, size, ink(TEAM[name])), after,
], { gap })
export const card = (children, extra = {}) => col({
  background: C.panel, borderRadius: 6, border: '1px solid ' + C.hair, ...extra,
}, children)
/** What is written: a figure, a word or a time with its caption in front. */
export const fact = (caption, value, size = 13, tone = 'text') => row({
  gap: 6, alignItems: 'baseline', flex: 'none',
}, [t(caption, 12, 'muted'), b(value, size, tone)])

// ---- controls ----
/** A quiet button of a page: outlined, its words as strong as those of the main button. */
export const quiet = (label, lead, extra = {}) => el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 12px', borderRadius: 4,
  fontSize: 12, fontWeight: 650, color: C.secondary, boxShadow: outline(), whiteSpace: 'nowrap',
  flex: 'none', ...extra,
}, [lead && icon(lead, 14, 'muted'), label], 'type="button"')
/** Leads into the replay. A replay starts two seconds early, so that the cause is seen as well. */
export const replay = el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 12px', borderRadius: 4,
  fontSize: 12, fontWeight: 650, color: C.accent, background: C.pick, flex: 'none',
}, [icon('play', 12, 'accent'), '提前 2 秒回放'], 'type="button"')
/** A list to choose from, closed. */
export const picker = (children, extra = {}) => el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 8, height: 28, padding: '0 8px 0 10px',
  borderRadius: 4, fontSize: 13, background: C.ground, boxShadow: outline(), whiteSpace: 'nowrap',
  flex: 'none', ...extra,
}, [children, icon('chevron-down', 14, 'faint')], 'type="button"')
/** A field to search in. key: what leads there from the keyboard. large: the field of the whole app. */
export const field = (label, key, { large, ...extra } = {}) => row({
  height: large ? 38 : 28, boxSizing: 'border-box', padding: large ? '0 10px 0 15px' : '0 10px',
  gap: large ? 10 : 8, borderRadius: 4, background: large ? C.panel : C.ground, boxShadow: outline(),
  ...extra,
}, [
  icon('search', large ? 17 : 14, 'muted'),
  t(label, large ? 13 : 12, 'muted'),
  key && [
    grow(),
    t(key, large ? 12 : 11, 'muted', {
      padding: '1px 6px', borderRadius: 2, boxShadow: outline(), background: C.ground,
    }),
  ],
])
/** A box to tick. */
export const checkbox = (label, { on, ...extra } = {}) => row({
  gap: 8, height: 28, fontSize: 12, color: C.secondary, flex: 'none', ...extra,
}, [
  div({
    width: 14, height: 14, borderRadius: 2, display: 'grid', placeItems: 'center',
    background: on ? C.accent : C.ground, boxShadow: !on && outline(C.edge), flex: 'none',
  }, on && icon('check', 11, 'onAccent', 3)),
  label,
])
/** Stands before every export. Names stay out of a file and of a copied text unless it is ticked. */
export const keepNames = (extra) => checkbox('保留姓名', extra)
/** The word over a column that can be sorted by. */
export const sorting = (label, on) => el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 4, height: 22, verticalAlign: 'middle', fontSize: 11,
  whiteSpace: 'nowrap', color: on ? C.accent : C.faint, fontWeight: on ? 650 : 400,
}, [
  label,
  icon(on ? 'arrow-down-wide-narrow' : 'chevrons-up-down', 12, on ? 'accent' : 'faint'),
], 'type="button"')

// ---- an attempt at a boss: the same mark in time, in tables and in legends ----
const RISE = 3
/**
 * A kill is full and a little higher than the rest. It is hollow when only the death of the boss tells
 * of it. Any other fills up as far as it got, and is an outline when the log breaks off. left: what
 * the boss still had, in percent.
 */
export function attemptMark({ result, left, inferred }, { w, h, check }) {
  const box = { width: w, boxSizing: 'border-box', borderRadius: 2, flex: 'none', overflow: 'hidden' }
  if (result === 'kill')
    return div({
      ...box, height: h + RISE, display: 'grid', justifyContent: 'center', paddingTop: inferred ? 2 : 3,
      background: inferred ? rgba(C.green, 0.16) : C.green, border: inferred && '1.5px solid ' + C.green,
    }, check && icon('check', inferred ? 8 : 9, inferred ? 'green' : 'panel', 4))
  const height = left === undefined ? 2 : Math.max(3, Math.round((h * (100 - left)) / 100))
  return row({ ...box, height: h, alignItems: 'flex-end', background: TRACK }, div(
    result === 'partial'
      ? { width: '100%', height, boxSizing: 'border-box', border: '1px solid ' + C.muted, borderRadius: 2 }
      : {
        width: '100%', height, background: left === undefined ? C.red : rgba(C.red, 0.6),
        boxShadow: left !== undefined && 'inset 0 2px 0 ' + C.red,
      },
  ))
}

// ---- the frame ----
// The app at 1440 x 900, where the entries of the rail stand a little closer than in a higher window.
const GUTTER = '2.2vw'
const PLACES = [['主页', 'house'], ['战斗列表', 'list']]
const PAGES = [
  ['今日总结', 'calendar-days'],
  ['战斗总览', 'book-open'],
  ['站位回放', 'scan-line'],
  ['机制复盘', 'shield-alert'],
  ['数据分析', 'chart-no-axes-combined'],
  ['首领图鉴', 'library-big'],
  ['BiS 配装', 'crown'],
  ['推荐天赋', 'network'],
]
// the demo of the app; as many as the window has room for
const RECENT = [
  ['dellynar', '德利纳尔·歌木', '01/03 19:47'],
  ['dellynar', '德利纳尔·歌木', '01/03 19:45', '50.0%'],
  ['sonya', '索尼娅·暗影之谷', '01/03 19:41'],
  ['sonya', '索尼娅·暗影之谷', '01/03 19:37', '14.0%'],
]
const entries = (list, active, height) => list.map(([label, glyph]) => {
  const on = label === active
  return el('button', {
    display: 'flex', alignItems: 'center', gap: 12, height, padding: '0 14px', borderRadius: 4,
    fontSize: 14, fontWeight: 650, background: on && C.accent, color: on ? C.onAccent : C.secondary,
  }, [icon(glyph, 18, on ? 'onAccent' : 'secondary', 1.85), label], 'type="button"')
})
const recentFight = ([boss, name, when, left], on) => el('button', {
  display: 'flex', alignItems: 'center', gap: 6, height: 51, padding: '0 8px', borderRadius: 4,
  lineHeight: 1.2, background: on && rgba(C.accent, 0.14),
}, [
  portrait('boss/' + boss, 31),
  col({ gap: 4, minWidth: 0, flex: '1 1 0' }, [
    b(name, 13, 'text', { whiteSpace: 'nowrap', ...ELIDE }),
    t(when, 12, 'muted'),
  ]),
  col({ gap: 4, alignItems: 'flex-end', flex: 'none' }, [
    b(left ? '未击杀' : '击杀', 12, left ? 'red' : 'green'),
    left && t(left, 12, 'secondary'),
  ]),
], 'type="button"')
const option = (glyph, label, extra) => el('button', {
  display: 'flex', alignItems: 'center', height: 36, fontSize: 13, fontWeight: 650, color: C.secondary,
  ...extra,
}, [icon(glyph, 16, 'secondary'), label], 'type="button"')
/** A group of the rail, set apart from the one above it. */
const group = (children, extra = {}) => col({
  gap: 2, paddingTop: 14, borderTop: '1px solid ' + C.hair, ...extra,
}, children)
const rail = (active, recent) => col({
  flex: '0 0 220px', boxSizing: 'border-box', background: C.panel, padding: '0 12px 12px', gap: 10,
  borderRight: '1px solid ' + C.hair,
}, [
  row({ gap: 9, height: 68, paddingLeft: 4, marginBottom: 2 }, [
    brandMark(49),
    col({}, [
      t('无限战纪', 20, 'text', { fontWeight: 750, lineHeight: 1.25, letterSpacing: '.06em' }),
      t('ForeverLens', 12, 'gold', {
        fontWeight: 550, lineHeight: 1.1, letterSpacing: '.12em', marginTop: 3,
      }),
    ]),
    iconButton('panel-left-close', '收起侧栏', 30, 'muted', { marginLeft: 'auto' }),
  ]),
  col({ gap: 2 }, entries(PLACES, active, 42)),
  group(entries(PAGES, active, 38)),
  group([
    row({ height: 32, padding: '0 8px', marginBottom: 4 }, [
      b('最近战斗', 12, 'muted'),
      grow(),
      el('button', { display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 12, color: C.muted }, [
        '查看全部', icon('chevron-right', 15, 'muted'),
      ], 'type="button"'),
    ]),
    RECENT.map((fight, i) => recentFight(fight, i === recent)),
  ]),
  group([
    option('download', '另存个人复盘', { gap: 12, padding: '0 14px' }),
    row({ gap: 2 }, [
      ['settings-2', '设置'],
      ['circle-help', '使用帮助'],
    ].map(([glyph, label]) => option(glyph, label, { flex: '1 1 0', justifyContent: 'center', gap: 7 }))),
  ], { marginTop: 'auto' }),
])
const tool = (glyph, label) => iconButton(glyph, label, 36, 'secondary', { glyph: 17 })
/** active: the lit entry of the rail. recent: which of the last fights is open, if one is. */
export const desktopWindow = (active, content, { search = '搜索副本或首领', assistant, recent } = {}) =>
  div({
    ...PAGE, display: 'flex', minHeight: '100vh', background: C.ground, fontSize: 14, lineHeight: 1.35,
    whiteSpace: 'normal',
  }, [
    rail(active, recent),
    col({ flex: '1 1 0', minWidth: 0 }, [
      row({ height: 68, padding: '0 ' + GUTTER, gap: 12, borderBottom: '1px solid ' + C.hair }, [
        field(search, 'Ctrl K', { large: true, width: '27vw' }),
        grow(),
        assistant && el('button', {
          display: 'inline-flex', alignItems: 'center', gap: 6, height: 36, padding: '0 13px',
          borderRadius: 4, fontSize: 13, fontWeight: 650, color: C.accent,
          background: rgba(C.accent, 0.14), boxShadow: outline(rgba(C.accent, 0.25)),
        }, [icon('sparkles', 17, 'accent'), '复盘助手'], 'type="button"'),
        row({ gap: 6 }, [tool('eye', '隐藏成员名'), tool('globe', '语言'), tool('sun', '浅色')]),
        el('button', {
          display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, marginLeft: 2,
          padding: '0 16px', borderRadius: 4, fontSize: 14, fontWeight: 650, background: C.accent,
          color: C.onAccent,
        }, [icon('file-up', 17, 'onAccent'), '导入日志'], 'type="button"'),
      ]),
      col({ padding: '20px ' + GUTTER + ' 36px', gap: 16 }, content),
    ]),
  ])

// ---- what every page of a fight has: the fight with its tabs on top, the log at the bottom ----
// the two fights of the demo the boards open
const KILL = {
  boss: 'dellynar', name: '德利纳尔·歌木', when: '01/03 19:47', length: '01:36', attempt: 2,
  counts: { 打断: 3, 驱散: 5, 阵亡: 1 },
}
export const WIPE = {
  boss: 'sonya', name: '索尼娅·暗影之谷', when: '01/03 19:37', length: '03:14', low: '14.0%', attempt: 1,
  counts: { 打断: 0, 驱散: 0, 阵亡: 11 },
}
const TABS = [
  '伤害输出', '治疗', '承受伤害', '怪物承伤', '施法时间线', '打断', '驱散', '阵亡', '增益与减益',
  '补给与回蓝', '装备天赋',
]
const RAID = ['chillhowl', 'well', 'amethrax', 'khalith', 'tangleclaw', 'sayaad', 'dellynar', 'sonya']
/**
 * The bosses of the raid: another one is a click away, and the progress is in view. A kill is a
 * check as well as a colour, a boss without a record is grey in a dashed frame.
 */
const bosses = (current) => row({ gap: 10, flex: 'none' }, [
  col({ alignItems: 'flex-end' }, [
    row({ gap: 2 }, [b('深穴', 12, 'secondary'), icon('chevron-down', 12, 'faint')]),
    row({ gap: 3 }, [b(RAID.length, 12, 'green'), t('/ ' + (RAID.length + 1), 12, 'muted')]),
  ]),
  row({ gap: 4 }, [
    RAID.map((name) => col({
      position: 'relative',
      gap: 2,
      padding: 2,
      borderRadius: 4,
      ...(name === current && { background: C.pick, boxShadow: outline(C.accent) }),
    }, [
      img('boss/' + name, 26, 26, { opacity: name !== current && 0.8 }),
      div({ height: 2, borderRadius: 1, background: C.green }),
      div({
        position: 'absolute', right: 0, bottom: 3, width: 11, height: 11, borderRadius: 6,
        background: C.green, boxShadow: '0 0 0 1.5px ' + C.panel, display: 'grid', placeItems: 'center',
      }, icon('check', 8, 'panel', 4)),
    ])),
    div({ padding: '2px 2px 6px' }, img('boss/umbrinoth', 26, 26, {
      opacity: 0.55, filter: 'grayscale(1)', outline: '1px dashed ' + C.muted, outlineOffset: -1,
    })),
  ]),
])
const step = (name, label, on) => iconButton(name, label, 24, on ? 'muted' : 'line')
/**
 * The fight and its tabs on one card. Nothing in it depends on the tab that is open, so the strip
 * stays under the pointer.
 */
export const fightBar = (active, fight = KILL) => card([
  row({
    position: 'relative', height: 72, padding: '0 20px', gap: 16, borderRadius: '6px 6px 0 0',
    overflow: 'hidden',
  }, [
    // the scene of the raid fades into the card on both sides and carries no text
    backdrop('scene/deeps', { left: '22%', width: '36%', opacity: 0.4 }),
    div({
      position: 'absolute',
      inset: 0,
      background: 'linear-gradient(90deg,' + C.panel + ' 24%,' + rgba(C.panel, 0.55) + ' 40%,' + C.panel +
        ' 58%)',
    }),
    row({ position: 'relative', flex: '1 1 0', gap: 16 }, [
      portrait('boss/' + fight.boss, 48),
      col({ gap: 4, flex: '1 1 0', minWidth: 0 }, [
        row({ gap: 10 }, [
          b(fight.name, 19, 'text', { lineHeight: 1.15 }),
          fight.low ? pill('未击杀') : pill('击杀', 'green'),
          pill('演示', 'gold'),
        ]),
        row({ gap: 12, fontSize: 12, color: C.secondary }, [
          '<span>10 人团队</span>',
          '<span>' + fight.when + '</span>',
          row({ gap: 4 }, [icon('clock', 12, 'muted'), fight.length]),
          fight.low && t('最低 ' + fight.low, 12, 'gold'),
        ]),
      ]),
      bosses(fight.boss),
      // the attempts at this boss, with room for two digits on both sides; a step keeps the open tab
      row({
        height: 28, padding: '0 2px', borderRadius: 4, background: C.ground, boxShadow: outline(),
        flex: 'none',
      }, [
        step('chevron-left', '上一次尝试', fight.attempt > 1),
        b('第 ' + fight.attempt + ' / 2 次尝试', 12, 'text', { minWidth: 106, textAlign: 'center' }),
        step('chevron-right', '下一次尝试', fight.attempt < 2),
      ]),
      el('button', {
        display: 'inline-flex', alignItems: 'center', gap: 8, height: 34, padding: '0 16px',
        borderRadius: 4, fontSize: 13, fontWeight: 650, background: C.accent, color: C.onAccent,
        flex: 'none',
      }, [icon('play', 14, 'onAccent'), '站位回放'], 'type="button"'),
    ]),
  ]),
  row({ padding: '0 8px', borderTop: '1px solid ' + C.hair }, TABS.map((label) => {
    const on = label === active
    const count = fight.counts[label]
    return el('button', {
      position: 'relative', height: 40, padding: '0 14px', display: 'inline-flex', alignItems: 'center',
      gap: 6, fontSize: 13, fontWeight: 650, color: on ? C.accent : C.secondary,
    }, [
      label,
      count !== undefined && t(count, 12, 'muted', { fontWeight: 400 }),
      on && div({ position: 'absolute', left: 10, right: 10, bottom: 0, height: 2, background: C.accent }),
    ], 'type="button"')
  })),
])
const out = (label) => el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 12, color: C.muted,
}, [label, icon('arrow-up-right', 12, 'faint')], 'type="button"')
/** Under the page: the log, the events of this fight, the version and the ways out. */
export const fightFooter = (events) => row({ gap: 16, minHeight: 24 }, [
  row({ gap: 6 }, [icon('hard-drive', 14, 'faint'), t('示例团本.txt', 12, 'muted')]),
  t(events + ' 条事件', 12, 'muted'),
  grow(),
  t('ForeverLens v1.5.3', 12, 'muted'),
  out('NGA 主帖'),
  out('GitHub 发布页'),
  out('反馈问题'),
])
