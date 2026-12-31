import { roster } from './analysis.ts'
import { bossIcon } from './art.ts'
import type { Locale } from './locale.ts'
import type { Fight } from './model.ts'
import {
  bossLabel, dayLabel, duration, moment, spent, wordsIn, zoneLabel, type Night, type NightBoss,
} from './night.ts'
import {
  finish, gap, ink, margin, pad, Sheet, type, weights, wide,
  type Align, type Font, type Glyph, type Picture, type Setting,
} from './pictureKit.ts'
import { supportEvents } from './playerStats.ts'
import { progressText } from './progress.ts'

const kinds = ['interrupt', 'dispel'] as const
type Support = Record<(typeof kinds)[number], number>
/** How often the group interrupted and dispelled in each of these pulls, counted like the tabs of
 * the overview. What two pulls at the same time both hold belongs to the first, like a death. */
export function supportOf(pulls: Fight[]) {
  const before = new Map<string, number[]>()
  const counts = new Map<Fight, Support>()
  for (const f of [...pulls].sort((a, b) => a.started.localeCompare(b.started))) {
    const r = roster(f, true)
    const count: Support = { interrupt: 0, dispel: 0 }
    // A cast may be present once in each of several overlapping pulls. Matching it in this
    // pull must not consume it for the next, or hide a second cast in this same pull.
    const available = new Map<string, number[]>()
    for (const kind of kinds)
      for (const e of supportEvents(r, kind)) {
        const ms = moment(f.started) + Math.round((e.loggedAt ?? e.t) * 1000)
        const key = [kind, e.src, e.dst, e.spellId, e.extraId || e.extra].join('|')
        const known = before.get(key) ?? []
        let remaining = available.get(key)
        if (!remaining) available.set(key, (remaining = known.slice()))
        const same = remaining.findIndex((at) => Math.abs(at - ms) <= 200)
        if (same < 0) {
          known.push(ms)
          before.set(key, known)
          count[kind]++
        } else remaining.splice(same, 1)
      }
    counts.set(f, count)
  }
  return (some: Fight[], kind: keyof Support) => some.reduce((sum, f) => sum + (counts.get(f)?.[kind] ?? 0), 0)
}

const states: Record<NightBoss['state'], { zh: string; en: string; glyph: Glyph; colour: string }> = {
  kill: { zh: '击杀', en: 'Killed', glyph: 'check', colour: 'green' },
  wipe: { zh: '未击杀', en: 'Not killed', glyph: 'cross', colour: 'red' },
  partial: { zh: '未结束', en: 'Incomplete', glyph: 'target', colour: 'secondary' },
}
type Cell = { text: string; font: Font; glyph?: { name: Glyph; ink: string } }

