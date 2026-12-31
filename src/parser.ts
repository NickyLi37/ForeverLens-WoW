import type { Actor, EventKind, Fight, LogEvent, ManaGain, Parsed, Sample } from './model.ts'
import { autoShots, holyPriest, spiritTime, strays } from './model.ts'
import { LogError, logProblems } from './logProblems.ts'
import {
  canUseItem,
  flaskSeconds,
  isFlask,
  isFlaskActivation,
  prepSeconds,
} from './supplyCatalog.ts'

// WoW Infinite, log version 22. Indices in this file include the event type at [0].
const damageTypes = new Set([
  'SPELL_DAMAGE',
  'SPELL_PERIODIC_DAMAGE',
  'RANGE_DAMAGE',
  'DAMAGE_SHIELD',
  'DAMAGE_SPLIT',
  'ENVIRONMENTAL_DAMAGE',
  'SWING_DAMAGE',
  'SWING_DAMAGE_LANDED',
])
const kinds = new Map<string, EventKind>([
  ['SPELL_HEAL', 'heal'],
  ['SPELL_PERIODIC_HEAL', 'heal'],
  ['SPELL_CAST_SUCCESS', 'cast'],
  ['SPELL_CAST_START', 'start'],
  ['SPELL_INTERRUPT', 'interrupt'],
  ['SPELL_DISPEL', 'dispel'],
  ['SPELL_STOLEN', 'dispel'],
  ['SPELL_RESURRECT', 'resurrect'],
  ['UNIT_DIED', 'death'],
  ['SPELL_AURA_REMOVED', 'remove'],
  ['SPELL_AURA_BROKEN', 'remove'],
  ['SPELL_AURA_BROKEN_SPELL', 'remove'],
])
const missed = new Map(
  Object.entries({
    ABSORB: '吸收',
    DODGE: '躲闪',
    BLOCK: '格挡',
    PARRY: '招架',
    MISS: '未命中',
    IMMUNE: '免疫',
    RESIST: '抵抗',
    REFLECT: '反射',
    EVADE: '闪避',
  }),
)
// Some zhCN encounter names differ from the actual unit names.
const aliases = new Map([
  [3403, '监工雷克斯'],
  [3451, '霸主莫格'],
  [3453, '战争驯兽师阿什卡'],
])
// Confirmed v22 NPC IDs. The encounter label may be a group name or a title.
// Keep lookalike summons (for example the priestess's mirror images) separate.
const encounterUnits = new Map<number, number[]>([
  [243, [9034, 9035, 9036, 9037, 9038, 9039, 9040]], // 黑铁七贤
  [450, [3976, 3977]], // 莫格莱尼与怀特迈恩
  [478, [10812, 10813]], // 巴纳扎尔 / 大十字军战士达索汉
  [548, [6906, 6907, 6908]], // 失踪的矮人: Baelog, Eric "The Swift", Olaf
  [1084, [10184]], // 奥妮克希亚
  [3063, [10429, 10339]], // 雷德·黑手与盖斯
  [3760, [16101, 16102]], // 亚雷恩和索托斯
  [3478, [260202]], // 不死守护者, led by Deathless Marrow
  [3499, [253218, 261811]], // 暴掠龙猎手: Izha'Rel, Tor'Rel
  [3484, [259907]], // 阿梅斯拉克斯
  [3491, [259867]], // 寒嚎
  [3486, [259904]], // 长者纠爪
  [3489, [259902, 271308]], // 恐网者卡利斯、织巢者阿拉克丝
  [3483, [259866]], // 悲伤之井
  [3485, [259905, 259906]], // 萨亚德的折磨
  [3487, [259911]], // 德利纳尔·歌木
  [3488, [259913]], // 翁布里诺斯
  [3490, [259912]], // 索尼娅·暗影之谷
  [3337, [249790]], // 班达拉尔
  [3338, [250070]], // 老暮暗潜伏者
  [3345, [250075]], // 深渊者加拉里斯 (Vehicle)
  [3346, [250077]], // 卡斯里斯
  [3344, [250076]], // 腐朽古树
  [3339, [250080, 250081, 261790]], // 迷时军团
  [3340, [257638, 250071]], // 希尔维斯翠丝与风暴怨灵
  [3341, [249787]], // 月蚀女祭司
  [3342, [253861, 250073, 254160, 254161]], // 阿拉罗的复苏
  [3343, [250074]], // 追踪者静风
  [3347, [250082, 250083, 250084, 250085]], // 荆棘议会
  [3348, [250078]], // 缚梦者尼苏斯
  [3349, [250079]], // 荒野之王
])
// One boss that changes its shape. Its unit keeps the first number and falls under it.
const shifters = new Set([478])
const raidZones = new Map([
  [2981, '海加尔峰'],
  [3052, '深穴'],
])
// Instance maps of the catalog. The client can write difficulty 0 on entry and fill it in
// with the first boss. Anywhere else 0 means a city or the open world.
export const instanceMaps = new Set([
  33, 34, 36, 43, 47, 48, 70, 90, 109, 129, 189, 209, 229, 230, 249, 289, 329, 349, 389, 429, 2959,
  2970, 2974, 2981, 2994, 2998, 2999, 3001, 3039, 3052, 3065,
])
const PACK_GAP = 10000
// A boss may leave the fight for a while, and the game may write late.
const REST = 180000
const TAIL = 100
// The last deaths of a wipe can be written well after its end marker.
const LATE = 3000
// Ground effects and missiles of a dead boss still land for a moment. After that it is up again.
const AFTERMATH = 3000
const acts = new Set<EventKind>(['cast', 'start', 'damage', 'miss'])
const SAME_HIT = 0.150001 // 150 ms plus floating-point tolerance
const NIGHT_GAP = 4 * 3600000
const isPlayer = (id: string) => id.startsWith('Player-')
const guid = (s: string) => (!s || s === 'nil' || s === '0000000000000000' ? '' : s)
const inGroup = (flags: number) => Boolean(flags & 0x7) // mine, party or raid
const hostile = (flags: number) => Boolean(flags & 0x40)
const isNpc = (id: string) => id.startsWith('Creature-') || id.startsWith('Vehicle-')
const isFoe = (id: string, flags: number) =>
  hostile(flags) || (isNpc(id) && !inGroup(flags) && !(flags & 0x10))
// The log writes every creature as neutral that the recorder's client does not see at the moment.
const isNeutral = (id: string, flags: number) => isNpc(id) && (flags & 0x27) === 0x20

/** Keep commas and doubled quotes inside names. COMBATANT_INFO has its own nested tail. */
function csv(row: string): string[] {
  const result: string[] = []
  let i = 0
  while (i < row.length) {
    if (row[i] === '"') {
      let value = ''
      for (;;) {
        const end = row.indexOf('"', i + 1)
        if (end < 0) return []
        value += row.slice(i + 1, end)
        i = end + 1
        if (row[i] !== '"') break
        value += '"'
      }
      result.push(value)
      i++
    } else {
      const end = row.indexOf(',', i)
      if (end < 0) {
        result.push(row.slice(i))
        break
      }
      result.push(row.slice(i, end))
      i = end + 1
    }
  }
  return result
}

// Treat the logged date as wall time. UTC arithmetic avoids browser time-zone and DST shifts.
// The player's UTC offset follows the milliseconds without a space: .1238 in China, .123-5 in
// New York and .1235.5 in India.
const timestamp =
  /^\uFEFF?(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d\d):(\d\d)\.(\d{1,3})[\d.+-]*\s+/
function readTime(m: RegExpExecArray) {
  return Date.UTC(+m[3], +m[1] - 1, +m[2], +m[4], +m[5], +m[6], +m[7].padEnd(3, '0'))
}
/** The UTC offset in hours, if the line has one. */
function readOffset(m: RegExpExecArray) {
  const hours = parseFloat(m[0].slice(m[0].indexOf('.') + 1 + m[7].length))
  return Math.abs(hours) <= 14 ? hours : NaN
}

const stretch = (from: number, to: number) => ({
  from: new Date(from).toISOString().slice(0, -1),
  to: new Date(to).toISOString().slice(0, -1),
})

