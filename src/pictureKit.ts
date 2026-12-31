/**
 * A picture that leaves the app: the evening, a wipe, one death. This lays it out as a list of
 * texts, boxes and icons, without a canvas, so that a test can read every word of it.
 * picturePaint.ts draws the list. Sizes and rules are in docs/DESIGN.md, 「导出的图片」.
 */
export const wide = 1200
/** Pixels of the file for each unit of the layout. */
export const density = 2
export const margin = 48
export const pad = 24
export const gap = 24
const corner = 12

/** Twice the type sizes of the pages, so that half the size still reads like a page. */
export const type = { huge: 52, large: 38, title: 32, name: 28, body: 26, small: 24, label: 22, tick: 20 }
export const weights = { regular: 400, strong: 650, heavy: 700 }

/** A colour as a style sheet writes it. The painter asks the page what it is in this theme. */
type Ink = string
export const ink = (token: string): Ink => 'var(--' + token + ')'
export const tint = (token: string, percent: number, base = 'panel'): Ink =>
  'color-mix(in srgb, ' + ink(token) + ' ' + percent + '%, ' + ink(base) + ')'

export type Font = {
  size: number
  weight?: number
  ink?: Ink
  /** Every digit takes the same room, so that times and numbers stand in line. */
  figures?: boolean
}
export type Align = 'left' | 'right' | 'center'
export type Mark =
  | { kind: 'text'; x: number; y: number; w: number; text: string; font: Font; align: Align }
  | { kind: 'box'; x: number; y: number; w: number; h: number; fill?: Ink; edge?: Ink; round: number }
  | { kind: 'image'; x: number; y: number; w: number; h: number; url: string; round: number; fade?: number }
  | { kind: 'glyph'; x: number; y: number; size: number; name: Glyph; ink: Ink }
  | { kind: 'path'; points: [number, number][]; stroke?: Ink; fill?: Ink; width: number; dash?: number[] }
export type Picture = {
  width: number
  height: number
  marks: Mark[]
  /** What a screen reader says for it. */
  title: string
  /** The name of the file, without its ending. */
  file: string
}
/** How wide a text is. The canvas knows it, a test makes do with an estimate. */
export type Ruler = (text: string, size: number, weight: number) => number

