// What every board is made of: the dark theme, the pictures of this repository, text, icons and the
// few parts both apps share. A helper returns markup with its styles inside, so a part is read and
// changed in one place. What only one of the apps has is in addon-kit.mjs and desk-kit.mjs.
import { existsSync, readFileSync } from 'node:fs'
import * as lucide from 'lucide-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { classes } from '../src/analysis.ts'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')

// ---- colours ----
// The dark side of src/tokens.css, so that a board cannot drift from the product.
const sheet = read('src/tokens.css')
/** The dark one of a pair light-dark(light, dark). */
export const dark = (pair) => /^light-dark\([^,]+, ?(.+)\)$/.exec(pair)?.[1] || pair
const token = (name) => {
  const value = new RegExp('\\n  --' + name + ': ([^;]+);').exec(sheet)?.[1]
  if (!value) throw new Error('No token --' + name)
  return dark(value)
}
export const C = Object.fromEntries(Object.entries({
  ground: 'ground', rail: 'rail', panel: 'panel', surface: 'surface', raised: 'raised', pick: 'pick',
  hair: 'hair', line: 'line', edge: 'edge', slate: 'slate', text: 'text', secondary: 'secondary',
  muted: 'muted', faint: 'faint', accent: 'accent', accentHover: 'accent-hover', accentSoft: 'accent-soft',
  onAccent: 'on-accent', gold: 'gold', green: 'green', red: 'red', power: 'power', teal: 'teal',
}).map(([key, name]) => [key, token(name)]))
/** '#3fc7eb', .3 -> 'rgba(63,199,235,.3)' */
export function rgba(hex, alpha) {
  const v = parseInt(hex.slice(1), 16)
  return 'rgba(' + [v >> 16, (v >> 8) & 255, v & 255, String(alpha).replace(/^0\./, '.')].join(',') + ')'
}
/** The empty part of a bar. */
export const TRACK = 'rgba(255,255,255,.07)'
// Bars have the colours of the game. Two of them are too dark for text: each app has its own ink.
export const CLASS_ID = {
  MAGE: 1482, DRUID: 1484, HUNTER: 1485, PALADIN: 1486, PRIEST: 1487, ROGUE: 1488, SHAMAN: 1489,
  WARLOCK: 1490, WARRIOR: 1491,
}
export const CLASS = Object.fromEntries(Object.entries(CLASS_ID).map(([name, id]) => [
  name, classes[id][1],
]))
const FONT = "system-ui, -apple-system, 'Segoe UI Variable', 'Segoe UI', 'PingFang SC', " +
  "'Microsoft YaHei UI', 'Noto Sans SC', sans-serif"

// ---- pictures: a short name for each file of art/ the boards use ----
const spells = JSON.parse(read('art/manifest.json')).spells
const picture = (path) => {
  const file = ['webp', 'png', 'jpg']
    .map((type) => 'art/' + path + '.' + type)
    .find((name) => existsSync(new URL(name, root)))
  if (!file) throw new Error('No picture ' + path)
  return file
}
const named = (group, list, path) => Object.entries(list).map(([name, id]) => [
  group + '/' + name, picture(path(id)),
])
const PICTURES = Object.fromEntries([
  // the addon has a picture of its own for each raid, cut from art/raids; the desktop has art/zones
  ['scene/hyjal', picture('raids/2981')],
  ['scene/deeps', picture('zones/3052')],
  ...named('class', CLASS_ID, (id) => 'class/' + id),
  ...named('boss', {
    bandalar: 3337, gloom: 3338, battalion: 3339, sylvestris: 3340, eclipse: 3341, aralo: 3342,
    strider: 3343, decay: 3344, galaris: 3345, kathris: 3346, council: 3347, nythus: 3348, wilds: 3349,
    onyxia: 1084, chillhowl: 3491, well: 3483, amethrax: 3484, khalith: 3489, tangleclaw: 3486,
    sayaad: 3485, dellynar: 3487, sonya: 3490, umbrinoth: 3488,
  }, (id) => 'boss/' + id),
  ...named('spell', {
    starfall: 1294728, melee: 6603, moon: 1271351, flashheal: 2061, lesserheal: 2050, touch: 5185,
    rejuvenation: 774, potion: 17531, rune: 27869, wisdom: 25894, insight: 450554, innervate: 29166,
    dragon: 23684, advance: 1297898, barrage: 1305053, orb: 1292604, kick: 1292753, strike: 1292387,
  }, (id) => 'spell/' + spells[id]),
  // two abilities of the demo that the game does not have, a weapon and a trinket
  ...named('spell', {
    echo: 'spell_shadow_psychicscream', quake: 'spell_nature_earthquake', staff: 'inv_staff_30',
    tarot: 'inv_misc_ticket_tarot_bluedragon_01',
  }, (file) => 'spell/' + file),
])
const source = (key) => {
  if (!PICTURES[key]) throw new Error('No picture named ' + key)
  return PICTURES[key]
}