type Row = {
  time: number
  src: string
  dst: string
  srcName: string
  dstName: string
  srcFlags: number
  dstFlags: number
  snapId?: string
  snap?: Omit<Sample, 't'>
  event?: Omit<LogEvent, 't'>
  castFailed?: { src: string; dst: string; spell: string; spellId?: number; extra?: string }
  mana?: Omit<ManaGain, 't'>
  restore?: Omit<NonNullable<Fight['restores']>[number], 't'>
  /** What a shield took of this hit. Only used to find its SPELL_ABSORBED row. */
  absorbed?: number
  swing: boolean
  landed: boolean
}

function decode(f: string[], time: number, owners: Map<string, string>): Row | undefined {
  const type = f[0]
  const src = guid(f[1]),
    dst = guid(f[5])
  const row: Row = {
    time,
    src,
    dst,
    srcName: f[2],
    dstName: f[6],
    srcFlags: +f[3],
    dstFlags: +f[7],
    swing: type === 'SWING_DAMAGE',
    landed: type === 'SWING_DAMAGE_LANDED',
  }
  if (type === 'SPELL_SUMMON') {
    if (src && dst && !isPlayer(dst)) owners.set(dst, src)
    if (f[10]) {
      row.event = {
        src,
        dst,
        kind: 'summon',
        spell: f[10],
        ...(+f[9] > 0 ? { spellId: +f[9] } : {}),
      }
    }
    return row
  }
  if (type === 'SPELL_CAST_FAILED') {
    if (src && f[10]) {
      row.castFailed = {
        src,
        dst,
        spell: f[10],
        ...(+f[9] > 0 ? { spellId: +f[9] } : {}),
        ...(f[12] && f[12] !== 'nil' ? { extra: f[12] } : {}),
      }
    }
    return row
  }
  // The last field is 1 for feign death. Keep its aura and cast, not a fatality.
  if (type === 'UNIT_DIED' && f[9] === '1') return row
  if (type === 'SPELL_INSTAKILL' && f[10]) {
    // No HP delta is reported. Provide evidence for death review without
    // inventing damage or creating an additional UNIT_DIED event.
    row.event = { src, dst, kind: 'damage', spell: f[10], spellId: +f[9], extra: '即死', amount: 0 }
    return row
  }
  if (type === 'SPELL_ABSORBED') {
    // A spell hit has a three-field spell prefix before the shield caster.
    // The shield amount is a separate event and must never inflate healing.
    const base = /^[1-9]\d*$/.test(f[9]) ? 12 : 9
    const amount = +f[base + 7]
    if (!f[base + 5] || !Number.isFinite(amount) || amount < 0) return
    const spell = base === 12 ? f[10] : '近战攻击'
    if (!isPlayer(dst) && isFoe(dst, row.dstFlags)) {
      // An enemy shield is part of the target. Credit the attacker, not whoever cast it.
      row.event = {
        src,
        dst,
        kind: 'damage',
        amount,
        shield: amount,
        spell,
        ...(base === 12 ? { spellId: +f[9] } : {}),
        extra: f[base + 5],
        extraId: +f[base + 4],
        ...(f[base + 9] === '1' ? { crit: true } : {}),
      }
      return row
    }
    row.src = guid(f[base])
    row.srcName = f[base + 1]
    row.srcFlags = +f[base + 2]
    row.event = {
      src: row.src,
      dst,
      kind: 'absorb',
      amount,
      spell: f[base + 5],
      spellId: +f[base + 4],
      extra: spell,
    }
    return row
  }
  const env = type === 'ENVIRONMENTAL_DAMAGE'
  const melee = type.startsWith('SWING_')
  let i = melee || env ? 9 : 12
  // The 19-field advanced block describes exactly one GUID, sometimes the attacker
  // and sometimes the target. Its owner is also useful before a pull begins.
  if (f.length >= i + 19 && (f[i] === src || f[i] === dst) && guid(f[i])) {
    const id = f[i],
      owner = guid(f[i + 1])
    if (owner && id !== owner && !isPlayer(id)) owners.set(id, owner)
    const hp = +f[i + 2],
      max = +f[i + 3],
      x = +f[i + 14],
      y = +f[i + 15],
      facing = +f[i + 17]
    if (max > 0 && hp >= 0 && [hp, max, x, y, facing].every(Number.isFinite)) {
      row.snapId = id
      row.snap = { x, y, hp, max, facing }
      if (isPlayer(id)) {
        // An empty resource or current value must not synthesize a zero
        // mana sample followed by a large apparent gain. Multi-resource
        // frames use pipe-delimited lists; prefer mana (0) when present.
        const rTypes = f[i + 10].split('|')
        const rPowers = f[i + 11].split('|')
        const rCaps = f[i + 12].split('|')
        let ri = rTypes.indexOf('0')
        if (ri < 0) ri = 0
        if (
          rTypes.length === rPowers.length &&
          rTypes.length === rCaps.length &&
          /^\d+$/.test(rTypes[ri]) &&
          /^\d+(?:\.\d+)?$/.test(rPowers[ri]) &&
          /^\d+(?:\.\d+)?$/.test(rCaps[ri]) &&
          +rCaps[ri] > 0 &&
          Number.isFinite(+rCaps[ri]) &&
          Number.isFinite(+rPowers[ri])
        )
          Object.assign(row.snap, {
            resource: +rTypes[ri],
            power: +rPowers[ri],
            cap: +rCaps[ri],
          })
        if (+f[i + 18] > 0) row.snap.level = +f[i + 18]
      }
    }
    i += 19
  }
  if ((type === 'SPELL_LEECH' || type === 'SPELL_PERIODIC_LEECH') && isPlayer(src)) {
    const spellId = +f[9],
      power = +f[i + 1],
      gained = +f[i + 2]
    if (
      Number.isSafeInteger(spellId) &&
      spellId > 0 &&
      spellId <= 2147483647 &&
      /^\d+$/.test(f[i + 1]) &&
      /^\d+(?:\.\d+)?$/.test(f[i + 2]) &&
      power === 0 &&
      gained > 0 &&
      gained <= 2147483647
    ) {
      row.mana = {
        src,
        dst: src,
        spellId,
        spell: f[10] && f[10] !== 'nil' ? f[10] : '#' + spellId,
        amount: gained,
        waste: 0,
        ...(type === 'SPELL_PERIODIC_LEECH' ? { periodic: true } : {}),
      }
    }
    return row
  }
  if ((type === 'SPELL_ENERGIZE' || type === 'SPELL_PERIODIC_ENERGIZE') && isPlayer(dst)) {
    // v22 records the gained amount and the discarded amount separately.
    const spellId = +f[9],
      amount = +f[i],
      waste = +f[i + 1],
      power = +f[i + 2]
    if (
      Number.isSafeInteger(spellId) && spellId > 0 && spellId <= 2147483647 &&
      /^\d+(?:\.\d+)?$/.test(f[i]) && /^\d+(?:\.\d+)?$/.test(f[i + 1]) &&
      /^\d+$/.test(f[i + 2]) && Number.isSafeInteger(power) &&
      amount <= 2147483647 && waste <= 2147483647
    ) {
      if (power === 0 && (amount || waste)) {
        row.mana = {
          src, dst, spellId, spell: f[10] && f[10] !== 'nil' ? f[10] : '#' + spellId,
          amount, waste, ...(type === 'SPELL_PERIODIC_ENERGIZE' ? { periodic: true } : {}),
        }
      }
      // A blessing, totem or HoT-like tick is never evidence of drinking a potion.
      if (type === 'SPELL_ENERGIZE' && (!src || src === dst) && canUseItem(spellId) && !isFlask(spellId))
        row.restore = { who: dst, spell: spellId, amount, waste, power }
    }
    return row
  }
  let kind = damageTypes.has(type) ? ('damage' as const) : kinds.get(type)
  if (type.endsWith('_MISSED')) kind = 'miss'
  if (
    type === 'SPELL_AURA_APPLIED' ||
    type === 'SPELL_AURA_APPLIED_DOSE' ||
    type === 'SPELL_AURA_REMOVED_DOSE' ||
    type === 'SPELL_AURA_REFRESH'
  ) {
    kind = f[12] === 'DEBUFF' ? 'debuff' : 'buff'
  }
  if (!kind) return row
  const spell = melee ? '近战攻击' : env ? f[i++] : kind === 'death' ? '死亡' : f[10]
  if (!spell) return
  const e: Omit<LogEvent, 't'> = { src, dst, kind, spell }
  if (kind === 'remove' || kind === 'buff' || kind === 'debuff') {
    const aura = f[type === 'SPELL_AURA_BROKEN_SPELL' ? 15 : 12]
    if (aura === 'BUFF' || aura === 'DEBUFF') e.aura = aura === 'BUFF' ? 'buff' : 'debuff'
  }
  if (type.includes('_PERIODIC_')) e.periodic = true
  if (kind === 'damage') {
    if (+f[i + 1] > 0) e.raw = +f[i + 1]
    if (+f[i + 4] > 0) e.resisted = +f[i + 4]
    if (+f[i + 5] > 0) e.blocked = +f[i + 5]
    if (+f[i + 6] > 0) row.absorbed = +f[i + 6]
  }
  if (!melee && !env && kind !== 'death' && +f[9] > 0) e.spellId = +f[9]
  if (kind === 'damage' || kind === 'heal') {
    // amount, unmitigated/original amount, overkill/overheal. Absorb is separate.
    const amount = +f[i],
      excess = Math.max(0, +f[i + 2])
    if (!Number.isFinite(amount) || !Number.isFinite(excess) || amount < 0) return
    e.amount = Math.max(0, amount - excess)
    if (excess) e.excess = excess
    if (f[i + (kind === 'heal' ? 4 : 7)] === '1') e.crit = true
  } else if (kind === 'interrupt' || kind === 'dispel') {
    e.extra = f[13]
    if (+f[12] > 0) e.extraId = +f[12]
    if (f[15] === 'BUFF' || f[15] === 'DEBUFF') e.aura = f[15] === 'BUFF' ? 'buff' : 'debuff'
  } else if (kind === 'miss') {
    e.extra = missed.get(f[i]) ?? f[i]
    if (f[i] === 'ABSORB') row.absorbed = +f[i + 2]
  } else if (type === 'SPELL_AURA_APPLIED_DOSE' || type === 'SPELL_AURA_REMOVED_DOSE') {
    if (type === 'SPELL_AURA_REMOVED_DOSE') e.stackDown = true
    if (/^\d+$/.test(f[13])) e.extra = f[13] + (e.stackDown ? ' 层 · 降层' : ' 层')
  } else if (type === 'SPELL_AURA_REFRESH') e.extra = '刷新'
  else if (type === 'SPELL_AURA_REMOVED' && /^\d+$/.test(f[13])) e.left = +f[13]
  row.event = e
  return row
}

