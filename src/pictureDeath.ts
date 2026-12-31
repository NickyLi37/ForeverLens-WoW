import { clock, fmt, nameColor, sourceless, type Roster } from './analysis.ts'
import { classIcon, spellIcon } from './art.ts'
import { fileName } from './csv.ts'
import { rescue, rescueSeconds } from './defensives.ts'
import type { Locale } from './locale.ts'
import type { Fight, LogEvent, Sample } from './model.ts'
import {
  finish, gap, header, ink, margin, pad, Sheet, tint, type, weights, wide, type Font, type Picture, type Setting,
} from './pictureKit.ts'
import { wordsOf, type Words } from './pictureWipe.ts'
import { deathPacket } from './playerStats.ts'
import { adviceText, isSacrifice, meleeNote, reviewFight, sacrificeName, visibleFinalHit } from './reviewRules.ts'
import { supplyInfo, supplyName } from './supplyCatalog.ts'

/** More lines than this are counted, not listed: the last ones tell what happened. */
const most = 16
const left = margin + pad
const right = wide - margin - pad
const label: Font = { size: type.label, ink: ink('muted') }
const quiet: Font = { size: type.small, ink: ink('secondary') }
const named: Font = { size: type.small, ink: ink('text') }

/** A death with what the parts of the picture need to know about it. */
type Case = {
  f: Fight
  r: Roster
  death: LogEvent
  packet: ReturnType<typeof deathPacket>
  /** The killing blow, where the log holds one. */
  hit?: LogEvent
  /** The member gave up this life on purpose. */
  given: boolean
  samples: Sample[]
  words: Words
}
/** A lost bonus can leave a member above the maximum for a moment. */
const part = ({ hp, max }: Sample) => Math.min(1, hp / max)
const percent = ({ hp, max }: Sample) => Math.min(100, Math.round((100 * hp) / max)) + '%'
const change = (e: LogEvent, { say }: Words) =>
  e.extra === '即死' ? say('即死', 'Instant kill') : e.amount ? '−' + fmt(e.amount) : '0'
/** Where a hit came from. Nobody stands behind a fall, and some mechanics name their victim. */
const origin = (e: LogEvent, r: Roster) => (e.src === e.dst || sourceless(e) ? '' : r.origin(e))

/** The last hit and what to do about it, as the review says it. */
function lastHit(sheet: Sheet, top: number, { f, r, death, hit, given, samples, words }: Case) {
  const { en, say, prose, spell } = words
  const at = sheet.marks.length
  const colour = given ? 'muted' : 'red'
  const text = left + 44
  const line = top + pad + 20
  let y = line + 20 + pad
  sheet.glyph('skull', left, line, 32, ink(colour))
  if (hit) {
    const strong: Font = { size: type.name, weight: weights.heavy, ink: ink('text') }
    const amount = given ? '' : change(hit, words)
    let x = text + sheet.text(text, line + 1, given ? say(...sacrificeName) : say('最后一击', 'Last hit'), quiet) + 14
    sheet.image(spellIcon(hit.spellId, hit.spell), x, line, 36, 'skull')
    x += 46
    x += sheet.text(x, line, spell(hit), strong, { room: right - x - sheet.measure(amount, strong) - 18 }) + 18
    sheet.text(x, line, amount, { ...strong, ink: ink('red') })
    y = line + 24
    const before = samples.filter((s) => s.hp > 0 && s.t < hit.t && s.t > hit.t - 5).at(-1)
    const facts = [
      origin(hit, r),
      hit.excess ? say('过杀 ', 'Overkill ') + fmt(hit.excess) : '',
      before ? say('受击前生命 ', 'HP before ') + percent(before) : '',
    ].filter(Boolean)
    if (facts.length && !given) {
      sheet.text(text, y + 20, facts.join(' · '), quiet, { room: right - text })
      y += 38
    }
    const issue = given ? undefined : reviewFight(f, r).issues.find((i) => i.kind === 'death' && i.event === death)
    const advice = issue && (adviceText(issue, f, en) || meleeNote(issue, f, r, en))
    if (advice) {
      y += 8
      for (const part of sheet.balance(prose(advice), { size: type.body }, right - text, 4)) {
        sheet.text(text, y + 19, part, { size: type.body, ink: ink('text') })
        y += 38
      }
    }
    y += pad - 4
  } else sheet.text(text, line, say('没有记录到最后一击', 'The log holds no last hit'), quiet)
  sheet.frame(at, top, y, colour)
  return y
}