// ---- markup ----
const dashed = (key) => key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
const PLAIN = /^(?:opacity|flex|fontWeight|lineHeight)$/
/** A style object as text. A bare number is in pixels, false and undefined leave the line out. */
const css = (style) => Object.entries(style)
  .filter(([, value]) => value !== undefined && value !== false)
  .map(([key, value]) =>
    dashed(key) + ':' + value + (typeof value === 'number' && !PLAIN.test(key) ? 'px' : ''))
  .join(';')
const inner = (children) => [children]
  .flat(Infinity)
  .filter((child) => child !== undefined && child !== null && child !== false)
  .join('')
export const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const el = (tag, style, children, attributes = '') =>
  `<${tag}${attributes && ' ' + attributes} style="${css(style)}">${inner(children)}</${tag}>`
export const div = (style, children, attributes) => el('div', style, children, attributes)
export const span = (style, children, attributes) => el('span', style, children, attributes)
export const row = (style, children, attributes) => div({
  display: 'flex', alignItems: 'center', ...style,
}, children, attributes)
export const col = (style, children, attributes) => div({
  display: 'flex', flexDirection: 'column', ...style,
}, children, attributes)
/** Takes the room that is left in a row or a column. */
export const grow = () => div({ flex: '1 1 0', minWidth: 0 })
/** Text. tone: a key of C or a colour. */
export const t = (text, size = 13, tone = 'text', extra = {}) => span({
  fontSize: size, color: tone !== 'text' && (C[tone] || tone), ...extra,
}, esc(text))
/** A name from the game can be any length: it ends in an ellipsis before it pushes something out. */
export const ELIDE = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }
/** So many lines at most, the last one with an ellipsis. */
export const lines = (most) => ({
  display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: String(most), overflow: 'hidden',
  whiteSpace: 'normal',
})
/** What a board begins with: the type of its text and figures of one width. */
export const PAGE = {
  color: C.text, fontFamily: FONT, fontSize: 13, lineHeight: 1.3, whiteSpace: 'nowrap',
  fontVariantNumeric: 'tabular-nums',
}
export const hairline = (extra = {}) => div({ height: 1, background: C.hair, flex: 'none', ...extra })
export const outline = (tone = C.line) => 'inset 0 0 0 1px ' + tone

export const img = (key, w, h = w, extra = {}) =>
  '<img src="' + source(key) + '" alt="" style="' +
    css({
      width: w, height: h, objectFit: w !== h && 'cover', display: 'block', flex: 'none', borderRadius: 2,
      ...extra,
    }) +
    '">'
/** A picture that fills its box, behind what lies on it. */
export const backdrop = (key, extra = {}) => img(key, '100%', '100%', {
  position: 'absolute', left: 0, top: 0, objectFit: 'cover', borderRadius: 0, ...extra,
})
/** An icon of the game with the dark line the client draws round it. */
export const gameIcon = (key, size = 16, extra = {}) => img(key, size, size, {
  boxShadow: '0 0 0 1px rgba(0,0,0,.55)', ...extra,
})
export const portrait = (key, size, extra = {}) => img(key, size, size, {
  borderRadius: 4, boxShadow: '0 0 0 1px ' + C.edge, ...extra,
})
/** An icon of lucide, the set of both apps, by the name it has on their pages. */
export function icon(name, size = 16, tone = 'currentColor', strokeWidth = 2, extra = {}) {
  const Icon = lucide[name.replace(/(?:^|-)([a-z\d])/g, (_, c) => c.toUpperCase())]
  if (!Icon) throw new Error('No icon ' + name)
  const style = { display: 'block', flex: 'none', ...extra }
  return renderToStaticMarkup(createElement(Icon, { size, color: C[tone] || tone, strokeWidth, style }))
}
/**
 * The mark of the product: a ribbon in the shape of the infinity sign with a lens in its right loop.
 */
export const brandMark = (width) => read('desktop/mark.svg').replace(
  /width="240" height="140"/,
  'width="' + width + '" height="' + Math.round((width * 140) / 240) + '" style="display:block;flex:none"',
)

// ---- how figures are written ----
export const full = (value) => Math.round(value).toLocaleString('en-US')
/** The addon and the quick review: 9,870, from 10,000 on 12.3k, from a million on 1.69M. */
export const short = (value) =>
  value >= 1e6
    ? (value / 1e6).toFixed(2) + 'M'
    : value >= 1e4 ? (value / 1000).toFixed(1) + 'k' : full(value)
