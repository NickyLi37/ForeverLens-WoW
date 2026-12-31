import { atOrBefore, clock, type Roster } from './analysis.ts'
import { spansFor } from './auras.ts'
import { guideFor } from './guidebook.ts'
import { SONYA, sonyaReport } from './sonya.ts'
import { controlAuras } from './controlAuras.ts'
import { currentLocale, englishTerm, spellAlias } from './locale.ts'
import { abilityName, isMelee } from './abilityNames.ts'
import type { Fight, LogEvent } from './model.ts'
import { contributor, deathPacket } from './playerStats.ts'
import { trashNote } from './trash.ts'

/** Attribution follows events, never guessed team roles. See docs/REVIEW.md for thresholds. */
export type Cause = 'position' | 'interrupt' | 'spread' | 'dispel' | 'raid' | 'death'

type Pair = [string, string]
/**
 * A spell the review recognises in one encounter. Its advice is the `how` of the guide card
 * that lists the spell, so the review and the journal cannot say different things. `card`
 * names another spell on that card for an ID that sits on none. `advice` is written here
 * only where the encounter has no card for the spell.
 */
type Rule = {
  fight: number
  label: string
  min?: number
  span?: number
  /** One use of it that hits two members or more is a record: a frontal, or a burst of the boss. */
  shared?: boolean
  card?: number
  advice?: Pair
}
// Avoidable damage. `min` hits within `span` seconds count as one exposure.
const hazards: Record<number, Rule> = {
  1269532: { fight: 3349, label: 'Assimilation', span: 2.2 },
  1269877: { fight: 3349, label: 'Savage Slam' },
  1297588: { fight: 1084, label: 'Breath' },
  1294728: { fight: 3341, label: 'Starfall' },
  1297898: { fight: 3487, label: 'Inexorable Advance' },
  1297905: { fight: 3487, label: 'Overflowing Mana' },
  1305343: { fight: 3490, label: 'Shadow Pool' },
  1310753: { fight: 3490, label: 'Mark of the Raven', min: 2, span: 2.6 },
  1302846: { fight: 3491, label: 'Snowlder Toss' },
  1272606: { fight: 3340, label: 'Rain of Arrows', min: 2 },
  1263738: { fight: 3345, label: 'Rotting Spit', min: 2, span: 3.2 },
  1304936: { fight: 3491, label: 'Furious Smash' },
  1295641: { fight: 3487, label: 'Arcane Cascade', min: 2, span: 2.2 },
  1305053: { fight: 3490, label: 'Shadow Barrage' },
  1313148: { fight: 3339, label: 'Fel Fire', min: 2 },
  1291088: { fight: 3339, label: 'Boulder Toss', span: 2 },
  1271394: {
    fight: 3410,
    label: 'Blizzard',
    min: 2,
    span: 3.1,
    advice: [
      '暴风雪一出立刻离近战位；如果走不掉，先查是不是中了冰霜新星被定住，及时解控保血。',
      'Step out of melee when Blizzard starts. Check for Frost Nova roots before reviewing root breaks and healing.',
    ],
  },
  15847: { fight: 1084, label: 'Tail Sweep' },
  // The burst leaves the pool under whoever was marked, so one tick is no exposure yet.
  1292412: { fight: 3485, label: 'Wicked Discharge', min: 2 },
  // The crystal has no source in the log.
  1306262: { fight: 3484, label: 'Unstable Amethyst', min: 2 },
  // Its damage is not logged. The cast names whom Callis caught.
  1308194: { fight: 3489, label: 'Coiled Gallows' },
  21868: {
    fight: 429,
    label: 'Dust Field',
    min: 2,
    advice: [
      '灰尘力场期间非坦退开近战位，结束再回；坦克注意背墙防击退，别卡掉治疗视野。',
      'Non-tanks can step out of melee until Dust Field ends. Tanks should check knockback direction and healer line of sight.',
    ],
  },
}
/** Seconds between two hits of the same exposure at most. */
const spanOf = (id = 0) => hazards[id]?.span || 2.1
// Debuffs that have to be removed in time.
const curseTips: Record<number, Rule> = {
  1269624: { fight: 3349, label: 'Malignancy' },
  1258971: { fight: 3344, label: 'Mycosis' },
  1271351: { fight: 3341, label: 'Lunar Mark' },
  1271352: { fight: 3341, label: 'Umbral Mark' },
  1289435: { fight: 3346, label: 'Tortured Mind' },
}
// Casts that are always worth an interrupt.
const kickTips: Record<number, Rule> = {
  1269546: { fight: 3346, label: 'Shriek' },
  17274: {
    fight: 477,
    label: 'Pyroblast',
    advice: [
      '打断留给炎爆术，主断距离不够或被控时立刻喊补断接手。',
      'Reserve an interrupt for Pyroblast; call for a backup if the primary kicker is out of range or controlled.',
    ],
  },
  8398: {
    fight: 3410,
    label: 'Frostbolt Volley',
    advice: [
      '连发寒冰箭安排两人轮断，近战被冻或躲暴风雪时由远程补断。',
      'Rotate two interrupts on Frostbolt Volley; have ranged cover whenever melee are frozen or dodging Blizzard.',
    ],
  },
  15493: {
    fight: 476,
    label: 'Holy Light',
    advice: [
      '打断留给圣光术并排好补断，注意距离别漏断。',
      'Save an interrupt for Holy Light with a backup assigned, checking range and competing kicks.',
    ],
  },
}
// A carrier's debuff that hit a teammate.
const splashes: Record<number, Rule> = {
  1269557: { fight: 3346, label: 'Fractured Soul' },
  1298630: { fight: 3345, label: 'Reeking Miasma' },
  // Ticks every three seconds for as long as he carries it.
  1293537: { fight: 3483, label: 'Power Overwhelming', span: 3.3 },
  1292406: { fight: 3485, label: 'Out With a Bang' },
}
/** Seconds between two hits of one splash. Two between ticks are often some milliseconds more. */
const splashSpan = 2.2
/** Power Overwhelming hits the moment it lands and again three seconds later. Nobody is eight yards
 * away by then. */