/** What the member did to survive, in the words of the page: a line for each question. */
function selfRescue(sheet: Sheet, top: number, { f, death, words: { en, say, spell } }: Case) {
  const { used, active, uses } = rescue(f, death)
  const rows: [string, { id: number; name: string; note: string }[]][] = [
    [
      say('前 10 秒用过', 'Used in the last 10 s'),
      used.map((u) => ({ ...u, note: say(u.before.toFixed(1) + ' 秒前', u.before.toFixed(1) + ' s before') })),
    ],
    [
      say('身上还有', 'Still active'),
      active.map((s) => ({
        ...s,
        note: s.left === undefined ? '' : say('剩 ' + s.left.toFixed(1) + ' 秒', s.left.toFixed(1) + ' s left'),
      })),
    ],
    [say('本场用过', 'Used this fight'), uses.map((u) => ({ ...u, note: say(u.count + ' 次', '×' + u.count) }))],
  ]
  const at = sheet.marks.length
  const first = left + Math.max(...rows.map(([title]) => sheet.measure(title, label))) + 28
  let y = top + 34
  for (const [title, list] of rows) {
    let x = first
    sheet.text(left, y, title, label)
    if (!list.length) sheet.text(x, y, say('无', 'None'), quiet)
    for (const { id, name, note } of list) {
      // The bag calls an item by another name than the spell it casts.
      const shown = en && supplyInfo(id) ? supplyName(id, true) : spell({ spell: name, spellId: id })
      const w = 50 + sheet.measure(shown, named) + sheet.measure(note, label)
      if (x > first && x + w > right) {
        x = first
        y += 42
      }
      sheet.image(spellIcon(id, name), x, y, 30, 'heart')
      sheet.text(x + 50 + sheet.text(x + 40, y, shown, named, { room: right - x - 40 }), y + 1, note, label)
      x += w + 36
    }
    y += 44
  }
  const bottom = y - 10
  sheet.frame(at, top, bottom)
  return bottom
}

/** The health of the member, step by step. Red goes down with a hit, green up with a heal. */
function health(sheet: Sheet, top: number, { death, packet, samples, words: { en, say } }: Case) {
  const { from } = packet
  const to = death.t
  // The health at the start of the window comes from shortly before it.
  const early = samples.filter((s) => s.t >= from - 5 && s.t < from).at(-1)
  const points = [...(early ? [early] : []), ...samples.filter((s) => s.t >= from && s.t < to && s.hp > 0)]
  if (points.length < 2) return
  const at = sheet.marks.length
  const long = Math.max(1, Math.round(to - from))
  sheet.text(left, top + 36, say(`最近 ${long} 秒的血量`, `Health in the last ${long} s`), {
    ...named, weight: weights.strong,
  })
  const sums: [string, number, string][] = [
    [say('吸收', 'Absorb'), packet.absorb, 'power'],
    [say('有效治疗', 'Effective healing'), packet.heal, 'green'],
    [say('承伤', 'Taken'), packet.damage, 'red'],
  ]
  let end = right
  for (const [title, amount, colour] of sums) {
    const figure = { size: type.small, weight: weights.heavy, ink: ink(colour) }
    end -= sheet.text(end, top + 36, fmt(amount), figure, { align: 'right' }) + 8
    end -= sheet.text(end, top + 36, title, label, { align: 'right' }) + 30
  }

  const [x0, y0, height] = [left + 66, top + 66, 150]
  const y1 = y0 + height
  const x = (t: number) => x0 + ((right - x0) * (Math.max(from, t) - from)) / Math.max(0.001, to - from)
  const y = (s: Sample) => y1 - part(s) * height
  const tick = { size: type.tick, ink: ink('muted') }
  for (const [share, text] of [[1, '100%'], [0.5, '50%'], [0, '0']] as const) {
    sheet.line(x0, y1 - share * height, right)
    sheet.text(x0 - 12, y1 - share * height, text, tick, { align: 'right' })
  }
  const area: [number, number][] = [[x(points[0].t), y1]]
  const level: { x: number; until: number; y: number; dashed: boolean }[] = []
  const steps: [number, number, number, string][] = []
  for (const [i, p] of points.entries()) {
    const next = points[i + 1]
    const until = next?.t ?? to
    // The log tells the health now and then. A long silence is dashed, not drawn as known.
    const line = { x: x(p.t), until: x(until), y: y(p), dashed: until - p.t > 5 }
    area.push([line.x, line.y], [line.until, line.y])
    const last = level.at(-1)
    if (last && last.y === line.y && last.dashed === line.dashed) last.until = line.until
    else level.push(line)
    const below = next ? y(next) : y1
    if (below !== line.y) steps.push([line.until, line.y, below, below > line.y ? 'red' : 'green'])
  }
  sheet.path([...area, [right, y1]], { fill: tint('secondary', 10) })
  for (const { x, until, y, dashed } of level)
    sheet.path([[x, y], [until, y]], { stroke: ink('secondary'), width: 3, dash: dashed ? [4, 8] : undefined })
  for (const [x, y, below, colour] of steps) sheet.path([[x, y], [x, below]], { stroke: ink(colour), width: 5 })

  const step = to - from > 6 ? 2 : 1
  for (let back = Math.floor((to - from) / step) * step; back > 0; back -= step) {
    const text = '−' + back + (en ? ' s' : ' 秒')
    sheet.text(Math.max(x0 + sheet.measure(text, tick) / 2, x(to - back)), y1 + 22, text, tick, { align: 'center' })
  }
  sheet.text(right, y1 + 22, say('阵亡', 'Death'), { ...tick, ink: ink('red') }, { align: 'right' })
  sheet.frame(at, top, y1 + 44)
  return y1 + 44
}

