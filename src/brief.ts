import { strays, type Fight, type LogEvent, type Metric } from './model.ts'
import { color, dayOf, fightName, roster, summarize } from './analysis.ts'
import { raidName, classIcon, spellIcon, bossIcon, gameIcon } from './art.ts'
import { previousAttempt } from './attempts.ts'
import { reviewFight, adviceText, meleeNote, skillName, visibleFinalHit, type Finding } from './reviewRules.ts'
import { keyOf } from './reviewMetrics.ts'
import { englishTerm } from './locale.ts'
import type { Choices } from './counted.ts'
import { attemptsOf, besideAttempt, earlierTonight, straysName } from './night.ts'
import { progressOf, progressText, type Progress } from './progress.ts'
import { contribution, teamProfile } from './summary.ts'
import { manaGearName, manaIcon, manaName, manaReport } from './mana.ts'
import { evidenceName, evidenceStatus } from './manaEvidence.ts'
import { manaShare } from './manaCurve.ts'

export function briefData(
  f: Fight,
  all: Fight[],
  en: boolean,
  light: boolean,
  hidden: boolean,
  example: boolean,
  choices: Choices = new Map(),
) {
  const r = roster(f, hidden)
  const place = (id?: string) => r.team.findIndex((a) => a.id === id)
  const { cause, issues, packets } = reviewFight(f, r)
  const { rows, total } = summarize(f)
  // With their shields, so that the healers come in the order of the overview.
  const healed = new Map(
    teamProfile(f, r, 'heal').rows.map((row) => [row.actor.id, contribution(row, 'heal')]),
  )
  const team = r.team.map((a, member) => {
    const row = rows.get(a.id)
    const values: Record<Metric, number> = {
      damage: row?.damage || 0,
      heal: healed.get(a.id) || 0,
      taken: row?.taken || 0,
    }
    return { member, name: r.name(a.id), color: color(a), spec: a.spec || 0, values }
  })
  // The totals hold the work of pets without a known owner. It stands on a line of its own.
  const others: { name: string; values: Record<Metric, number> } | undefined = r.actors.has(strays)
    ? {
        name: straysName[+en],
        values: { damage: rows.get(strays)?.damage || 0, heal: healed.get(strays) || 0, taken: 0 },
      }
    : undefined
  const classes: Record<number, string> = {}
  for (const a of team) if (a.spec) classes[a.spec] = classIcon(a.spec)
  // The small window gets only member indices and source aggregates.
  // Never substitute the top healer for an unidentified recorder.
  const gains = manaReport(f)
  // Send each local picture once. Negative keys refer to equipment.
  const icons: Record<number, string> = {}
  let bytes = 0
  const picture = (id: number, url: string) => {
    if (!url || icons[id] || bytes + url.length > 400000) return
    icons[id] = url
    bytes += url.length
  }
  for (const s of gains.sources) picture(s.id, manaIcon(s.id, s.name))
  for (const row of gains.members) {
    for (const s of row.buffs) picture(s.id, manaIcon(s.id, s.name))
    for (const g of row.gear) picture(-g.id, gameIcon(g.icon))
  }
  const mana = {
    icons,
    tracked: gains.tracked, amount: gains.amount, waste: gains.waste,
    recorder: place(f.recorder),
    rows: gains.members.map((row) => ({
      member: r.team.indexOf(row.actor),
      amount: row.amount, waste: row.waste, observed: row.observed,
      low: row.low && manaShare(row.low),
      mechanisms: row.mechanisms.map((e) => ({ name: evidenceName(e), status: evidenceStatus(e), count: e.times?.length })),
      gear: row.gear.map((g) => ({ id: g.id, name: manaGearName(g, en), mp5: g.mp5, slot: g.slot })),
      sources: row.sources.map((s) => ({
        id: s.id, name: manaName(s, row.actor), count: s.events.length,
        amount: s.amount, waste: s.waste, at: s.events[0].t,
      })),
      buffs: row.buffs.map((b) => ({
        id: b.id, name: manaName(b, row.actor), seconds: b.seconds, incomplete: b.incomplete, observed: b.observed,
      })),
    })),
  }
  const skill = (e: LogEvent) => ({ spell: skillName(e, en), icon: spellIcon(e.spellId, e.spell) })
  /** To the whole team, whoever it was found on. */
  const advise = (issue: Finding) => adviceText({ ...issue, focus: undefined }, f, en)
  // The first run of deaths decides a wipe. Without one the first death stands for it.
  const lone = !cause?.cluster.length
  const first = !cause ? [] : lone ? [cause.first] : cause.cluster
  const fatal = lone ? first.flatMap((d) => visibleFinalHit(d) || []) : cause.common
  const answer =
    issues.find((i) => i.hits.some((h) => fatal.includes(h))) ||
    issues.find((i) => i.kind === 'death' && i.evidence.some((h) => fatal.includes(h)))
  const verdict = first.length
    ? {
        from: first[0].death.t,
        to: first.at(-1)!.death.t,
        count: first.length,
        lone,
        /** How many had died before that, and when the first of them did. */
        before: packets.indexOf(first[0]),
        earliest: packets[0].death.t,
        /** What most of them died to. */
        killer: fatal.length ? { ...skill(fatal[0]), count: fatal.length } : undefined,
        /** What to do about it. For a death by melee, how it came to that. */
        advice: answer && (advise(answer) || meleeNote(answer, f, r, en)),
      }
    : undefined
  const deaths = packets.slice(0, 80).map((d) => {
    const hit = first.includes(d) && visibleFinalHit(d)
    return {
      at: d.death.t,
      member: place(d.death.dst),
      name: r.name(d.death.dst),
      spec: r.actors.get(d.death.dst)?.spec || 0,
      /** Set for the deaths of the verdict. These are told with the hit that killed. */
      first: first.includes(d) || undefined,
      hit: hit ? { ...skill(hit), amount: hit.amount || 0 } : undefined,
    }
  })
  // What the review found, one row per ability. Members who could not act are left out.
  const found = new Map<string, Finding[]>()
  for (const issue of issues) {
    if (issue.kind === 'death' || issue.held) continue
    const key = keyOf(issue.kind, issue.event)
    if (!found.has(key)) found.set(key, [])
    found.get(key)!.push(issue)
  }
  const signals = Array.from(found.values(), (list) => {
    const [issue] = list
    const hits = new Set(list.flatMap((i) => i.hits))
    return {
      kind: issue.kind,
      time: issue.event.t,
      member: place(issue.focus),
      ...skill(issue.event),
      times: list.length,
      people: new Set(list.flatMap((i) => i.affected)).size,
      losses: new Set(list.flatMap((i) => i.deaths)).size,
      amount: [...hits].reduce((sum, h) => sum + (h.amount || 0), 0),
      advice: advise(issue),
    }
  })
    .sort((a, b) => b.losses - a.losses || b.people - a.people || b.times - a.times || a.time - b.time)
    .slice(0, 8)
  const attempts = attemptsOf(f, all, choices)
  const progress = progressOf(attempts.map((a) => a.fight))
  /** The health the boss had left, or how many of several bosses still stood. */
  const left = (p?: Progress) => {
    if (!p) return
    const { who, value } = progressText(p, en)
    return p.bar ? { who, value } : { who: '', value: p.left + '/' + p.of }
  }
  const reach = left(progress.get(f.id))
  const last = reach && previousAttempt(f, earlierTonight(f, all))
  const beside = [besideAttempt(attempts, f, -1), besideAttempt(attempts, f, 1)]
  const { number, of } = attempts.find((a) => a.fight === f)!
  /** No number for a reset that the daily summary leaves out. */
  const pull = { at: number, total: of, prev: beside[0]?.id, next: beside[1]?.id }
  const recent = all
    .filter((x) => x.result === 'kill' || x.result === 'wipe' || x === f)
    .slice(0, 45)
  for (const alt of [beside[0], f, beside[1]])
    if (alt && !recent.includes(alt)) recent.push(alt)
  recent.sort((a, b) => b.started.localeCompare(a.started))
  const fights = recent.map((x) => ({
    name: fightName(x, en),
    id: x.id,
    attempt: dayOf(x.started, 5) + ' ' + x.started.slice(11, 16),
    result: x.result,
    inferred: x.inferred,
  }))
  return {
    id: f.id,
    example,
    light,
    en,
    pull,
    zone: en ? englishTerm(raidName(f)) : raidName(f),
    name: fightName(f, en),
    portrait: bossIcon(f),
    duration: f.duration,
    result: f.result,
    inferred: f.inferred,
    /** How far the pull got, for example 「3.2%」, and the one before it this evening. */
    reach,
    before: last && left(progress.get(last.id)),
    fights,
    team,
    others,
    mana,
    classes,
    deaths,
    deathCount: packets.length,
    verdict,
    signals,
    totals: {
      damage: total.damage,
      heal: [...healed.values()].reduce((sum, value) => sum + value, 0),
      taken: total.taken,
    },
    tools: {
      interrupt: r.tools.filter(
        (x) =>
          x.kind === 'interrupt' &&
          r.team.some((a) => a.id === x.src || r.actors.get(x.src)?.owner === a.id),
      ).length,
      dispel: r.tools.filter(
        (x) =>
          x.kind === 'dispel' &&
          r.team.some((a) => a.id === x.src || r.actors.get(x.src)?.owner === a.id),
      ).length,
    },
  }
}
export type QuickData = ReturnType<typeof briefData>