const wayOut = 3.5
/** The bosses burst whoever they marked, six seconds later, and the log gives them the credit. Which
 * member it was is told by the mark of the same boss. */
const bangs = [1292397, 1292407]
const fuse = 6
/** Callis wraps up whom she reaches while she is fixated on him. */
const fixate = 1308207
const gallows = 1308194
/** Heaven's Wrath bursts all its marks at once. Whoever has none of them stood too close to one. */
const wrath = { mark: 1250387, burst: 1250396 }
// Shared hits need group context. Do not attribute a frontal cone to its targets.
const blasts: Record<number, Rule> = {
  1292396: { fight: SONYA, label: 'Fan of Knives' },
  18435: { fight: 1084, label: 'Flame Breath', shared: true },
  1297881: { fight: 3487, label: 'Arcane Orb' },
  1250396: { fight: 3337, label: "Heaven's Wrath" },
  // Two cones, of 60 and 45 degrees. They are for the tank alone.
  1250494: { fight: 3337, label: 'Wild Slash', shared: true },
  1322304: { fight: 3484, label: 'Crystal Breaker', shared: true },
  // Comes again and again while nobody stands in melee range.
  1293604: { fight: 3483, label: 'Violent Swell', shared: true, span: 4 },
}
// The brand drops Fel Fire under the tank for as long as he carries it. Its card tells
// him where to walk; anyone else only has to keep out of the patches.
const brand = [1290793, 1290792]
const fireNote: Pair = [
  '邪能火焰会在地上留 40 秒，绕着走，踩到马上出来。',
  'Fel Fire stays on the ground for 40 seconds. Walk around the patches and step out at once if you are in one.',
]
const tables = {
  position: hazards,
  interrupt: kickTips,
  dispel: curseTips,
  spread: splashes,
  raid: blasts,
}
/**
 * Killing blows the card does not answer. These say how to read the death, so they stay
 * here even though the spell sits on a guide card.
 */
export const deathNotes: Record<number, { fight: number; text: Pair }> = {
  // The raid-wide tick of the darkness. Its card is about leaving Shadow Barrage.
  1293002: {
    fight: 3490,
    text: [
      '暗影渐深叠其他伤害最容易减员，提前铺好持续治疗、残血开自保，赶在下一轮前抬稳团血。',
      'Check what overlapped with Deepening Shadows and plan sustained healing plus defensives before the next wave.',
    ],
  },
  // Damage on application. Quoting the decurse card here would blame a decurse nobody missed.
  1289435: {
    fight: 3346,
    text: [
      '受折磨的心智上身瞬间就会出伤，先看点名前血量和减伤覆盖，刚点就倒不能据此断定漏驱。',
      'Tortured Mind deals damage immediately on application—check pre-hit health and raid mitigation first; an instant death does not establish a missed decurse.',
    ],
  },
}
const otherSkills: Record<number, string> = {
  16104: 'Crystallize',
  16785: 'Flamebreak',
  1269555: 'Soul Rip',
  1289434: 'Madness',
  1298627: 'Reeking Miasma',
  1295764: 'Arcane Orb',
  1298674: 'Arcane Vulnerability',
  1295659: 'Runic Tempest',
  1293002: 'Deepening Shadows',
  1292396: 'Fan of Knives',
  1269603: 'Dire Laceration',
  1269185: 'Dreamfall',
  1291152: 'Prismatic Aegis',
}
export const skillName = (e: Pick<LogEvent, 'spell' | 'spellId'>, en: boolean) => {
  // The quick window asks for the Chinese name in the English interface too.
  if (!en) return abilityName(e.spell, e.spellId, currentLocale() === 'zh-TW' ? 'zh-TW' : 'zh-CN')
  const id = e.spellId || 0
  return (
    Object.values(tables).find((table) => table[id])?.[id].label ||
    otherSkills[id] ||
    (
      {
        死亡: 'Death',
        近战攻击: 'Melee',
        '演示·回响': 'Echo (demo)',
        '演示·裂地': 'Ground slam (demo)',
      } as Record<string, string>
    )[e.spell] ||
    spellAlias(e.spell, id) ||
    englishTerm(e.spell)
  )
}
export type Cast = { start: LogEvent; end: LogEvent; by?: string }
export type Control = keyof typeof controlAuras
const controls = new Map(
  (Object.entries(controlAuras) as [Control, number[]][]).flatMap(([kind, ids]) =>
    ids.map((id): [number, Control] => [id, kind]),
  ),
)
/** The aura that kept the member from getting out. `after`: seconds since it had ended. */
export type Held = { aura: LogEvent; kind: Control; after?: number }
export type Finding = {
  kind: Cause
  event: LogEvent
  // Player involved. A carrier is only identified by an explicit player source.
  focus?: string
  affected: string[]
  evidence: LogEvent[]
  hits: LogEvent[]
  deaths: LogEvent[]
  /** Set when the member could not act, apart from too few of the hits for a record. */
  held?: Held
  rotation?: Cast[]
  attempts?: LogEvent[]
  prior?: LogEvent[]
  /** A death that the member chose, to save another. */
  given?: boolean
}
const controlWords: Record<Control, Pair> = {
  fear: ['恐惧', 'Feared'],
  stun: ['击晕', 'Stunned'],
  root: ['定身', 'Rooted'],
  disorient: ['迷惑', 'Disoriented'],
  charm: ['心控', 'Mind controlled'],
}
/** What kept the member from getting out, for the evidence. */
export function heldNote({ aura, kind, after }: Held, en: boolean) {
  const name = skillName(aura, en),
    word = controlWords[kind][en ? 1 : 0]
  if (after === undefined)
    return en ? word + ' by ' + name + ' at the time' : '当时被' + name + word
  const gap = after.toFixed(1)
  return en
    ? word + ' by ' + name + ' until ' + gap + 's before the hit'
    : name + '的' + word + '刚结束 ' + gap + ' 秒'
}
type Death = ReturnType<typeof deathPacket>
const unique = <T>(xs: T[]) => [...new Set(xs)]
const sorted = (xs: LogEvent[]) => unique(xs).sort((a, b) => a.t - b.t)
const didDamage = (e: LogEvent) =>
  e.kind === 'damage' && ((e.amount || 0) > 0 || e.extra === '即死')