export const tenth = (value) => value.toLocaleString('en-US', {
  minimumFractionDigits: 1, maximumFractionDigits: 1,
})
/** The seconds of a fight as 01:36, rounded down. */
export const clock = (s) => [s / 60, s % 60]
  .map((part) => String(Math.floor(part)).padStart(2, '0'))
  .join(':')

// ---- parts both apps have; what differs between them comes in as a style ----
const LOOK = {
  primary: { background: C.accent, color: C.onAccent, fontWeight: 650 },
  soft: { background: C.surface, boxShadow: outline() },
  plain: {},
}
/** look: primary for the one main action of a place, soft for all others, plain without a ground. */
export const button = (label, look = 'soft', extra = {}, lead = '') => el('button', {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 28,
  padding: '0 12px', borderRadius: 4, fontSize: 12, whiteSpace: 'nowrap', flex: 'none', ...LOOK[look],
  ...extra,
}, [lead, label], 'type="button"')
/**
 * A button that is only an icon: its label is for those who cannot see it. glyph: another size for the
 * icon.
 */
export const iconButton = (name, label, size = 24, tone = 'secondary', { glyph, ...extra } = {}) =>
  el('button', {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: size, height: size,
    borderRadius: 4, flex: 'none', ...extra,
  }, icon(name, glyph || Math.round(size * 0.58), tone), 'type="button" aria-label="' + label + '"')
/**
 * One of a few words, of which one always holds. extra goes to the box, cell to each word, held to the
 * chosen one.
 */
export const segment = (items, extra = {}, cell = {}, held = { fontWeight: 650, background: C.raised }) => row({
  padding: 2, gap: 2, borderRadius: 4, background: C.surface, boxShadow: outline(C.hair), flex: 'none',
  ...extra,
}, items.map(([label, on]) => el('button', {
  height: 22, padding: '0 10px', borderRadius: 2, fontSize: 12, textAlign: 'center', whiteSpace: 'nowrap',
  color: !on && C.muted, fontWeight: 400, ...cell, ...(on && held),
}, label, 'type="button" aria-pressed="' + !!on + '"')))
/** The word for an outcome or a state, in the colour of its meaning. */
export const pill = (text, tone = 'red', extra = {}) => span({
  display: 'inline-flex', alignItems: 'center', height: 18, padding: '0 6px', borderRadius: 2,
  fontSize: 11, fontWeight: 700, lineHeight: 1, color: C[tone], background: rgba(C[tone], 0.16),
  boxShadow: outline(rgba(C[tone], 0.38)), whiteSpace: 'nowrap', flex: 'none', ...extra,
}, text)
/** A part of a whole as a bar. */
export const bar = (share, colour, h, { borderRadius = h < 8 ? 1 : 2, ...extra } = {}) => div({
  height: h, borderRadius, background: TRACK, ...extra,
}, share > 0 && div({
  width: +share.toFixed(1) + '%', minWidth: 2, height: '100%', borderRadius, background: colour,
}))
/**
 * A table of figures. columns: [label, width in percent or as '34px', 'right' for figures]. A row is its
 * cells, the first of which names it, or { cells, h, ground } where it differs from the others. tone:
 * the colour of the names of the columns.
 */
export function table(columns, rows, {
  rowH = 30, headH = 26, heads = 11, tone = 'faint', pad = 8, selected, extra = {},
} = {}) {
  const cell = (i, last) => ({
    padding: '0 ' + (i === columns.length - 1 ? pad : 4) + 'px 0 ' + (i ? 4 : pad) + 'px',
    boxSizing: 'border-box',
    textAlign: columns[i][2] || 'left',
    fontWeight: 400,
    borderBottom: '1px solid ' + (last ? 'transparent' : C.hair),
  })
  const head = columns.map(([label, width], i) => el('th', {
    ...cell(i), width: typeof width === 'number' ? width + '%' : width, height: headH, fontSize: heads,
    color: C[tone],
    borderBottom: '1px solid ' + C.line,
  }, label, 'scope="col"'))
  const body = rows.map((entry, r) => {
    const { cells, h = rowH, ground = r === selected && C.pick } = Array.isArray(entry)
      ? { cells: entry }
      : entry
    return el('tr', {}, cells.map((content, i) => el(i ? 'td' : 'th', {
      ...cell(i, r === rows.length - 1), height: h, fontSize: 13, background: ground,
    }, content, i ? '' : 'scope="row"')))
  })
  return el('table', {
    width: '100%', tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: 0, overflow: 'clip',
    ...extra,
  }, [el('thead', {}, el('tr', {}, head)), el('tbody', {}, body)])
}
/** What stands side by side in one cell. */
export const inCell = (children, extra = {}) => div({
  display: 'inline-flex', alignItems: 'center', gap: 6, verticalAlign: 'middle', whiteSpace: 'nowrap',
  ...extra,
}, children)