type Flask = NonNullable<Actor['flaskAtPull']>
type Prepared = { who: string; spell: number; time: number; end?: number }

// Some v22 builds omit the Natural flasks from COMBATANT_INFO entirely.
// Keep a cast (use) independent from an observed aura (possible coverage).
// Durations are capped at the original cast even if zoning emits APPLIED
// repeatedly. Absolute milliseconds here, relative seconds in the saved fight.
function flaskHistory() {
  const active = new Map<string, Flask & { activation?: number }>()
  const casts = new Map<string, { spell: number; time: number }>()
  const lifetime = flaskSeconds * 1000
  function observe(
    who: string,
    spell: number,
    time: number,
    origin: Flask['origin'],
    caster?: string,
  ) {
    const cast = casts.get(who)
    const previous = active.get(who)
    if (cast && cast.spell !== spell) casts.delete(who)
    const until =
      cast?.spell === spell
        ? cast.time + lifetime
        : previous?.spell === spell
          ? previous.until
          : time + lifetime
    // A pull marker and snapshot can land between an activation and the
    // matching successful cast. Keep that packet time only in parser state.
    const activation =
      origin === 'aura' ? time : previous?.spell === spell ? previous.activation : undefined
    active.set(who, { spell, seen: time, origin, until, caster, activation })
  }
  function record(e: Omit<LogEvent, 't'>, time: number) {
    const { kind, src, dst, spellId: spell } = e
    if (kind === 'dispel' && e.aura === 'buff' && isFlask(e.extraId)) {
      if (active.get(dst)?.spell === e.extraId) active.delete(dst)
      if (casts.get(dst)?.spell === e.extraId) casts.delete(dst)
      return
    }
    if (!spell || !isFlask(spell)) return
    if (kind === 'cast' && isPlayer(src) && (!dst || dst === src)) {
      const previous = active.get(src)
      if (previous && previous.spell !== spell) active.delete(src)
      // An APPLIED or REFRESH packet can precede CAST_SUCCESS by a few ms.
      else if (
        previous?.activation != null &&
        previous.activation <= time &&
        time - previous.activation <= 750
      )
        active.set(src, { ...previous, until: time + lifetime })
      casts.set(src, { spell, time })
    } else if (isPlayer(dst) && kind === 'remove' && e.aura !== 'debuff') {
      if (active.get(dst)?.spell === spell) active.delete(dst)
      if (casts.get(dst)?.spell === spell) casts.delete(dst)
    } else if (kind === 'buff' && isPlayer(dst) && isFlaskActivation(e))
      observe(dst, spell, time, 'aura', src)
  }
  function atPull(time: number) {
    const evidence = new Map<string, Flask>()
    for (const [who, item] of active) {
      if (item.seen > time || item.until <= time) continue
      evidence.set(who, {
        spell: item.spell,
        origin: item.origin,
        caster: item.caster,
        seen: (item.seen - time) / 1000,
        until: (item.until - time) / 1000,
      })
    }
    return evidence
  }
  function clear() {
    active.clear()
    casts.clear()
  }
  return { observe, record, atPull, clear }
}

type Pull = {
  fight: Fight
  recorder?: string | null
  start: number
  byId: Map<string, Actor>
  roster: Set<string>
  hostileUnits: Set<string>
  /** Pets and guardians of the group, and whether the client marks them as its own player's. */
  pets: Map<string, boolean>
  fatalHits: Map<string, number[]>
  /** Priests who act on as a spirit at the end of the pull, and when each was hit fatally. */
  awaitingDeaths?: Map<string, number>
  /** A wipe with no pull after it yet. A member who still stood may die within the next seconds. */
  late?: boolean
  openCasts: Map<string, { spellId?: number; spell: string; t: number }>
  melee: Map<string, { source: LogEvent[]; landed: LogEvent[] }>
  absorbed: Map<LogEvent, number>
  flasks: Map<string, Flask>
  prep: Map<string, NonNullable<Actor['prep']>>
  lastHit: number
  hits: number
  /** A boss of this encounter has traded blows with the group. */
  engaged?: boolean
  bosses: Set<string>
  /** When each boss was seen to fall, in log time. Infinity while it stands. */
  falls: Map<string, number>
  /** When the last of them fell. Infinity while one stands or has yet to show up. */
  fell: number
  /** Enemies fought while a boss stood. */
  met: Set<string>
  end?: number
}

function actor(p: Pull, id: string, name: string, flags: number) {
  const player = isPlayer(id)
  const enemy = isFoe(id, flags)
  // A hostile add spawned by a debuff may carry a player's owner GUID.
  // Keep pets/guardians distinct from hostile NPCs (e.g. 破碎之魂).
  if (isNpc(id) && hostile(flags) && !inGroup(flags) && !(flags & 0x3000)) p.hostileUnits.add(id)
  if (!player && inGroup(flags) && !hostile(flags) && flags & 0x3000)
    p.pets.set(id, Boolean(flags & 0x1))
  let a = p.byId.get(id)
  const known = a?.name
  if (!a) {
    a = {
      id,
      name: name && name !== 'nil' ? name : '未知单位',
      samples: [],
      kind:
        player && inGroup(flags)
          ? 'player'
          : id.startsWith('Pet-')
            ? 'pet'
            : enemy
              ? 'enemy'
              : 'other',
    }
    p.byId.set(id, a)
  } else {
    if (name && name !== 'nil') a.name = name
    if (player && inGroup(flags)) a.kind = 'player'
    else if (a.kind === 'other' && enemy) a.kind = 'enemy'
  }
  if (a.name !== known && isNpc(id) && isBoss(p.fight, a.name, id)) p.bosses.add(id)
  return a
}