// Only compare fresh, recorded points. The client does not identify intent or a safe radius.
export function movementEvidence(r: Roster, i: Finding) {
  if (!i.focus || !['spread', 'position'].includes(i.kind)) return
  const points = r.actors.get(i.focus)?.samples || []
  const when = i.event.t
  const now = points[atOrBefore(points, when)]
  if (!now || when - now.t > 0.6) return
  const before = points[atOrBefore(points, when - 2)]
  const net =
    before && when - 2 - before.t <= 0.6
      ? Math.hypot(now.x - before.x, now.y - before.y)
      : undefined
  const nearby =
    i.kind === 'spread'
      ? i.affected
          .flatMap((id) => {
            const target = r.actors.get(id)?.samples || []
            const at = target[atOrBefore(target, when)]
            if (!at || when - at.t > 0.6 || Math.abs(now.t - at.t) > 0.35) return []
            return [{ id, yards: Math.hypot(now.x - at.x, now.y - at.y) }]
          })
          .sort((a, b) => a.yards - b.yards)[0]
      : undefined
  return {
    nearby,
    change: net !== undefined && net <= 38 ? { yards: net, seconds: now.t - before.t } : undefined,
  }
}
function windowEvents(f: Fight, from: number, to: number) {
  const end = atOrBefore(f.events, to)
  let i = end
  while (i >= 0 && f.events[i].t >= from) i--
  return f.events.slice(i + 1, end + 1)
}
/** The debuff out of `ids` that `who` still carried at `t`, as evidence for a finding. */
function carried(f: Fight, who: string, ids: number[], t: number) {
  for (let i = atOrBefore(f.events, t); i >= 0; i--) {
    const e = f.events[i]
    if (e.dst !== who) continue
    if (e.kind === 'death') break
    if (!ids.includes(e.spellId || 0)) continue
    if (e.kind === 'remove') break
    if (e.kind === 'debuff' && !e.extra && !e.stackDown) return [e]
  }
  return []
}
// Seconds to turn around and walk out once control ends.
const recovery = 1.5
// The end of an aura can be missing in the log. It then counts for this many seconds.
const unended = 10
/** Tells whether a player was feared, stunned, rooted, disoriented or charmed at a moment. */
function controlWatch(f: Fight, r: Roster) {
  const spans = new Map<string, { aura: LogEvent; kind: Control; end?: number }[]>()
  for (const e of f.events) {
    const mine = spans.get(e.dst)
    if (e.kind === 'death' || e.kind === 'remove') {
      for (const s of mine || [])
        if (e.kind === 'death' || e.spellId === s.aura.spellId) s.end ??= e.t
      continue
    }
    // What a victim casts on himself, like Fractured Soul, is logged as a buff.
    if ((e.kind !== 'debuff' && e.kind !== 'buff') || e.extra || e.stackDown) continue
    const kind = controls.get(e.spellId || 0)
    if (!kind || r.actors.get(e.dst)?.kind !== 'player') continue
    if (mine) mine.push({ aura: e, kind })
    else spans.set(e.dst, [{ aura: e, kind }])
  }
  return (who: string, t: number): Held | undefined => {
    let found: Held | undefined
    for (const { aura, kind, end = aura.t + unended } of spans.get(who) || []) {
      // A hit that applies the aura itself landed on someone who was still free.
      if (aura.t > t - 0.1 || t > end + recovery) continue
      const after = t > end + 0.05 ? t - end : undefined
      if (!found || found.after !== undefined) found = { aura, kind, after }
    }
    return found
  }
}
/** Fel Fire that came from the member's own Chaos Brand. */
export const branded = (i: Finding) =>
  i.evidence.some((e) => e.kind === 'debuff' && brand.includes(e.spellId || 0))
/** Whose splash it was: the source of the hits, or the marked member where the boss is named. */
export const carriersOf = (i: Finding, r: Roster) =>
  i.focus
    ? [i.focus]
    : unique(
        i.hits.flatMap((h) =>
          r.actors.get(h.src)?.kind === 'player'
            ? h.src
            : i.evidence.filter((e) => e.kind === 'debuff').map((e) => e.dst),
        ),
      )
export function visibleFinalHit(d: Death) {
  return d.last && d.death.t - d.last.t <= 1 && didDamage(d.last) ? d.last : undefined
}
/** Spells with which a member gives up his own life for another. The boss did not do it, so such a
 * death belongs to the course of the pull and never to what caused the wipe. By ID: several boss
 * mechanics are logged with the victim as their source too. */
const sacrifices = new Set([
  19752, // Divine Intervention
])
/** Behind the name of whoever died this way. */
export const sacrificeName: Pair = ['主动牺牲', 'Sacrifice']
/** The death of a member who gave up his life on purpose. */
export const isSacrifice = ({ death, entries }: Pick<Death, 'death' | 'entries'>) =>
  entries.some(
    (e) => didDamage(e) && sacrifices.has(e.spellId || 0) && death.t - e.t <= 1,
  )
/** The first death of a pull. One that a member chose stands back behind the others. */
export const firstLoss = (f: Fight, r: Roster): LogEvent | undefined =>
  r.deaths.find((e) => !isSacrifice(deathPacket(f, e))) ?? r.deaths[0]
