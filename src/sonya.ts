import type { Fight, LogEvent } from './model.ts'
import { atOrBefore } from './analysis.ts'

// Sonya Darkhallow, Forever 1.60. An NPC entry identifies a family. Only a
// full source GUID distinguishes two spirits shooting at the same instant.
export const SONYA = 3490
const avatar = 261108
const spirit = 264530
const sonya = 259912
const orb = 1292604
const strike = 1292387
const knife = 1292396
const raven = 1310753
const id = (e: LogEvent) => e.spellId ?? 0
const npc = (guid: string) => (guid.startsWith('Creature-') ? Number(guid.split('-')[5]) : 0)
const immune = (e: LogEvent) => e.kind === 'miss' && (e.extra === '免疫' || e.extra === 'IMMUNE')
const soaked = (e: LogEvent) => e.kind === 'miss' && (e.extra === '吸收' || e.extra === 'ABSORB')
const total = (rows: LogEvent[]) => rows.reduce((sum, e) => sum + (e.amount ?? 0), 0)
const hit = (e: LogEvent) => e.kind === 'damage' && (e.amount ?? 0) > 0
const swing = (e: LogEvent) => hit(e) && (!e.spellId || e.spellId === 6603)
const stun = new Set([
  5211, 6798, 8983, 408, 8643, 853, 5588, 5589, 10308, 20549, 24394, 1833, 12809,
])
const taunt = new Set([355, 6795, 62124, 31789])
const blocks = new Set([11958, 45438, 17624])
const defensive = new Set([
  22812, 22842, 871, 12975, 498, 5573, 642, 1020, 1022, 5599, 10278, 17540, 17548, 1239570, 1328548,
  1311015,
])
type Span = { from: number; to: number }
export type Control = {
  e: LogEvent
  by: string
  type: 'stun' | 'taunt'
  end?: number
  overlap: number
  success: boolean
}
export type Protection = {
  who: string
  stone: boolean
  start: number
  end?: number
  immunes: LogEvent[]
  leaks: LogEvent[]
  hits: LogEvent[]
}
export type OrbTarget = {
  who: string
  events: LogEvent[]
  hits: LogEvent[]
  blocks: number
  stones: number
  otherImmune: number
  absorbs: number
  avoided: number
  loss: number
}
type Wave = {
  src: string
  at: number
  fired?: boolean
  target?: string
  hits: LogEvent[]
  contacts: string[]
  repeats: string[]
  entry: Map<string, number>
}

// Net displacement between two recorded positions. A movement path or
// a mark assignment cannot be reconstructed from these two samples.
export function beamMovement(f: Fight, w: Wave, who: string) {
  const start = w.entry.get(who)
  const hits = w.hits.filter((e) => e.dst === who && hit(e))
  const last = hits.at(-1)?.t
  return displacement(f, who, start, last)
}

function displacement(f: Fight, who: string, start?: number, last?: number) {
  const points = f.actors.find((a) => a.id === who)?.samples
  if (!points?.length || start == null || last == null || last - start < 0.5) return
  const a = points[atOrBefore(points, start)],
    b = points[atOrBefore(points, last)]
  if (!a || !b || b.t <= a.t || start - a.t > 0.6 || last - b.t > 0.6 || a.t > start || b.t > last)
    return
  const yards = Math.hypot(a.x - b.x, a.y - b.y)
  if (!Number.isFinite(yards) || yards > 38) return
  return { yards, elapsed: b.t - a.t }
}