/** One hit, or everything that healed between two hits. `since` is the first of these heals. */
type Line = {
  since: number
  at: number
  hit?: LogEvent
  healing?: true
  icon: string
  name: string
  from: string
  change: string
  note: string
}
/** What happened to the member, a line for each hit. The heals between two hits are one line, and
 * what a shield took stands behind the hit. */
function linesOf({ packet: { entries }, r, words }: Case) {
  const { say, spell } = words
  const lines: Line[] = []
  const hits = entries.filter((e) => e.kind === 'damage')
  const absorbed = (n: number) => say('吸收 ', 'absorbed ') + fmt(n)
  const taken = new Map<LogEvent, number>()
  let heals: LogEvent[] = []
  const flush = () => {
    if (heals.length) {
      const sum = heals.reduce((n, e) => n + (e.amount || 0), 0)
      const one = new Set(heals.map(spell)).size === 1
      const healers = new Set(heals.map((e) => e.src)).size
      lines.push({
        since: heals[0].t,
        at: heals[heals.length - 1].t,
        healing: true,
        icon: one ? spellIcon(heals[0].spellId, heals[0].spell) : '',
        name: (one ? spell(heals[0]) : say('期间治疗', 'Healed')) + (heals.length > 1 ? ' ×' + heals.length : ''),
        from: healers === 1 ? r.name(heals[0].src) : say(healers + ' 人', healers + ' players'),
        change: '+' + fmt(sum),
        note: '',
      })
    }
    heals = []
  }
  for (const e of entries) {
    const own = { since: e.t, at: e.t, icon: spellIcon(e.spellId, e.spell) }
    // A heal that went over altogether did nothing.
    if (e.kind === 'heal' && e.amount) heals.push(e)
    else if (e.kind === 'absorb') {
      const hit = hits.find((h) => Math.abs(h.t - e.t) < 0.05 && h.spell === e.extra)
      if (hit) taken.set(hit, (taken.get(hit) ?? 0) + (e.amount || 0))
      else {
        // Nothing of this hit came through.
        flush()
        lines.push({ ...own, name: spell(e), from: r.name(e.src), change: '0', note: absorbed(e.amount || 0) })
      }
    } else if (e.kind === 'damage') {
      flush()
      const note = taken.has(e) ? absorbed(taken.get(e)!) : ''
      lines.push({ ...own, hit: e, name: spell(e), from: origin(e, r), change: change(e, words), note })
    }
  }
  flush()
  return lines
}

