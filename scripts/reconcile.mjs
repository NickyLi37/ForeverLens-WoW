// npm run reconcile -- <log file>
// Adds up every boss pull a second time, without src/parser.ts, and compares the totals with the
// app's. Works on this computer only and never prints a player's name.
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { roster, summarize } from '../src/analysis.ts'
import { createParser } from '../src/parser.ts'

// Every pull recorded so far agrees to the last point. The two readers may still pair the two rows
// of a melee hit differently, which moves a total by a few points. A lost spell, pet or shield
// moves it by far more than one in a thousand.
export const tolerance = 0.001
const metrics = {
  damage: 'damage', shield: 'on enemy shields', heal: 'healing', taken: 'damage taken', deaths: 'deaths',
}
const isPlayer = (id) => id.startsWith('Player-')
// A holy priest lives on as a spirit for fifteen seconds after the killing hit.
const spiritTime = 15500
// The game writes the last deaths of a wipe up to three seconds after its end.
const lateTime = 3000
// The offset from UTC follows the milliseconds without a space: 8, -5, 5.5.
const stamp = /^\uFEFF?(\d+)\/(\d+)\/(\d+)\s+(\d+):(\d+):(\d+)\.(\d{3})[\d.+-]*\s+/
const split = (row) =>
  Array.from(row.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g), (m) => m[1] ?? m[2])