// The mark (1308908, no source GUID) targets the player at the start
// of the channel. The launch (1308915) normally targets a different
// effigy. Pair by the actual caster's start and end, never by hit order.
// Two simultaneous casts expose a set of names, not a name-to-ray map.
function markWindows(f: Fight, cues: LogEvent[], beams: Wave[]) {
  type Batch = {
    at: number
    casters: Set<string>
    calls: LogEvent[]
    misses: LogEvent[]
    rays: Wave[]
  }
  const groups: Batch[] = []
  for (const e of cues) {
    let g = groups.at(-1)
    if (!g || e.t - g.at > 0.6) {
      g = { at: e.t, casters: new Set(), calls: [], misses: [], rays: [] }
      groups.push(g)
    }
    if (e.kind === 'start') g.casters.add(e.src)
    else if (e.kind === 'cast') g.calls.push(e)
    else g.misses.push(e)
  }
  for (const w of beams) {
    if (!w.fired) continue
    const found = groups.filter(
      (g) => w.at - g.at >= 2.4 && w.at - g.at <= 3.6 && (!g.casters.size || g.casters.has(w.src)),
    )
    if (found.length === 1) found[0].rays.push(w)
  }
  return groups
    .filter((g) => g.calls.length)
    .map((g) => {
      const names = [...new Set(g.calls.map((e) => e.dst))]
      const count = Math.max(g.casters.size, g.calls.length, g.rays.length)
      const launched = g.rays.length === count
      const complete = launched && g.calls.length === count
      const release = g.rays[0]?.at
      if (complete && names.length === 1 && !g.misses.length) {
        for (const w of g.rays) w.target ??= names[0]
      }
      const losses = g.rays.flatMap((w) => w.hits.filter(hit))
      const row = (who: string) => {
        const hits = losses.filter((e) => e.dst === who)
        return {
          who,
          hits,
          loss: total(hits),
          repeated: g.rays.some((w) => w.repeats.includes(who)),
        }
      }
      const marks = names.map((who) => {
        const calls = g.calls.filter((e) => e.dst === who)
        const missed = g.misses.find((e) => e.dst === who)
        return {
          ...row(who),
          calls: calls.length,
          at: calls[0].t,
          missed,
          move: displacement(f, who, calls[0].t, release),
        }
      })
      const others = [...new Set(losses.map((e) => e.dst))]
        .filter((who) => !names.includes(who))
        .map(row)
      return {
        at: g.at,
        release,
        marks,
        others,
        count,
        launched,
        complete,
        rays: g.rays,
        ticks: losses.length,
        loss: total(losses),
      }
    })
}

function mechanics(f: Fight, players: Set<string>) {
  const fans: Wave[] = [],
    beams: Wave[] = []
  const rays = new Map<string, Wave>()
  const knives = new Map<string, Wave>()
  const cues: LogEvent[] = []
  function wave(e: LogEvent): Wave {
    return { src: e.src, at: e.t, hits: [], contacts: [], repeats: [], entry: new Map() }
  }
  for (const e of f.events) {
    const spell = id(e)
    if (
      spell === knife &&
      !e.periodic &&
      (npc(e.src) === sonya || f.actors.some((a) => a.id === e.src && a.kind === 'boss'))
    ) {
      const contact = players.has(e.dst) && (hit(e) || soaked(e))
      if (!contact && e.kind !== 'cast') continue
      let w = knives.get(e.src)
      if (!w || e.t - w.at > 0.45) {
        w = wave(e)
        knives.set(e.src, w)
        fans.push(w)
      }
      if (contact && !w.contacts.includes(e.dst)) {
        w.contacts.push(e.dst)
        w.hits.push(e)
      }
    }
    if (spell !== 1308908 && spell !== 1308915 && spell !== raven) continue
    if (players.has(e.src)) continue
    if (
      (spell === 1308908 && (e.kind === 'cast' || e.kind === 'miss') && players.has(e.dst)) ||
      (spell === 1308915 && e.kind === 'start')
    )
      cues.push(e)
    if (spell === 1308915 && e.kind === 'cast') {
      const w = wave(e)
      w.fired = true
      if (players.has(e.dst)) w.target = e.dst
      beams.push(w)
      rays.set(e.src, w)
    }
    if (spell === raven && players.has(e.dst) && (e.kind === 'debuff' || hit(e) || soaked(e))) {
      let w = rays.get(e.src)
      if (!w || e.t - w.at > 12) {
        w = wave(e)
        beams.push(w)
        rays.set(e.src, w)
      }
      if (!w.contacts.includes(e.dst)) {
        w.contacts.push(e.dst)
        w.entry.set(e.dst, e.t)
      }
      if (hit(e) || soaked(e)) w.hits.push(e)
    }
  }
  for (const w of beams) {
    w.repeats = w.contacts.filter((who) => w.hits.filter((e) => e.dst === who && hit(e)).length > 1)
  }
  return { fans, beams, volleys: markWindows(f, cues, beams) }
}