/** The evening as a picture: how it went and one line for each boss. Never names a player. */
export function nightPicture(night: Night, locale: Locale, { ruler, brand, demo }: Setting): Picture {
  const en = locale === 'en'
  const say = wordsIn(locale)
  const sheet = new Sheet(ruler)
  const right = wide - margin
  const alone = night.zones.length === 1
  let y = margin

  const heading = { size: type.huge, weight: weights.heavy, ink: ink('text') }
  const day = sheet.text(margin, y + 30, dayLabel(night.date, locale), heading)
  if (demo) sheet.tag(margin + day + 20, y + 30, say('演示', 'Demo'), 'gold')
  y += 78
  // Several raids each have a table with a title of its own.
  if (alone) {
    const where = zoneLabel(night.zones[0].zone, locale)
    sheet.text(margin, y + 14, where, { size: type.body, ink: ink('secondary') }, { room: right - margin })
    y += 48
  }

  // Digits are large and the units between them small, like the figures on the page.
  const large = { size: type.large, weight: weights.heavy, ink: ink('text') }
  const unit = { size: type.small, ink: ink('muted') }
  const figure = (text: string, font: Font = large): [string, Font][] =>
    (text.match(/\d+|\D+/g) ?? []).map((part) => [part, /\d/.test(part) ? font : unit])
  const support = supportOf(night.pulls)
  const resets = night.resets.length + night.emptyResets.length > 0
  const figures: [[string, Font][], string][] = [
    [
      [
        ...figure(String(night.wins), { ...large, ink: ink(night.wins ? 'green' : 'text') }),
        ...(night.total ? [[' / ' + night.total, unit] as [string, Font]] : []),
      ],
      say('击杀首领', 'Bosses killed'),
    ],
    [figure(night.pulls.length + say(' 次', '')), resets ? say('有效开怪', 'Counted pulls') : say('开怪', 'Pulls')],
    [figure(duration(night.minutes, en).replace('小时', say('小时', ''))), say('全程', 'Length')],
    [figure(String(night.deaths.count)), say('阵亡', 'Deaths')],
    [figure(String(support(night.pulls, 'interrupt'))), say('打断', 'Interrupts')],
    [figure(String(support(night.pulls, 'dispel'))), say('驱散', 'Dispels')],
  ]
  const label = { size: type.label, ink: ink('muted') }
  const sizes = figures.map(([parts, name]) =>
    Math.max(sheet.measure(name, label), parts.reduce((sum, [text, font]) => sum + sheet.measure(text, font), 0)))
  const between = (right - margin - sizes.reduce((a, b) => a + b, 0)) / (figures.length - 1)
  let x = margin
  for (const [i, [parts, name]] of figures.entries()) {
    sheet.run(x, y + 22, parts)
    sheet.text(x, y + 60, name, label)
    x += sizes[i] + between
  }
  y += 78 + gap

  const table = tableOf(sheet, night.zones.map((zone) => zone.bosses), support, locale)
  for (const [i, zone] of night.zones.entries()) {
    const top = y
    const at = sheet.marks.length
    y += alone ? 8 : 12
    if (!alone) {
      const name = { size: type.title, weight: weights.strong, ink: ink('text') }
      const w = sheet.text(margin + pad, y + 30, zoneLabel(zone.zone, locale), name)
      // The same dungeon can be there twice. How long each run took tells them apart.
      const facts = [
        zone.total ? zone.wins + ' / ' + zone.total : say('击杀 ' + zone.wins, zone.wins + ' killed'),
        zone.run ? say('全程 ', 'Length ') + say(duration(zone.run.minutes, en), duration(zone.run.minutes, en)) : '',
      ]
      const quiet = { size: type.small, ink: ink('secondary') }
      sheet.text(margin + pad + w + 16, y + 32, facts.filter(Boolean).join(' · '), quiet)
      y += 56
    }
    y = table(i, y) + 8
    // The card lies under what stands on it.
    sheet.frame(at, top, y)
    y += gap
  }
  const title = say('今日总结', 'Daily summary')
  // The name of the file says no more than the picture does.
  return finish(sheet, y - gap, brand, title, ['ForeverLens', title, night.date].join('-'))
}

/** The tables of the bosses. Those of several raids share their columns and the size of the names.
 * Returns what draws one of them from `top` on and says where it ends. */