function identifyRecorder(p: Pull, id: string, flags: number) {
  // Real event headers only. COMBATANT_INFO synthesizes group membership,
  // and player-controlled pets are also marked mine.
  if (p.recorder === null || (flags & 7) !== 1 || !isPlayer(id) || hostile(flags)) return
  p.recorder = p.recorder === undefined || p.recorder === id ? id : null
}
function record(p: Pull, row: Row) {
  const t = Math.max(0, (Math.min(p.end ?? row.time, row.time) - p.start) / 1000)
  identifyRecorder(p, row.src, row.srcFlags)
  identifyRecorder(p, row.dst, row.dstFlags)
  if (row.src) actor(p, row.src, row.srcName, row.srcFlags)
  if (row.dst) actor(p, row.dst, row.dstName, row.dstFlags)
  if (row.snap && row.snapId) {
    const samples = p.byId.get(row.snapId)!.samples
    const sample = { t, ...row.snap }
    if (samples.length && samples[samples.length - 1].t === t) {
      const prev = samples[samples.length - 1]
      if (sample.power == null && prev.power != null) {
        sample.resource = prev.resource
        sample.power = prev.power
        sample.cap = prev.cap
      } else if (sample.power != null && p.fight.mana) {
        for (let idx = p.fight.mana.length - 1; idx >= 0 && p.fight.mana[idx].t === t; idx--)
          if (p.fight.mana[idx].dst === row.snapId) delete p.fight.mana[idx].afterSnap
      }
      samples[samples.length - 1] = sample
    } else samples.push(sample)
    p.fight.advanced = true
  }
  if (row.restore) (p.fight.restores ??= []).push({ t, ...row.restore })
  if (row.mana) {
    const lastSnap = p.byId.get(row.mana.dst)?.samples.at(-1)
    const afterSnap =
      (row.snapId !== row.mana.dst || row.snap?.power == null) &&
      lastSnap != null && lastSnap.t === t && lastSnap.power != null
    p.fight.mana!.push({ t, ...row.mana, ...(afterSnap ? { afterSnap: true } : {}) })
  }
  if (row.castFailed) {
    const active = p.openCasts.get(row.castFailed.src)
    if (
      active &&
      t - active.t <= 15 &&
      (row.castFailed.spellId
        ? active.spellId === row.castFailed.spellId
        : active.spell === row.castFailed.spell)
    ) {
      p.openCasts.delete(row.castFailed.src)
      p.fight.events.push({
        t,
        kind: 'failed',
        src: row.castFailed.src,
        dst: row.castFailed.dst,
        spell: row.castFailed.spell,
        ...(row.castFailed.spellId ? { spellId: row.castFailed.spellId } : {}),
        ...(row.castFailed.extra ? { extra: row.castFailed.extra } : {}),
      })
    }
    return
  }
  if (!row.event) return
  if (row.event.kind === 'start' && row.src) {
    // An auto shot has a bar of its own, which leaves the aimed shot beside it open.
    if (!autoShots.has(row.event.spellId ?? 0))
      p.openCasts.set(row.src, { spellId: row.event.spellId, spell: row.event.spell, t })
  } else if (row.event.kind === 'cast' && row.src) {
    // An unrelated instant ability can succeed while a cast is still pending.
    const active = p.openCasts.get(row.src)
    if (active && (active.spellId && row.event.spellId
      ? active.spellId === row.event.spellId
      : active.spell === row.event.spell)) p.openCasts.delete(row.src)
  } else if ((row.event.kind === 'interrupt' || row.event.kind === 'death') && row.dst) {
    p.openCasts.delete(row.dst)
  }
  if (
    isPlayer(row.dst) &&
    row.event.kind === 'damage' &&
    (row.event.extra === '即死' || (row.event.excess ?? 0) > 0 ||
      (row.snapId === row.dst && row.snap?.hp === 0))
  ) {
    const times = p.fatalHits.get(row.dst) ?? []
    if (times.at(-1) !== t) times.push(t)
    p.fatalHits.set(row.dst, times)
  }
  const event = { t, ...row.event }
  // Keep the raw instant for a killing blow after ENCOUNTER_END. Its
  // replay time is clipped here but another open pull sees the same hit.
  if (p.end != null && row.time > p.end && event.kind === 'damage')
    event.loggedAt = (row.time - p.start) / 1000
  p.fight.events.push(event)
  if (row.absorbed && !isPlayer(row.dst)) p.absorbed.set(event, row.absorbed)
  if (row.swing || row.landed) {
    const key = row.src + '>' + row.dst
    const pair = p.melee.get(key) ?? { source: [], landed: [] }
    if (row.swing) pair.source.push(event)
    else pair.landed.push(event)
    p.melee.set(key, pair)
  }
}

// The v22 source and target streams can each disappear mid-fight. Match
// individual hits in either order, preferring the target's damage after
// mitigation. Keep the original order of unmatched swings at the same time
// as a death. A single landed packet cannot suppress an entire dual wield.
function reconcileMelee(p: Pull) {
  const f = p.fight
  const mirrored = new Set<LogEvent>()
  let fallback = 0,
    hasLanded = false
  for (const pair of p.melee.values()) {
    const source = pair.source.filter((e) => e.t <= f.duration).sort((a, b) => a.t - b.t)
    const landed = pair.landed.filter((e) => e.t <= f.duration).sort((a, b) => a.t - b.t)
    hasLanded ||= landed.length > 0
    fallback += source.length
    if (!landed.length || !source.length) continue
    const consumed = new Set<LogEvent>()
    // Match equal amounts first. Hits close together may have the same
    // timestamp, but only one hand may have a visible landed record.
    for (const exact of [true, false]) {
      let left = 0
      for (const hit of landed) {
        if (consumed.has(hit)) continue
        while (left < source.length && source[left].t < hit.t - SAME_HIT) left++
        let match: LogEvent | undefined
        for (let i = left; i < source.length && source[i].t <= hit.t + SAME_HIT; i++) {
          const e = source[i]
          if (mirrored.has(e) || (exact && hit.amount !== e.amount)) continue
          if (!match || Math.abs(e.t - hit.t) < Math.abs(match.t - hit.t)) match = e
        }
        if (match) {
          mirrored.add(match)
          consumed.add(hit)
          fallback--
        }
      }
    }
  }
  if (fallback && hasLanded) f.meleeFallback = fallback
  if (mirrored.size) f.events = f.events.filter((e) => !mirrored.has(e))
}

// A hit on an enemy shield is logged twice: the part the shield took in its own
// row, and the rest as damage, or as a miss when nothing got through. Fold the
// first into the damage so one hit counts once. The miss only tells a tick apart.
function reconcileShields(p: Pull) {
  const f = p.fight
  const key = (e: LogEvent) => [e.src, e.dst, e.spellId ?? e.spell].join('>')
  const rows = new Map<string, LogEvent[]>()
  for (const e of f.events) {
    if (!p.absorbed.has(e)) continue
    const same = rows.get(key(e))
    if (same) same.push(e)
    else rows.set(key(e), [e])
  }
  const folded = new Set<LogEvent>()
  for (const e of f.events) {
    if (!e.shield) continue
    let match: LogEvent | undefined
    for (const x of rows.get(key(e)) ?? []) {
      const away = Math.abs(x.t - e.t)
      // Some shields log one point more in their own row. A hit that is folded already has no value.
      if (!(Math.abs(p.absorbed.get(x)! - e.shield) <= 1) || away > SAME_HIT) continue
      if (!match || (x.kind === match.kind ? away < Math.abs(match.t - e.t) : x.kind === 'damage'))
        match = x
    }
    if (!match) continue
    p.absorbed.delete(match)
    if (match.kind === 'miss') {
      if (match.periodic) e.periodic = true
      continue
    }
    match.amount = (match.amount ?? 0) + e.shield
    match.shield = e.shield
    match.extra = e.extra
    match.extraId = e.extraId
    folded.add(e)
  }
  if (folded.size) f.events = f.events.filter((e) => !folded.has(e))
}

function ownerOf(id: string, owners: Map<string, string>) {
  for (let depth = 0; depth < 8; depth++) {
    if (isPlayer(id)) return id
    const parent = owners.get(id)
    if (!parent) break
    id = parent
  }
}

const npcOf = (id: string) => Number(id.split('-')[5])
function isBoss(f: Fight, name: string, id: string) {
  const npcIds = encounterUnits.get(f.encounter)
  const npc = npcIds && npcOf(id)
  if (npc && npcIds) return npcIds.includes(npc)
  return f.name === name || aliases.get(f.encounter) === name
}

// Some encounters have no unit of their name. Then the enemies with the most health stand for its
// bosses. The members of a council are about equally strong, and what they summon is far weaker.
function strongest(units: Iterable<Actor>) {
  const health = new Map<Actor, number>()
  for (const a of units)
    if (a.kind === 'enemy') health.set(a, a.samples.reduce((max, s) => Math.max(max, s.max), 0))
  const most = Math.max(0, ...health.values())
  return [...health].flatMap(([a, max]) => (max > 0 && max * 2 >= most ? [a] : []))
}