// Coverage is a union, not a sum. Leave unclosed debuffs out rather than
// awarding the nominal duration when the log ends or the target despawns.
function controlTimeline(rows: Control[], start: number, end: number) {
  let cursor = start,
    covered = 0
  const gaps: Span[] = []
  for (const c of rows) {
    if (c.type !== 'stun' || c.end == null || !c.success) continue
    const from = Math.max(start, c.e.t),
      to = Math.min(end, c.end)
    if (to <= from) continue
    if (cursor < from) gaps.push({ from: cursor, to: from })
    c.overlap = Math.max(0, Math.min(cursor, to) - from)
    covered += to - from - c.overlap
    cursor = Math.max(cursor, to)
  }
  if (cursor < end) gaps.push({ from: cursor, to: end })
  return { covered, gaps, longest: gaps.slice().sort((a, b) => b.to - b.from - (a.to - a.from))[0] }
}

function orbsAndControl(f: Fight, players: Set<string>, from: number) {
  const controls: Control[] = [],
    protections: Protection[] = []
  const active = new Map<string, Control>()
  const sources = new Map(f.actors.map((a) => [a.id, a.owner]))
  const spirits = new Map<
    string,
    { first: number; last: number; casts: number; hits: number; immunes: number; loss: number }
  >()
  const targets = new Map<string, OrbTarget>()
  const orbs: LogEvent[] = []
  let nonPlayer = 0
  let end: number | undefined,
    dead = false
  const open = new Map<string, Protection>()
  for (const e of f.events) {
    const spell = id(e)
    if (players.has(e.dst) && blocks.has(spell)) {
      const key = e.dst + ':' + spell
      if (e.kind === 'buff' && !open.has(key)) {
        const w: Protection = {
          who: e.dst,
          stone: spell === 17624,
          start: e.t,
          immunes: [],
          leaks: [],
          hits: [],
        }
        protections.push(w)
        open.set(key, w)
      } else if (e.kind === 'remove') {
        const w = open.get(key)
        if (w) w.end = e.t
        open.delete(key)
      }
    }
    if (e.kind === 'death')
      for (const [key, w] of open) {
        if (w.who === e.dst) {
          w.end = e.t
          open.delete(key)
        }
      }
    if (e.t < from) continue
    if (npc(e.dst) === avatar && e.kind === 'death') {
      end = e.t
      dead = true
    }
    if (npc(e.dst) === sonya && spell === 1292836 && e.kind === 'remove') end ??= e.t
    if (npc(e.dst) === avatar && (stun.has(spell) || taunt.has(spell))) {
      const owner = sources.get(e.src)
      const by = owner && players.has(owner) ? owner : e.src
      const key = [e.dst, e.src, spell].join(':')
      if (e.kind === 'remove') {
        const cur = active.get(key)
        if (cur) cur.end = e.t
        active.delete(key)
      } else if (e.kind === 'miss' || (e.kind === 'debuff' && !e.stackDown && !active.has(key))) {
        const c: Control = {
          e,
          by,
          type: taunt.has(spell) ? 'taunt' : 'stun',
          success: e.kind === 'debuff',
          overlap: 0,
        }
        controls.push(c)
        if (c.success) active.set(key, c)
      }
    }
    // There is no SPELL_SUMMON for the small adds in a typical v22 log.
    // A swing or an incoming hit can identify one before its first sphere.
    // Only the sphere contributes to the damage and immunity columns.
    const spiritID = npc(e.src) === spirit ? e.src : npc(e.dst) === spirit ? e.dst : undefined
    if (!spiritID) continue
    const unit = spirits.get(spiritID) ?? {
      first: e.t,
      last: e.t,
      casts: 0,
      hits: 0,
      immunes: 0,
      loss: 0,
    }
    unit.last = e.t
    spirits.set(spiritID, unit)
    if (spiritID !== e.src || spell !== orb || !['cast', 'damage', 'miss'].includes(e.kind))
      continue
    if (e.kind === 'cast') {
      unit.casts++
      continue
    }
    if (!players.has(e.dst)) {
      nonPlayer++
      continue
    }
    if (!hit(e) && e.kind !== 'miss') continue
    orbs.push(e)
    let row = targets.get(e.dst)
    if (!row) {
      row = {
        who: e.dst,
        events: [],
        hits: [],
        blocks: 0,
        stones: 0,
        otherImmune: 0,
        absorbs: 0,
        avoided: 0,
        loss: 0,
      }
      targets.set(e.dst, row)
    }
    row.events.push(e)
    if (hit(e)) {
      row.hits.push(e)
      row.loss += e.amount!
      unit.hits++
      unit.loss += e.amount!
      for (const w of open.values()) (w.who === e.dst ? w.hits : w.leaks).push(e)
    } else if (immune(e)) {
      unit.immunes++
      const shields = [...open.values()].filter((w) => w.who === e.dst)
      // An immunity without a unique active aura has no certain attribution.
      if (shields.length !== 1) row.otherImmune++
      else {
        const w = shields[0]
        w.immunes.push(e)
        if (w.stone) row.stones++
        else row.blocks++
      }
    } else if (soaked(e)) row.absorbs++
    else row.avoided++
  }
  const until = end ?? f.duration
  const { covered, gaps, longest } = controlTimeline(controls, from, until)
  const loss = total(orbs)
  const immunes = orbs.filter(immune).length
  return {
    spirits: [...spirits.values()],
    orbs,
    loss,
    immunes,
    nonPlayer,
    protections: protections.filter((w) => (w.end ?? f.duration) >= from),
    targets: [...targets.values()].sort(
      (a, b) => b.loss - a.loss || b.events.length - a.events.length,
    ),
    controls,
    covered,
    gaps,
    longest,
    until,
    dead,
    ended: end != null,
    stuns: controls.filter((c) => c.type === 'stun' && c.success),
    coverage: until > from ? covered / (until - from) : 0,
  }
}

