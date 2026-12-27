// The parts of both apps side by side: type, colours, controls, states, the parts that carry figures,
// and how times, figures and words are written. docs/DESIGN.md has the rules in words.
import {
  C, PAGE, CLASS_ID, hairline, outline, row, col, div, t, grow, icon, gameIcon, pill, button, full, short,
  clock,
} from '../kit.mjs'
import * as game from '../addon-kit.mjs'
import { attemptMark, b, card, checkbox, ink, keepNames, quiet } from '../desk-kit.mjs'
import { LEADING } from '../mana-kit.mjs'
import { ADVICE, before, cluster, damage, deaths, fights, pull } from '../addon-data.mjs'

const box = (title, children) => card([b(title, 16, 'text', { lineHeight: '24px' }), children], {
  flex: '1 1 0', minWidth: 0, boxSizing: 'border-box', padding: '12px 16px 16px', gap: 12,
})
const note = (text) => t(text, 11, 'faint', { lineHeight: '16px' })
const part = (title, children) => col({ gap: 6, minWidth: 0 }, [note(title), div({}, children)])
const columns = (widths, children) => div({
  display: 'grid', gridTemplateColumns: widths, gap: '16px 32px',
}, children)
const number = (value, extra) => b(value, 12, 'accent', { textAlign: 'right', flex: 'none', ...extra })

// ---- type: one scale. The game has one weight, no text under 11 and Chinese only from 13. ----
const SCALE = [
  [26, 700, '13%', '13%', '头条数字'],
  [19, 650, '月蚀女祭司', '月蚀女祭司', '页标题'],
  [16, 650, '时间线', '日志与桌面端', '卡片标题'],
  [14, 650, '死因', '阵亡顺序', '分组标题 · 桌面端正文'],
  [13, 400, '全团朝同一侧挪开。', '全团朝同一侧挪开。', '正文 · 表格 · 插件的按钮'],
  [12, 400, '10 人团队 · 01:36', '', '桌面端的辅助信息和按钮'],
  [11, 400, '有效回蓝', '00:30', '桌面端列名 · 插件坐标轴'],
  [10, 400, '00:30', '', '桌面端的坐标轴'],
]
const typeRow = (height, first, desk, addon, use) => row({
  height, gap: 12, boxShadow: height > 24 && 'inset 0 1px 0 ' + C.hair,
}, [
  div({ width: 28, textAlign: 'right', flex: 'none' }, first),
  div({ width: 196, flex: 'none' }, desk),
  div({ width: 164, flex: 'none' }, addon),
  t(use, 11, 'muted'),
])
const type = box('字号', col({}, [
  typeRow(24, note('px'), note('桌面端'), note('插件'), ''),
  SCALE.map(([size, fontWeight, desk, addon, use]) => typeRow(
    Math.max(36, size + 18),
    number(size),
    t(desk, size, 'text', { fontWeight, lineHeight: 1.1 }),
    addon ? t(addon, size, 'text', { lineHeight: 1.1 }) : t('—', 13, 'faint'),
    use,
  )),
  typeRow(44, note('层次'), row({ gap: 12 }, [
    t('常规 400'),
    b('强调 650', 13),
    t('数字 700', 13, 'text', { fontWeight: 700 }),
  ]), row({ gap: 12 }, [
    t('正文'), t('次要', 13, 'secondary'), t('弱', 13, 'muted'), t('最弱', 13, 'faint'),
  ]), '桌面端用字重，插件用颜色'),
]))

// ---- colours: one meaning each. The names are those of src/tokens.css. ----
const luminance = (hex) => [1, 3, 5]
  .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .reduce((sum, v, i) =>
    sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), 0)
