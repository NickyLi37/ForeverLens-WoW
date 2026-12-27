// What brings mana back, for every board that shows it: the names, the pictures and one rule for the
// colours. The three largest sources of a fight take these in this order, everything after them one
// grey. A buff is told by its icon and its name.
import { C, div } from './kit.mjs'

export const LEADING = [C.power, C.accent, C.teal]
export const SOURCE = {
  potion: { key: 'spell/potion', name: '特效法力药水', short: '药水', tone: LEADING[0] },
  rune: { key: 'spell/rune', name: '黑暗符文', short: '符文', tone: LEADING[1] },
  insight: { key: 'spell/insight', name: '刹那洞见 · 坚贞 4 件', short: '刹那洞见', tone: LEADING[2] },
  innervate: { key: 'spell/innervate', name: '激活', tone: C.muted },
  dragon: { key: 'spell/dragon', name: '蓝龙光环', tone: C.muted },
  wisdom: { key: 'spell/wisdom', name: '强效智慧祝福', tone: C.muted },
}
/** On the desktop the aura has the picture of its trinket: there the item behind it is known. */
export const deskIcon = (id) => id === 'dragon' ? 'spell/tarot' : SOURCE[id].key
export const shortName = (id) => SOURCE[id].short || SOURCE[id].name
/** The ring at the lowest point of a curve. The figure that names this point has the same ring. */
export const lowDot = (extra = {}) => div({
  width: 6, height: 6, borderRadius: 3, background: C.ground, boxShadow: '0 0 0 1.5px ' + C.power,
  flex: 'none', ...extra,
})