// A pull does not supply the raid assignment. Select up to two sustained
// melee/Strike targets, before the wipe, instead of guessing by class.
function tankSignals(f: Fight, players: Set<string>, from: number) {
  const boss = (e: LogEvent) => npc(e.src) === sonya
  const big = (e: LogEvent) => npc(e.src) === avatar
  const counts = new Map<string, number>()
  for (const e of f.events) {
    if (e.t >= from || !players.has(e.dst) || !boss(e)) continue
    if (swing(e) || (id(e) === strike && e.kind === 'debuff') || (id(e) === 1292753 && hit(e)))
      counts.set(e.dst, (counts.get(e.dst) ?? 0) + 1)
  }
  const candidates = [...counts]
    .filter(([, n]) => n >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([who]) => who)
  // Recover partial pulls lacking the opening phase, with two independent
  // signals: targeted for Strike/taunt AND taking boss/Avatar swings.
  if (candidates.length < 2) {
    const evidence = new Set<string>()
    for (const e of f.events) {
      if (players.has(e.dst) && boss(e) && id(e) === strike && e.kind === 'debuff')
        evidence.add(e.dst)
      if (
        players.has(e.src) &&
        [sonya, avatar].includes(npc(e.dst)) &&
        taunt.has(id(e)) &&
        e.kind === 'debuff'
      )
        evidence.add(e.src)
    }
    for (const who of evidence) {
      if (candidates.length >= 2) break
      if (
        !candidates.includes(who) &&
        f.events.some((e) => e.dst === who && swing(e) && (boss(e) || big(e)))
      )
        candidates.push(who)
    }
  }
  const statuses = new Map<string, LogEvent>()
  const windows: {
    who: string
    at: number
    end: number
    hits: LogEvent[]
    next?: LogEvent
    taunts: LogEvent[]
  }[] = []
  const deaths = f.events.filter(
    (e) => e.kind === 'death' && e.t >= from && candidates.includes(e.dst),
  )
  for (const e of f.events) {
    if (
      id(e) !== strike ||
      e.kind !== 'debuff' ||
      e.extra === '刷新' ||
      !boss(e) ||
      !players.has(e.dst) ||
      e.t < from - 14
    )
      continue
    const remove = f.events.find(
      (x) =>
        x.t >= e.t &&
        x.dst === e.dst &&
        (x.kind === 'death' || (id(x) === strike && x.kind === 'remove' && x.src === e.src)),
    )
    const end = Math.min(f.duration, e.t + 14.1, remove?.t ?? Infinity)
    if (end < from) continue
    const during = f.events.filter((x) => x.t >= e.t && x.t <= end && x.t >= from)
    const hits = during.filter((x) => x.dst === e.dst && swing(x) && (boss(x) || big(x)))
    const next = during.find((x) => boss(x) && swing(x) && x.dst !== e.dst && players.has(x.dst))
    const taunts = during.filter(
      (x) => npc(x.dst) === sonya && taunt.has(id(x)) && ['debuff', 'miss'].includes(x.kind),
    )
    windows.push({ who: e.dst, at: e.t, end, hits, next, taunts })
  }
  const recaps = deaths.map((death) => {
    const who = death.dst
    const prior = f.events.filter((e) => e.t <= death.t && e.dst === who)
    const lastDeath = prior.filter((e) => e.kind === 'death' && e !== death).at(-1)
    const rows = prior.filter((e) => e.t >= death.t - 5 && (!lastDeath || e.t > lastDeath.t))
    const damage = rows.filter(hit),
      healing = rows.filter((e) => e.kind === 'heal' && e.amount),
      shields = rows.filter((e) => e.kind === 'absorb')
    const bossHits = damage.filter((e) => boss(e) && swing(e))
    const avatarHits = damage.filter((e) => big(e) && swing(e))
    const orbHits = damage.filter((e) => npc(e.src) === spirit && id(e) === orb)
    const fatal = damage.at(-1)
    const lethal = fatal && death.t - fatal.t <= 1 ? fatal : undefined
    const last = lethal?.t ?? death.t
    const debuff = windows.find((w) => w.who === who && w.at <= last && w.end >= last - 0.08)
    const armorHits = debuff?.hits.filter((e) => damage.includes(e)) ?? []
    const spells = rows.filter(
      (e) =>
        (e.kind === 'buff' && defensive.has(id(e))) || (id(e) === strike && e.kind === 'debuff'),
    )
    statuses.clear()
    for (const e of prior) {
      if (e.t > last) break
      if (e.kind === 'death') {
        statuses.clear()
        continue
      }
      if (!defensive.has(id(e))) continue
      const key = e.src + ':' + id(e)
      if (e.kind === 'buff') statuses.set(key, e)
      if (e.kind === 'remove' && e.t < last - 0.08) statuses.delete(key)
    }
    const support = healing.filter((e) => e.t <= last && e.src !== who && e.heal !== who)
    const events = [...damage, ...healing, ...shields, ...spells].sort((a, b) => a.t - b.t)
    return {
      who,
      death,
      lethal,
      events,
      debuff,
      armorHits,
      armorBoss: armorHits.filter(boss),
      armorAvatar: armorHits.filter(big),
      orbFinal: !!lethal && orbHits.includes(lethal),
      healing: total(healing),
      absorbed: total(shields),
      damage: total(damage),
      bossHits,
      avatarHits,
      orbHits,
      orbLoss: total(orbHits),
      both: bossHits.length > 0 && avatarHits.length > 0,
      defensives: [...statuses.values()],
      lastHeal: support.at(-1),
      external: total(support),
      strikeLoss: total(damage.filter((e) => id(e) === strike)),
      meleeLoss: total([...bossHits, ...avatarHits]),
      source:
        lethal && swing(lethal)
          ? boss(lethal)
            ? 'boss'
            : big(lethal)
              ? 'avatar'
              : undefined
          : undefined,
    }
  })
  return { tanks: candidates, windows, recaps }
}

