import { abilityName } from './abilityNames.ts'
import { clock, fightLength, fightName, nameColor, type Roster } from './analysis.ts'
import { bossIcon, classIcon, raidName, spellIcon } from './art.ts'
import { bossTrace } from './attempts.ts'
import { conclusion, type Conclusion } from './conclusion.ts'
import { readChoices } from './counted.ts'
import { fileName } from './csv.ts'
import type { Locale } from './locale.ts'
import type { Fight, LogEvent } from './model.ts'
import { attemptsOf, wordsIn, zoneLabel } from './night.ts'
import {
  finish, gap, header, ink, margin, pad, Sheet, tint, type, weights, wide, type Font, type Picture, type Setting,
} from './pictureKit.ts'
import { progressOf, progressText } from './progress.ts'
import { downfall, isSacrifice, reviewFight, sacrificeName, skillName, visibleFinalHit } from './reviewRules.ts'
import { timeScale } from './scale.ts'
import { traditional } from './traditional.ts'

export type Words = ReturnType<typeof wordsOf>
/** Whom and what the pictures of a fight speak of, in one language. */
export function wordsOf(f: Fight, r: Roster, all: Fight[], locale: Locale) {
  const en = locale === 'en'
  const say = wordsIn(locale)
  const people = new Set(r.team.map(({ id }) => r.name(id)))
  const attempts = attemptsOf(f, all, readChoices())
  const { number } = attempts.find((a) => a.fight === f)!
  return {
    en,
    say,
    /** Prose that may hold names of members. These stay as they are. */
    prose: (text: string) => (locale === 'zh-TW' ? traditional(text, people) : text),
    spell: (e: Pick<LogEvent, 'spell' | 'spellId'>) => (en ? skillName(e, true) : abilityName(e.spell, e.spellId, locale)),
    boss: say(fightName(f, false), fightName(f, true)),
    where: zoneLabel(raidName(f), locale),
    attempts,
    /** No number for a reset that the daily summary leaves out, and none for trash. */
    attempt: number && f.result !== 'pack' ? say('第 ' + number + ' 次', 'Pull ' + number) : '',
  }
}

/** The boss, which pull it was, and how far it got. */
function bossHead(sheet: Sheet, f: Fight, r: Roster, { en, say, boss, where, attempts, attempt }: Words, demo: boolean) {
  const reached = progressOf(attempts.map((a) => a.fight)).get(f.id)
  const { who = '', value = '' } = reached ? progressText({ ...reached, closest: false }, en) : {}
  return header(sheet, {
    icon: bossIcon(f),
    instead: 'swords',
    name: boss,
    colour: ink('text'),
    tag: demo ? say('演示', 'Demo') : '',
    facts: [
      where,
      say(r.team.length + ' 人', r.team.length + (r.team.length === 1 ? ' player' : ' players')),
      attempt,
      say('用时 ', 'Time ') + fightLength(f.duration, en),
    ],
    value: say(value, value),
    label: reached?.bar ? [who, say('最低血量', 'Lowest HP')].filter(Boolean).join(' ') : say('首领', 'Bosses'),
  })
}

/** What decided the pull and what to do about it, in the words of the review. */
function verdict(sheet: Sheet, top: number, c: Conclusion, words: Words, deaths: number) {
  const { say, prose, spell } = words
  const colour = c.lone ? 'gold' : 'red'
  const left = margin + pad + 44
  const right = wide - margin - pad
  const at = sheet.marks.length
  let y = top + pad
  if (c.before > 0) {
    const text =
      say('此前 ' + c.before + ' 人阵亡 · ', c.before + ' died before · ') +
      (c.before > 1 ? say('最早 ', 'first at ') : '') +
      clock(c.earliest)
    sheet.text(left, y + 14, text, { size: type.label, ink: ink('secondary') })
    y += 34
  }
  sheet.glyph('skull', margin + pad, y + 20, 32, ink(colour))
  const main = { size: type.name, weight: weights.strong, ink: ink('text') }
  const quiet = { size: type.small, ink: ink('secondary') }
  const dot: [string, Font] = [' · ', { size: type.name, ink: ink('muted') }]
  const what =
    c.lone && deaths > 1 ? say('最先阵亡', 'First death') : say(c.count + ' 人阵亡', c.count + ' died')
  const first: [string, Font][] = [
    [[...new Set([clock(c.from), clock(c.to)])].join('–'), main],
    dot,
    [what, main],
  ]
  let x = left + sheet.run(left, y + 20, first)
  if (c.killer) {
    const { hit, count } = c.killer
    const by = c.tally ? say(c.tally, c.tally) : c.lone ? say('死于', 'killed by') : say(count + ' 人死于', count + ' to')
    const name = spell(hit)
    const strong = { ...main, weight: weights.heavy }
    const w = sheet.measure(by, quiet) + 14 + 36 + 10 + sheet.measure(name, strong)
    // The second half goes below the first where both are too long for one line.
    if (x + sheet.measure(...dot) + w > right) {
      x = left
      y += 44
    } else x += sheet.text(x, y + 20, ...dot)
    x += sheet.text(x, y + 21, by, quiet) + 14
    sheet.image(spellIcon(hit.spellId, hit.spell), x, y + 20, 36, 'skull')
    sheet.text(x + 46, y + 20, name, strong, { room: right - x - 46 })
  }
  y += 40
  if (c.advice) {
    y += 12
    for (const line of sheet.balance(prose(c.advice), { size: type.body }, right - left, 4)) {
      sheet.text(left, y + 17, line, { size: type.body, ink: ink('text') })
      y += 38
    }
    y -= 4
  }
  y += pad
  sheet.frame(at, top, y, colour)
  return y
}