// The outlines of the icons on the pages (lucide, 24 × 24). A canvas cannot use the components.
export const glyphs = {
  check: ['M20 6 9 17l-5-5'],
  cross: ['M18 6 6 18', 'm6 6 12 12'],
  target: ['M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0', 'M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0', 'M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0'],
  skull: [
    'm12.5 17-.5-1-.5 1h1z',
    'M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z',
    'M16 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
    'M10 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  ],
  heart: [
    'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
  ],
  swords: [
    'M14.5 17.5 3 6V3h3l11.5 11.5', 'm13 19 6-6', 'm16 16 4 4', 'm19 21 2-2',
    'M14.5 6.5 18 3h3v3l-3.5 3.5', 'm5 14 4 4', 'm7 17-3 3', 'm3 19 2 2',
  ],
}
export type Glyph = keyof typeof glyphs

/** The pieces of a text and where each begins. Digits of figures get a cell of their own. */
export function pieces(text: string, { size, weight = weights.regular, figures }: Font, ruler: Ruler) {
  if (!figures) return { list: [{ text, x: 0 }], w: ruler(text, size, weight) }
  const cell = Math.max(...'0123456789'.split('').map((digit) => ruler(digit, size, weight)))
  let w = 0
  const list = (text.match(/\d|\D+/g) ?? []).map((part) => {
    const own = ruler(part, size, weight)
    const room = /\d/.test(part) ? cell : own
    const x = w + (room - own) / 2
    w += room
    return { text: part, x }
  })
  return { list, w }
}

// A line never starts with one of these, and never ends with one of those.
const closing = /^[，。、；：！？）」』》〉】%…·,.;:!?)\]}]/
const opening = /[（「『《〈【(\[{]$/
/** Where a text may be broken: between two Chinese characters, and at a space between words. The
 * name of an ability in 「」 and the two parts of a character's name stay together. */
function words(text: string) {
  const found =
    text.match(/「[^」]{1,14}」|[㐀-鿿]{1,6}-[㐀-鿿]{1,6}|[㐀-鿿豈-﫿]|\s+|[^\s㐀-鿿豈-﫿「]+|「/g) ?? []
  const joined: string[] = []
  for (const part of found) {
    const before = joined.at(-1)
    if (before !== undefined && (closing.test(part) || opening.test(before))) joined[joined.length - 1] += part
    else joined.push(part)
  }
  return joined
}

export class Sheet {
  marks: Mark[] = []
  private ruler: Ruler
  constructor(ruler: Ruler) {
    this.ruler = ruler
  }
  measure(text: string, font: Font) {
    return pieces(text, font, this.ruler).w
  }
  /** The text, cut with 「…」 where it is wider than `room`. */
  cut(text: string, font: Font, room: number) {
    if (this.measure(text, font) <= room) return text
    const letters = [...text]
    while (letters.length && this.measure(letters.join('').trimEnd() + '…', font) > room) letters.pop()
    return letters.join('').trimEnd() + '…'
  }
  /** The text in lines no wider than `room`. What does not fit into the last one is cut. */
  wrap(text: string, font: Font, room: number, most = Infinity) {
    const lines: string[] = []
    let line = ''
    for (const word of words(text)) {
      if (line && this.measure((line + word).trimEnd(), font) > room) {
        lines.push(line.trimEnd())
        line = word.trimStart()
      } else line += line ? word : word.trimStart()
    }
    if (line.trim()) lines.push(line.trimEnd())
    if (lines.length > most) lines.splice(most - 1, Infinity, lines.slice(most - 1).join(/[㐀-鿿]/.test(text) ? '' : ' '))
    return lines.map((text) => this.cut(text, font, room))
  }
  /** Like `wrap`, with lines of about the same length, so that no single word is left over. */
  balance(text: string, font: Font, room: number, most = Infinity) {
    const { length } = this.wrap(text, font, room)
    if (length < 2 || length > most) return this.wrap(text, font, room, most)
    let [low, high] = [room / 2, room]
    for (let i = 0; i < 8; i++) {
      const middle = (low + high) / 2
      if (this.wrap(text, font, middle).length > length) low = middle
      else high = middle
    }
    return this.wrap(text, font, high)
  }
  /** Puts one line of text down. `y` is the middle of the line. Returns how wide it is. */
  text(x: number, y: number, text: string, font: Font, { align = 'left', room = Infinity }: { align?: Align; room?: number } = {}) {
    if (!text) return 0
    const shown = this.cut(text, font, room)
    const w = this.measure(shown, font)
    this.marks.push({ kind: 'text', x, y, w, text: shown, font, align })
    return w
  }
  /** Several texts behind each other, each in a font of its own. */
  run(x: number, y: number, parts: [string, Font][]) {
    let at = x
    for (const [text, font] of parts) at += this.text(at, y, text, font)
    return at - x
  }
  box(x: number, y: number, w: number, h: number, look: { fill?: Ink; edge?: Ink; round?: number }) {
    this.marks.push({ kind: 'box', x, y, w, h, round: corner, ...look })
  }
  /** A card, like those on the pages. */
  card(x: number, y: number, w: number, h: number) {
    this.box(x, y, w, h, { fill: ink('panel'), edge: ink('hair') })
  }
  /** A card across the picture, put behind everything since the mark `from`, because its height comes
   * from its content. In a colour it is the box of a conclusion. */
  frame(from: number, top: number, bottom: number, colour?: string) {
    const content = this.marks.splice(from)
    const size = [margin, top, wide - 2 * margin, bottom - top] as const
    if (colour) this.box(...size, { fill: tint(colour, 13, 'ground'), edge: tint(colour, 32, 'ground') })
    else this.card(...size)
    this.marks.push(...content)
  }
  line(x: number, y: number, to: number, colour = ink('hair')) {
    this.path([[x, y], [to, y]], { stroke: colour })
  }
  path(points: [number, number][], look: { stroke?: Ink; fill?: Ink; width?: number; dash?: number[] }) {
    if (points.length > 1) this.marks.push({ kind: 'path', points, width: 2, ...look })
  }
  glyph(name: Glyph, x: number, y: number, size: number, colour: Ink) {
    this.marks.push({ kind: 'glyph', name, x, y: y - size / 2, size, ink: colour })
  }
  /** A picture from the game, or the outline of `instead` where the app has none. */
  image(url: string, x: number, y: number, size: number, instead?: Glyph, fade?: number) {
    if (url) this.marks.push({ kind: 'image', x, y: y - size / 2, w: size, h: size, url, round: size > 50 ? 8 : 6, fade })
    else if (instead) {
      this.box(x, y - size / 2, size, size, { fill: ink('surface'), round: 6 })
      this.glyph(instead, x + size * 0.2, y, size * 0.6, ink('muted'))
    }
  }
  /** A label in a colour, like those on the pages. Returns how wide it is. */
  tag(x: number, y: number, text: string, colour: string) {
    const font = { size: type.label, weight: weights.heavy, ink: ink(colour) }
    const w = this.measure(text, font) + 24
    this.box(x, y - 18, w, 36, { fill: tint(colour, 16, 'ground'), edge: tint(colour, 38, 'ground'), round: 4 })
    this.text(x + 12, y, text, font)
    return w
  }
}

/** The top of a picture of a fight: an icon, a name, facts below it, one large figure on the right.
 * Returns where the next part begins. */
export function header(
  sheet: Sheet,
  { icon, instead, name, colour, tag, facts, value, label }: {
    icon: string
    instead: Glyph
    name: string
    colour: Ink
    tag: string
    facts: string[]
    value?: string
    label?: string
  },
) {
  const right = wide - margin
  const middle = margin + 36
  const text = margin + 92
  let room = right - text
  sheet.image(icon, margin, middle, 72, instead)
  if (value) {
    const large = { size: type.huge, weight: weights.heavy, ink: ink('text') }
    const small = { size: type.label, ink: ink('muted') }
    room -= 32 + Math.max(
      sheet.text(right, middle - 12, value, large, { align: 'right' }),
      sheet.text(right, middle + 32, label ?? '', small, { align: 'right' }),
    )
  }
  const font = { size: type.large, weight: weights.heavy, ink: colour }
  const w = sheet.text(text, middle - 16, name, font, { room: room - (tag ? 100 : 0) })
  if (tag) sheet.tag(text + w + 18, middle - 15, tag, 'gold')
  sheet.text(text, middle + 26, facts.filter(Boolean).join(' · '), { size: type.small, ink: ink('secondary') }, { room })
  return middle + 36 + gap
}
/** The mark of the program with its version, in the corner below everything else. */
export type Brand = { url: string; name: string }
export function finish(sheet: Sheet, bottom: number, brand: Brand, title: string, file: string): Picture {
  const y = bottom + 34
  if (brand.url) sheet.marks.push({ kind: 'image', x: margin, y: y - 14, w: 48, h: 28, url: brand.url, round: 0 })
  sheet.text(margin + (brand.url ? 60 : 0), y, brand.name, { size: type.label, ink: ink('muted') })
  return { width: wide, height: Math.ceil(y + 40), marks: sheet.marks, title, file }
}

/** What every picture needs to know. */
export type Setting = {
  ruler: Ruler
  brand: Brand
  /** The sample data of the program. The picture says so. */
  demo: boolean
}