/** Whether a hit or a death just after a kill belongs to the boss. */
function isSlain(p: Pull, name: string, id: string) {
  if (isBoss(p.fight, name, id)) return true
  for (const a of p.byId.values()) if (isBoss(p.fight, a.name, a.id)) return false
  return strongest(p.byId.values()).some((a) => a.id === id)
}

// A priest can have one marker at the fatal hit and another as the spirit
// ends, or only the latter. Correct only when the hit is explicit in the log.
// Do not infer a death from missing samples or from inactivity alone.
function reconcileDeaths(p: Pull, specs?: Map<string, number>) {
  const lastDeath = new Map<string, LogEvent>()
  const f = p.fight
  f.events = f.events.filter((e) => {
    if (e.kind === 'resurrect') lastDeath.delete(e.dst)
    if (e.kind !== 'death' || (p.byId.get(e.dst)?.spec ?? specs?.get(e.dst)) !== holyPriest) return true
    const marked = lastDeath.get(e.dst)
    const prior = marked?.t
    const lastHit = p.fatalHits
      .get(e.dst)
      ?.filter((t) => t <= e.t && Math.round((e.t - t) * 1000) <= spiritTime)
      .at(-1)
    if (prior != null && Math.round((e.t - prior) * 1000) <= spiritTime && (lastHit == null || lastHit <= prior)) {
      marked!.loggedAt = e.t
      return false
    }
    if (lastHit != null && e.t - lastHit > 0.2 && (prior == null || lastHit > prior)) {
      e.loggedAt = e.t
      e.t = lastHit
      e.extra = '按归零或即死事件定位'
    }
    lastDeath.set(e.dst, e)
    return true
  })
  f.events.sort((a, b) => a.t - b.t)
}

// The priest may still be in spirit form at ENCOUNTER_END. Keep just the
// last unresolved fatal hit. A resurrection or an earlier death settles it.
function waitForPriest(p: Pull, end: number, specs?: Map<string, number>) {
  for (const [id, times] of p.fatalHits) {
    if ((p.byId.get(id)?.spec ?? specs?.get(id)) !== holyPriest) continue
    const t = times.at(-1)!
    const age = end - p.start - Math.round(t * 1000)
    if (age < 0 || age > spiritTime) continue
    if (p.fight.events.some((e) => e.dst === id && e.t >= t &&
      (e.kind === 'death' || e.kind === 'resurrect'))) continue
    ;(p.awaitingDeaths ??= new Map()).set(id, t)
  }
}

/** The pull itself is complete. Only the last deaths of a wipe can still follow. */
const settled = (p: Pull, time: number) => time > p.end! + TAIL && !p.awaitingDeaths?.size
/** Whether the death of a member belongs to the wipe that ended a moment ago. */
function diedWith(p: Pull, id: string, time: number) {
  if (!p.late || time > p.end! + LATE || !isPlayer(id)) return false
  if (p.roster.size ? !p.roster.has(id) : !p.byId.has(id)) return false
  const own = p.fight.events.filter(
    (e) => e.dst === id && (e.kind === 'death' || e.kind === 'resurrect'),
  )
  return own.at(-1)?.kind !== 'death'
}

function fought(p: Pull, row: Row, blow: boolean) {
  if (blow) p.hits++
  if (blow || (row.event?.kind === 'death' && row.time - p.lastHit <= TAIL)) p.lastHit = row.time
}

function mark(p: Pull, id: string, fell: number) {
  p.falls.set(id, fell)
  const { encounter } = p.fight
  const seen = [...p.falls.keys()].map(npcOf)
  const absent = encounterUnits.get(encounter)?.some((n) => !seen.includes(n))
  p.fell = absent && !shifters.has(encounter) ? Infinity : Math.max(...p.falls.values())
}

// Follows which bosses stand. One left over from an earlier pull only sheds its auras.
function watch(p: Pull, { time, event, srcFlags }: Row, contact: boolean) {
  if (!event || event.kind === 'remove') return
  const { kind, src, dst, periodic } = event
  if (contact && !encounterUnits.has(p.fight.encounter)) {
    // Nobody listed the bosses of this encounter. An enemy that goes on fighting long after the
    // named one fell may be another of them. One that is met only then is not.
    const foe = inGroup(srcFlags) ? dst : src
    if (p.fell === Infinity) p.met.add(foe)
    else if (time - p.fell > PACK_GAP && p.met.has(foe)) p.bosses.add(foe)
  }
  if (p.bosses.has(dst)) {
    const fell = p.falls.get(dst)
    if (kind === 'death') mark(p, dst, time)
    else if (fell === undefined || kind === 'resurrect') mark(p, dst, Infinity)
    // The killing blow can be written after the death. A later one means the boss is up again.
    else if (kind === 'damage' && time > fell) mark(p, dst, time - fell > TAIL ? Infinity : time)
  }
  if (p.bosses.has(src)) {
    const fell = p.falls.get(src)
    if (fell === undefined || (time - fell > AFTERMATH && !periodic && acts.has(kind)))
      mark(p, src, Infinity)
  }
}

/** Whether a pull may have ended by now without an end marker. */
const over = (p: Pull, time: number) => time - p.lastHit > PACK_GAP || time - p.fell > TAIL

// After a silence, or once its bosses fell, only a boss carries the pull on. Any other blow
// may be trash on the way back.
function carries(p: Pull, { event, src, dst, time }: Row, contact: boolean) {
  if (event?.kind !== 'damage') return false
  if (p.falls.get(src) === Infinity || p.falls.get(dst) === Infinity) return (p.engaged = true)
  return contact && (!p.engaged || !over(p, time))
}

function complete(
  p: Pull,
  end: number,
  owners: Map<string, string>,
  names: Map<string, string>,
  specs: Map<string, number>,
  /** The bosses of the pulls before. */
  former: Set<string>,
) {
  const f = p.fight
  const pack = f.result === 'pack'
  f.duration = Math.max(0, (end - p.start) / 1000)
  const fatal =
    pack &&
    f.events.some(
      (e) => e.kind === 'death' && e.t <= f.duration && p.byId.get(e.dst)?.kind === 'player',
    )
  const brief = f.duration < 4 || p.hits < 4
  // However short, it counts when a member died in it.
  if (pack && brief && !fatal) return
  reconcileMelee(p)
  reconcileShields(p)
  f.events = f.events.filter((e) => e.t <= f.duration).sort((a, b) => a.t - b.t)
  if (f.restores) f.restores = f.restores.filter((e) => e.t <= f.duration)
  if (f.mana) f.mana = f.mana.filter((e) => e.t <= f.duration).sort((a, b) => a.t - b.t)
  if (p.fatalHits.size) reconcileDeaths(p, specs)
  if (f.markers)
    f.markers = f.markers.filter((m) => m.t <= f.duration && (m.end == null || m.end > m.t))
  const units = p.byId
  const mine =
    p.recorder && (!p.roster.size || p.roster.has(p.recorder)) ? p.recorder : undefined
  // Without an end marker the pull goes on recording. Who was met only after it is not part of it.
  const met = f.encounter && !p.end ? new Set(f.events.flatMap((e) => [e.src, e.dst])) : undefined
  for (const a of units.values()) {
    if (isPlayer(a.id)) {
      if (names.has(a.id)) a.name = names.get(a.id)!
      if (p.roster.size && !p.roster.has(a.id)) a.kind = 'other'
      if (a.kind === 'player') {
        const flask = p.flasks.get(a.id)
        const prep = p.prep.get(a.id)
        if (flask) a.flaskAtPull = flask
        if (prep) a.prep = prep
      }
    } else {
      const own = p.pets.get(a.id)
      const owner =
        ownerOf(a.id, owners) ?? (own === undefined ? undefined : own && mine ? mine : strays)
      if (owner && !p.hostileUnits.has(a.id)) {
        a.owner = owner
        a.kind = 'pet'
      } else if (!pack && isBoss(f, a.name, a.id)) a.kind = 'boss'
    }
    a.samples = a.samples.filter((s) => s.t <= f.duration).sort((a, b) => a.t - b.t)
    if (met && !isPlayer(a.id) && !a.samples.length && !met.has(a.id)) continue
    f.actors.push(a)
  }
  if (f.actors.some((a) => a.owner === strays))
    f.actors.push({ id: strays, name: '未归属宠物', kind: 'pet', samples: [] })
  if (mine && units.get(mine)?.kind === 'player') f.recorder = mine
  const bosses = f.actors.filter((a) => a.kind === 'boss')
  if (bosses.length > 1) {
    // After a reset the old GUID can still emit aura removals. Do not put this
    // stale instance next to an active boss, but retain genuine same-name units.
    const active = new Set<string>()
    for (const e of f.events)
      if (e.kind !== 'remove') {
        active.add(e.src)
        active.add(e.dst)
      }
    if (bosses.some((a) => a.samples.length || active.has(a.id))) {
      for (const a of bosses) if (!a.samples.length && !active.has(a.id)) a.kind = 'other'
    }
  }
  if (!pack && !bosses.length)
    for (const a of strongest(f.actors)) {
      a.kind = 'boss'
      f.guessed = true
    }
  const team = (a?: Actor) =>
    a?.kind === 'player'
      ? a.id
      : a?.owner === strays || (a?.owner && units.get(a.owner)?.kind === 'player')
        ? a.owner
        : undefined
  const struck = new Map<Actor, number>()
  const strikers = new Map<Actor, number>()
  const count = (foes: Map<Actor, number>, a: Actor, amount = 0) =>
    foes.set(a, (foes.get(a) ?? 0) + amount)
  // Resolve ownership after the pull. Its first explicit snapshot can arrive after a pet's hit.
  for (const e of f.events) {
    const src = units.get(e.src),
      dst = units.get(e.dst)
    const credit = team(src)
    if (e.kind === 'damage') {
      if (dst?.kind === 'player') e.taken = dst.id
      if (credit && dst && (dst.kind === 'enemy' || dst.kind === 'boss')) e.damage = credit
      // The last members that a boss kills after its pull are no trash fight.
      if (pack && e.damage && dst && !(brief && former.has(dst.id))) count(struck, dst, e.amount)
      if (fatal && e.taken && src?.kind === 'enemy' && !former.has(src.id))
        count(strikers, src, e.amount)
    }
    if (e.kind === 'heal' && credit && team(dst)) e.heal = credit
  }
  if (pack) {
    // Where nobody struck back, those who killed the member give the title.
    const foes = [struck, strikers].find((list) => [...list.values()].some((n) => n > 0))
    if (!foes) return
    // The title also shows while names are hidden. A mind-controlled member never gives it.
    const [target] = [...foes].sort((a, b) => b[1] - a[1]).filter(([a]) => !isPlayer(a.id))
    f.name =
      (target ? target[0].name : '其他玩家') +
      (foes.size > 1 ? ' 等 ' + foes.size + ' 个目标' : '')
    f.size = f.actors.filter((a) => a.kind === 'player').length
  }
  return f
}