function table(sheet: Sheet, top: number, of: Case) {
  const { death, hit, given, samples, words: { en, say } } = of
  const lines = linesOf(of)
  const rows = lines.slice(-most).map((line, i, list) => {
    // The log writes the health after the hit. Without a sample of that moment the next one counts,
    // as long as nothing else happened in between.
    const until = list[i + 1]?.since ?? death.t
    const after =
      samples.find((s) => s.t >= line.at && (s.t < until || s.t === line.at)) ??
      // Nothing came through, so the health is still what it was.
      (line.change === '0' ? samples.filter((s) => s.t < line.at && s.t > line.at - 5).at(-1) : undefined)
    const final = !!hit && line.hit === hit
    const back = (death.t - line.at).toFixed(1)
    return {
      ...line,
      over: final && !given,
      colour: line.healing ? 'green' : line.change === '0' || (final && given) ? 'muted' : 'red',
      time: (back === '0.0' ? '' : '−') + back + (en ? ' s' : ' 秒'),
      left: final ? '0%' : after ? percent(after) : '',
    }
  })
  const at = sheet.marks.length
  const head = { size: type.label, ink: ink('faint') }
  const number = { size: type.small, figures: true }
  const bold = { ...number, weight: weights.heavy }
  const titles = {
    time: say('时间', 'Time'), name: say('技能', 'Spell'), from: say('来源', 'Source'),
    change: say('变化', 'Change'), left: say('生命值', 'Health'),
  }
  const widest = (key: keyof typeof titles | 'note', font: Font) =>
    Math.max(key === 'note' ? 0 : sheet.measure(titles[key], head), ...rows.map((row) => sheet.measure(row[key], font)))
  const timeAt = left + widest('time', number)
  const nameAt = timeAt + 24
  const changeAt = right - widest('left', number) - 32
  const noteWidth = widest('note', label)
  const noteAt = changeAt - widest('change', bold) - (noteWidth ? 20 : 0)
  // The ability gets what it needs up to three fifths, the source the rest.
  const free = noteAt - noteWidth - 24 - nameAt - 40
  const nameWidth = Math.min(widest('name', named), Math.max(free * 0.6, free - 24 - widest('from', quiet)))
  const fromAt = nameAt + 40 + nameWidth + 24

  let y = top + 34
  sheet.text(timeAt, y, titles.time, head, { align: 'right' })
  sheet.text(nameAt, y, titles.name, head)
  sheet.text(fromAt, y, titles.from, head)
  sheet.text(changeAt, y, titles.change, head, { align: 'right' })
  sheet.text(right, y, titles.left, head, { align: 'right' })
  sheet.line(left, y + 22, right, ink('line'))
  y += 26
  const earlier = lines.length - rows.length
  if (earlier) {
    sheet.text(left, y + 20, say('此前还有 ' + earlier + ' 条', earlier + ' earlier'), label)
    y += 40
  }
  for (const row of rows) {
    const middle = y + 22
    if (row.over) sheet.box(left - 12, y, right - left + 24, 44, { fill: tint('red', 8), edge: tint('red', 28), round: 6 })
    sheet.text(timeAt, middle, row.time, { ...number, ink: ink(row.over ? 'red' : 'secondary') }, { align: 'right' })
    sheet.image(row.icon, nameAt, middle, 30, row.healing ? 'heart' : 'swords')
    sheet.text(nameAt + 40, middle, row.name, named, { room: nameWidth })
    sheet.text(fromAt, middle, row.from, quiet, { room: noteAt - noteWidth - 24 - fromAt })
    sheet.text(noteAt, middle + 1, row.note, label, { align: 'right' })
    sheet.text(changeAt, middle, row.change, { ...bold, ink: ink(row.colour) }, { align: 'right' })
    sheet.text(right, middle, row.left || '—', { ...number, ink: ink(row.left ? 'text' : 'faint') }, { align: 'right' })
    y += 44
  }
  if (!rows.length) {
    sheet.text(left, y + 24, say('本时段没有记录到伤害事件。', 'No damage events in this window.'), quiet)
    y += 44
  }
  sheet.frame(at, top, y + 10)
  return y + 10
}

/** One death: the last hit, what the member did against it, and the last ten seconds. */
export function deathPicture(
  f: Fight, r: Roster, death: LogEvent, all: Fight[], locale: Locale, { ruler, brand, demo }: Setting, keep: boolean,
): Picture {
  const words = wordsOf(f, r, all, locale)
  const { say, boss, where, attempt } = words
  const sheet = new Sheet(ruler)
  const packet = deathPacket(f, death, rescueSeconds)
  const actor = r.actors.get(death.dst)!
  const who = r.name(death.dst)
  const given = isSacrifice(packet)
  const samples = actor.samples.filter((s) => s.max > 0)
  const of: Case = { f, r, death, packet, hit: visibleFinalHit(packet), given, samples, words }
  let y = header(sheet, {
    icon: classIcon(actor.spec),
    instead: 'skull',
    name: who,
    colour: nameColor(actor),
    tag: demo ? say('演示', 'Demo') : '',
    facts: [boss, where, attempt],
    value: clock(death.t),
    label: say('阵亡', 'Death'),
  })
  y = lastHit(sheet, y, of) + gap
  y = selfRescue(sheet, y, of) + gap
  const curve = health(sheet, y, of)
  if (curve) y = curve + gap
  y = table(sheet, y, of)
  const what = say('阵亡详情', 'Death details')
  const file = fileName(what, f, keep, [attempt, who].filter(Boolean).join('-'))
  return finish(sheet, y, brand, [what, who, clock(death.t), boss].join(' · '), file)
}