/** Takes a log line by line. `finish` returns every boss pull with a function for its totals. */
export function createCounter() {
  const pulls = [], open = new Map(), ended = new Set(), owners = new Map(), specs = new Map()
  // Priests killed in a pull that has ended, whose death is not written yet.
  const spirits = new Map()
  // Wipes that have ended, until the next pull begins or the group leaves.
  const wiped = new Set()
  let place = ''

  function push(line) {
    const at = stamp.exec(line)
    if (!at) return
    const [, month, day, year, hour, minute, second, ms] = at.map(Number)
    const time = Date.UTC(year, month - 1, day, hour, minute, second, ms)
    const row = line.slice(at[0].length).trimEnd()
    if (row.startsWith('COMBATANT_INFO,')) {
      const info = row.split(',', 26)
      specs.set(info[1], info[25])
      for (const pull of open.values()) pull.members.add(info[1])
      return
    }
    const f = split(row)
    const type = f[0]
    if (type === 'ENCOUNTER_START') {
      const pull = {
        encounter: +f[1], name: f[2], start: time, members: new Set(), grouped: new Set(),
        pets: new Set(), units: new Map(), rows: [], melee: [], deaths: [], fallen: new Map(),
        lethal: new Map(),
      }
      pulls.push(pull)
      open.set(f[1], pull)
      spirits.clear()
      wiped.clear()
    } else if (type === 'ENCOUNTER_END') {
      const pull = open.get(f[1])
      if (pull) {
        pull.end = time
        // Some resets write a start and an end in one moment and nothing in between.
        pull.empty =
          f[5] === '0' && f[6] === '1' && time - pull.start <= 50 &&
          !pull.rows.length && !pull.deaths.length
        if (f[5] === '1') ended.add(Object.assign(pull, { until: time + 100 }))
        else if (!pull.empty) wiped.add(pull)
        for (const [id, at] of pull.lethal) if (time - at <= spiritTime) spirits.set(id, { pull, at })
      }
      open.delete(f[1])
    } else if (type === 'COMBAT_LOG_VERSION' || (type === 'ZONE_CHANGE' && f[1] + ' ' + f[3] !== place)) {
      open.clear()
      spirits.clear()
      wiped.clear()
    }
    if (type === 'ZONE_CHANGE') place = f[1] + ' ' + f[3]
    if (f.length < 9) return

    const [, src, , srcFlags, , dst, , dstFlags] = f
    const world = type === 'ENVIRONMENTAL_DAMAGE'
    const unit = world || type.startsWith('SWING_') ? 9 : 12
    // With advanced logging, 19 fields about one unit stand before the amounts. The second names
    // its owner.
    const block = f.length >= unit + 19
    if (type === 'SPELL_SUMMON') owners.set(dst, src)
    else if (block && f[unit + 1].includes('-')) owners.set(f[unit], f[unit + 1])
    const first = unit + (block ? 19 : 0) + (world ? 1 : 0)
    const [amount, , over] = f.slice(first, first + 3).map((n) => Number(n) || 0)

    const spirit = type === 'UNIT_DIED' || type === 'SPELL_RESURRECT' ? spirits.get(dst) : undefined
    if (spirit) spirits.delete(dst)
    if (type === 'UNIT_DIED' && f[9] !== '1') {
      const died = (pull, at) => {
        pull.deaths.push({ id: dst, time: at })
        pull.fallen.set(dst, time)
      }
      if (spirit && time - spirit.at <= spiritTime) died(spirit.pull, spirit.at)
      else
        for (const pull of wiped)
          if (time - pull.end <= lateTime && !pull.fallen.has(dst)) died(pull, pull.end)
    }
    for (const pull of open.values()) count(pull, false)
    for (const pull of ended)
      if (time <= pull.until) count(pull, true)
      else ended.delete(pull)

    function count(pull, late) {
      for (const [id, flags] of [[src, +srcFlags], [dst, +dstFlags]]) {
        if (isPlayer(id) && flags & 7) pull.grouped.add(id)
        // Pets and guardians of the group, whoever owns them.
        if (!isPlayer(id) && flags & 0x3000 && flags & 7 && !(flags & 0x40)) pull.pets.add(id)
        // Every flag turns round while the recorder is mind controlled, so the majority counts.
        const seen = pull.units.get(id) ?? { hostile: 0, friendly: 0, neutral: 0 }
        seen[flags & 0x40 ? 'hostile' : flags & 0x17 ? 'friendly' : 'neutral']++
        pull.units.set(id, seen)
      }
      const add = (kind, value) => pull.rows.push({ kind, src, dst, value, time, late })
      const hit = /_DAMAGE$|^SWING_DAMAGE_LANDED$|^DAMAGE_(?:SHIELD|SPLIT)$/.test(type)
      const drained = block && f[unit] === dst && f[unit + 2] === '0'
      if (specs.get(dst) === '1487' && (type === 'SPELL_INSTAKILL' || (hit && (over > 0 || drained))))
        pull.lethal.set(dst, time)
      if (hit) {
        const value = amount - Math.max(0, over)
        add('damage', type.startsWith('SWING_') ? swing(pull, { type, time, src, dst, value }) : value)
      } else if (type === 'SPELL_ABSORBED') add('shield', Number(f.at(-3)))
      else if (type.endsWith('_HEAL')) add('heal', amount - over)
      else if (type === 'SPELL_RESURRECT') {
        pull.fallen.delete(dst)
        pull.lethal.delete(dst)
      } else if (type === 'UNIT_DIED' && !late && f[9] !== '1') {
        // The death is written again when the Spirit of Redemption ends.
        const again = specs.get(dst) === '1487' && time - pull.fallen.get(dst) <= spiritTime
        if (!again) pull.deaths.push({ id: dst, time })
        pull.fallen.set(dst, time)
        pull.lethal.delete(dst)
      }
    }
  }

  // A melee hit has two rows, as swung and as landed, and either can be missing. Returns what this
  // row adds. The landed amount is the one that counts.
  function swing(pull, hit) {
    pull.melee = pull.melee.filter((other) => hit.time - other.time <= 150)
    const twins = pull.melee.filter(
      (other) => other.type !== hit.type && other.src === hit.src && other.dst === hit.dst,
    )
    const twin = twins.find((other) => other.value === hit.value) ?? twins[0]
    if (!twin) {
      pull.melee.push(hit)
      return hit.value
    }
    pull.melee.splice(pull.melee.indexOf(twin), 1)
    return hit.type === 'SWING_DAMAGE_LANDED' ? hit.value - twin.value : 0
  }

  function finish() {
    return pulls.map((pull) => {
      const member = (id) => (pull.members.size ? pull.members : pull.grouped).has(id)
      const owner = (id) => {
        for (let step = 0; step < 8 && id && !isPlayer(id); step++) id = owners.get(id)
        return id && isPlayer(id) ? id : undefined
      }
      const enemy = (id) => {
        if (isPlayer(id)) return false
        const { hostile, friendly, neutral } = pull.units.get(id)
        // Some bosses are neutral. So are a few summons, which still belong to their owner.
        return owner(id) ? hostile > friendly + neutral : hostile + neutral > friendly
      }
      // Without advanced logging some pets name no owner. The app gives them a line of their own.
      const ours = (id) => !enemy(id) && (owner(id) ? member(owner(id)) : pull.pets.has(id))
      /** Everything up to `until`, for a pull whose end the log does not state. */
      function total(bosses, until = Infinity) {
        const deaths = pull.deaths.filter(({ id, time }) => member(id) && time <= until).length
        const sum = { damage: 0, shield: 0, heal: 0, taken: 0, deaths }
        for (const { kind, src, dst, value, time, late } of pull.rows) {
          // The client writes the last hits on a killed boss just after the end of the pull.
          if (time > until || (late && !bosses.has(dst))) continue
          if (kind === 'heal') sum.heal += ours(src) && ours(dst) ? value : 0
          else if (ours(src) && enemy(dst)) sum[kind] += value
          if (kind === 'damage' && member(dst)) sum.taken += value
        }
        return sum
      }
      const { encounter, name, start, empty = false, end } = pull
      return { encounter, name, start, empty, open: end === undefined, total }
    })
  }
  return { push, finish }
}