/** Of a light tone on a card, as WCAG counts it. */
const contrast = (tone) => ((luminance(tone) + 0.05) / (luminance(C.panel) + 0.05)).toFixed(1)
const hue = (key, name, use, { tone = 'text', letter } = {}) => row({ gap: 8, height: 26 }, [
  div({
    width: 26, height: 18, borderRadius: 2, display: 'grid', placeItems: 'center',
    background: letter ? C.panel : C[key], boxShadow: outline(letter ? C.line : 'rgba(255,255,255,.14)'),
    flex: 'none',
  }, letter && b('文', 12, key, { lineHeight: 1 })),
  b(name, 12, tone, { width: 30, flex: 'none' }),
  t(C[key], 11, 'faint', { width: 52, flex: 'none' }),
  t(use, 11, 'muted'),
  grow(),
  letter && t(contrast(C[key]) + ' : 1', 11, 'secondary'),
])
const text = (key, name, use) => hue(key, name, use, { tone: key, letter: true })
const role = (key, name, use) => hue(key, name, use, { tone: key })
const CLASSES = {
  WARRIOR: '战士', PALADIN: '圣骑士', HUNTER: '猎人', ROGUE: '盗贼', PRIEST: '牧师', SHAMAN: '萨满',
  MAGE: '法师', WARLOCK: '术士', DRUID: '德鲁伊',
}
if (Object.keys(CLASS_ID).some((name) => !CLASSES[name])) throw new Error('A class is missing')
const MANA = [
  ['药水', 2160, LEADING[0]],
  ['符文', 1050, LEADING[1]],
  ['刹那洞见', 600, LEADING[2]],
  ['未归因', 3670, C.faint],
]
const swatch = (colour) => div({ width: 8, height: 8, borderRadius: 2, background: colour, flex: 'none' })
const colour = box('颜色', columns('repeat(2, minmax(0, 1fr))', [
  col({ gap: 12 }, [
    part('底色与线', [
      hue('ground', '底', '窗口'),
      hue('rail', '侧栏', '插件的侧栏'),
      hue('panel', '卡片', '卡片 · 桌面端侧栏'),
      hue('surface', '控件', '按钮 · 输入'),
      hue('raised', '浮起', '切换里选中的一格 · 提示'),
      hue('pick', '选中', '选中的行'),
      hue('hair', '分隔', '分隔线 · 卡片的边'),
      hue('line', '描边', '控件的边'),
    ]),
    part('文字 · 卡片上的对比度', [
      text('text', '正文', '名称 · 数字'), text('secondary', '次要', '说明'), text('muted', '弱', '单位'),
      text('faint', '最弱', '桌面端列名'),
    ]),
  ]),
  col({ gap: 12 }, [
    part('语义', [
      role('accent', '紫', '可以点 · 当前所在 · 打断'),
      role('red', '红', '未击杀 · 阵亡 · 承伤'),
      role('green', '绿', '击杀 · 正在记录 · 治疗'),
      role('gold', '金', '我 · 估算 · 需要处理 · 伤害'),
      role('power', '蓝', '法力 · 吸收'),
      role('teal', '青', '驱散'),
    ]),
    part('职业', div({ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' },
      Object.entries(CLASSES).map(([key, name]) =>
        row({ gap: 6, height: 30 }, [gameIcon('class/' + key, 18), t(name, 13, ink(key))])))),
    part('回蓝来源 · 前三项各一色', col({ gap: 8 }, [
      row({ gap: 2 }, MANA.map(([, value, tone]) => div({
        flex: value + ' 1 0', height: 8, borderRadius: 2, background: tone,
      }))),
      row({ flexWrap: 'wrap', gap: '4px 16px' }, MANA.map(([name, value, tone]) => row({ gap: 5 }, [
        swatch(tone), t(name, 11, 'muted'), t(full(value), 11),
      ]))),
    ])),
  ]),
]))

// ---- controls ----
const sized = (height, name, samples) => row({ gap: 12, height: 40 }, [
  number(height, { width: 20 }),
  t(name, 13, 'text', { width: 88, flex: 'none' }),
  row({ gap: 8 }, samples),
])
const corner = (radius, name, h, extra) => row({ gap: 8, height: 40 }, [
  number(radius),
  div({
    width: 32, height: h, borderRadius: typeof radius === 'number' ? radius : h / 2, boxShadow: outline(),
    ...extra,
  }),
  t(name, 12, 'muted'),
])
const LARGE = { height: 34, gap: 8 }
const controls = box('控件', [
  part('高度', [
    sized(22, '插件 · 行内', [
      game.send(),
      game.segment([['深色', true], ['浅色']], { height: 22 }),
      row({ gap: 4 }, [
        game.iconButton('chevron-left', '上一场', 22),
        t('第 ' + pull.no + ' / ' + fights + ' 场', 13, 'secondary'),
        game.iconButton('chevron-right', '下一场', 22, 'secondary', { opacity: 0.45 }),
      ]),
    ]),
    sized(24, '图标按钮', [game.iconButton('sun', '浅色'), game.iconButton('x', '关闭')]),
    sized(28, '页面 · 卡片', [
      game.button('查看第 3 次的战报', 'primary'), game.button('看阵亡经过'), quiet('导出 CSV', 'download'),
    ]),
    sized(34, '桌面端工具栏', [
      button('导入日志', 'primary', { ...LARGE, padding: '0 16px', fontSize: 14 },
        icon('file-up', 16, 'onAccent')),
      button('复制文字', 'soft', { ...LARGE, padding: '0 14px', fontSize: 13, fontWeight: 650 },
        icon('clipboard-copy', 15, 'secondary')),
    ]),
  ]),
  hairline(),
  part('圆角', row({ justifyContent: 'space-between' }, [
    corner(2, '桌面端标签 · 条', 18, { background: C.pick }),
    corner(4, '按钮 · 输入', 22, { background: C.surface }),
    corner(6, '卡片 · 窗口', 26, { background: C.ground }),
    corner('∞', '状态 · 筛选', 22),
  ])),
])

// ---- tags, states and tabs ----
const kept = (name, samples, gap = 8) => row({ height: 28, gap: 12 }, [
  t(name, 13, 'text', { width: 88, flex: 'none' }),
  row({ gap }, samples),
])
const TAGS = [['击杀', 'green'], ['未击杀', 'red'], ['演示', 'gold'], ['记录者', 'power']]
const flip = (label, on) => row({ gap: 10 }, [t(label), game.toggle(on)])
const states = box('标签与状态', [
  part('标签', [
    kept('插件 · 13', TAGS.map(([word, tone]) => game.tag(word === '演示' ? '示例' : word, tone))),
    kept('桌面端 · 11', TAGS.map(([word, tone]) => pill(word, tone))),
  ]),
  hairline(),
  part('日志状态与开关', [
    kept('日志',
      [game.RECORDING, game.WAITING, ['记录中 · 无站位', 'gold'], ['已暂停记录', 'gold']].map(game.logState)),
    kept('开关', [flip('聊天提示', true), flip('隐藏成员名', false)], 24),
  ]),
  hairline(),
  part('页签', div({ boxShadow: 'inset 0 -1px 0 ' + C.hair }, game.tabs('概览', deaths.length, [
    '概览', '伤害', '治疗', '阵亡', '回蓝',
  ], { padding: 0, marginLeft: -10, boxShadow: false }))),
])

// ---- parts that carry figures ----
const figure = (value, label, size, tone) => col({ gap: 2 }, [
  t(value, size, tone, { fontWeight: 700, lineHeight: 1.1 }),
  t(label, 12, 'muted'),
])
const key = (mark, label, size) => row({ gap: 6, flex: 'none' }, [mark, t(label, size, 'muted')])
const blocks = (wipes, kills) => row({ gap: 4 }, [
  ...Array(wipes).fill(false), ...Array(kills).fill(true),
].map(game.attemptBlock))
const attempt = (result, label, ...left) => key(row({
  height: 25, gap: 3, alignItems: 'flex-end',
}, left.map((rest) => attemptMark({ result, left: rest, inferred: label === '推定' }, {
  w: 12, h: 22, check: true,
}))), label, 12)
const parts = box('数据组件', columns('repeat(3, minmax(0, 1fr))', [
  part('成员排行 · 插件', damage.slice(0, 4).map((r, i) => game.memberRow({
    rank: i + 1, cls: r.cls, name: r.name, mark: r.mine && game.me(),
    pct: (r.amount / damage[0].amount) * 100,
    cells: [[short(r.amount), 48], [full(r.amount / pull.length), 40]], edge: 272,
  }))),
  part('结论块', col({ padding: '8px 12px', gap: 4, borderRadius: 4, ...game.tint('red') }, [
    row({ gap: 6, height: 22 }, [
      icon('skull', 15, 'red', 2, { marginRight: 4 }),
      game.verdict(cluster),
    ]),
    row({ gap: 6, height: 22 }, [icon('lightbulb', 15, 'gold', 2, { marginRight: 4 }), t(ADVICE)]),
  ])),
  part('尝试 · 插件，最近 12 次', [
    row({ gap: 6, height: 22 }, [
      t('+2', 11, 'muted'),
      blocks(11, 1),
      t('开怪 14 次', 13, 'muted', { marginLeft: 6 }),
    ]),
    row({ gap: 16, height: 22, marginTop: 8 }, [
      key(game.attemptBlock(true), '击杀', 13), key(game.attemptBlock(false), '未击杀', 13),
    ]),
  ]),
  part('数字与标注', row({ gap: 28, alignItems: 'flex-end' }, [
    figure('23.5%', '最后采样', 26), figure('4,617', '法力回升总计', 19, 'power'),
    figure(deaths.length, '阵亡', 19, 'red'),
  ])),
  part('与上一次比较', row({ gap: 6, height: 22 }, [
    t('今晚第 3 次', 13, 'secondary'), game.dot(), t('集中减员', 13, 'muted'), t(clock(pull.fell)),
    game.dot(), t('上一次', 13, 'muted'), t(clock(before.fell), 13, 'secondary'),
  ])),
  part('尝试 · 桌面端，高度是首领已掉的血量', row({ gap: 10 }, [
    attempt('kill', '击杀', 0),
    attempt('kill', '推定', 0),
    attempt('wipe', '剩 88.0% · 55.0% · 14.0%', 88, 55, 14),
    attempt('partial', '未结束', 52),
  ])),
]))

// ---- how things are written ----
const written = (width, list) => list.map(([sample, use, tone]) => row({ gap: 12, height: 24 }, [
  t(sample, 13, tone, { width, flex: 'none' }), t(use, 11, 'muted'),
]))
const words = box('写法与用词', columns('236px 236px 296px 1fr', [
  part('时间', written(84, [
    ['01:44', '用时 · 战斗里的时刻'],
    ['20:30', '钟点'],
    ['46 分钟', '合计'],
    ['1 小时 9 分', '满一小时的合计'],
    ['8 分 20 秒', '最长脱战'],
    ['20 秒', '增益持续'],
    ['01:17–01:21', '一段时间'],
  ])),
  part('数字', written(84, [
    ['9,870', '一万以下写全'],
    ['84.4k', '插件和小窗，满一万'],
    ['1.69M', '插件和小窗，满百万'],
    ['3,036,954', '桌面端写全'],
    ['80%', '插件 · 时间占比 · 成员生命'],
    ['20.5%', '桌面端首领血量 · 占比 · 蓝量'],
    ['≈2,760', '估算', 'gold'],
    ['—', '没有数据'],
  ])),
  part('战斗', written(116, [
    ['开怪 14 次', '次数'],
    ['第 3 次', '对这个首领的第几次'],
    ['第 29 / 29 场', '插件翻页'],
    ['第 2 / 2 次尝试', '桌面端翻页'],
    ['未击杀', '首领没倒的一次'],
    ['集中减员', '多人接连阵亡开始的时刻'],
    ['可躲避', '能躲开的伤害'],
    ['断疗', '低血量时没有队友施放治疗的一段'],
  ])),
  part('回蓝', written(104, [
    ['有效回蓝', '日志记下的回蓝，不含溢出'],
    ['溢出', '超出蓝量上限的部分'],
    ['法力回升总计', '蓝条每次上升之和'],
    ['自然回蓝及其他', '桌面端：没有对应日志回蓝的上升'],
    ['自然及其他', '同上，用在增益行里'],
    ['未归因', '插件：没匹配到来源的上升'],
    ['最低蓝量', '采样到的最低值和时刻'],
    ['匹配次数', '3/4：用了 4 次，3 次见到回升'],
  ])),
]))

// ---- what leaves the app ----
const exits = (names) => row({ gap: 12, height: 28 }, [
  names,
  quiet('CSV', 'download'),
  button('复制到插件', 'primary', {}, icon('copy', 14, 'onAccent')),
])
const told = (children) => row({ gap: 6, height: 20, marginTop: 6 }, children)
const leaving = box('导出与发送', columns('repeat(3, minmax(0, 1fr))', [
  part('默认', [
    exits(keepNames()),
    told([
      icon('check', 13, 'secondary'),
      t('已复制，不含姓名 · 脱战后在游戏里输入', 12, 'muted'),
      t('/fl mana team', 12),
      t('粘贴', 12, 'muted'),
    ]),
  ]),
  part('勾选保留姓名', [
    exits(checkbox('保留姓名', { on: true })),
    told([icon('triangle-alert', 13, 'gold'), t('含真实角色名，分享前请先取得许可', 12, 'gold')]),
  ]),
  part('发到团队，只发这一句', [row({ height: 28 }, game.send()), told(t(ADVICE, 13, 'secondary'))]),
]))

const pair = (children) => row({ gap: 16, alignItems: 'stretch' }, children)
export default [
  {
    id: 's1-spec',
    title: '设计规范 · 字号、颜色、控件、数据组件、用词',
    w: 1240,
    body: () => col({ ...PAGE, boxSizing: 'border-box', padding: 20, gap: 16, background: C.ground }, [
      pair([type, colour]), pair([controls, states]), parts, words, leaving,
    ]),
  },
]
