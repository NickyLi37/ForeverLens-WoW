import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleBattle } from '../demo.mjs'
import { catalog } from '../src/catalog.ts'
import { parseLog } from '../src/parser.ts'
import { picturesOf, reportPictures } from '../src/slim.ts'

const { fights } = parseLog(exampleBattle(), 'slim.txt')
const deep = fights.filter((f) => f.mapId === 3052)

test('a slim report keeps the pictures of its raid and leaves out the others', () => {
  const keep = picturesOf(deep)
  for (const key of ['zones/3052', 'wide/3052', 'raid/3052', 'spell/inv_box_01']) assert.ok(keep.has(key), key)
  // Bosses without a pull are listed next to the ones that were fought.
  for (const b of catalog.filter((b) => b.mapId === 3052)) assert.ok(keep.has('boss/' + b.encounter))
  for (const key of ['zones/2981', 'wide/2981', 'raid/2981', 'boss/3337', 'zones/429'])
    assert.ok(!keep.has(key), key)
  assert.ok(picturesOf(fights).has('boss/3337'))
  // The journal leaves this encounter out, so no list of bosses brings its portrait along.
  assert.ok(picturesOf([{ ...deep[0], encounter: 3312, mapId: 2959 }]).has('boss/3312'))
})

test('worn gear, talents, classes and spells without an ID bring their icons', () => {
  const [first] = deep
  const player = first.actors.find((a) => a.kind === 'player' && a.gear && a.talents)!
  const bare = { ...first, encounter: 0, events: [], actors: [] }
  const extra = (f: typeof first) =>
    [...picturesOf([f])].filter((key) => !picturesOf([bare]).has(key))
  assert.deepEqual(extra({ ...bare, actors: [{ ...player, opening: [], prep: [], talents: undefined, gear: undefined }] }), [
    'class/' + player.spec,
  ])
  assert.ok(extra({ ...bare, actors: [{ ...player, talents: undefined }] }).length > 8)
  assert.ok(extra({ ...bare, actors: [{ ...player, gear: undefined }] }).length > 30)
  const fall = { t: 1, kind: 'damage' as const, src: '', dst: player.id, spell: 'Falling' }
  assert.deepEqual(extra({ ...bare, events: [fall] }), ['spell/spell_magic_featherfall'])
})

test('slim reports keep creature icons plus the talent and BiS icons for unplayed classes', () => {
  const source = deep[0]
  const enemy = { ...source.actors[0], id: 'Creature-0-1-2-3-268252-9', kind: 'enemy' as const, name: 'Cat' }
  const f = { ...source, result: 'pack' as const, name: 'Cat', encounter: 0, actors: [enemy], events: [] }
  const keep = reportPictures([f])
  assert.ok(keep.has('spell/ability_hunter_pet_cat'))
  assert.ok(keep.has('class/1485'))
  assert.ok([...keep].filter(k => k.startsWith('spell/')).length > 400)
  assert.ok(![...keep].some(k => k.startsWith('portrait/') || k.startsWith('fitting/')))
})