function tableOf(sheet: Sheet, tables: NightBoss[][], support: ReturnType<typeof supportOf>, locale: Locale) {
  const en = locale === 'en'
  const say = wordsIn(locale)
  const height = 60
  const left = margin + pad
  const right = wide - margin - pad
  const plain = { size: type.small, ink: ink('secondary'), figures: true }
  const strong = { ...plain, weight: weights.heavy, ink: ink('text') }
  const none = { ...plain, ink: ink('faint') }
  const number = (n: number): Cell => ({ text: String(n), font: n ? strong : none })
  const result = (row: NightBoss): Cell => {
    const { zh, en: english, glyph, colour } = states[row.state]
    const kills = row.pulls.filter(({ fight }) => fight.result === 'kill')
    const guess = kills.length > 0 && kills.every(({ fight }) => fight.inferred)
    return {
      text: guess ? say('击杀（推定）', 'Inferred kill') : say(zh, english),
      font: { size: type.small, weight: weights.strong, ink: ink(colour) },
      glyph: { name: glyph, ink: ink(colour) },
    }
  }
  const lowest = ({ low, pulls }: NightBoss): Cell => {
    const reached = low && progressText({ ...low.reach!, closest: false }, en)
    if (reached) return { text: say(reached.value, reached.value), font: strong }
    const missed = pulls.some(({ fight }) => fight.result !== 'kill')
    return { text: missed ? say('未知', 'Unknown') : '—', font: none }
  }
  const columns: [string, Align][] = [
    [say('结果', 'Result'), 'left'],
    [say('开怪', 'Pulls'), 'right'],
    [say('最低', 'Lowest'), 'right'],
    [say('用时', 'Time'), 'right'],
    [say('阵亡', 'Deaths'), 'right'],
    [say('打断', 'Interrupts'), 'right'],
    [say('驱散', 'Dispels'), 'right'],
  ]
  const cellsOf = (row: NightBoss): Cell[] => {
    const pulls = row.pulls.map(({ fight }) => fight)
    return [
      result(row), number(pulls.length), lowest(row), { text: spent(row.seconds), font: strong },
      number(row.deaths), number(support(pulls, 'interrupt')), number(support(pulls, 'dispel')),
    ]
  }
  const all = tables.map((rows) => rows.map((row) => ({ row, name: bossLabel(row, locale), cells: cellsOf(row) })))
  const head = { size: type.label, ink: ink('faint') }
  const sizes = columns.map(([name], c) =>
    Math.max(
      sheet.measure(name, head),
      ...all.flat().map(({ cells }) => (cells[c].glyph ? 34 : 0) + sheet.measure(cells[c].text, cells[c].font)),
    ))
  const between = 26
  const icon = 44
  // The names take what is left. Where one is too long for a line, all of them are smaller and
  // may take two. None of them is cut.
  const room = right - left - icon - 14 - sizes.reduce((sum, w) => sum + w + between, 0)
  const fonts = [type.name, type.small, type.label, type.tick].map((size) => ({ size, weight: weights.strong, ink: ink('text') }))
  const fits = (font: Font, i: number) =>
    all.flat().every(({ name }) => {
      const lines = sheet.wrap(name, font, room)
      return lines.length <= (i ? 2 : 1) && !lines.some((line) => line.endsWith('…'))
    })
  const font = fonts.find(fits) ?? fonts[fonts.length - 1]
  const place: number[] = []
  let x = right
  for (let c = columns.length - 1; c >= 0; c--) {
    place[c] = columns[c][1] === 'right' ? x : x - sizes[c]
    x -= sizes[c] + between
  }
  return (i: number, top: number) => {
    sheet.text(left, top + 22, say('首领', 'Boss'), head)
    for (const [c, [name, align]] of columns.entries()) sheet.text(place[c], top + 22, name, head, { align })
    let y = top + 44
    sheet.line(left, y, right, ink('line'))
    for (const [n, { row, name, cells }] of all[i].entries()) {
      const middle = y + height / 2
      if (n) sheet.line(left, y, right)
      sheet.image(bossIcon(row.pulls[row.pulls.length - 1].fight), left, middle, icon, 'swords')
      const lines = sheet.wrap(name, font, room, 2)
      for (const [l, line] of lines.entries())
        sheet.text(left + icon + 14, middle + (l - (lines.length - 1) / 2) * 27, line, font)
      for (const [c, { text, font, glyph }] of cells.entries()) {
        if (glyph) sheet.glyph(glyph.name, place[c], middle, 26, glyph.ink)
        sheet.text(place[c] + (glyph ? 34 : 0), middle, text, font, { align: columns[c][1] })
      }
      y += height
    }
    return y
  }
}