/** The health of the boss with the deaths on it. Without one health bar only the deaths. */
function course(
  sheet: Sheet, top: number, f: Fight, deaths: LogEvent[], late: number, c: Conclusion | undefined,
  words: Words,
) {
  const { say } = words
  const trace = bossTrace(f, f.duration)
  const left = margin + pad + (trace ? 66 : 0)
  const right = wide - margin - pad
  const height = trace ? 168 : 56
  const at = sheet.marks.length
  const heading = { size: type.small, weight: weights.strong, ink: ink('text') }
  const label = { size: type.label, ink: ink('muted') }
  sheet.text(margin + pad, top + 36, trace ? say('首领血量', 'Boss HP') : say('阵亡时间', 'Deaths over time'), heading)
  const cluster = c && !c.lone
  let key = right
  for (const [text, mark] of [
    ...(cluster ? [[say('集中减员', 'Death cluster'), 'band']] : []),
    [say('阵亡', 'Deaths'), 'line'],
  ]) {
    key -= sheet.text(key, top + 36, text, label, { align: 'right' }) + 30
    if (mark === 'band')
      sheet.box(key, top + 25, 22, 22, { fill: tint('red', 13), edge: tint('red', 50), round: 3 })
    else sheet.path([[key + 11, top + 24], [key + 11, top + 48]], { stroke: ink('red'), dash: [6, 5] })
    key -= 26
  }
  const y0 = top + 66
  const y1 = y0 + height
  const x = (t: number) => left + (right - left) * Math.min(1, Math.max(0, t / Math.max(f.duration, 0.001)))
  if (trace)
    for (const [share, text] of [[1, '100%'], [0.5, '50%'], [0, '0']] as const) {
      sheet.line(left, y1 - share * height, right)
      sheet.text(left - 12, y1 - share * height, text, { size: type.tick, ink: ink('muted') }, { align: 'right' })
    }
  if (cluster) {
    const [from, to] = [x(c.from) - 3, x(c.to) + 3]
    sheet.box(from, y0, to - from, height, { fill: tint('red', 13), round: 0 })
    for (const edge of [from, to]) sheet.path([[edge, y0], [edge, y1]], { stroke: tint('red', 50) })
  }
  if (trace) {
    const point = ({ t, hp, max }: (typeof trace.points)[number]): [number, number] => [x(t), y1 - (hp / max) * height]
    // A gap in the samples stays a gap.
    const runs: [number, number][][] = []
    trace.points.forEach((p, i) => {
      if (!i || p.t - trace.points[i - 1].t > 5) runs.push([])
      runs[runs.length - 1].push(point(p))
    })
    for (const run of runs)
      sheet.path([[run[0][0], y1], ...run, [run[run.length - 1][0], y1]], { fill: tint('secondary', 10, 'panel') })
    for (const run of runs) sheet.path(run, { stroke: ink('secondary'), width: 3 })
    const [lx, ly] = point(trace.low)
    sheet.box(lx - 7, ly - 7, 14, 14, { fill: ink('panel'), edge: ink('text'), round: 7 })
  } else sheet.line(left, y1 - 1, right, ink('line'))
  for (const { t } of deaths)
    sheet.path([[x(t), y0], [x(t), y1]], { stroke: t > late ? tint('red', 55) : ink('red'), dash: [6, 5] })
  const tick = { size: type.tick, ink: ink('muted') }
  const times = timeScale(f.duration, (right - left) / 104)
  for (const [i, t] of times.entries())
    sheet.text(x(t), y1 + 22, clock(t), tick, { align: i === times.length - 1 ? 'right' : i ? 'center' : 'left' })
  const bottom = y1 + 44
  sheet.frame(at, top, bottom)
  return bottom
}