/** When half of the group lay dead in a failed pull, and when more than half did. Whatever comes
 * after `late` is the end of the wipe and not what caused it. */
export function downfall(f: Fight, r: Roster) {
  let half = Infinity,
    most = Infinity
  if (f.result === 'wipe') {
    const dead = new Map<string, number>()
    for (const e of f.events) {
      // A soulstone or Reincarnation leaves no resurrect event. Whoever casts again is back,
      // except for a priest, who heals on for 15 seconds as a spirit.
      if (e.kind === 'cast' && e.t - (dead.get(e.src) ?? e.t) > 15.5) dead.delete(e.src)
      if (r.actors.get(e.dst)?.kind !== 'player') continue
      if (e.kind === 'resurrect') dead.delete(e.dst)
      if (e.kind === 'death') dead.set(e.dst, e.t)
      const share = dead.size > 1 ? dead.size / r.team.length : 0
      if (share >= 0.5) half = Math.min(half, e.t)
      if (share > 0.5) {
        most = e.t
        break
      }
    }
  }
  return { late: half + 0.5, most }
}
/** The last hits of these deaths by ability, the commonest one first. */
function lastHits(packets: Death[]) {
  const groups = new Map<string, LogEvent[]>()
  for (const d of packets) {
    const hit = visibleFinalHit(d)
    if (!hit) continue
    const k = String(hit.spellId || hit.spell)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(hit)
  }
  return [...groups.values()].sort((a, b) => b.length - a.length)
}
/** Of the `deaths` before half of the group was down, or of all where `half` of it never was, these
 * hits of one ability killed the most. */
export type Tally = { hits: LogEvent[]; deaths: number; half: boolean }
/** The ability that caused at least three deaths and two in five of all before the end of the
 * wipe, more than any other did. The addon goes by the same three conditions. */
function heaviest(packets: Death[], late: number): Tally | undefined {
  const early = packets.filter((d) => d.death.t <= late)
  const [first = [], second = []] = lastHits(early)
  if (first.length < 3 || 5 * first.length < 2 * early.length || first.length === second.length)
    return
  return { hits: first, deaths: early.length, half: late < Infinity }
}
/**
 * The first deaths that came close together in a failed pull, and the last hit most of them
 * share. Where they share none, `tally` is what killed the most before half of the group was down.
 */
export function collapse(f: Fight, r: Roster, all: Death[]) {
  const packets = all.filter((d) => !isSacrifice(d))
  if (f.result !== 'wipe' || !packets.length) return
  const need = Math.max(2, Math.ceil(r.team.length * 0.15))
  // Find the FIRST cluster. A late cleanup or reset is often much denser.
  let cluster: Death[] = []
  for (let i = 0; i < packets.length; i++) {
    const seen = new Set<string>()
    const batch: Death[] = []
    for (let j = i; j < packets.length && packets[j].death.t - packets[i].death.t <= 8; j++) {
      const d = packets[j]
      if (!seen.has(d.death.dst)) {
        batch.push(d)
        seen.add(d.death.dst)
      }
    }
    if (batch.length >= need) {
      cluster = batch
      break
    }
  }
  const [first = [], second = []] = lastHits(cluster)
  const common = first.length >= 2 && first.length > second.length ? first : []
  const tally = common.length ? undefined : heaviest(packets, downfall(f, r).late)
  return { first: packets[0], cluster, common, tally }
}
export type Collapse = NonNullable<ReturnType<typeof collapse>>
/** What a failed pull died to, for every page that names a cause: `count` of `of` deaths. Those of
 * the first cluster, or with `tally` of all before half of the group was down. */
export function causeOf(cause?: Collapse) {
  const { common = [], cluster = [], tally } = cause ?? {}
  if (common.length) return { hits: common, count: common.length, of: cluster.length }
  return tally && { hits: tally.hits, count: tally.hits.length, of: tally.deaths, tally }
}
/** 「半数倒下前 5 次阵亡，4 次死于」. The name of the ability follows. */
export function tallyText({ hits, deaths, half }: Tally, en: boolean) {
  if (en)
    return deaths + ' deaths ' + (half ? 'before half the group was down, ' : 'in all, ') + hits.length + ' to'
  return (half ? '半数倒下前 ' : '全场 ') + deaths + ' 次阵亡，' + hits.length + ' 次死于'
}

