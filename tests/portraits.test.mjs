import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { catalog } from '../src/catalog.ts'
import { readPortraits } from '../scripts/portraits.mjs'
import { actorSubject, creatureFallback, creatureID, encounterSubject, fightSubject, subject } from '../src/enemies.ts'

const actor = (id, name, spawn = 1) => ({ id: 'Creature-0-21-229-1-' + id + '-' + spawn, kind: 'enemy', name })
const pull = (actors, hits, name = 'Pack') => ({
  result: 'pack', name, encounter: 0, actors,
  events: hits.map(([a, amount]) => ({ kind: 'damage', dst: a.id, amount })),
})
const first = actor(10317, '黑手精英')
const next = actor(9818, '黑手召唤师')
const twin = actor(9818, next.name, 2)

test('Only creature or vehicle GUIDs can identify an enemy. Unknown bosses never inherit the largest add', () => {
  for (const prefix of ['Player', 'Pet', 'GameObject', 'Vignette', 'Item'])
    assert.equal(creatureID(prefix + '-0-1-2-3-10424-123'), 0)
  assert.equal(creatureID('Vehicle-0-1-2-3-999999-007'), 999999)
  assert.equal(creatureID('Creature-0-1-2-3-99999999999999999-4'), 0)
  assert.equal(creatureID('Creature-0-1-2-3-0-4'), 0)
  assert.equal(actorSubject({ ...first, kind: 'pet' }).npc, 0)
  assert.equal(actorSubject({ ...first, id: 'Player-2-1' }).npc, 0)
  assert.equal(actorSubject({ ...first, name: '联盟弓箭手' }).npc, 10317)
  const add = { ...first, kind: 'boss' }
  const wipe = { ...pull([add], [[add, 9999]], 'New boss'), result: 'wipe', encounter: 99999 }
  assert.equal(fightSubject(wipe).npc, 0)
  assert.equal(fightSubject({ ...wipe, name: '奥妮克希亚' }).npc, 0)
  assert.equal(fightSubject({ ...wipe, name: '盖斯', actors: [] }).npc, 0)
  assert.equal(fightSubject({ ...wipe, name: '盖斯', actors: [actor(995522, '盖斯')] }).npc, 995522)
  assert.equal(fightSubject({ ...wipe, encounter: 1084 }).npc, 10184)
  assert.equal(fightSubject({ ...wipe, encounter: 3312 }).npc, 0)
  assert.equal(fightSubject({ ...wipe, name: first.name }).npc, 10317)
})

test('A named pack matches its label. Unnamed packs aggregate a species and never guess a tie', () => {
  const pet = { ...actor(10184, 'Onyxia'), kind: 'pet' }
  const run = pull([first, next, twin, pet], [[first, 30], [next, 19], [twin, 12], [pet, 9000]])
  assert.equal(fightSubject(run).npc, 9818)
  assert.equal(fightSubject({ ...run, name: first.name + ' 等 4 个目标' }).npc, 10317)
  const tied = pull([first, next], [[first, 96], [next, 96]])
  assert.equal(fightSubject(tied).npc, 0)
  assert.equal(fightSubject({ ...tied, name: first.name + ' 等 2 个目标' }).npc, 10317)
  assert.equal(fightSubject({ ...tied, name: next.name + ' #7' }).npc, 9818)
  assert.equal(fightSubject(pull([], [], '联盟弓箭手（7）')).npc, 13358)
  assert.equal(fightSubject(pull([], [], 'Frostwolf Bowman')).npc, 13359)
  assert.equal(fightSubject(pull([], [], 'Guardian Effigy')).npc, 0)
  assert.equal(fightSubject(pull([], [], '奥妮克希亚')).npc, 10184)
  assert.equal(fightSubject(pull([], [], '???')).npc, 0)
  assert.equal(run.result, 'pack')
  assert.equal(run.encounter, 0)
})

test('Each encounter has a usable portrait. Known creatures use matching visuals, then named icons', () => {
  const units = JSON.parse(readFileSync('src/gear/units.json'))
  const { table: { scenes } } = readPortraits()
  assert.ok(Object.keys(units.units).length >= 10000)
  assert.ok(Object.keys(scenes).length >= 550)
  const missing = []
  const { portraits } = JSON.parse(readFileSync('art/manifest.json'))
  for (const { encounter, npc } of catalog) {
    const s = encounterSubject(encounter)
    assert.ok(s.npc && s.encounter === encounter)
    // A group encounter can link its controller while showing the actor
    // used for the journal portrait, e.g. Deathless Guardians.
    if (npc && npc !== s.npc)
      assert.ok(portraits['boss/' + encounter].display[s.npc].includes(s.display))
    if (!scenes[s.display]) missing.push(s.npc)
    assert.ok(['jpg', 'webp', 'png'].some((ext) => existsSync('art/boss/' + encounter + '.' + ext)), String(encounter))
  }
  assert.deepEqual(missing, [])
  for (const npc of [10424, 10317, 9818, 13358, 13359, 9098, 10470, 10472, 10184, 11262, 256478, 250080])
    assert.ok(scenes[subject(npc).display], String(npc))
  const icons = new Set([...Object.keys(units.units), ...Object.keys(units.icons)].map((s) => creatureFallback(subject(+s))))
  icons.delete('')
  for (const icon of icons) assert.ok(['jpg', 'webp'].some((ext) => existsSync('art/spell/' + icon + '.' + ext)), icon)
  assert.equal(creatureFallback(subject(268252)), 'ability_hunter_pet_cat')
  assert.equal(creatureFallback(subject(999999)), '')
})

test('Barrow Deeps uses the display and model pair reported by the 71619 client, including both Sayaad', () => {
  const { table: { scenes, rigs } } = readPortraits()
  for (const [boss, npc, display, file, name] of [
    [3485, 259905, 105317, 4382565, '拉弗斯'],
    [0, 259906, 2834, 126081, '达莉莎'],
    [3487, 259911, 142070, 974343, '德利纳尔·歌木'],
    [3490, 259912, 142071, 7581814, '索尼娅·暗影之谷'],
    [3488, 259913, 144614, 125427, '翁布里诺斯'],
  ]) {
    const target = actor(npc, name)
    assert.equal(actorSubject(target).display, display)
    if (boss) {
      assert.equal(encounterSubject(boss).npc, npc)
      assert.equal(fightSubject({ ...pull([], []), result: 'wipe', encounter: boss }).display, display)
    } else assert.equal(actorSubject({ ...target, id: '' }).display, display)
    assert.equal(scenes[display].model, file)
    assert.ok(rigs[file].clips[0][1] > 1)
  }
  const shoulders = scenes[142070].parts.filter(([, tex, mount]) => tex === 7672477 && mount)
  assert.equal(new Set(shoulders.map((p) => p[2])).size, 2)
})