function compute(f: Fight) {
  const players = new Set(f.actors.filter((a) => a.kind === 'player').map((a) => a.id))
  const { fans, beams, volleys } = mechanics(f, players)
  const marker = f.events.find(
    (e) =>
      (e.kind === 'cast' || e.kind === 'buff') &&
      [1295565, 1292836, 1285610, 1285606].includes(id(e)) &&
      npc(e.src) === sonya,
  )
  const evidence = f.events.find(
    (e) =>
      npc(e.src) === avatar ||
      npc(e.dst) === avatar ||
      npc(e.src) === spirit ||
      npc(e.dst) === spirit,
  )
  const from = marker?.t ?? evidence?.t
  const phase =
    from == null
      ? null
      : (() => {
          const cc = orbsAndControl(f, players, from)
          const tanks = tankSignals(f, players, from)
          const cutoff = tanks.recaps[0]?.death.t ?? f.duration
          const before = cc.orbs.filter((e) => e.t <= cutoff)
          const addHits = f.events.filter(
            (e) => e.t >= from && e.t <= cc.until && e.damage && npc(e.dst) === avatar && hit(e),
          )
          const closed = cc.controls.filter((c) => c.type === 'stun' && c.success && c.end != null)
          const secondsBefore = closed.reduce(
            (n, c) => n + Math.max(0, Math.min(cutoff, c.end!) - c.e.t - c.overlap),
            0,
          )
          return {
            ...cc,
            ...tanks,
            from,
            observed: !marker,
            cutoff,
            secondsBefore,
            beforeLoss: total(before),
            beforeImmune: before.filter(immune).length,
            beforeSpirits: cc.spirits.filter((s) => s.first <= cutoff).length,
            firstAttack: addHits[0]?.t,
            avatarDamage: total(addHits),
          }
        })()
  return {
    fans,
    beams,
    volleys,
    phase,
    multi: fans.filter((w) => w.contacts.length > 1),
    repeated: beams.filter((w) => w.repeats.length),
  }
}

