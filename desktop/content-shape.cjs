// The tables that guide data can bring, and what each has to look like before the page may use it.
// Nothing outside this list is accepted: no other table, no unknown field, no value of another kind.
// The shapes are plain data, so that `npm run content` notices when they change.
const pair = { row: ['text', 'text'] }
const names = { row: ['text', 'text', 'text'] }
/** Simplified, English and Traditional Chinese. The first and the last can be unknown. */
const named = { row: [{ or: ['text', 'none'] }, 'text', { or: ['text', 'none'] }] }
const ids = { list: 'id' }
const amounts = { map: 'number', by: 'key' }
const texts = { map: names, by: 'id' }
const sets = {
  map: { has: { name: names, count: 'id', bonuses: { list: { row: ['id', 'text', 'text', 'text'] } } } }, by: 'id',
}
const evidence = { of: ['log', 'sources'] }
// The words that both ends have a label for.
const tags = {
  list: {
    of: ['interrupt', 'dispel', 'move', 'spread', 'stack', 'soak', 'swap', 'adds', 'heal', 'kite', 'burst', 'control',
      'defensive', 'los', 'positioning'],
  },
}
const guide = {
  has: { tank: pair, dps: pair, heal: pair, sources: { list: 'key' } },
  may: {
    focus: { list: pair },
    alerts: { list: pair },
    prep: pair,
    start: { list: pair },
    evidence,
    checked: 'day',
    status: { of: ['route', 'legacy', 'unverified', 'summon'] },
    mechanics: {
      list: {
        has: {
          name: pair, ids, tags, who: { of: ['all', 'tank', 'dps', 'heal', 'melee', 'ranged'] },
          what: pair, how: pair,
        },
      },
    },
    phases: {
      list: {
        has: { name: pair, text: pair },
        may: {
          when: {
            may: {
              hp: 'id', approx: 'flag', cast: { or: ['id', ids] }, unit: 'id', time: 'id', every: 'id', final: 'flag',
              for: 'id',
            },
          },
        },
      },
    },
  },
}
const facts = {
  bind: 'id', requires: 'id', unique: 'number', limit: 'id', set: 'id', random: 'flag', block: 'id', size: 'id',
  stack: 'id', profession: { row: ['id', 'id'] }, learn: 'flag', quest: 'id', armor: 'id', durability: 'id',
  weapon: { row: ['number', 'number', 'number', 'number'] }, weaponModifier: 'number', ammoDps: 'number', school: 'id',
  classes: { list: 'text' }, stats: amounts, effects: { list: { row: ['id', 'id', 'number', 'number'], least: 3 } },
}
const guides = { map: guide, by: 'id' }

const tables = {
  'src/content.json': {
    has: { number: 'id', date: 'day', program: 'version', guides: 'day' }, may: { digest: 'digest', code: 'digest' },
  },
  'src/guides/raids.json': guides,
  'src/guides/dungeons.json': guides,
  'src/guides/trash.json': {
    map: {
      has: {
        checked: 'day',
        rows: {
          list: { has: { npc: 'id', name: pair, ids, what: pair, how: pair, sources: { list: 'key' } }, may: { also: ids } },
        },
      },
      may: { evidence },
    },
    by: 'key',
  },
  'src/guides/sources.json': { map: 'link', by: 'key' },
  'src/guides/hotfixes.json': { list: { has: { encounter: 'id', before: 'day', text: pair } } },
  'src/gear/best.json': {
    has: {
      phase: 'id', checked: 'day',
      sets: {
        list: {
          has: {
            id: 'path', tree: 'id', tab: 'id', role: { of: ['tank', 'heal', 'damage'] }, note: pair, guide: 'link',
            revision: 'text', items: { list: 'id', count: 17 },
          },
          may: { prep: { list: 'id', count: 17 }, supplement: 'link', supplementRevision: 'day' },
        },
      },
      horde: { map: 'id', by: 'id' },
      tokens: { map: 'id', by: 'id' },
      sources: { map: { row: ['key', 'text', 'text'] }, by: 'id' },
      quests: { map: { row: ['id', 'text', 'text'] }, by: 'id' },
    },
  },
  'src/gear/plans.json': { map: { has: { guide: 'link', pve: 'build', pvp: 'build' } }, by: 'path' },
  'src/gear/talents.json': {
    map: {
      has: {
        tabs: { list: pair, count: 3 },
        nodes: { list: { row: ['id', 'id', 'id', 'id', 'id', 'id', 'text', 'text', 'key'] } },
        arrows: { list: { row: ['id', 'id'] } },
      },
    },
    by: 'id',
  },
  'src/gear/talentTips.json': { list: { row: ['id', 'text', names, names, names, names, names], least: 3 } },
  'src/gear/items.json': {
    has: {
      build: 'text', icons: { list: 'key' },
      items: { list: { row: ['id', 'text', 'text', 'id', 'id', 'id', 'id', 'id'], least: 7 } },
      sets: { list: { row: ['id', 'text', 'text', 'id'] } },
    },
  },
  'src/gear/enchants.json': { list: { row: ['id', 'text', 'text', 'text'] } },
  'src/gear/loot.json': {
    has: {
      build: 'text', date: 'day',
      items: {
        list: {
          row: ['id', { or: ['text', 'none'] }, 'text', { or: ['text', 'none'] }, 'id', 'id', 'id', 'id', 'key', 'id', 'id'],
        },
      },
      bosses: { map: ids, by: 'id' },
      sources: { map: { map: 'key', by: 'id' }, by: 'id' },
      zones: {
        map: {
          list: {
            has: { kind: { of: ['rare', 'elite', 'chest', 'trash', 'unconfirmed'] }, items: ids },
            may: { npc: 'id', object: 'id', name: named, recipes: ids },
          },
        },
        by: 'key',
      },
    },
  },
  'src/gear/lootDetails.json': {
    has: { build: 'text', items: { map: { may: facts }, by: 'id' }, limits: texts, sets, descriptions: texts },
  },
  'src/gear/worn.json': {
    has: {
      build: 'text', items: { list: { row: ['id', { has: { level: 'id' }, may: { tw: 'text', ...facts } }] } }, sets,
      descriptions: texts,
    },
  },
  'src/gear/odds.json': {
    has: {
      licence: 'text',
      bosses: {
        map: {
          may: {
            gear: 'number', recipe: 'number', pattern: 'number', uncertain: 'flag', rolls: 'id', opened: 'id',
            items: { map: { or: ['number', 'none'] }, by: 'id' },
          },
        },
        by: 'id',
      },
    },
  },
}