// Team positioning checks in both Blackrock Spire wings. Tanks can be intended
// targets, so do not consider a single hit a positioning failure.
const spire: Record<number, { spell: number | RegExp; tip: [string, string] }> = {
  269: {
    spell: /^(顺劈斩|順劈斬|Cleave)$/i,
    tip: [
      '指挥官沃恩的顺劈只给坦克吃：固定背对队伍，近战站侧后，挪位别穿正面。',
      'Face Voone away from the group. Melee should stay behind or on the flanks and avoid crossing the front during a turn.',
    ],
  },
  270: {
    spell: 16104,
    tip: [
      '烟网蛛后结晶是正面锥形控，坦克拉背对队伍，近战站背后，治疗别站坦克同侧。',
      'Crystallize stuns in front of Mother Smolderweb. Face her away from the group, keep melee behind her and healers clear of the tank’s side.',
    ],
  },
  3063: {
    spell: /^(旋风斩|旋風斬|Whirlwind)$/i,
    tip: [
      '雷德旋风斩时非坦先退开，转完再进近战，走位别穿正面。',
      'Step away from Rend during Whirlwind unless assigned to tank. Return after it ends without crossing his front.',
    ],
  },
  3068: {
    spell: 16785,
    tip: [
      '比斯巨兽火焰突变带击退，坦克背墙拉，远程治疗站远，近战退开别引旁怪。',
      'Flamebreak damages and knocks back nearby players. Tank with your back to a wall, keep ranged and healers at safe distance, and leave melee a clear escape.',
    ],
  },
}
/** Whether these hits are enough for a record by themselves. */
function suffice(kind: Cause, hits: LogEvent[]) {
  const min = (kind === 'position' && hazards[hits[0]?.spellId || 0]?.min) || 1
  let run = 0
  return hits.some((h, i) => {
    run = i && h.t - hits[i - 1].t <= spanOf(h.spellId) ? run + 1 : 1
    return run >= min
  })
}
function castRounds(f: Fight, r: Roster) {
  const active = new Map<string, LogEvent>()
  const rows = new Map<string, Cast[]>()
  for (const e of f.events) {
    if (e.kind !== 'start' && e.kind !== 'cast' && e.kind !== 'interrupt') continue
    const kick = e.kind === 'interrupt'
    const id = kick ? e.dst : e.src
    const target = r.actors.get(id)
    if (!target || !['boss', 'enemy'].includes(target.kind)) continue
    if (e.kind === 'start') {
      active.set(id, e)
      continue
    }
    const start = active.get(id)
    if (!start) continue
    const spellId = kick ? e.extraId : e.spellId,
      name = kick ? e.extra : e.spell
    if (start.spellId && spellId ? start.spellId !== spellId : start.spell !== name) continue
    active.delete(id)
    // What takes no time is no cast to stop, unless somebody did.
    if ((!kick && e.t - start.t < 0.15) || e.t - start.t > 20) continue
    const by = kick ? contributor(r, e.src) : undefined
    if (kick && !by) continue
    // Use the exact caster, avoiding accidental merging of parallel pulls or clones.
    const key = id + '|' + (start.spellId || start.spell)
    if (!rows.has(key)) rows.set(key, [])
    rows.get(key)!.push({ start, end: e, by })
  }
  return [...rows.values()].filter(
    (rounds) =>
      rounds.some((c) => c.by) || kickTips[rounds[0].start.spellId || 0]?.fight === f.encounter,
  )
}
function interruptAttempts(f: Fight, r: Roster, start: LogEvent, cast: LogEvent) {
  // Only display possible attempts explicitly targeting this caster. Do not infer a cooldown.
  const tools = new Set([
    72, 1766, 1767, 1768, 1769, 2139, 6552, 6554, 19647, 8042, 8044, 8045, 8046, 10412, 10413,
    10414,
  ])
  for (const e of r.tools)
    if (e.kind === 'interrupt' && contributor(r, e.src) && e.spellId) tools.add(e.spellId)
  return windowEvents(f, start.t, cast.t).filter(
    (e) =>
      e.dst === cast.src &&
      contributor(r, e.src) &&
      tools.has(e.spellId || 0) &&
      (e.kind === 'cast' || e.kind === 'miss'),
  )
}

