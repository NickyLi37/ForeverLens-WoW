// The way to the desktop app from inside the game. An addon can neither open a page nor write to the
// clipboard, so a link is a button that opens the pop-over 「日志与桌面端」 with that address already
// selected, and the player copies it with the keyboard.
import { readFileSync } from 'node:fs'
import { C, rgba, outline, hairline, row, col, div, span, t, grow, icon } from './kit.mjs'
import { button, iconButton, POPOVER, sheet, SMALL, stateDot, WAITING } from './addon-kit.mjs'

// The names, the notes and the addresses are read from the addon. It has no other address, and a
// thread that moves is changed in that file alone.
const tables = readFileSync(new URL('../addon/ForeverLens/Links.lua', import.meta.url), 'utf8')
  .split(/^local \w+ = \{$/m).slice(1)
const LINKS = Object.fromEntries(tables.map((table) => {
  const { key, ...link } = Object.fromEntries(
    [...table.matchAll(/\b(key|name|url|note|mac)=(?:T\()?"([^"]+)"/g)].map(([, field, text]) => [field, text]),
  )
  return [key, link]
}))
// the sign says copy: nothing here opens a browser
const linkButton = ({ name }) => button(name, 'soft', {
  ...SMALL, padding: '0 10px 0 8px',
}, icon('copy', 12, 'accent'))
/** The two ways side by side, always behind the words 获取桌面端 unless a row says them already. */
export const links = () => row({ gap: 6, flex: 'none' }, Object.values(LINKS).map(linkButton))
export const offer = (extra) => row({ gap: 8, height: 22, flex: 'none', ...extra }, [
  t('获取桌面端', 13, 'muted'), links(),
])

// ---- the pop-over ----
const LOG = [
  ['位置', '_forever_/Logs/WoWCombatLog*.txt'],
  ['自动', '进入副本时开始，离开 5 分钟后停止'],
  ['手动', '输入 /combatlog 开始，再输一次停止'],
]
const head = (text, right) => row({ height: 24 }, [t(text, 13, 'faint'), grow(), right])
const under = (text, tone, extra = {}) => t(text, 13, tone, { lineHeight: '20px', ...extra })
/** An address in its field. chosen: the field has the focus and its whole text is selected. */
const address = ({ name, note, url, mac }, chosen, onMac) => col({}, [
  row({ height: 20, gap: 12, marginBottom: 8 }, [
    t(name, 13, 'text', { width: 88, flex: 'none' }),
    t(note, 13, 'muted'),
  ]),
  row({
    height: 28, padding: '0 8px', borderRadius: 4, background: C.ground,
    boxShadow: outline(chosen ? C.accent : C.line),
  }, span({
    lineHeight: '20px', color: !chosen && C.secondary, background: chosen && rgba(C.accent, 0.35),
  }, url), 'role="textbox" aria-readonly="true"'),
  // the fonts of the game have no sign for the Command key
  chosen && under('按 ' + (onMac ? 'Cmd+C' : 'Ctrl+C') + ' 复制，再粘贴到浏览器地址栏', 'secondary', {
    marginTop: 8,
  }),
  onMac && mac && under(mac, 'muted', { marginTop: chosen ? 4 : 8 }),
])
/** chosen: nga or releases, whichever button opened it. mac: the game runs on a Mac. */
export const linkBox = (chosen, { mac = false, extra = {} } = {}) => sheet({
  width: 480, ...POPOVER, ...extra,
}, [
  row({ height: 39, padding: '0 8px 0 16px', flex: 'none' }, [
    t('日志与桌面端', 16), grow(), iconButton('x', '关闭'),
  ]),
  hairline(),
  col({ padding: '8px 16px 11px' }, [
    head('战斗日志', row({ gap: 6 }, [stateDot(WAITING[1]), t(WAITING[0], 13, WAITING[1])])),
    LOG.map(([name, text]) => row({ height: 22, gap: 12 }, [
      t(name, 13, 'muted', { width: 28, flex: 'none' }),
      t(text),
    ])),
    under('日志里有全队的角色名，分享前先征得同意。', 'gold', { marginTop: 2 }),
  ]),
  hairline({ margin: '0 16px' }),
  col({ padding: '8px 16px 16px' }, [
    head('获取桌面端'),
    under('时间轴、站位回放、多次尝试对比，读的是游戏写在本机的战斗日志', 'secondary', {
      marginBottom: 12,
    }),
    address(LINKS.nga, chosen === 'nga', mac),
    div({ height: 16 }),
    address(LINKS.releases, chosen === 'releases', mac),
  ]),
], 'role="dialog" aria-label="日志与桌面端"')
