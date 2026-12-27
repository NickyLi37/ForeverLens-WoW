// Addon · the settings, and the pop-over 「日志与桌面端」 that every way to the desktop app opens. Both
// hang below the controls of the window at its right edge, over the page as it is.
import { C, outline, hairline, row, col, div, t, el, grow, icon } from '../kit.mjs'
import {
  WINDOW, PAD, POPOVER, RECORDING, SMALL, addonWindow, button, link, segment, stateDot, toggle,
} from '../addon-kit.mjs'
import { linkBox, links } from '../link-kit.mjs'
import { startPage } from './a0-start.mjs'
import { reportPage } from './a1-overview.mjs'

const PLACE = { position: 'absolute', right: PAD, top: 108 }

// ---- settings: two columns of the same rows ----
const W = 340
/** The least width of a button with a value, and the width of the pickers. */
const VALUE = 108, PICKER = 96
const ROW = { height: 30, padding: '0 12px', gap: 8 }
const head = (text, right) => row(ROW, [t(text, 13, 'faint'), grow(), right])
/** The whole row is the switch. */
const flip = (label, on, { sub = false } = {}) => el('button', {
  display: 'flex', alignItems: 'center', width: '100%', boxSizing: 'border-box', ...ROW,
  paddingLeft: sub && 36,
}, [
  t(label, 13, sub ? 'secondary' : 'text'), grow(), toggle(on),
], 'type="button" role="switch" aria-checked="' + on + '"')
/** Switches that only count while the one above them is on: one line ties them to it. */
const under = (rows) => div({ position: 'relative' }, [
  div({ position: 'absolute', left: 18, top: 4, bottom: 4, width: 1, background: C.line }),
  rows,
])
/** A row that names the control on it. */
const line = (label, control) => row(ROW, [t(label), grow(), control])
const value = (label, width) => button(label, 'soft', { ...SMALL, width, boxSizing: 'border-box' })
const step = (name, label) => el('button', {
  width: 22, height: 22, borderRadius: 4, background: C.surface, boxShadow: outline(), display: 'flex',
  alignItems: 'center', justifyContent: 'center',
}, icon(name, 12, 'secondary'), 'type="button" aria-label="' + label + '"')
const picker = (items) => segment(items, { width: PICKER, height: 22 }, { flex: '1 1 0', padding: 0 })
const column = (style, children) => col({
  width: W, flex: 'none', padding: '6px 0', boxSizing: 'border-box', ...style,
}, children)
/** Between two groups. It takes no room, so the rows of both columns stand in one line. */
const between = () => hairline({ margin: '0 12px -1px' })
const [recording, tone] = RECORDING
const settings = col({ ...PLACE, width: 2 * W, ...POPOVER }, [
  row({ alignItems: 'stretch' }, [
    column({}, [
      head('战斗日志', row({ gap: 6 }, [stateDot(tone), t(recording, 13, tone)])),
      flip('副本自动记录', true),
      under([flip('团队副本', true, { sub: true }), flip('五人副本', true, { sub: true })]),
      flip('高级战斗日志', true),
      row(ROW, t('战场和竞技场不自动记录', 13, 'muted')),
      between(),
      head('显示模块'),
      flip('首领攻略', true),
      flip('掉落图鉴', true),
      flip('BiS 配装与试穿', true),
      flip('推荐天赋', true),
    ]),
    column({ boxShadow: 'inset 1px 0 0 ' + C.hair }, [
      head('常规'),
      flip('聊天提示', true),
      flip('隐藏成员名', false),
      flip('小地图按钮', true),
      // a click takes the next value, and no list opens
      line('战后速览卡', value('首领战后弹出', VALUE)),
      line('使用介绍', value('打开')),
      between(),
      head('外观'),
      line('窗口缩放', row({ width: PICKER }, [
        step('minus', '缩小'),
        t('100%', 13, 'text', { flex: '1 1 0', textAlign: 'center' }),
        step('plus', '放大'),
      ])),
      line('配色', picker([['深色', true], ['浅色']])),
      line('首领和小怪头像', picker([['3D', true], ['2D']])),
      line('窗口位置', value('重置位置与缩放', VALUE)),
      between(),
      line('获取桌面端', links()),
    ]),
  ]),
  // a chevron ends before its box does, so the last link is pulled out to the edge of the controls
  row({ ...ROW, boxShadow: 'inset 0 1px 0 ' + C.hair }, [
    t('v1.5.1  ·  /fl  /flens', 13, 'faint', { whiteSpace: 'pre' }),
    link('命令', { marginLeft: 6 }),
    grow(),
    link('日志文件', { marginRight: -2 }),
  ]),
], 'role="dialog" aria-label="设置"')

export default [
  {
    id: 'a7-settings',
    title: '插件 · 设置',
    ...WINDOW,
    body: () => addonWindow('战报', [reportPage(), settings], { open: '设置' }),
  },
  // opened by 「NGA 主帖」 on the start page, whose buttons lie under it
  {
    id: 'a7-linkbox',
    title: '插件 · 日志与桌面端（点「NGA 主帖」之后）',
    ...WINDOW,
    body: () => addonWindow('战报', [startPage(), linkBox('nga', { extra: PLACE })], { open: '日志' }),
  },
  {
    id: 'a7-linkbox-mac', title: '插件 · 日志与桌面端（Mac，点「GitHub 发布页」之后）', w: 480, h: 432,
    body: () => linkBox('releases', { mac: true }),
  },
]