/** The app's totals, with the part that enemy shields took on its own. */
export function appTotal(fight) {
  const { damage, heal, taken } = summarize(fight).total
  let shield = 0
  for (const e of fight.events) if (e.damage) shield += e.shield || 0
  return { damage: damage - shield, shield, heal, taken, deaths: roster(fight, true).deaths.length }
}

/** One row per boss pull, and how many entries are off by more than the tolerance. */
export function compare(counted, fights) {
  const show = (n) => n.toLocaleString('en-US')
  const left = new Set(fights)
  const head = (started, encounter, name, result) => ({
    start: started.slice(5, 19).replace('T', ' '), pull: encounter + ' ' + name, result,
  })
  let wrong = 0
  const rows = counted.map(({ encounter, name, start, empty, open, total }) => {
    const started = new Date(start).toISOString().slice(0, -1)
    const fight = fights.find((f) => f.encounter === encounter && f.started === started)
    if (!fight && !empty) wrong++
    left.delete(fight)
    // The log does not say which unit is the boss, so the app's answer stands. So does the end
    // of a pull whose end marker is missing.
    const own = total(
      new Set(fight?.actors.filter((a) => a.kind === 'boss').map((a) => a.id)),
      open && fight ? start + Math.round(fight.duration * 1000) : undefined,
    )
    const app = fight ? appTotal(fight) : own
    const row = head(started, encounter, name, fight?.result ?? (empty ? 'empty reset' : 'not in the app'))
    for (const [key, title] of Object.entries(metrics)) {
      const off = Math.abs(app[key] - own[key])
      if (off > (key === 'deaths' ? 0 : tolerance * Math.max(own[key], app[key]))) wrong++
      row[title] = show(own[key]) + (off ? ', app ' + show(app[key]) : '')
    }
    return row
  })
  for (const f of left) rows.push(head(f.started, f.encounter, f.name, 'only in the app'))
  return { rows, wrong: wrong + left.size }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const file = process.argv[2]
  const stop = (message) => {
    console.error(message)
    process.exit(1)
  }
  if (!file) stop('Name a combat log: npm run reconcile -- <log file>')
  const counter = createCounter()
  const parser = createParser('log')
  try {
    for await (const line of createInterface({ input: createReadStream(file) })) {
      counter.push(line)
      parser.push(line)
    }
  } catch (error) {
    // The parser refuses logs of other games. A TypeError is a fault in the code and keeps its stack.
    if (error.name !== 'Error') throw error
    stop('Cannot read ' + file + ': ' + error.message)
  }
  const { rows, wrong } = compare(
    counter.finish(),
    parser.finish().fights.filter((f) => f.encounter),
  )
  if (!rows.length) stop('No boss pull in this file.')
  console.table(rows)
  console.log(
    rows.length + ' boss pulls. ' +
      (wrong ? wrong + ' differences above ' : 'All totals agree within ') + tolerance * 100 + ' %.',
  )
  process.exitCode = wrong ? 1 : 0
}
