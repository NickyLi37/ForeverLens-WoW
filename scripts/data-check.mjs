// npm run data:check [-- --offline]
// Asks public sources what changed since our loot snapshot and our gear lists. A maintainer runs it by
// hand. It reads about fifteen files and pages, one after the other, and writes nothing.
import { readFileSync } from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { clientCatalog, hiddenFromJournal } from '../src/catalog.ts'
import { worldDrops } from './world-drops.mjs'

const builds = 'https://wago.tools/api/builds/wowf/latest'
// One running topic. Its first post holds every update.
const hotfixTopic = 'https://us.forums.blizzard.com/en/wow/t/2403040'
const egLink = 'https://raw.githubusercontent.com/JIVESCORP/eg-link-output-wowf/main/data/'
const dropTables = 'https://raw.githubusercontent.com/valcheffnet/DropTables/main/data/shared.json'

const number = (build) => Number(build.split('.').at(-1))
export const newer = (build, ours) => number(build) > number(ours)

/** Whether robots.txt lets any crawler read this path. The longest rule that fits decides. */
export function allowed(robots, path) {
  let ours = false, naming = false, rule = '', answer = true
  for (const line of robots.split('\n')) {
    const [, key = '', value = ''] = /^\s*([\w-]+)\s*:\s*([^\s#]*)/.exec(line) ?? []
    if (/^user-agent$/i.test(key)) {
      ours = (naming && ours) || value === '*'
      naming = true
    } else if (key) {
      naming = false
      const allow = /^allow$/i.test(key)
      if (!ours || !value || !(allow || /^disallow$/i.test(key))) continue
      const pattern = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('\\*', '.*').replace(/\\\$$/, '$')
      if (!new RegExp('^' + pattern).test(path) || value.length < rule.length) continue
      if (value.length > rule.length || allow) answer = allow
      rule = value
    }
  }
  return answer
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" }
const plain = (html) =>
  html.replace(/&(\w+|#39);/g, (all, name) => entities[name] ?? all).replaceAll('’', "'")

/** Every bullet of the hotfix post with its date and the headings above it. */
export function hotfixes(html) {
  const entries = [], open = []
  let date = '', section = '', text = ''
  for (const [, close, tag, words] of html.matchAll(/<(\/?)(\w+)[^>]*>|([^<]+)/g)) {
    if (words) {
      if (open.length) open.at(-1).text += plain(words)
      else text += plain(words)
    } else if (tag === 'li' && !close) {
      if (open.length) open.at(-1).parent = true
      open.push({ text: '' })
    } else if (tag === 'li') {
      const { text, parent } = open.pop()
      if (!parent && text.trim())
        entries.push({ date, path: [section, ...open.map((li) => li.text)], text })
    } else if (close && !open.length && text.trim()) {
      const day = Date.parse(text + ' UTC')
      if (/^\s*[A-Z][a-z]+ \d+, \d{4}\s*$/.test(text) && day) date = new Date(day).toISOString().slice(0, 10)
      else section = text
      text = ''
    }
  }
  const tidy = (s) => s.replace(/\s+/g, ' ').trim()
  return entries.map((e) => ({ date: e.date, path: e.path.map(tidy).filter(Boolean), text: tidy(e.text) }))
}

/** Only the entries that name an instance, a boss or loot. */
export function aboutLoot(entries, names) {
  const words = names
    .map((name) => name.replace(/^The /, '').replaceAll('’', "'"))
    .filter((name) => name.length > 4)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const named = new RegExp('\\b(?:' + words.join('|') + ')\\b')
  return entries.filter(({ path, text }) => {
    const all = [...path, text].join(' ')
    return /dungeon|raid/i.test(path[0]) || named.test(all) || /\b(?:loot\w*|drop(?:s|ped)?|chests?|caches?)\b/i.test(all)
  })
}

// Both records count drops per creature. EG Link also counts per encounter what went to a roll. One
// drop can stand in both of its tables, so they stay apart.
export const fromEgLink = ({ sources = {}, rolls = {} }) => ({
  'EG Link': Object.entries(sources).flatMap(([key, { items = {} }]) => {
    const npc = /^npc:(\d+)(?!.*\|spell:)/.exec(key)?.[1]
    return npc
      ? Object.entries(items).filter(([, i]) => !i.quest).map(([id, i]) => ({ npc: +npc, item: +id, drops: i.drops }))
      : []
  }),
  'EG Link rolls': Object.entries(rolls).flatMap(([key, { items = {} }]) =>
    Object.entries(items).map(([id, i]) => ({ encounter: +key.split(/[:|]/)[1], item: +id, drops: i.drops })),
  ),
})
export const fromDropTables = ({ mobs = {} }) =>
  Object.entries(mobs).flatMap(([npc, { buckets = {} }]) =>
    Object.values(buckets).flatMap(({ items = {} }) =>
      Object.entries(items).map(([id, i]) => ({ npc: +npc, item: +id, drops: i.drops })),
    ),
  )

/**
 * Items recorded on a boss that our list for it lacks. `bosses` holds encounter, npcs and items.
 * World drops turn up on many creatures, and a single sighting can be a mistake.
 */
export function unlisted(records, bosses, quality) {
  const byNpc = new Map(), byEncounter = new Map(), spread = new Map(), found = new Map()
  for (const boss of bosses) {
    byEncounter.set(boss.encounter, boss)
    for (const npc of boss.npcs) byNpc.set(npc, boss)
  }
  for (const [source, rows] of Object.entries(records))
    for (const { npc, encounter, item, drops } of rows) {
      const boss = byNpc.get(npc) ?? byEncounter.get(encounter)
      const unit = boss ? 'e' + boss.encounter : npc
      if (unit) spread.set(item, (spread.get(item) ?? new Set()).add(unit))
      if (!boss || boss.items.includes(item) || worldDrops.has(item)) continue
      const key = boss.encounter + ':' + item
      const entry = found.get(key) ?? { encounter: boss.encounter, item, seen: {} }
      entry.seen[source] = (entry.seen[source] ?? 0) + drops
      found.set(key, entry)
    }
  const most = ({ seen }) => Math.max(...Object.values(seen))
  return [...found.values()]
    .filter((entry) => {
      const known = quality(entry.item)
      // Unknown numbers from the old game are quest items, keys and reagents.
      const worth = known === undefined ? entry.item > 200000 : known > 2
      return worth && spread.get(entry.item).size < 4 && most(entry) > 1
    })
    .sort((a, b) => most(b) - most(a))
}

/**
 * Our epics that no boss drops, as far as their numbers lie in or beside a thousand in which ten or
 * more epics do come from a boss. The item table holds thousands more, from the old game and PvP.
 */
export function homelessEpics(gear, loot) {
  const linked = new Set(Object.values(loot.bosses).flat())
  const epics = new Map([
    ...loot.items.filter((i) => i[4] === 4).map((i) => [i[0], i[2]]),
    ...gear.filter((i) => i[3] === 4).map((i) => [i[0], i[2]]),
  ])
  const block = (id) => Math.floor(id / 1000)
  const used = {}
  for (const id of epics.keys()) if (linked.has(id)) used[block(id)] = (used[block(id)] ?? 0) + 1
  const near = (id) => [-1, 0, 1].some((step) => used[block(id) + step] > 9)
  return [...epics].filter(([id]) => !linked.has(id) && near(id)).sort(([a], [b]) => a - b)
}

/** Set pieces share a first word or an ending such as "of Glory", so a whole set takes one entry. */
export function bySet(items) {
  const kin = (name) => [/ of .+$/.exec(name)?.[0], /^\S+ /.exec(name)?.[0]].filter(Boolean)
  const count = {}
  for (const [, name] of items) for (const part of kin(name)) count[part] = (count[part] ?? 0) + 1
  const sets = new Map()
  for (const [id, name] of items) {
    const set = kin(name).find((part) => count[part] > 4)
    const key = set ?? id + ' ' + name
    if (!sets.has(key)) sets.set(key, [])
    sets.get(key).push(id)
  }
  return [...sets].map(([key, ids]) =>
    ids.length > 1 ? ids[0] + ' to ' + ids.at(-1) + ' “' + key.trim() + '” (' + ids.length + ')' : key,
  )
}

/** The day a guide says it was updated on, "3rd Mar, 2027". */
export function updated(html) {
  const words = plain(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ')
  const [, day, month, year] = /\bUpdated:? ?(\d{1,2})(?:st|nd|rd|th)? ([A-Z][a-z]{2})[a-z]*,? (\d{4})/i.exec(words) ?? []
  const time = Date.parse(day + ' ' + month + ' ' + year + ' UTC')
  return time ? new Date(time).toISOString().slice(0, 10) : undefined
}

/** The day of the newest hotfix for each class. */
export function classChanges(entries) {
  const days = {}
  for (const { date, path } of entries) {
    const name = /^classes$/i.test(path[0]) && path[1]?.toLowerCase()
    if (name && !(days[name] >= date)) days[name] = date
  }
  return days
}

/**
 * Gear lists a person has to compare again, oldest first: the page behind the list changed after our
 * revision, or a hotfix changed the class.
 */
export function gearToCheck(sets, sources, changes = {}) {
  return sets
    .map((set) => ({ ...set, ...sources[set.id], hotfix: changes[set.id.split('/')[0]] }))
    .filter((s) => s.page > s.revision || s.hotfix > s.revision)
    .sort((a, b) => a.revision.localeCompare(b.revision) || a.id.localeCompare(b.id))
    .map((s) =>
      [
        s.revision + ' ' + s.id,
        s.page > s.revision && 'page changed ' + s.page,
        s.hotfix > s.revision && 'class changed ' + s.hotfix,
        s.look && (s.look.length ? 'look at ' + s.look.join(', ') : 'nothing stands out'),
        s.guide,
      ].filter(Boolean).join(' · '),
    )
}

const table = (name) => JSON.parse(readFileSync(new URL('../src/gear/' + name + '.json', import.meta.url), 'utf8'))
const rules = new Map()
let last = 0
async function get(url) {
  await pause(Math.max(0, last + 1000 - Date.now()))
  try {
    return await fetch(url, { headers: { 'User-Agent': 'data-check' }, signal: AbortSignal.timeout(60000) })
  } catch (error) {
    throw Error('no answer (' + (error.cause?.code ?? error.name) + '). Check the connection.')
  } finally {
    last = Date.now()
  }
}
async function read(url, as = 'json') {
  const { origin, pathname } = new URL(url)
  if (!rules.has(origin)) {
    const robots = await get(origin + '/robots.txt')
    if (robots.status >= 500) throw Error('robots.txt answers HTTP ' + robots.status)
    rules.set(origin, robots.ok ? await robots.text() : '')
  }
  if (!allowed(rules.get(origin), pathname)) throw Error('robots.txt does not allow this address any more')
  const answer = await get(url)
  if (!answer.ok) throw Error('HTTP ' + answer.status)
  return answer[as]()
}

async function check(offline) {
  const loot = table('loot'), gear = table('items').items
  const known = new Map([...gear.map((i) => [i[0], [i[2], i[3]]]), ...loot.items.map((i) => [i[0], [i[2], i[4]]])])
  const journal = clientCatalog.filter((b) => !hiddenFromJournal(b.encounter))
  const { sets } = table('best')
  const { lists } = JSON.parse(readFileSync(new URL('gear-sources.json', import.meta.url), 'utf8'))
  let failed = false, changes = {}
  async function section(title, work) {
    console.log('\n' + title)
    try {
      const lines = await work()
      for (const line of lines) console.log('  ' + line)
    } catch (error) {
      failed = true
      console.log('  Not read: ' + error.message)
    }
  }
  console.log('Our snapshot: ' + loot.build + ', ' + loot.date)
  if (!offline) {
    await section('Live client, wago.tools', async () => {
      const { version, created_at } = await read(builds)
      return [version === loot.build ? 'Same build' : version + ' since ' + created_at.slice(0, 10)]
    })
    await section('Hotfixes since ' + loot.date + ' about instances, bosses or loot, ' + hotfixTopic, async () => {
      const topic = await read(hotfixTopic + '.json')
      const all = hotfixes(topic.post_stream.posts[0].cooked)
      if (!all.length) throw Error('the post has a new layout')
      changes = classChanges(all)
      const fresh = aboutLoot(all.filter((e) => e.date >= loot.date), journal.flatMap((b) => [b.zoneEn, b.nameEn]))
      return fresh.length
        ? fresh.map((e) => [e.date, ...e.path, e.text].join(' · '))
        : ['None. The newest entry is from ' + all[0].date]
    })
    await section('Drops our lists lack, recorded at least twice, and how often', async () => {
      const { products } = await read(egLink + 'index.json')
      const npcs = new Map(journal.map((b) => [b.encounter, new Set(b.npc ? [b.npc] : [])]))
      const records = { 'EG Link': [], 'EG Link rolls': [] }
      for (const [build, sets] of Object.entries(products.wowf ?? {})) {
        if (newer(loot.build, build)) continue
        const folder = egLink + 'wowf/' + build + '/'
        if (sets.loot)
          for (const [table, rows] of Object.entries(fromEgLink(await read(folder + 'loot.json'))))
            records[table] = records[table].concat(rows)
        if (!sets.encounters) continue
        const { encounters } = await read(folder + 'encounters.json')
        for (const [id, { bosses = [] }] of Object.entries(encounters))
          for (const npc of bosses) npcs.get(+id)?.add(npc)
      }
      records['Drop Tables'] = fromDropTables(await read(dropTables))
      const bosses = journal.map((b) => ({ encounter: b.encounter, npcs: npcs.get(b.encounter), items: loot.bosses[b.encounter] }))
      const names = new Map(journal.map((b) => [b.encounter, b.nameEn]))
      const lines = unlisted(records, bosses, (id) => known.get(id)?.[1]).map(({ encounter, item, seen }) =>
        encounter + ' ' + names.get(encounter) + ': ' + item + ' ' + (known.get(item)?.[0] ?? 'not in our tables') +
          ', ' + Object.entries(seen).map(([source, drops]) => source + ' ' + drops).join(', '))
      return [
        ...(lines.length ? lines : ['None']),
        'EG Link: Data from Efficient Games (https://efficient.games), licensed under CC BY 4.0',
        'Drop Tables: Forever Drop Tables contributors, https://github.com/valcheffnet/DropTables, CC BY-SA 4.0',
      ]
    })
    await section('Readable gear guides that changed after we compared them', async () => {
      const lines = []
      for (const [id, { read: pages = {} }] of Object.entries(lists))
        for (const [url, day] of Object.entries(pages)) {
          // BisBeard computes its lists anew every day. Its date says nothing.
          if (new URL(url).hostname === 'forever.bisbeard.com') continue
          const now = updated(await read(url, 'text'))
          if (!now) throw Error(url + ' has a new layout')
          if (now > day) lines.push(id + ': ' + now + ', we compared ' + day + ' · ' + url)
        }
      return lines.length ? lines : ['None']
    })
  }
  const epics = homelessEpics(gear, loot)
  console.log('\nOur epics without a boss, numbered like the raid loot: ' + epics.length)
  for (const entry of bySet(epics)) console.log('  ' + entry)
  const due = gearToCheck(sets, lists, changes)
  console.log('\nGear lists to compare by hand, scripts may not read their pages: ' + due.length + ' of ' + sets.length)
  for (const line of due) console.log('  ' + line)
  return !failed
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  process.exitCode = (await check(process.argv.includes('--offline'))) ? 0 : 1