export function reviewFight(f: Fight, r: Roster) {
  const packets = r.deaths.map((e) => deathPacket(f, e))
  const last = new Map<LogEvent, LogEvent>()
  for (const d of packets) {
    const h = visibleFinalHit(d)
    if (h) last.set(h, d.death)
  }
  let issues: Finding[] = []
  function add(
    kind: Cause,
    event: LogEvent,
    focus: string | undefined,
    hits: LogEvent[],
    more: LogEvent[] = [],
    other: Partial<Finding> = {},
  ) {
    const deaths = unique(hits.map((e) => last.get(e)).filter((d): d is LogEvent => !!d))
    const evidence = sorted([...more, ...hits, ...deaths, event])
    const row: Finding = {
      kind,
      event,
      focus,
      affected: unique(hits.map((h) => h.dst)),
      evidence,
      hits,
      deaths,
      ...other,
    }
    issues.push(row)
    return row
  }
  const kicks = castRounds(f, r)
  for (const rotation of kicks)
    for (const { start, end, by } of rotation) {
      if (by) continue
      const effects = windowEvents(f, end.t, end.t + 1).filter(
        (e) =>
          e.src === end.src &&
          (didDamage(e) || e.kind === 'interrupt') &&
          e.spellId === end.spellId &&
          e.spell === end.spell &&
          r.actors.get(e.dst)?.kind === 'player',
      )
      const attempts = interruptAttempts(f, r, start, end)
      const hits = effects.filter(didDamage)
      add(
        'interrupt',
        end,
        undefined,
        hits,
        [start, ...attempts, ...effects.filter((e) => e.kind === 'interrupt')],
        { rotation, attempts, affected: unique(effects.map((e) => e.dst)) },
      )
    }
  const exposure = new Map<string, LogEvent[]>()
  const pending = new Map<string, LogEvent>()
  const bursts: LogEvent[][] = []
  const spireRule = spire[f.encounter]
  const shared: LogEvent[][] = []
  const splash = new Map<string, LogEvent[]>()
  const player = (id: string) => r.actors.get(id)?.kind === 'player'
  for (const e of f.events) {
    const id = e.spellId || 0
    if (!player(e.dst)) continue
    const matchesSpire =
      spireRule &&
      (typeof spireRule.spell === 'number'
        ? e.spellId === spireRule.spell
        : spireRule.spell.test(e.spell))
    const blast = blasts[id]?.shared && blasts[id].fight === f.encounter ? blasts[id] : undefined
    if (
      (matchesSpire || blast) &&
      r.isBoss(e.src) &&
      (f.encounter === 270 ? !e.stackDown && e.kind === 'debuff' && !e.extra : didDamage(e))
    ) {
      const batch = shared.at(-1)
      if (
        !batch ||
        e.src !== batch[0].src ||
        e.spellId !== batch[0].spellId ||
        (blast?.span ? e.t - batch.at(-1)!.t > blast.span : e.t - batch[0].t > 0.25)
      )
        shared.push([e])
      else batch.push(e)
    }
    if (!e.stackDown && e.kind === 'debuff' && id === 1289435) pending.set(e.dst, e)
    if (!e.stackDown && e.kind === 'debuff' && f.encounter === 3346 && id === 1289434) {
      const applied = pending.get(e.dst)
      if (applied && e.t - applied.t >= 8 && e.t - applied.t <= 16) {
        const intervened = windowEvents(f, applied.t, e.t).some(
          (x) =>
            x.dst === e.dst &&
            ((x.kind === 'dispel' && (x.extraId === 1289435 || x.extra === applied.spell)) ||
              x.kind === 'death' ||
              (x.kind === 'remove' && x.spellId === 1289435 && x.t < e.t - 0.2)),
        )
        if (!intervened) add('dispel', applied, e.dst, [], [e], { affected: [e.dst] })
      }
    }
    if (f.encounter === 3489 && id === gallows && e.kind === 'cast') {
      const gaze = windowEvents(f, e.t - 25, e.t).filter(
        (x) => x.dst === e.dst && x.kind === 'debuff' && x.spellId === fixate,
      )
      add('position', e, e.dst, [e], gaze.slice(-1))
    }
    if (!didDamage(e)) continue
    if (f.encounter === 3487 && id === 1297881) {
      const group = bursts[bursts.length - 1]
      if (!group || e.t - group[0].t > 0.25) bursts.push([e])
      else group.push(e)
    }
    // This pool's periodic damage is logged as a self hit. Merely getting
    // the aura, or being named as a source of boss healing, is not a hit.
    const pool = f.encounter === 3349 && id === 1269532 && e.src === e.dst
    // Mark of the Raven needs separate volleys for simultaneous effigies.
    if (
      id !== 1310753 &&
      hazards[id]?.fight === f.encounter &&
      (pool || (e.src !== e.dst && !player(e.src)))
    ) {
      const key = e.dst + '|' + id
      const bucket = exposure.get(key)
      const prev = bucket?.at(-1)
      if (!bucket || !prev || e.t - prev.t > spanOf(id)) exposure.set(key, [e])
      else bucket.push(e)
      const rows = exposure.get(key)!
      if (rows.length === (hazards[id].min || 1))
        add(
          'position',
          rows[0],
          e.dst,
          rows,
          id === 1313148 ? carried(f, e.dst, brand, rows[0].t) : [],
        )
    }
    if (e.src !== e.dst && player(e.src) && splashes[id]?.fight === f.encounter) {
      const key = e.src + '|' + id
      const group = splash.get(key)
      const power = id === 1293537 ? carried(f, e.src, [id], e.t) : []
      if (power.length && e.t - power[0].t < wayOut) continue
      if (!group || e.t - group.at(-1)!.t > (splashes[id].span ?? splashSpan)) {
        const aura = [1269555, 1286298, 1286299]
        const prior = power.length
          ? power
          : id === 1298630
            ? // Miasma stays until it is washed off, however long that takes.
              carried(f, e.src, [1298627], e.t)
            : windowEvents(f, e.t - 8, e.t).filter(
                (x) =>
                  x.dst === e.src &&
                  !x.stackDown &&
                  x.kind === 'debuff' &&
                  aura.includes(x.spellId || 0),
              )
        const row = [e]
        add('spread', e, e.src, row, prior)
        splash.set(key, row)
      } else group.push(e)
    }
  }
  // Bursts of a mark that the log gives to the boss.
  const landed = (from: number, to: number, spell: number) =>
    windowEvents(f, from, to).filter((e) => e.spellId === spell && player(e.dst) && didDamage(e))
  const marked = (ids: number[]) =>
    f.events.filter(
      (e) =>
        e.kind === 'debuff' &&
        ids.includes(e.spellId || 0) &&
        !e.extra &&
        !e.stackDown &&
        player(e.dst),
    )
  if (f.encounter === 3485)
    for (const mark of marked(bangs)) {
      const at = mark.t + fuse
      const hits = landed(at - 0.35, at + 0.35, 1292406).filter(
        (e) => e.src === mark.src && e.dst !== mark.dst,
      )
      if (hits.length) add('spread', hits[0], mark.dst, hits, [mark])
    }
  if (f.encounter === 3337) {
    const marks = marked([wrath.mark])
    // All marks of one cast land and burst together.
    for (const [i, mark] of marks.entries()) {
      if (i && mark.t - marks[i - 1].t <= 1) continue
      const round = marks.filter((e) => e.t >= mark.t && e.t - mark.t <= 1)
      const at = mark.t + fuse
      const own = new Set(round.map((e) => e.dst))
      const hits = landed(at - 0.35, at + 1.35, wrath.burst).filter((e) => !own.has(e.dst))
      if (hits.length) add('raid', hits[0], undefined, hits, round)
    }
  }
  const sonya = sonyaReport(f)
  if (sonya) {
    for (const wave of sonya.multi) add('raid', wave.hits[0], undefined, wave.hits)
    for (const beam of sonya.repeated) {
      for (const who of beam.repeats) {
        const hits = beam.hits.filter((e) => e.dst === who && didDamage(e))
        add('position', hits[0], who, hits)
      }
    }
  }
  // Hits can grow as later pulses arrive. Finalize after all groups have closed.
  const heldAt = controlWatch(f, r)
  issues = issues.flatMap((issue) => {
    if (issue.kind !== 'position' && issue.kind !== 'spread') return issue
    const before = issue.evidence.filter((e) => e.kind === 'debuff')
    const close = (hits: LogEvent[], held?: Held): Finding => {
      const deaths = unique(hits.flatMap((h) => last.get(h) || []))
      return {
        ...issue,
        event: hits[0],
        affected: unique(hits.map((h) => h.dst)),
        evidence: sorted([...before, ...hits, ...deaths, ...(held ? [held.aura] : [])]),
        hits,
        deaths,
        held,
      }
    }
    const held = new Map<LogEvent, Held>()
    for (const h of issue.hits) {
      const by = heldAt(issue.focus!, h.t)
      if (by) held.set(h, by)
    }
    const [first] = held.values()
    const free = issue.hits.filter((h) => !held.has(h))
    // The hits he took while he could act stay with him if they are enough for a record. The
    // others get one of their own.
    return first && suffice(issue.kind, free)
      ? [close(free), close([...held.keys()], first)]
      : close(issue.hits, first)
  })
  for (const group of shared) {
    if (unique(group.map((e) => e.dst)).length >= 2) add('raid', group[0], undefined, group)
  }
  for (const [i, hits] of bursts.entries()) {
    if (hits.length < 2) continue
    const t = hits[0].t
    const prior = windowEvents(
      f,
      Math.max(t - 10, (bursts[i - 1]?.[0]?.t ?? -1) + 0.25),
      t + 0.05,
    ).filter(
      (e) =>
        player(e.dst) &&
        e.src === hits[0].src &&
        e.spellId === 1295764 &&
        (e.kind === 'damage' || e.kind === 'miss'),
    )
    // Only highlight high impact detonations, never flag the interceptor as at fault.
    if (prior.length < 4 || hits.some((h) => last.has(h)))
      add('raid', hits[0], undefined, hits, prior, { prior })
  }
  for (const d of packets) {
    const h = visibleFinalHit(d)
    if (h && curseTips[h.spellId || 0]?.fight === f.encounter && h.spellId !== 1289435) {
      // Malignancy can kill on the fifth tick, twelve seconds after the
      // application. Keep the ordinary death summary at eight seconds.
      const entries = windowEvents(
        f,
        Math.max(0, d.death.t - (h.spellId === 1269624 ? 16 : 8)),
        d.death.t,
      ).filter((e) => e.dst === h.dst)
      const begin = entries
        .filter((e) => e.kind === 'debuff' && !e.extra && !e.stackDown && e.spellId === h.spellId)
        .at(-1)
      if (
        begin &&
        h.t - begin.t >= 1 &&
        !entries.some(
          (e) =>
            e.t >= begin.t &&
            ((e.kind === 'dispel' && (e.extraId === h.spellId || e.extra === h.spell)) ||
              (e.kind === 'death' && e !== d.death) ||
              e.kind === 'resurrect' ||
              // v22 can remove the aura a millisecond before the lethal tick.
              (e.kind === 'remove' && e.spellId === h.spellId && e.t < h.t - 0.2)),
        )
      ) {
        const hits = entries.filter(
          (e) => e.spellId === h.spellId && e.t >= begin.t && didDamage(e),
        )
        add('dispel', begin, h.dst, hits)
      }
    }
    const useful = d.entries.filter(
      (e) => e.kind === 'damage' || e.kind === 'heal' || e.kind === 'absorb' || e.kind === 'dispel',
    )
    add('death', d.death, d.death.dst, [], useful, {
      deaths: [d.death],
      affected: [d.death.dst],
      ...(isSacrifice(d) && { given: true }),
    })
  }
  issues.sort((a, b) => a.event.t - b.event.t)
  const cause = collapse(f, r, packets)
  const important =
    causeOf(cause)?.hits ?? cause?.cluster.flatMap((d) => visibleFinalHit(d) || []) ?? []
  const lead =
    issues.find((row) => row.hits.some((h) => important.includes(h))) ||
    issues.find((row) => row.kind === 'death' && important.some((h) => row.evidence.includes(h))) ||
    issues.find((row) => row.kind !== 'death' && row.deaths.length) ||
    issues.find((row) => row.kind !== 'death') ||
    issues.find((row) => !row.given)
  return { issues, cause, packets, kicks, lead }
}