export function sphereBuckets(events: LogEvent[], from: number, until: number) {
  const step = Math.max(2, Math.ceil((until - from) / 60))
  const buckets = Array.from({ length: Math.max(1, Math.ceil((until - from) / step)) }, (_, i) => ({
    start: from + i * step,
    end: Math.min(until, from + (i + 1) * step),
    hits: 0,
    immune: 0,
    loss: 0,
  }))
  for (const e of events) {
    if (e.t < from || e.t > until) continue
    const b = buckets[Math.min(buckets.length - 1, Math.floor((e.t - from) / step))]
    if (immune(e)) b.immune++
    if (hit(e)) {
      b.hits++
      b.loss += e.amount!
    }
  }
  return { buckets, step }
}
export type SonyaReport = ReturnType<typeof compute>
export type SonyaPhase = NonNullable<SonyaReport['phase']>
const cache = new WeakMap<Fight, SonyaReport>()
export function sonyaReport(f: Fight) {
  if (f.encounter !== SONYA) return null
  let report = cache.get(f)
  if (!report) {
    report = compute(f)
    cache.set(f, report)
  }
  return report
}

/** Her pulls on the evening of f, whichever log holds them. Four hours without a fight end it. */
export function sonyaPulls(all: Fight[], f: Fight) {
  const evenings: Fight[][] = []
  let last = -Infinity
  for (const a of [...all].sort((a, b) => a.started.localeCompare(b.started))) {
    const start = Date.parse(a.started + 'Z')
    if (start - last > 4 * 3600000) evenings.push([])
    evenings.at(-1)!.push(a)
    last = start
  }
  const evening = evenings.find((list) => list.includes(f)) ?? []
  return evening.filter((a) => a.encounter === SONYA && a.difficulty === f.difficulty)
}

// Keep the denominator at one player per round. Two marks on the same
// player can generate two independent rays. Losing health to both once
// is different from standing in a single ray for two damage ticks.
export function ravenHistory(all: Fight[], f: Fight) {
  const team = new Set(f.actors.filter((a) => a.kind === 'player').map((a) => a.id))
  const players = new Map<
    string,
    {
      who: string
      calls: number
      rounds: number
      clean: number
      repeated: number
      loss: number
      otherHits: number
    }
  >()
  const row = (who: string) => {
    const r = players.get(who) ?? {
      who,
      calls: 0,
      rounds: 0,
      clean: 0,
      repeated: 0,
      loss: 0,
      otherHits: 0,
    }
    players.set(who, r)
    return r
  }
  for (const pull of sonyaPulls(all, f)) {
    for (const v of sonyaReport(pull)!.volleys) {
      if (!v.complete) continue
      for (const m of v.marks) {
        if (!team.has(m.who)) continue
        const r = row(m.who)
        r.calls += m.calls
        r.rounds++
        if (!m.hits.length) r.clean++
        if (m.repeated) r.repeated++
        r.loss += m.loss
      }
      for (const o of v.others) if (team.has(o.who)) row(o.who).otherHits += o.hits.length
    }
  }
  return [...players.values()].sort((a, b) => b.rounds - a.rounds || b.calls - a.calls)
}

// One observation per pull. These clues overlap. Do not count a resurrected
// tank again or stack them into a score.
export function firstTankLosses(all: Fight[], f: Fight) {
  const rows = sonyaPulls(all, f).flatMap((pull, i) => {
    const p = sonyaReport(pull)?.phase
    const d = p?.recaps[0]
    return p && d ? [{ pull, attempt: i + 1, p, d }] : []
  })
  return {
    rows,
    armor: rows.filter(({ d }) => d.armorHits.length).length,
    boss: rows.filter(({ d }) => d.armorBoss.length).length,
    avatar: rows.filter(({ d }) => d.armorAvatar.length).length,
    spheres: rows.filter(({ d }) => d.orbFinal).length,
    both: rows.filter(({ d }) => d.both).length,
  }
}