/** How a failed pull went: what decided it, the health of the boss, and every death in order. */
export function wipePicture(
  f: Fight, r: Roster, all: Fight[], locale: Locale, { ruler, brand, demo }: Setting, keep: boolean,
): Picture {
  const words = wordsOf(f, r, all, locale)
  const { en, say, spell, boss, attempt } = words
  const sheet = new Sheet(ruler)
  const review = reviewFight(f, r)
  const { packets } = review
  const c = conclusion(f, r, en, review)
  let y = bossHead(sheet, f, r, words, demo)
  if (c) y = verdict(sheet, y, c, words, packets.length) + gap
  const { late } = downfall(f, r)
  y = course(sheet, y, f, packets.map((d) => d.death), late, c, words) + gap

  const first = new Set(c && !c.lone ? c.first : [])
  const top = y
  const at = sheet.marks.length
  const left = margin + pad
  const right = wide - margin - pad
  const heading = { size: type.small, weight: weights.strong, ink: ink('text') }
  const w = sheet.text(left, top + 36, say('阵亡', 'Deaths'), heading)
  sheet.text(left + w + 12, top + 36, String(packets.length), { size: type.small, ink: ink('secondary') })
  y = top + 62

  // Two columns, read downwards. A line of its own says where the end of the wipe begins, and it
  // never stands at the foot of a column.
  const turn = packets.findIndex((d) => d.death.t > late)
  const rows: ((typeof packets)[number] | undefined)[] = [...packets]
  if (turn > 0) rows.splice(turn, 0, undefined)
  const half = Math.ceil(rows.length / 2)
  const cut = rows[half - 1] ? half : half - 1
  const columns = rows.length > 1 ? [rows.slice(0, cut), rows.slice(cut)] : [rows]
  const most = Math.max(...columns.map((list) => list.length))
  const height = most > 12 ? 42 : 48
  const between = 40
  const width = (right - left - (columns.length - 1) * between) / columns.length
  const told = packets.map((d) => {
    const hit = isSacrifice(d) ? undefined : visibleFinalHit(d)
    return {
      actor: r.actors.get(d.death.dst)!,
      name: r.name(d.death.dst),
      icon: hit && spellIcon(hit.spellId, hit.spell),
      ability: hit ? spell(hit) : isSacrifice(d) ? say(...sacrificeName) : say('未知', 'Unknown'),
    }
  })
  const quiet = { size: type.label }
  const strong = { size: type.small, weight: weights.strong }
  const clockWidth = sheet.measure('00:00', { size: type.small, figures: true })
  // From the right edge of the row to the left one: ability, icon, name, class, time.
  const lead = clockWidth + 12 + 30 + 9
  const least = (ability: string) => Math.min(sheet.measure(ability, quiet), 66)
  const room = ({ ability, icon }: (typeof told)[number]) => width - lead - 12 - (icon === undefined ? 0 : 38) - least(ability)
  // A few letters of the ability are enough. Where a name does not even fit then, all are smaller.
  const size =
    [type.small, type.label].find((size) => told.every((d) => sheet.measure(d.name, { ...strong, size }) <= room(d))) ??
    type.tick
  for (const [column, list] of columns.entries()) {
    const x = left + column * (width + between)
    // The first run of deaths stands on one red ground.
    const tinted = list.flatMap((d, i) => (d && first.has(d) ? [i] : []))
    if (tinted.length)
      sheet.box(x - 12, y + tinted[0] * height, width + 24, (tinted[tinted.length - 1] - tinted[0] + 1) * height, {
        fill: tint('red', 8), edge: tint('red', 28), round: 6,
      })
    for (const [i, d] of list.entries()) {
      const middle = y + (i + 0.5) * height
      if (!d) {
        const w = sheet.text(x, middle, say('收尾阶段', 'Late wipe'), { ...quiet, ink: ink('muted') })
        sheet.line(x + w + 16, middle, x + width, ink('line'))
        continue
      }
      const one = told[packets.indexOf(d)]
      const dim = d.death.t > late
      const fade = dim ? 0.5 : undefined
      const time = { size: type.small, figures: true, ink: ink(first.has(d) ? 'red' : dim ? 'faint' : 'secondary') }
      sheet.text(x, middle, clock(d.death.t), time)
      const face = classIcon(one.actor.spec)
      if (face) sheet.image(face, x + clockWidth + 12, middle, 30, undefined, fade)
      const name = { ...strong, size, ink: dim ? ink('muted') : nameColor(one.actor) }
      const w = sheet.text(x + lead, middle, one.name, name, { room: room(one) })
      const icon = one.icon === undefined ? 0 : 38
      const ability = sheet.cut(one.ability, quiet, width - lead - w - 12 - icon)
      const end = x + width - sheet.text(x + width, middle, ability, { ...quiet, ink: ink(dim ? 'faint' : 'secondary') }, { align: 'right' })
      if (icon) sheet.image(one.icon!, end - icon, middle, 30, 'skull', fade)
    }
  }
  y += most * height + 14
  sheet.frame(at, top, y)
  const what = say('团灭经过', 'Wipe summary')
  return finish(sheet, y, brand, [what, boss, attempt].filter(Boolean).join(' · '), fileName(what, f, keep, attempt))
}
