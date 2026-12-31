// All t and duration fields are in seconds from the beginning of this pull.
export type Metric = 'damage' | 'heal' | 'taken'
export type Sample = {
  t: number
  x: number
  y: number
  hp: number
  max: number
  facing: number
  power?: number
  cap?: number
  resource?: number
  level?: number
}
export type Actor = {
  id: string
  name: string
  kind: 'player' | 'boss' | 'enemy' | 'pet' | 'other'
  owner?: string
  spec?: number
  /** Snapshot only. An empty array and a missing COMBATANT_INFO block are distinct. */
  opening?: { spell: number; stacks: number; caster?: string }[]
  /** Earlier observations, separate from the raw snapshot. Times are relative to pull. */
  flaskAtPull?: {
    spell: number
    origin: 'aura' | 'previous'
    seen: number
    until: number
    caster?: string
  }
  /** Successful casts before the encounter marker, including earlier lines at t = 0. */
  prep?: { t: number; spell: number; end?: number }[]
  /** Nineteen slots in log order. `enchant` is permanent, `temp` an oil, stone or poison. */
  gear?: { id: number; ilvl: number; enchant?: number; temp?: number }[]
  attributes?: {
    strength: number
    agility: number
    stamina: number
    intellect: number
    spirit: number
    armor: number
  }
  talents?: { node: number; rank: number }[]
  samples: Sample[]
}
/** Auto Shot and the Shoot of a wand repeat by themselves and run beside the spells of their owner. */
export const autoShots = new Set([75, 5019])
/** Stands in a fight for all pets of the group whose owner the log never names, and gets the
 * credit for what they do. Without advanced logging that is every pet summoned before the log
 * began. */
export const strays = 'Pets'
/** A holy priest acts on as a spirit for up to these milliseconds after the killing blow. */
export const holyPriest = 1487
export const spiritTime = 15500
/** Who gets the credit for what a shield took: a member, or `strays` for a pet without an owner.
 * Nobody if the shield stood on the other side. */
export function shielder(units: ReadonlyMap<string, Actor>, e: LogEvent) {
  const ours = (id: string) => {
    const unit = units.get(id)
    if (unit?.kind === 'player') return id
    const owner = unit?.owner ?? ''
    return owner === strays || units.get(owner)?.kind === 'player' ? owner : ''
  }
  return e.kind === 'absorb' && ours(e.dst) ? ours(e.src) : ''
}
export type EventKind =
  | 'damage'
  | 'heal'
  | 'absorb'
  | 'cast'
  | 'start'
  | 'failed'
  | 'summon'
  | 'mana'
  | 'death'
  | 'interrupt'
  | 'dispel'
  | 'buff'
  | 'debuff'
  | 'remove'
  | 'resurrect'
  | 'miss'
export type LogEvent = {
  t: number
  kind: EventKind
  src: string
  dst: string
  spell: string
  spellId?: number
  aura?: 'buff' | 'debuff'
  stackDown?: boolean
  periodic?: boolean
  raw?: number
  blocked?: number
  resisted?: number
  amount?: number
  excess?: number
  /** Part of a damage amount that an enemy shield took. `extra` names the shield. */
  shield?: number
  /** What a shield could still take when it was removed. Not every shield states it. */
  left?: number
  crit?: boolean
  extra?: string
  extraId?: number
  // Original log time of a delayed UNIT_DIED or of a blow or death clipped at the end marker. For a
  // priest whose death the log marks twice, the time of the second mark: the end of the spirit.
  loggedAt?: number
  // For effective team totals, record the credited player's id in each applicable field.
  damage?: string
  heal?: string
  taken?: string
}
/** A successful mana effect, including a tick lost entirely to the cap.
 * These are separate from casts and the much narrower consumables evidence. */
export type ManaGain = {
  t: number
  src: string
  dst: string
  spellId: number
  spell: string
  amount: number
  waste: number
  periodic?: true
  /** Arrived after a same-millisecond mana snapshot without its own snapshot. */
  afterSnap?: true
}
export type Fight = {
  id: string
  file: string
  zone: string
  mapId?: number
  subzone?: string
  markers?: { t: number; icon: number; x: number; y: number; end?: number }[]
  encounter: number
  name: string
  started: string // local YYYY-MM-DDTHH:mm:ss.SSS
  duration: number
  difficulty: number
  size: number
  result: 'kill' | 'wipe' | 'partial' | 'pack'
  /** The client wrote no end marker. The kill is concluded from the deaths of all bosses. */
  inferred?: true
  /** No unit carries the name of the encounter. The enemies with the most health count as its
   * bosses, so every figure about them is an estimate. */
  guessed?: true
  actors: Actor[]
  /** Unique player carrying the "mine" affiliation in this local log.
   * Never exported. A shared log may belong to somebody else. */
  recorder?: string
  events: LogEvent[]
  /** Absent in older archives. An empty array means the log was checked. */
  mana?: ManaGain[]
  /** Consumable power effects do not count as casts, heals or damage. */
  restores?: {
    t: number
    who: string
    spell: number
    amount: number
    waste: number
    power: number
  }[]
  advanced: boolean
  /** Mixed v22 streams with individual swings lacking a matching landed event. */
  meleeFallback?: number
  /** A pull that was reset at once and counts in the daily summary all the same. Only a saved
   * report holds it, so that its readers see the numbers of whoever saved it. */
  counted?: true
}
export type RecordingGap = { from: string; to: string; mapId: number }
export type Parsed = {
  project?: number
  fights: Fight[]
  version: number
  lines: number
  warnings: string[]
  /** Zero-action reset markers are visible for auditing, never announced as fights. */
  emptyResets?: { started: string; encounter: number; name: string; duration: number }[]
  gaps?: RecordingGap[]
  /** When the log was written: one stretch per file header, up to the last line before the
   * next. Missing in reports saved by version 1.0. */
  recordings?: { from: string; to: string }[]
}