const like = {
  key: /^[A-Za-z0-9_-]{1,80}$/,
  path: /^[a-z-]{1,30}\/[a-z-]{1,30}$/,
  build: /^[0-9-]{1,120}$/,
  day: /^20\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/,
  version: /^(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){2}$/,
  digest: /^[0-9a-f]{64}$/,
  link: /^https:\/\/[a-z0-9.-]+\/[^\s"'<>\\]{0,300}$/i,
}
const kinds = {
  id: (v) => Number.isSafeInteger(v) && v >= 0,
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  flag: (v) => typeof v === 'boolean',
  none: (v) => v === null,
  text: (v) => typeof v === 'string' && v.length <= 2000 && !/[\0-\x09\x0b-\x1f\x7f]/.test(v),
}
for (const [kind, pattern] of Object.entries(like)) kinds[kind] = (v) => typeof v === 'string' && pattern.test(v)
const record = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const number = /^(?:0|[1-9]\d{0,9})$/

/** Where `value` differs from its shape, or nothing. */
function misfit(shape, value, at = '') {
  if (typeof shape === 'string') return kinds[shape](value) ? undefined : at + ' is not ' + shape
  if (shape.of) return shape.of.includes(value) ? undefined : at + ' is unknown'
  if (shape.or) return shape.or.some((one) => misfit(one, value) === undefined) ? undefined : at + ' has another kind'
  if (shape.row) {
    if (!Array.isArray(value) || value.length > shape.row.length || value.length < (shape.least ?? shape.row.length))
      return at + ' has another length'
    for (let i = 0; i < value.length; i++) {
      const found = misfit(shape.row[i], value[i], at + '[' + i + ']')
      if (found) return found
    }
    return
  }
  if (shape.list) {
    if (!Array.isArray(value) || value.length > 100000 || (shape.count && value.length !== shape.count))
      return at + ' has another length'
    for (let i = 0; i < value.length; i++) {
      const found = misfit(shape.list, value[i], at + '[' + i + ']')
      if (found) return found
    }
    return
  }
  if (!record(value)) return at + ' is no table'
  for (const key of Object.keys(value)) {
    const own = shape.map ?? shape.has?.[key] ?? shape.may?.[key]
    const known = shape.map ? (shape.by === 'id' ? number : like[shape.by]).test(key) && !(key in Object.prototype)
      : Object.hasOwn(shape.has ?? {}, key) || Object.hasOwn(shape.may ?? {}, key)
    if (!known) return at + ' has the unknown field ' + key.slice(0, 40)
    const found = misfit(own, value[key], at + '.' + key)
    if (found) return found
  }
  for (const key of Object.keys(shape.has ?? {})) if (!Object.hasOwn(value, key)) return at + ' has no ' + key
}
module.exports = { tables, misfit }