/** A guide card quoted as advice: where it is in the journal and what it is called. */
export type AdviceCard = { encounter: number; index: number; name: Pair }
type Advice = { text: Pair; card?: AdviceCard }
/** The guide card that lists `spell` for this encounter. A spell sits on one card at most. */
export function cardFor(encounter: number, spell?: number) {
  const cards = guideFor(encounter)?.mechanics
  const index = spell && cards ? cards.findIndex((m) => m.ids?.includes(spell)) : -1
  return index < 0 ? undefined : { encounter, index, card: cards![index] }
}
/** The card behind a rule: by its alias when it has one, otherwise by the spell itself. */
export function ruleCard(rule: Pick<Rule, 'fight' | 'card'>, spell: number) {
  return cardFor(rule.fight, rule.card ?? spell)
}
const cite = (found: ReturnType<typeof cardFor>): Advice | undefined =>
  found && {
    text: found.card.how,
    card: { encounter: found.encounter, index: found.index, name: found.card.name },
  }
/** Trash is answered by its instance, also when it runs into a boss fight. */
const answer = (f: Fight, e: LogEvent): Advice | undefined => {
  const plain = isMelee(e.spellId, e.spell)
  const note = trashNote(f.mapId, e.spellId, plain ? Number(e.src.split('-')[5]) : undefined)
  return note && { text: note.how }
}
const quote = (rule: Rule, spell: number): Advice | undefined =>
  cite(ruleCard(rule, spell)) || (rule.advice && { text: rule.advice })