/** Stateful line parser for browser workers. No filesystem or network dependencies. */
export function createParser(file: string, onEnd?: (id: string) => void) {
  const result: Parsed = { fights: [], lines: 0, warnings: [], version: 0 }
  const recordings: NonNullable<Parsed['recordings']> = []
  const open = new Map<number, Pull>()
  const pending: Pull[] = []
  // Disk writes can pause immediately after ENCOUNTER_END. Publish a copy
  // after an idle period but keep the unmodified pull until log time moves
  // past its tail. A late killing blow or a late death corrects the same fight.
  // An open pull that rests is published the same way, and corrected if it goes on.
  const published = new WeakSet<Pull>()
  const flasks = flaskHistory()
  let prepared: Prepared[] = []
  const markers = new Map<number, { map: number; x: number; y: number }>()
  const names = new Map<string, string>(),
    specs = new Map<string, number>(),
    owners = new Map<string, string>(),
    former = new Set<string>()
  // GUIDs and realm-qualified names repeat in nearly every line. Copy them once
  // so retained substrings do not pin whole input buffers in the worker.
  const strings = new Map<string, string>()
  function intern(s: string) {
    const match = strings.get(s)
    if (match !== undefined) return match
    const detached = s.split('').join('')
    if (strings.size < 32768) strings.set(detached, detached)
    return detached
  }
  let pack: Pull | undefined
  // Trash fought while a pull without an end marker may be over. It counts once that pull does.
  const aside: Pull[] = []
  let zone = '未知区域',
    mapId = 0,
    difficulty = 0,
    last = 0,
    since = 0,
    offset = NaN,
    invalid = 0,
    afterZone = false,
    overlap = false,
    rewound = false

  const inside = () => difficulty > 0 || instanceMaps.has(mapId)
  function running(time: number) {
    for (const p of open.values()) if (!over(p, time)) return true
    return false
  }
  /** Whether a fight that is going on has seen this unit before. */
  const met = (id: string) => [pack, ...open.values()].some((p) => p?.byId.has(id))
  const unpublished = (pulls: Iterable<Pull>) => [...pulls].filter((p) => !published.has(p)).length
  function begin(time: number, id = 0, name = '', level = difficulty, size = 0, map = mapId): Pull {
    const started = new Date(time).toISOString().slice(0, -1)
    const area = raidZones.get(map) || zone
    const visible = [...markers].filter(([, m]) => m.map === map)
    const prep: Pull['prep'] = new Map()
    if (id) {
      // Attribute each out-of-combat use only to the next boss. Attach it to
      // observed players on close, even if no COMBATANT_INFO block arrived.
      for (const v of prepared) {
        const t = (v.time - time) / 1000
        // At a shared millisecond the line order relative to ENCOUNTER_START
        // distinguishes preparation from a zero-second in-combat cast.
        if (t > 0 || t < -prepSeconds(v.spell)) continue
        const list = prep.get(v.who) ?? []
        if (!list.some((x) => x.t === t && x.spell === v.spell))
          list.push({
            t,
            spell: v.spell,
            ...(v.end != null && v.end <= time ? { end: (v.end - time) / 1000 } : {}),
          })
        prep.set(v.who, list)
      }
      prepared.length = 0
    }
    return {
      start: time,
      flasks: flasks.atPull(time),
      prep,
      byId: new Map(),
      roster: new Set(),
      hostileUnits: new Set(),
      pets: new Map(),
      fatalHits: new Map(),
      openCasts: new Map(),
      lastHit: time,
      hits: 0,
      bosses: new Set(),
      falls: new Map(),
      fell: Infinity,
      met: new Set(),
      melee: new Map(),
      absorbed: new Map(),
      fight: {
        file,
        id: [file, started, id, result.lines].join('|'),
        encounter: id,
        zone: area,
        mapId: map,
        ...(area !== zone && zone !== '未知区域' ? { subzone: zone } : {}),
        ...(visible.length
          ? { markers: visible.map(([icon, m]) => ({ t: 0, icon, x: m.x, y: m.y })) }
          : {}),
        name,
        started,
        difficulty: level,
        size,
        result: id ? 'partial' : 'pack',
        actors: [],
        events: [],
        mana: [],
        duration: 0,
        advanced: false,
      },
    }
  }
  function close(p: Pull, end: number) {
    if (published.has(p)) return
    if (p.fight.encounter && !p.end) {
      // No end marker was written. The pull was over when its last boss fell, or else with
      // the last blow, however much later the next marker comes.
      if (p.fell < Infinity) {
        end = p.fell
        p.fight.result = 'kill'
        p.fight.inferred = true
      } else if (p.hits) end = p.lastHit
    }
    const fight = complete(p, end, owners, names, specs, former)
    if (!fight) return
    if (fight.encounter) for (const a of fight.actors) if (a.kind === 'boss') former.add(a.id)
    // A pack is kept only after the last hit and minimum size are known.
    // Do not also count its casts as preparation for the following boss.
    if (fight.result === 'pack' && prepared.length) {
      const casts = new Set<string>()
      for (const e of fight.events)
        if (e.kind === 'cast' && (!e.dst || e.dst === e.src) && canUseItem(e.spellId))
          casts.add([e.src, e.spellId, p.start + Math.round(e.t * 1000)].join('|'))
      prepared = prepared.filter(
        (v) =>
          p.byId.get(v.who)?.kind !== 'player' || !casts.has([v.who, v.spell, v.time].join('|')),
      )
    }
    result.fights.push(fight)
  }
  function settle() {
    if (!unpublished(open.values())) for (const p of aside.splice(0)) close(p, p.lastHit)
  }
  function endPack() {
    if (pack) aside.push(pack)
    pack = undefined
    settle()
  }
  // The pull went on. What looked like trash and preparation was part of it.
  function resume() {
    pack = undefined
    aside.length = 0
    prepared.length = 0
  }
  function flush(time: number, zoning = false) {
    for (const p of open.values()) close(p, time)
    open.clear()
    for (const p of pending) close(p, p.end!)
    pending.length = 0
    endPack()
    if (zoning) prepared = prepared.filter((v) => isFlask(v.spell))
    else {
      prepared.length = 0
      flasks.clear()
    }
    owners.clear()
    strings.clear()
  }

  function push(line: string) {
    if (!line) return
    result.lines++
    const m = timestamp.exec(line)
    if (!m) {
      invalid++
      return
    }
    let time = readTime(m)
    if (!Number.isFinite(time)) {
      invalid++
      return
    }
    const prior = last
    // The clocks can change during a raid. Go on by the one it began with.
    const hours = readOffset(m)
    const steady = time + ((offset - hours) * 3600000 || 0)
    if (prior && steady - prior <= NIGHT_GAP) time = steady
    else offset = hours
    // After zoning, a batch of older auras can arrive behind the zone
    // marker. Keep their original times for flask evidence, without moving
    // the recording clock or treating a loading screen as a log break.
    // Only the contiguous out-of-combat batch qualifies. A rewound pull,
    // a new log header or any other event takes the normal path.
    const lateAura =
      afterZone &&
      time <= prior &&
      prior - time < 5 * 60000 &&
      line.startsWith('SPELL_AURA_', m[0].length)
    afterZone = lateAura || (afterZone && line.startsWith('MAP_CHANGE,', m[0].length))
    last = lateAura ? prior : time
    since ||= time
    // Do not bridge a recording interruption even if the new header is lost.
    if (prior && !lateAura && (time - prior >= 15 * 60000 || time < prior - 1000)) {
      flasks.clear()
      prepared.length = 0
    }
    if (!lateAura && time < prior - 5000) rewound = true
    for (let i = 0; i < pending.length;) {
      const p = pending[i]
      if (p.awaitingDeaths) {
        for (const [id, t] of p.awaitingDeaths)
          if (time < p.end! - 1000 || time - p.start - Math.round(t * 1000) > spiritTime)
            p.awaitingDeaths.delete(id)
      }
      if (settled(p, time) && !(p.late && time <= p.end! + LATE)) {
        pending.splice(i, 1)
        close(p, p.end!)
      } else i++
    }
    if (pack && time - pack.lastHit > PACK_GAP) endPack()
    const row = line.slice(m[0].length).trimEnd()
    if (row.startsWith('COMBATANT_INFO,')) {
      const f = row.split(',', 26)
      if (!f[1] || !isPlayer(f[1])) {
        invalid++
        return
      }
      f[1] = intern(f[1])
      if (+f[25] > 0) specs.set(f[1], +f[25])
      for (const p of open.values()) {
        if (p.roster.has(f[1]) && time - p.start > 5000) continue
        p.roster.add(f[1])
        const a = actor(p, f[1], names.get(f[1]) ?? '', 1)
        if (specs.has(f[1])) a.spec = specs.get(f[1])
        const stats = [f[3], f[4], f[5], f[6], f[7], f[24]].map(Number)
        if (stats.every(Number.isFinite)) {
          const [strength, agility, stamina, intellect, spirit, armor] = stats
          a.attributes = { strength, agility, stamina, intellect, spirit, armor }
        }
        const blocks = row.match(/\[[^\]]*\]/g)
        if (blocks?.[2] && result.version === 22) {
          // The third list is flat caster GUID, spell ID, stack count triples.
          // Never try to parse equipment or truncated lists as auras.
          const items = blocks[2] === '[]' ? [] : blocks[2].slice(1, -1).split(',')
          if (items.length % 3 === 0 && items.length <= 1536) {
            const snapshot = new Map<number, NonNullable<Actor['opening']>[number]>()
            let valid = true
            for (let j = 0; j < items.length; j += 3) {
              if (
                !/^\d{1,9}$/.test(items[j + 1]) ||
                +items[j + 1] === 0 ||
                !/^\d{1,9}$/.test(items[j + 2])
              ) {
                valid = false
                break
              }
              const spell = +items[j + 1]
              const caster = guid(items[j])
              snapshot.set(spell, {
                spell,
                stacks: +items[j + 2],
                ...(caster ? { caster: intern(caster) } : {}),
              })
            }
            if (valid) {
              a.opening = [...snapshot.values()]
              for (const { spell, caster } of a.opening)
                if (isFlask(spell) && (!caster || caster === a.id))
                  flasks.observe(a.id, spell, time, 'previous', caster)
            }
          }
        }
        if (blocks && blocks.length >= 2) {
          // Each slot is (item, level, (permanent, temporary, unused), (bonus), (gems)).
          a.gear = Array.from(blocks[1].matchAll(/\((\d+),(\d+),\((\d*)(?:,(\d+))?/g), (m) => ({
            id: +m[1],
            ilvl: +m[2],
            ...(+m[3] > 0 ? { enchant: +m[3] } : {}),
            ...(+m[4] > 0 ? { temp: +m[4] } : {}),
          })).slice(0, 19)
          a.talents = Array.from(blocks[0].matchAll(/\((\d+),\d+,(\d+)\)/g), (m) => ({
            node: +m[1],
            rank: +m[2],
          }))
        }
      }
      return
    }
    const f = csv(row)
    for (let i = 1; i < f.length; i++)
      if (f[i].length >= 13 && f[i].length < 512) f[i] = intern(f[i])
    const type = f[0]
    if (type === 'COMBAT_LOG_VERSION') {
      // A new file header is a recording boundary. A pause before it is
      // not part of a truncated pull, and does not prove a missing kill.
      if (inside() && mapId && prior && time - prior >= 15 * 60000) {
        result.gaps ??= []
        result.gaps.push({
          from: new Date(prior).toISOString().slice(0, -1),
          to: new Date(time).toISOString().slice(0, -1),
          mapId,
        })
      }
      if (prior) recordings.push(stretch(since, prior))
      since = time
      flush(prior || time)
      markers.clear()
      result.version = +f[1] || 0
      const project = f.indexOf('PROJECT_ID')
      if (project >= 0) {
        if (+f[project + 1] !== 18) throw new LogError(logProblems.other)
        result.project = 18
      }
      zone = '未知区域'
      mapId = 0
      difficulty = 0
      return
    }
    if (type === 'ZONE_CHANGE') {
      // Crossing between a raid and a named subzone emits another ZONE_CHANGE
      // for the same instance. Keep the encounter, summons and floor marks.
      const level = +f[3] || 0
      const same =
        +f[1] === mapId && (level && difficulty ? level === difficulty : instanceMaps.has(mapId))
      if (!same) {
        flush(time, true)
        for (const [icon, m] of markers) if (m.map !== +f[1]) markers.delete(icon)
      }
      mapId = +f[1] || 0
      zone = f[2] || '未知区域'
      difficulty = level || (same ? difficulty : 0)
      afterZone = !open.size && pending.every((p) => settled(p, time)) && !pack
      return
    }
    if (type === 'MAP_CHANGE') return
    if (type === 'WORLD_MARKER_PLACED' || type === 'WORLD_MARKER_REMOVED') {
      const placed = type === 'WORLD_MARKER_PLACED'
      const icon = +f[placed ? 2 : 1]
      const point = placed ? { map: +f[1], x: +f[3], y: +f[4] } : undefined
      if (
        !Number.isInteger(icon) ||
        icon < 0 ||
        icon > 7 ||
        (point && !Object.values(point).every(Number.isFinite))
      ) {
        invalid++
        return
      }
      if (point) markers.set(icon, point)
      else markers.delete(icon)
      for (const p of pack ? [...open.values(), pack] : open.values()) {
        const t = Math.max(0, (time - p.start) / 1000)
        const lastMark = p.fight.markers?.find((m) => m.icon === icon && m.end == null)
        if (lastMark) lastMark.end = t
        if (point && point.map === p.fight.mapId)
          (p.fight.markers ??= []).push({ t, icon, x: point.x, y: point.y })
      }
      return
    }
    if (type === 'ENCOUNTER_START') {
      if (!(+f[1] > 0) || !f[2]) {
        invalid++
        return
      }
      for (const p of pending) {
        p.awaitingDeaths?.clear()
        p.late = false
      }
      for (const [id, p] of open)
        if (id === +f[1] || over(p, time)) {
          close(p, time)
          open.delete(id)
        }
      endPack()
      if (open.size) overlap = true
      if (instanceMaps.has(mapId)) difficulty ||= +f[3] || 0
      open.set(+f[1], begin(time, +f[1], f[2], +f[3] || difficulty, +f[4] || 0, +f[5] || mapId))
      return
    }
    if (type === 'ENCOUNTER_END') {
      const p = open.get(+f[1])
      if (!p) return
      p.end = time
      published.delete(p)
      p.fight.result = f[5] === '1' ? 'kill' : f[5] === '0' ? 'wipe' : 'partial'
      open.delete(+f[1])
      // Some resets emit only START, the roster and END (reported length
      // 1ms). Do not issue a post-fight notification for a phantom wipe,
      // and restore pre-pull preparation consumed by the phantom pull.
      // Keep short pulls with any activity, and never discard a kill.
      if (
        p.fight.result === 'wipe' &&
        f[6] === '1' &&
        time >= p.start &&
        time - p.start <= 50 &&
        !p.fight.events.length &&
        !p.fight.mana?.length &&
        !p.fight.restores?.length &&
        !p.hits
      ) {
        const { started, encounter, name } = p.fight
        ;(result.emptyResets ??= []).push({ started, encounter, name, duration: (time - p.start) / 1000 })
        for (const [who, list] of p.prep) {
          for (const item of list) {
            prepared.push({
              who,
              spell: item.spell,
              time: p.start + Math.round(item.t * 1000),
              ...(item.end != null ? { end: p.start + Math.round(item.end * 1000) } : {}),
            })
          }
        }
        return
      }
      resume()
      waitForPriest(p, time, specs)
      p.late = p.fight.result === 'wipe'
      pending.push(p)
      onEnd?.(p.fight.id)
      return
    }
    if (f.length < 9) {
      invalid++
      return
    }
    const r = decode(f, time, owners)
    if (!r) {
      invalid++
      return
    }
    if (isPlayer(r.src) && r.srcName !== 'nil') names.set(r.src, r.srcName)
    if (isPlayer(r.dst) && r.dstName !== 'nil') names.set(r.dst, r.dstName)
    if (!r.snap && !r.event && !r.restore && !r.mana && !r.castFailed) return
    let lateDeath = false
    if (r.event?.kind === 'death' || r.event?.kind === 'resurrect') {
      for (const p of pending) {
        if (time < p.end!) continue
        const hit = p.awaitingDeaths?.get(r.dst)
        p.awaitingDeaths?.delete(r.dst)
        if (r.event.kind !== 'death' || (hit == null && !diedWith(p, r.dst, time))) continue
        // Append only this event, at the fatal hit of the priest or at the end of the wipe. Do
        // not extend the fight or allow a second copy of the death into a following trash pack.
        p.fight.events.push({
          ...r.event,
          t: hit ?? (p.end! - p.start) / 1000,
          loggedAt: (time - p.start) / 1000,
          ...(hit != null && { extra: '按归零或即死事件定位' }),
        })
        published.delete(p)
        lateDeath = true
      }
      if (lateDeath && !open.size) return
    }
    if (r.event && ['cast', 'buff', 'remove', 'dispel'].includes(r.event.kind))
      flasks.record(r.event, time)
    const fighting = running(time)
    if (
      !fighting &&
      r.event?.kind === 'cast' &&
      isPlayer(r.src) &&
      (!r.dst || r.dst === r.src) &&
      canUseItem(r.event.spellId)
    ) {
      prepared = prepared.filter((v) => time - v.time <= prepSeconds(v.spell) * 1000)
      if (prepared.length >= 256) prepared.shift()
      prepared.push({ who: r.src, spell: r.event.spellId!, time })
    } else if (!fighting && prepared.length && r.event?.aura === 'buff') {
      const id =
        r.event.kind === 'remove'
          ? r.event.spellId
          : r.event.kind === 'dispel'
            ? r.event.extraId
            : undefined
      if (id && canUseItem(id)) {
        for (let i = prepared.length - 1; i >= 0; i--) {
          const v = prepared[i]
          if (v.who !== r.dst || v.spell !== id || v.time > time) continue
          v.end ??= time
          break
        }
      }
    }
    // The client writes ENCOUNTER_END before the killing blow and UNIT_DIED.
    // Only accept the defeated boss's own tail, without admitting post-pull healing etc.
    let tail = false
    if (r.event?.kind === 'damage' || r.event?.kind === 'death') {
      for (const p of pending) {
        if (time <= p.end! + TAIL && p.fight.result === 'kill' && isSlain(p, r.dstName, r.dst)) {
          record(p, r)
          published.delete(p)
          tail = true
        }
      }
    }
    // A small animal is neutral too. It falls to the first blow, and that is no fight.
    const prey = isNeutral(r.dst, r.dstFlags) && (!r.event?.excess || met(r.dst))
    const contact =
      r.event?.kind === 'damage' &&
      ((inGroup(r.srcFlags) && (hostile(r.dstFlags) || prey)) ||
        ((hostile(r.srcFlags) || isNeutral(r.src, r.srcFlags)) && inGroup(r.dstFlags)))
    for (const p of open.values()) {
      record(p, r)
      watch(p, r, contact)
      fought(p, r, carries(p, r, contact))
      if (!over(p, time)) published.delete(p)
    }
    if (running(time)) return resume()
    if (tail || lateDeath || !inside()) return
    if (contact) pack ??= begin(time)
    if (pack) {
      record(pack, r)
      fought(pack, r, contact)
    }
  }

  // A file at EOF may still be in combat. Only a full import or a true file
  // rotation may close an encounter for which no END marker has arrived.
  // Until then one that rests is only shown.
  function drain(quietMs = 0): Parsed {
    for (let i = pending.length - 1; i >= 0; i--) {
      const p = pending[i]
      if (published.has(p) || (quietMs < 1800 && last <= p.end! + TAIL)) continue
      if (p.fight.result === 'kill' || p.awaitingDeaths?.size || p.late) {
        // Publish on the usual schedule. If a death arrives later, the next
        // batch replaces this snapshot under the same id without a second END.
        close(structuredClone(p), p.end!)
        published.add(p)
      } else {
        close(p, p.end!)
        pending.splice(i, 1)
      }
    }
    for (const p of open.values()) {
      const rest = last + quietMs - p.lastHit
      if (published.has(p) || rest < (p.fell < Infinity ? PACK_GAP + 1500 : REST)) continue
      close(structuredClone(p), last)
      published.add(p)
    }
    settle()
    if (quietMs >= PACK_GAP + 1500) endPack()
    const batch: Parsed = { ...result, fights: result.fights.splice(0), warnings: [] }
    if (batch.gaps) batch.gaps = batch.gaps.slice()
    if (batch.emptyResets) batch.emptyResets = batch.emptyResets.slice()
    if (last) batch.recordings = [...recordings, stretch(since, last)]
    return seal(batch)
  }
  const progress = () => ({
    lines: result.lines,
    last,
    open: unpublished(open.values()),
    pending: unpublished(pending),
    pack: !!pack,
  })
  function seal(result: Parsed) {
    result.fights.sort((a, b) => a.started.localeCompare(b.started))
    for (const fight of result.fights)
      for (const a of fight.actors) {
        if (a.kind === 'player' && !a.spec && specs.has(a.id)) a.spec = specs.get(a.id)
      }
    if (rewound) result.warnings.push(logProblems.clock)
    if (invalid) result.warnings.push('跳过格式异常的行数 ' + invalid)
    if (result.emptyResets?.length) result.warnings.push('已跳过没有战斗事件的瞬间重置')
    if (result.version !== 22) result.warnings.push('未识别到 v22 日志头，请核对统计口径')
    if (overlap) result.warnings.push('首领战时段有重叠，单场请勿相加。今日总结会自动去重。')
    if (result.fights.some((f) => f.actors.some((a) => a.id === strays)))
      result.warnings.push('部分宠物没有写明主人，伤害计入「未归属宠物」。开启高级战斗日志后可归到主人')
    if (result.fights.some((f) => f.result === 'partial'))
      result.warnings.push('部分战斗缺少结束标记，已保留可用片段')
    return result
  }
  function finish(): Parsed {
    flush(last)
    return drain()
  }
  return { push, finish, drain, progress }
}

export function parseLog(text: string, file: string): Parsed {
  const parser = createParser(file)
  for (const line of text.split(/\r?\n/)) parser.push(line)
  return parser.finish()
}