/** Every spell with its own advice and where that advice comes from. Read by the tests. */
export function adviceSources() {
  return Object.entries(tables).flatMap(([kind, table]) =>
    Object.entries(table).map(([key, rule]) => ({
      kind: kind as Cause,
      spell: +key,
      fight: rule.fight,
      label: rule.label,
      alias: rule.card,
      card: ruleCard(rule, +key)?.card,
      literal: rule.advice,
    })),
  )
}
// Without a rule or a guide card there is nothing worth saying.
const none: Pair = ['', '']
function advise(issue: Finding, f: Fight): Advice {
  const { event: e, kind } = issue
  const id = e.spellId || 0
  const known = (table: Record<number, Rule>, spell = id) =>
    table[spell]?.fight === f.encounter ? quote(table[spell], spell) : undefined
  if (kind === 'position' && id === 1313148 && issue.focus && !branded(issue))
    return { text: fireNote }
  if (kind === 'position') return known(hazards) || { text: none }
  if (kind === 'spread') return known(splashes) || { text: none }
  if (kind === 'interrupt')
    return (
      known(kickTips) ||
      // Not a listed kick, yet the guide has a card for this very cast.
      cite(cardFor(f.encounter, id)) ||
      answer(f, e) || {
        text: [
          '本场曾成功打断同一目标的这项技能。',
          'This spell was interrupted on the same enemy in this pull.',
        ],
      }
    )
  if (kind === 'raid')
    return spire[f.encounter]
      ? { text: spire[f.encounter].tip }
      : known(blasts) || { text: none }
  if (kind === 'dispel') return known(curseTips) || { text: none }
  const h = issue.evidence.filter(didDamage).at(-1),
    skill = h?.spellId || 0
  if (h && e.t - h.t <= 1) {
    if (deathNotes[skill]?.fight === f.encounter) return { text: deathNotes[skill].text }
    // Dying takes the brand off, now and then just before the lethal tick.
    if (skill === 1313148 && !carried(f, e.dst, brand, h.t - 0.2).length) return { text: fireNote }
    return (
      known(hazards, skill) ||
      known(curseTips, skill) ||
      known(kickTips, skill) ||
      cite(cardFor(f.encounter, skill)) ||
      answer(f, h) || { text: none }
    )
  }
  return { text: none }
}
/**
 * What the log shows about a death by melee: since when the enemy had been on this member, who
 * had it before, and which debuffs the tanks trade for were still on. Empty for any other death.
 */
export function meleeNote(issue: Finding, f: Fight, r: Roster, en: boolean) {
  const hit = issue.kind === 'death' ? issue.evidence.filter(didDamage).at(-1) : undefined
  const hostile = (id: string) => ['boss', 'enemy'].includes(r.actors.get(id)?.kind ?? '')
  if (!hit || issue.event.t - hit.t > 1 || !isMelee(hit.spellId, hit.spell) || !hostile(hit.src))
    return ''
  // A dodged swing names the target as well as a hit does.
  const swings = windowEvents(f, 0, hit.t).filter(
    (e) =>
      e.src === hit.src &&
      (e.kind === 'damage' || e.kind === 'miss') &&
      isMelee(e.spellId, e.spell),
  )
  const other = swings.filter((e) => e.dst !== hit.dst).at(-1)
  const turn = (other ? swings[swings.indexOf(other) + 1] : swings[0]) ?? hit
  const fell =
    other && windowEvents(f, other.t, turn.t).find((e) => e.kind === 'death' && e.dst === other.dst)
  const trades = guideFor(f.encounter)?.mechanics?.filter((m) => m.tags?.includes('swap'))
  const load = spansFor(f).flatMap(({ aura, begin, first, last, changes }) => {
    if (aura !== 'debuff' || begin.dst !== hit.dst || first > hit.t || last < hit.t - 0.2) return []
    const stacks = changes?.filter((c) => c.time <= hit.t).at(-1)?.stacks ?? 1
    const traded = trades?.some((m) => m.ids?.includes(begin.spellId || 0))
    return traded || (stacks > 1 && hostile(begin.src)) ? { begin, stacks } : []
  })
  const who = r.name(hit.dst),
    foe = r.name(hit.src),
    before = other && r.name(other.dst),
    since = clock(turn.t)
  const debuffs = load
    .sort((a, b) => b.stacks - a.stacks)
    .slice(0, 2)
    .map(({ begin, stacks }) =>
      en
        ? skillName(begin, en) + (stacks > 1 ? ' ×' + stacks : '')
        : '「' + skillName(begin, en) + '」' + (stacks > 1 ? stacks + ' 层' : ''),
    )
  if (en)
    return (
      (fell
        ? foe + ' turned to ' + who + ' at ' + since + ', after ' + before + ' died at ' + clock(fell.t)
        : foe + ' had been on ' + who + ' since ' + since) +
      (before && !fell ? ', on ' + before + ' before that' : '') +
      '.' +
      (debuffs.length ? ' ' + who + ' still carried ' + debuffs.join(' and ') + '.' : '')
    )
  return (
    (fell
      ? before + ' ' + clock(fell.t) + ' 阵亡后，' + foe + ' ' + since + ' 起攻击 ' + who
      : foe + ' ' + since + ' 起攻击 ' + who) +
    (before && !fell ? '，此前攻击 ' + before : '') +
    '。' +
    (debuffs.length ? '阵亡时身上还有' + debuffs.join('和') + '。' : '')
  )
}
/** How to improve. A guide card's own words wherever one covers the spell. */
export function adviceFor(issue: Finding, f: Fight, en: boolean) {
  return advise(issue, f).text[en ? 1 : 0]
}
/** The guide card `adviceFor` quotes for this finding, if it quotes one. */
export function adviceCard(issue: Finding, f: Fight) {
  return advise(issue, f).card
}
/**
 * The advice as plain text for copied reminders and exports. It names the card when the
 * card is filed under another ability than the one the finding is titled with.
 */
export function adviceText(issue: Finding, f: Fight, en: boolean) {
  const { text, card } = advise(issue, f)
  const name = card && (card.name[en ? 1 : 0] || card.name[0])
  // A death is titled with the hit that killed, as the review and the brief show it.
  const subject =
    (issue.kind === 'death' && issue.evidence.filter((x) => x.kind === 'damage').at(-1)) ||
    issue.event
  // Cards are written in Simplified Chinese, whatever the interface shows.
  const title = en ? skillName(subject, true) : abilityName(subject.spell, subject.spellId, 'zh-CN')
  if (!name || name === title) return text[en ? 1 : 0]
  return text[en ? 1 : 0] + (en ? ' (Guide card: ' + name + ')' : '（技能卡：' + name + '）')
}
