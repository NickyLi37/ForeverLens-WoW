import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import fs from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { brotliCompressSync } from 'node:zlib'
import kit from '../desktop/addon.cjs'
import { contentStore } from '../desktop/content.cjs'
import { contentUpdates } from '../desktop/content-updates.cjs'
import pack from '../desktop/content-pack.cjs'
import { misfit, tables } from '../desktop/content-shape.cjs'
import { referenceURL } from '../desktop/guide-links.cjs'
import { codeOf as luaCode, strange } from '../desktop/lua-data.cjs'
import { allowedURL, signedBytes as installerBytes } from '../desktop/update-manifest.cjs'
import {
  codeOf, contentFiles, digestOf, fitting, makePack, numbered, running, verifyPack, writePack,
} from '../scripts/content-pack.mjs'
import { audiences, mechanicTags } from '../src/guidebook.ts'
import { newerTables } from '../src/newerTables.mjs'
import { host } from './hostFake.ts'

// A key that nobody keeps, the project's own data and a server on this computer. Most tests take the
// same files with fewer rows, so that they need no megabytes.
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const signer = (bytes) => sign(null, bytes, privateKey)
const whole = contentFiles()
const builtIn = JSON.parse(whole['src/content.json'])
const rows = (name, shape, table) => Array.isArray(table) ? table.slice(0, 40)
  : shape.map && name !== 'src/gear/plans.json' && !name.startsWith('src/guides/') ? Object.fromEntries(Object.entries(table).slice(0, 40)) : table
const own = Object.fromEntries(Object.entries(whole).map(([name, text]) => {
  if (name.endsWith('.lua'))
    return [name, /^GearCN|^GearTW|^GearEN|JournalTips|BiSTips/.test(name.split('/')[1])
      ? text.split('\n').slice(0, 4).join('\n') + '\n' : text]
  const table = JSON.parse(text)
  if (/items|worn|loot/.test(name)) for (const [key, shape] of Object.entries(tables[name].has))
    if (shape.map || shape.list) table[key] = rows(name, shape, table[key])
  // Drops go with their rows.
  if (name === 'src/gear/loot.json') {
    const kept = (ids) => ids?.filter((id) => table.items.some(([known]) => known === id))
    for (const [boss, ids] of Object.entries(table.bosses)) table.bosses[boss] = kept(ids)
    for (const group of Object.values(table.zones).flat())
      Object.assign(group, { items: kept(group.items), recipes: kept(group.recipes) })
  }
  return [name, JSON.stringify(rows(name, tables[name], table))]
}))
const next = builtIn.number + 1
const day = '2027-01-08'
const current = '1.8.2'
const copy = (name) => own[name]
/** The project's data as if they were made as number `number`. */
function files(number, { date = day, program = '1.7.0', change = {}, base = own } = {}) {
  const all = Object.fromEntries(Object.entries(base).map(([name, text]) =>
    [name, text.replace(/^-- Guide data .*/, '-- Guide data ' + number + ' · ' + date)]))
  all['src/content.json'] = JSON.stringify({ ...builtIn, number, date, program })
  return { ...all, ...change }
}
const made = (number, { date = day, program = '1.7.0', ...more } = {}) =>
  makePack(files(number, { date, program, ...more }), { number, date, program }, signer, 1)
const newest = made(next)
const open = (bytes, more) => pack.openPack(bytes, { current, copy, key: publicKey, ...more })
/** All of the data, for the addon that comes with the program. */
const complete = made(next, { base: whole })
const inFull = { copy: (name) => whole[name] }
const refused = (reason, run, needs) =>
  assert.throws(run, (error) => error.reason === reason && error.needs === needs, reason)
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lens-guides-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }))
  return dir
}

test('页面用到的每张表都写明归内容还是归程序，读日志的线程不用内容表', () => {
  const program = ['src/abilities.json', 'src/consumables.json', 'src/en.json', 'src/spellVariants.json', 'src/links.json', 'src/dispellable.json',
    'src/gear/units.json', 'art/banners/index.json']
  /** Modules and tables that a file needs, however far away. */
  function needs(entry, seen = new Set()) {
    if (seen.has(entry)) return seen
    seen.add(entry)
    if (!/\.tsx?$|\.mjs$/.test(entry)) return seen
    for (const [, kind, path] of readFileSync(entry, 'utf8').matchAll(/^(?:import|export)( type)?\b[^'"]*?from '(\.[^']+)'/gms))
      if (!kind) needs(relative('.', resolve(dirname(entry), path)).replaceAll('\\', '/'), seen)
    return seen
  }
  const used = [...needs('src/index.tsx')].filter((name) => name.endsWith('.json') && !name.startsWith('src/locales/'))
  assert.ok(used.length > 15)
  for (const name of used)
    assert.ok(Object.hasOwn(tables, name) !== program.includes(name),
      name + ': name it in desktop/content-shape.cjs, or in this test as part of the program')
  for (const name of Object.keys(tables)) assert.ok(used.includes(name), name + ' is not used')
  // Their copies of the tables come with the program and would stay behind.
  for (const entry of ['src/worker.ts', 'desktop/watcher.ts', 'src/Brief.tsx'])
    assert.deepEqual([...needs(entry)].filter((name) => Object.hasOwn(tables, name)), [], entry)
})

test('内容表都符合约定的格式，多出来的字段、不对的类型和危险的键名都不收', () => {
  for (const [name, shape] of Object.entries(tables)) assert.equal(misfit(shape, JSON.parse(whole[name])), undefined, name)
  const guide = tables['src/guides/raids.json']
  const raids = own['src/guides/raids.json']
  const wrong = (change) => {
    const table = JSON.parse(raids)
    change(table, table[3337])
    return misfit(guide, table)
  }
  assert.equal(wrong(() => {}), undefined)
  for (const change of [
    (_, g) => delete g.tank,
    (_, g) => (g.tank = ['只有一句']),
    (_, g) => (g.tank = ['好', 1]),
    (_, g) => (g.html = '<b>'),
    (_, g) => (g.who = 'all'),
    (_, g) => (g.status = 'new'),
    (_, g) => (g.checked = '2026-13-01'),
    (_, g) => (g.mechanics[0].tags = ['new']),
    (_, g) => (g.mechanics[0].ids = ['1']),
    (_, g) => (g.mechanics[0].ids = [-1]),
    (_, g) => (g.mechanics[0].how[0] = 'x'.repeat(2001)),
    (_, g) => (g.mechanics[0].how[0] = 'a\u0000b'),
    (_, g) => (g.sources = 'd227'),
    (table) => (table.boss = table[3337]),
    (table) => (table['01'] = table[3337]),
  ]) assert.ok(wrong(change), String(change))
  const card = guide.map.may.mechanics.list.has
  assert.deepEqual([...card.tags.list.of].sort(), [...mechanicTags].sort())
  assert.deepEqual([...card.who.of].sort(), [...audiences].sort())
  const links = tables['src/guides/sources.json']
  assert.equal(misfit(links, { a: 'https://example.org/a' }), undefined)
  for (const text of ['{"a":"http://example.org/a"}', '{"a":"javascript:alert(1)"}', '{"a":"https://example.org/\\"x"}',
    '{"__proto__":"https://example.org/a"}', '{"constructor":"https://example.org/a"}', '[]', 'null', '{"a":null}'])
    assert.ok(misfit(links, JSON.parse(text)), text)
})

test('插件数据文件里只能有数据，代码要和程序自带的一字不差', () => {
  const base = [
    '-- Guide data 1 · 2026-12-31', 'local F = ForeverLensCore', 'if not F or not F.active then return end',
    'local function word(cn,en)', '    if F.zh then return cn end', '    return en', 'end',
    'F.items = {', '    [1]={"a",word("甲","A"),-2.5,true,nil,icon="Interface\\\\Icons\\\\x"},', '}',
    'local names', 'if F.locale == "deDE" then', '    names={', '        [1]="ä",', '    }', 'end',
    'if names then for id, text in pairs(names) do F.items[id][6]=text end end',
    'F.art = F.locale == "esMX" and "a" or "b"', 'word("甲","A")', '',
  ].join('\n')
  const changed = (from, to) => {
    assert.equal(base.split(from).length, 2, from)
    return base.replace(from, to)
  }
  assert.equal(strange(base, base), undefined)
  for (const [from, to] of [
    ['"a",word', '"b \\"c\\" \\n",word'],
    ['[1]={"a"', '[1]={{},{{1,2},x={y="z"}},"a"'],
    ['    }\nend', '        [2]="ö",\n    }\nend'],
    ['word("甲","A")\n', 'word("甲","A")\nword("乙","B")\n-- 说明 os.execute("x")\n'],
    ['F.art = ', 'F.items = {}\nF.art = '],
  ]) assert.equal(strange(changed(from, to), base), undefined, to)
  for (const [from, to] of [
    // Calls, functions and names that the program's own copy does not have.
    ['F.art = ', 'os.execute("x")\nF.art = '],
    ['F.art = ', 'print("x")\nF.art = '],
    ['F.art = ', 'F.call("x")\nF.art = '],
    ['F.art = ', 'F.version = "9"\nF.art = '],
    ['F.art = ', 'F["items"] = {}\nF.art = '],
    ['F.art = ', 'word = 1\nF.art = '],
    ['F.art = ', 'local word = 1\nF.art = '],
    ['F.art = ', 'for i = 1, 9 do end\nF.art = '],
    ['F.art = ', 'while true do end\nF.art = '],
    ['F.art = ', 'if true then F.items = {} end\nF.art = '],
    ['"a",word', 'loadstring("x"),word'],
    ['"a",word', 'word(print("x")),word'],
    ['"a",word', 'function() end,word'],
    ['"a",word', '"a".."b",word'],
    ['"a",word', 'F.items,word'],
    ['"a",word', '#"a",word'],
    ['"a",word', '[print]=1,word'],
    // The same code with a change in it.
    ['return cn end', 'return print(cn) end'],
    ['if F.zh then', 'if F.zh and print("x") then'],
    ['pairs(names)', 'pairs(F.items)'],
    ['F.locale == "deDE" then', 'F.locale == "deDE" or true then'],
    ['ForeverLensCore', '_G'],
    // Ways to hide code from a reader that is not Lua, and what the game would act on.
    ['-- Guide data 1', '-- x\rprint("x")\n-- Guide data 1'],
    ['F.art = ', '--[[ x\n]] print("x") --[[\n]]\nF.art = '],
    ['F.art = ', '--[==[ ]==] print("x")\nF.art = '],
    ['"a",word', '[==[a]==],word'],
    ['"a",word', '\'a\',word'],
    ['"a",word', '"\\065",word'],
    ['"a",word', '"|cffff0000a|r",word'],
    ['"a",word', '"a\u0000",word'],
    ['"a",word', '0x10,word'],
    ['"a",word', '1e9,word'],
    ['"a",word', '"a"\u00a0,word'],
    ['"a",word', '{'.repeat(20) + '}'.repeat(20) + ',word'],
    ['F.art = ', ';F.art = '],
    ['word("甲","A")\n', 'word("甲","A"'],
    ['word("甲","A")\n', 'word("甲","A"))\n'],
    ['end\nif names', 'if names'],
    // Something is missing that the addon needs.
    ['if names then for id, text in pairs(names) do F.items[id][6]=text end end\n', ''],
    ['F.art = F.locale == "esMX" and "a" or "b"\n', ''],
  ]) assert.ok(strange(changed(from, to), base), to)
  assert.ok(luaCode(base).some((piece) => piece.startsWith('local function word')))
})

test('数据包要有发布者的签名，改一个字节、换密钥、截断或多出内容都打不开', () => {
  assert.ok(complete.length > 500000 && open(complete, inFull).header.number === next)
  const { header, tables: page, lua } = open(newest)
  assert.deepEqual([header.number, header.date, header.program], [next, day, '1.7.0'])
  assert.deepEqual(Object.keys(page), Object.keys(tables))
  assert.deepEqual([...lua.keys()], pack.luaFiles)
  assert.equal(lua.size, 10)
  const line = newest.indexOf(10)
  const flipped = (at) => {
    const bytes = Buffer.from(newest)
    bytes[at] ^= 1
    return bytes
  }
  for (const at of [0, 20, line - 5, line, line + 1, newest.length >> 1, newest.length - 1])
    refused('integrity', () => open(flipped(at)))
  refused('integrity', () => open(newest, { key: generateKeyPairSync('ed25519').publicKey }))
  // Without a key of the test the publisher's own counts.
  refused('integrity', () => open(newest, { key: undefined }))
  for (const bytes of [Buffer.alloc(0), Buffer.from('MZ'), newest.subarray(0, -1), newest.subarray(0, line + 1),
    Buffer.concat([newest, Buffer.from('x')]), Buffer.concat([Buffer.alloc(2000, 32), newest])])
    refused('integrity', () => open(bytes))
  // Another first line in front of the same data.
  const body = newest.subarray(line + 1)
  const under = (data, signature = signer(pack.signedBytes(data)).toString('base64')) =>
    Buffer.concat([Buffer.from(JSON.stringify({ ...data, signature }) + '\n'), body])
  const { signature, ...data } = header
  assert.equal(open(under(data)).header.number, next)
  for (const patch of [{ number: next + 5 }, { date: '2028-01-01' }, { program: '1.0.0' }])
    refused('integrity', () => open(under({ ...data, ...patch }, signature)))
  for (const patch of [{ product: 'Other' }, { kind: 'windows-x64' }, { number: 0 }, { number: 1.5 }, { date: 'x' }, { program: '1' },
    { size: data.size - 1 }, { size: 1e9 }, { unpacked: data.unpacked - 1 }, { unpacked: data.unpacked + 1 }, { unpacked: 1e9 },
    { sha256: '0'.repeat(64) }, { note: 'x' }])
    refused('integrity', () => open(under({ ...data, ...patch })))
  // A signed list of an installer is no guide data, whatever it is called.
  const installer = { product: 'ForeverLens', platform: 'guides', version: '9.0.0', size: data.size, sha256: data.sha256 }
  refused('integrity', () => open(Buffer.concat([
    Buffer.from(JSON.stringify({ ...installer, signature: signer(installerBytes(installer)).toString('base64') }) + '\n'), body,
  ])))
})

test('签过名但不适合这个版本的数据也不用，需要新程序时说出版本', () => {
  refused('program', () => open(made(next, { program: '1.8.3' })), '1.8.3')
  assert.equal(open(made(next, { program: current })).header.program, current)
  const sealed = (all, header = {}) => makePack(all, { number: next, date: day, program: '1.7.0', ...header }, signer, 1)
  const without = files(next)
  delete without['src/gear/odds.json']
  const raids = JSON.parse(own['src/guides/raids.json'])
  delete raids[3337].tank
  const lists = JSON.parse(own['src/gear/best.json'])
  lists.sets.pop()
  const boss = JSON.parse(own['src/gear/loot.json']), zone = structuredClone(boss)
  Object.values(boss.bosses)[0].push(999001)
  Object.values(zone.zones)[0][0].items.push(999001)
  const lua = 'ForeverLens_Journal/Odds.lua'
  const mark = '-- Guide data ' + next + ' · ' + day + '\n'
  for (const [what, bytes] of Object.entries({
    'a table is missing': sealed(without),
    'an unknown file': sealed(files(next, { change: { '../../evil.lua': 'x' } })),
    'no text': sealed(files(next, { change: { [lua]: 1 } })),
    'a broken table': sealed(files(next, { change: { 'src/gear/odds.json': '{' } })),
    'another shape': sealed(files(next, { change: { 'src/guides/raids.json': JSON.stringify(raids) } })),
    'code in the Lua data': sealed(files(next, { change: { [lua]: files(next)[lua] + 'os.exit()\n' } })),
    'Lua data of another number': sealed(files(next, { change: { [lua]: own[lua] } })),
    'another number inside': sealed(files(next + 1), { number: next }),
    'another day inside': sealed(files(next), { date: '2027-02-01' }),
    'a list': sealed([]),
    'a source nobody gave': sealed(files(next, { change: { 'src/guides/sources.json': '{}' } })),
    'no gear list for a specialization': sealed(files(next, { change: { 'src/gear/best.json': JSON.stringify(lists) } })),
    'no build for one': sealed(files(next, { change: { 'src/gear/plans.json': '{}' } })),
    'a drop of a boss without a name': sealed(files(next, { change: { 'src/gear/loot.json': JSON.stringify(boss) } })),
    'a drop of a zone without a name': sealed(files(next, { change: { 'src/gear/loot.json': JSON.stringify(zone) } })),
    'no talents for a class': sealed(files(next, { change: { 'src/gear/talents.json': '{}' } })),
    'another file in its place': sealed(files(next, { change: { [lua]: mark + own['ForeverLens_BiS/BiSTips.lua'] } })),
  })) refused('content', () => open(bytes))
  // Unpacking stops at the size in the header, which has a limit of its own.
  const bomb = Buffer.alloc(40 * 1024 * 1024)
  const packed = brotliCompressSync(bomb)
  const { signature, ...data } = open(newest).header
  for (const unpacked of [1000, 32 * 1024 * 1024, bomb.length]) {
    const header = { ...data, size: packed.length, unpacked, sha256: sha(packed) }
    const line = JSON.stringify({ ...header, signature: signer(pack.signedBytes(header)).toString('base64') })
    refused('integrity', () => open(Buffer.concat([Buffer.from(line + '\n'), packed])))
  }
})
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')

function shelf(t, options = {}) {
  const dir = options.dir ?? temp(t)
  const notes = []
  const store = contentStore({ dir, current, copy, key: publicKey, note: (e) => notes.push(e), ...options })
  store.open()
  return { store, dir, notes, file: join(dir, 'guide-data', 'ForeverLens-Guides.flpack') }
}

test('新数据等下次启动时启用，旧的和重放的数据包都不收，等着的那份可以再选一次', (t) => {
  const { store, dir, file } = shelf(t)
  assert.deepEqual([store.used().number, store.tables(), store.lua()], [builtIn.number, undefined, undefined])
  refused('old', () => store.keep(made(builtIn.number)))
  assert.ok(!existsSync(file))
  const third = made(next + 1)
  store.keep(newest)
  assert.equal(store.waiting().number, next)
  // The open page goes on with what it was started with.
  assert.deepEqual([store.used().number, store.tables()], [builtIn.number, undefined])
  store.keep(newest)
  store.keep(third)
  refused('old', () => store.keep(newest))
  store.open()
  assert.deepEqual([store.used().number, store.used().date, store.waiting()], [next + 1, day, undefined])
  assert.deepEqual(JSON.parse(store.tables()['src/content.json']).number, next + 1)
  assert.ok(store.lua().get('ForeverLens_BiS/BestData.lua').toString().startsWith('-- Guide data ' + (next + 1)))
  refused('old', () => store.keep(newest))
  refused('integrity', () => store.keep(newest.subarray(0, 5000)))
  assert.equal(shelf(t, { dir }).store.used().number, next + 1)
  // A program with the same or newer data of its own takes over and clears up.
  const after = shelf(t, { dir, builtIn: { number: next + 1, date: day } })
  assert.equal(after.store.tables(), undefined)
  assert.ok(!existsSync(file))
})

test('存下来的数据包坏了、放了别的东西或写到一半时，继续用自带数据', (t) => {
  const { store, dir, file } = shelf(t)
  store.keep(newest)
  const broken = Buffer.from(newest)
  broken[broken.length - 9] ^= 4
  writeFileSync(file, broken)
  const { store: again, notes } = shelf(t, { dir })
  assert.equal(again.used().number, builtIn.number)
  assert.equal(notes.length, 1)
  assert.ok(!existsSync(file))
  // The program ends in the middle of writing: the finished file has its name only at the end.
  again.keep(newest)
  const rename = t.mock.method(fs, 'renameSync', () => { throw Object.assign(Error('power'), { code: 'EIO', path: file }) })
  assert.throws(() => again.keep(made(next + 1)), /power/)
  rename.mock.restore()
  writeFileSync(file + '.tmp', newest.subarray(0, 700))
  assert.equal(shelf(t, { dir }).store.used().number, next)
  // A folder in its place, or data that an older program cannot use yet.
  rmSync(file)
  mkdirSync(file)
  assert.equal(shelf(t, { dir }).store.used().number, builtIn.number)
  rmSync(file, { recursive: true })
  writeFileSync(file, made(next, { program: '1.8.2' }))
  assert.equal(shelf(t, { dir, current: '1.8.1' }).store.used().number, builtIn.number)
  assert.equal(shelf(t, { dir }).store.used().number, next)
})

test('页面出错时新数据先让开，下次启动再试，接连两次才停用，重选一次又能用', (t) => {
  const { store, dir, file } = shelf(t)
  assert.equal(store.setAside(), undefined)
  store.keep(newest)
  store.open()
  const start = () => shelf(t, { dir }).store
  const numbers = (one) => [one.used().number, one.waiting()?.number, one.refused()]
  assert.equal(store.setAside(), 'waiting')
  assert.deepEqual([...numbers(store), store.tables()], [builtIn.number, next, 0, undefined])
  // They are in use at the next start. When that goes well, a failure much later is the first one again.
  assert.deepEqual(numbers(start()), [next, undefined, 0])
  let later = start()
  assert.equal(later.setAside(), 'waiting')
  // The page fails without them too, so it was something else.
  later.acquit()
  later = start()
  assert.equal(later.setAside(), 'waiting')
  // Used again at once, and it fails again. So does the next start in the other cases.
  later.open()
  assert.equal(later.used().number, next)
  assert.equal(later.setAside(), 'refused')
  assert.deepEqual([...numbers(later), existsSync(file)], [builtIn.number, undefined, next, false])
  assert.deepEqual(numbers(start()), [builtIn.number, undefined, next])
  // The player can still take them, and they get both tries.
  later.keep(newest)
  later = start()
  assert.deepEqual(numbers(later), [next, undefined, 0])
  assert.equal(later.setAside(), 'waiting')
  // A newer file that was waiting stays, whatever becomes of the one in use.
  later = start()
  later.keep(made(next + 1))
  assert.equal(later.setAside(), 'refused')
  assert.deepEqual([...numbers(later), existsSync(file)], [builtIn.number, next + 1, next, true])
  assert.deepEqual(numbers(start()), [next + 1, undefined, next])
})

test('玩家改回自带数据后，那份和等着的都不会自己回来，重选一次又能用', (t) => {
  const { store, dir, file } = shelf(t)
  const start = () => shelf(t, { dir }).store
  for (const ahead of [undefined, next + 1]) {
    store.keep(newest)
    store.open()
    if (ahead) store.keep(made(ahead))
    store.giveUp()
    const given = ahead ?? next
    for (const one of [store, start()]) {
      const { number } = one.used()
      assert.deepEqual([number, one.tables(), one.waiting(), one.refused()], [builtIn.number, undefined, undefined, given])
    }
    assert.ok(!existsSync(file))
  }
})

/** GitHub's part, on this computer: the list and the packs. `answer` can take over. */
async function server(t, packs, answer) {
  const asked = []
  const http = createServer((req, res) => {
    asked.push(req.url + (req.headers.range ? ' ' + req.headers.range : ''))
    if (answer?.(req, res)) return
    const latest = packs.at(-1)
    const bytes = req.url.endsWith('.json') ? latest?.subarray(0, latest.indexOf(10) + 1)
      : packs.findLast((one) => req.url.endsWith(pack.packName(JSON.parse(one.subarray(0, one.indexOf(10))).number)))
    if (!bytes) return res.writeHead(404).end()
    const start = Number(/^bytes=(\d+)-$/.exec(req.headers.range ?? '')?.[1] ?? 0)
    res.writeHead(start ? 206 : 200, {
      etag: '"1"', 'content-length': bytes.length - start,
      ...(start && { 'content-range': 'bytes ' + start + '-' + (bytes.length - 1) + '/' + bytes.length }),
    })
    res.end(bytes.subarray(start))
  })
  await new Promise((done) => http.listen(0, '127.0.0.1', done))
  t.after(() => new Promise((done) => {
    http.close(done)
    http.closeAllConnections()
  }))
  const base = 'http://127.0.0.1:' + http.address().port + '/'
  return {
    asked, packs,
    fetch: (url, init) => {
      assert.ok(pack.allowedURL(url), url)
      return fetch(url.replace(/^.*\/download\/guides\//, base), init)
    },
  }
}
function updates(t, web, options = {}) {
  const { store, dir, file } = shelf(t, options)
  const seen = []
  const guides = contentUpdates({
    dir, current: options.current ?? current, fetch: web.fetch, guide: store, key: publicKey, pause: async () => {},
    emit: (state) => seen.push(state),
  })
  guides.start()
  t.after(() => guides.stop())
  const wait = (phase, error) => t.waitFor(() => {
    const state = guides.status()
    assert.deepEqual([state.phase, state.error], [phase, error])
    return state
  }, { interval: 10, timeout: 20000 })
  return { guides, store, dir, file, seen, wait }
}

test('默认只在手动检查时联网，下载核对后等下次启用，也能中途接着下', async (t) => {
  let cut = true
  const web = await server(t, [newest], (req, res) => {
    if (!cut || !req.url.endsWith('.flpack')) return
    cut = false
    res.writeHead(200, { etag: '"1"', 'content-length': newest.length })
    res.write(newest.subarray(0, 200000))
    void t.waitFor(() => assert.equal(statSync(partial).size, 200000), { interval: 5, timeout: 20000 }).then(() => res.destroy())
    return true
  })
  const { guides, store, dir, wait, seen } = updates(t, web)
  const partial = join(dir, 'guide-data', 'download.part')
  assert.deepEqual(guides.status(), { number: builtIn.number, date: builtIn.date, mode: 'manual', phase: 'idle' })
  assert.deepEqual(web.asked, [])
  await guides.action('download')
  assert.deepEqual(web.asked, [])
  await guides.action('check')
  const { next: offer } = await wait('available')
  assert.deepEqual(offer, { number: next, date: day, size: newest.length })
  assert.deepEqual(web.asked, ['/' + pack.listName])
  await guides.action('download')
  const { ready } = await wait('ready')
  assert.deepEqual(ready, { number: next, date: day })
  assert.deepEqual(web.asked.slice(1), ['/' + pack.packName(next), '/' + pack.packName(next) + ' bytes=200000-'])
  assert.ok(seen.some((state) => state.waiting) && seen.some((state) => state.phase === 'verifying'))
  assert.deepEqual([store.used().number, existsSync(partial)], [builtIn.number, false])
  // Looking again changes nothing about the one that is ready.
  await guides.action('check')
  assert.equal((await wait('current')).ready.number, next)
  store.open()
  guides.refresh()
  assert.deepEqual(guides.status(), { number: next, date: day, mode: 'manual', phase: 'idle', newer: true })
})

test('没有发布过数据算没有更新，断网、被换过的清单和需要新程序时说明原因', async (t) => {
  const web = await server(t, [])
  const { guides, wait, store } = updates(t, web)
  await guides.action('check')
  await wait('current')
  web.packs.push(made(next, { program: '1.9.0' }))
  await guides.action('check')
  assert.equal((await wait('error', 'program')).needs, '1.9.0')
  const line = Buffer.from(newest)
  line[60] ^= 1
  web.packs.push(line)
  await guides.action('check')
  await wait('error', 'integrity')
  // The list is right, the file behind it is another one.
  const other = Buffer.concat([newest.subarray(0, newest.indexOf(10) + 1), Buffer.alloc(newest.length - newest.indexOf(10) - 1)])
  web.packs.push(other)
  await guides.action('check')
  await wait('available')
  await guides.action('download')
  await wait('error', 'integrity')
  assert.equal(store.waiting(), undefined)
  web.packs.push(newest)
  await guides.action('download')
  await wait('ready')
})

test('自动模式下载好等着，开启偏好与程序更新共用一个文件', async (t) => {
  const web = await server(t, [newest])
  const { guides, dir, wait } = updates(t, web)
  await guides.action('notify')
  await wait('available')
  assert.equal(readFileSync(join(dir, 'update-mode'), 'utf8'), 'notify')
  await guides.action('auto')
  await wait('ready')
  web.packs.push(made(next + 1))
  const again = updates(t, web, { dir })
  // The one that was ready is in use now, and the newer one gets loaded.
  assert.equal(again.store.used().number, next)
  assert.equal((await again.wait('ready')).ready.number, next + 1)
})

test('停用过的数据不会自己回来，手动检查才再提供，点了才下载', async (t) => {
  const web = await server(t, [newest], (req, res) => {
    if (!req.url.endsWith('.flpack') || req.headers.range) return
    res.writeHead(200, { etag: '"1"', 'content-length': newest.length })
    res.write(newest.subarray(0, 200000))
    return true
  })
  const first = updates(t, web)
  const { dir, store } = first
  store.keep(newest)
  for (const result of ['waiting', 'refused']) {
    store.open()
    assert.equal(store.setAside(), result)
  }
  for (const mode of ['notify', 'auto']) {
    await first.guides.action(mode)
    await first.wait('idle')
    assert.equal(first.guides.status().next, undefined)
  }
  // Whoever looks for them is asked first, also with automatic downloads.
  await first.guides.action('check')
  assert.equal((await first.wait('available')).next.number, next)
  assert.deepEqual(web.asked, Array(3).fill('/' + pack.listName))
  await first.guides.action('download')
  const partial = join(dir, 'guide-data', 'download.part')
  await t.waitFor(() => assert.equal(statSync(partial).size, 200000), { interval: 5, timeout: 20000 })
  first.guides.stop()
  // The download that was begun is not lost, and a file from elsewhere is as good.
  const second = updates(t, web, { dir })
  await second.wait('available')
  assert.deepEqual([second.guides.status().next.number, second.guides.status().received], [next, 200000])
  await second.guides.action('download')
  await second.wait('ready')
  assert.equal(second.store.refused(), 0)
})

test('可以选择别处下载的数据文件，选错文件时说清楚，正在用的不变', async (t) => {
  const { guides, store, dir, wait } = updates(t, await server(t, []))
  const picked = join(dir, '攻略 (1).flpack')
  for (const [bytes, error] of [
    [Buffer.from('not a pack'), 'integrity'], [made(builtIn.number), 'old'], [made(next, { program: '2.0.0' }), 'program'],
    [Buffer.alloc(9 * 1024 * 1024), 'integrity'],
  ]) {
    writeFileSync(picked, bytes)
    guides.choose(picked)
    await wait('error', error)
    assert.equal(store.waiting(), undefined)
  }
  guides.choose(join(dir, 'gone.flpack'))
  await wait('error', 'disk')
  writeFileSync(picked, newest)
  guides.choose(picked)
  await wait('ready')
  // The player's own file stays where it is.
  assert.ok(readFileSync(picked).equals(newest))
})

test('数据只从固定地址下载，安装包的地址没有放宽', () => {
  const place = 'https://github.com/NickyLi37/ForeverLens-WoW/releases/download/guides/'
  assert.equal(pack.listURL, place + 'ForeverLens-Guides.json')
  const asset = 'https://release-assets.githubusercontent.com/github-production-release-asset/1'
  for (const url of [pack.listURL, pack.packURL(1), pack.packURL(999999), asset]) assert.ok(pack.allowedURL(url), url)
  for (const url of [place, place + 'ForeverLens-Guides-0.flpack', place + 'ForeverLens-Guides-1.exe', pack.packURL(1) + '?x=1',
    pack.packURL(1).replace('https:', 'http:'), pack.packURL(1).replace('NickyLi37', 'other'), pack.listURL.replace('guides', 'v1.7.0'),
    pack.packURL(1).replace('github.com', 'github.com.example'), 'https://release-assets.githubusercontent.com/x', 'file:///x', ''])
    assert.ok(!pack.allowedURL(url), url)
  for (const url of [pack.listURL, pack.packURL(1)]) assert.ok(!allowedURL(url), url)
})

function game(t) {
  const root = join(temp(t), '_forever_')
  mkdirSync(join(root, 'Logs'), { recursive: true })
  writeFileSync(join(root, 'Wow.exe'), 'TEST')
  return { logs: join(root, 'Logs'), int: join(root, 'Interface'), addons: join(root, 'Interface', 'AddOns') }
}

test('插件里的攻略数据只在版本相同时单独更新，两个文件夹一起换，主插件不动', (t) => {
  const { logs, int, addons } = game(t)
  const root = resolve('addon/ForeverLens')
  const { version } = kit.install(logs, root)
  assert.equal(kit.status(logs, root).state, 'current')
  const { lua } = open(complete, inFull)
  const bundle = { root, data: lua }
  const older = { state: 'older', version, expectedVersion: version, data: { number: builtIn.number, date: builtIn.date },
    expectedData: { number: next, date: day } }
  assert.deepEqual(kit.status(logs, bundle), older)
  const core = join(addons, 'ForeverLens')
  const before = statSync(core).ino
  const guides = join(addons, 'ForeverLens_Journal', 'Guides.lua')
  // A step fails in the middle: both old folders are back, and nothing new stays behind.
  let steps = 0
  const write = t.mock.method(fs, 'writeFileSync', (...step) => {
    if (++steps > 12) throw Object.assign(Error('full'), { code: 'ENOSPC' })
    return writeFileSync(...step)
  })
  assert.throws(() => kit.update(logs, bundle), /已恢复旧插件/)
  write.mock.restore()
  assert.deepEqual(kit.status(logs, bundle), older)
  assert.deepEqual(readdirSync(int), ['AddOns'])
  assert.deepEqual(kit.update(logs, bundle), {
    state: 'current', version, backup: 'ForeverLens_Journal-' + version, updated: 'data',
  })
  assert.ok(readFileSync(guides).equals(lua.get('ForeverLens_Journal/Guides.lua')))
  assert.equal(statSync(core).ino, before)
  assert.deepEqual(readdirSync(int).sort(), ['AddOns', 'ForeverLens_BiS-' + version, 'ForeverLens_Journal-' + version])
  assert.equal(kit.replaced(logs).folders.length, 2)
  // Seen from a program with older data the addon is newer.
  const newer = {
    state: 'newer', version, expectedVersion: version, data: { number: next, date: day },
    expectedData: { number: builtIn.number, date: builtIn.date },
  }
  assert.deepEqual(kit.status(logs, root), newer)
  // One folder with older data is enough to offer the update of both.
  renameSync(join(addons, 'ForeverLens_BiS'), join(int, 'new'))
  renameSync(join(int, 'ForeverLens_BiS-' + version), join(addons, 'ForeverLens_BiS'))
  assert.deepEqual(kit.status(logs, bundle), older)
  assert.equal(kit.update(logs, bundle).backup, 'ForeverLens_Journal-' + version + '-2')
  // The same number with other contents was changed by hand, and a changed program file is no matter of data.
  writeFileSync(guides, readFileSync(guides, 'utf8') + '-- mine\n')
  assert.deepEqual(kit.status(logs, bundle), { state: 'different', version, file: 'ForeverLens_Journal/Guides.lua' })
  kit.status(logs, bundle)
  writeFileSync(guides, whole['ForeverLens_Journal/Guides.lua'])
  writeFileSync(join(core, 'Core.lua'), readFileSync(join(core, 'Core.lua'), 'utf8') + '-- mine\n')
  assert.deepEqual(kit.status(logs, bundle), { state: 'different', version, file: 'Core.lua' })
  // A lost file of the main addon is added first. The older data are the next step.
  rmSync(join(core, 'Core.lua'))
  assert.deepEqual(kit.status(logs, bundle).gaps, ['ForeverLens/Core.lua'])
  assert.equal(kit.repair(logs, bundle).state, 'older')
  assert.equal(kit.update(logs, bundle).state, 'current')
  // The desktop app went back to its own data. The addon follows when it is asked to, and only its data.
  assert.deepEqual(kit.status(logs, root), newer)
  assert.deepEqual(kit.update(logs, root), {
    state: 'current', version, backup: 'ForeverLens_Journal-' + version + '-4', updated: 'data',
  })
  assert.ok(readFileSync(guides).equals(Buffer.from(whole['ForeverLens_Journal/Guides.lua'])))
  assert.equal(statSync(core).ino, before)
  assert.throws(() => kit.update(logs, root), /No addon to update/)
})

test('新装插件时直接带上正在用的数据', (t) => {
  const { logs, addons } = game(t)
  const { lua } = open(complete, inFull)
  assert.equal(kit.install(logs, { root: resolve('addon/ForeverLens'), data: lua }).state, 'current')
  for (const [name, bytes] of lua) assert.ok(readFileSync(join(addons, name)).equals(bytes), name)
})

test('页面读取内容前一次换好所有表，出错就通知程序，离线文件用自己的数据', () => {
  const blocks = { a: { type: 'application/json', textContent: '1' }, b: { type: 'application/json', textContent: '2' },
    bundle: { type: '', textContent: 'code' } }
  const page = { getElementById: (name) => blocks[name] ?? null }
  const heard = [], failed = []
  const lens = (content) => ({ content, contentFailed: async () => void failed.push(1) })
  const listen = (name, fn) => heard.push([name, fn])
  newerTables(undefined, page, listen)
  newerTables(lens(() => null), page, listen)
  assert.deepEqual([blocks.a.textContent, heard.length, failed.length], ['1', 0, 0])
  for (const tables of [{ a: '3', missing: '4' }, { a: '3', bundle: 'other code' }]) {
    newerTables(lens(() => tables), page, listen)
    assert.deepEqual([blocks.a.textContent, blocks.bundle.textContent, heard.length], ['1', 'code', 0])
  }
  newerTables(lens(() => { throw Error('gone') }), page, listen)
  assert.equal(failed.length, 3)
  newerTables(lens(() => ({ a: '3', b: '4' })), page, listen)
  assert.deepEqual([blocks.a.textContent, blocks.b.textContent], ['3', '4'])
  heard[0][1]()
  assert.deepEqual([heard[0][0], failed.length], ['error', 4])
})

test('参考资料的链接跟着正在用的数据走，规则不变', () => {
  const sources = { mine: 'https://www.wowhead.com/forever/npc=1', bad: 'https://example.org/x' }
  const newer = { ...open(newest).tables, 'src/guides/sources.json': JSON.stringify(sources) }
  assert.equal(referenceURL('guide:mine', newer), sources.mine)
  assert.equal(referenceURL('guide:bad', newer), undefined)
  assert.equal(referenceURL('guide:mine'), undefined)
  assert.equal(referenceURL('bis:mage/fire', newer), referenceURL('bis:mage/fire'))
})

/** The program with a store of its own. It counts how often its page was loaded again. */
function desktopWith(t, content, prefs) {
  const run = { loads: 0 }
  const { api, win } = host(t, {
    version: current, prefs,
    guides: (dir) => (run.guide = contentStore({ dir, current, ...content, key: publicKey })),
  })
  win.webContents.on('reload', () => {
    run.loads++
    win.webContents.emit('did-start-navigation', { isMainFrame: true })
  })
  return Object.assign(run, { api, win, addon: async () => (await api.desktop()).options.addon })
}

test('桌面端启用新数据前要先保存，页面打不开时改回，插件跟着正在用的数据比较', async (t) => {
  const { logs } = game(t)
  kit.install(logs, resolve('addon/ForeverLens'))
  const run = desktopWith(t, inFull, { directory: logs })
  const { api, guide, addon } = run
  /** What the page is told when it starts again. */
  const crash = async () => {
    const { count, data } = await api.crash()
    return [count, data]
  }
  assert.equal(await api.contentFailed(), false)
  await api.contentAction('apply')
  assert.equal(run.loads, 0)
  assert.equal((await addon()).state, 'current')
  guide.keep(complete)
  await api.unsaved({ logs: 1, rulings: false })
  assert.equal((await api.contentAction('apply')).error, 'unsaved')
  assert.equal(run.loads, 0)
  await api.unsaved({ logs: 0, rulings: false })
  await api.contentAction('apply')
  assert.equal(run.loads, 1)
  assert.deepEqual((await addon()).data, { number: builtIn.number, date: builtIn.date })
  assert.equal((await api.contentStatus()).number, next)
  const { options } = await api.addonAction('update')
  assert.deepEqual([options.addon.state, options.addon.updated], ['current', 'data'])
  assert.deepEqual(await crash(), [0, undefined])
  assert.equal(await api.contentFailed(), false, 'an error that leaves the page as it is')
  // The page fails right after its start. What is not saved must not go with it.
  await api.unsaved({ logs: 1, rulings: false })
  assert.equal(await api.contentFailed(1), false)
  assert.equal(guide.used().number, next)
  // Otherwise it is loaded again with the program's own data, and says so. The newer ones stay ready.
  await api.unsaved({ logs: 0, rulings: false })
  assert.equal(await api.contentFailed(1), true)
  assert.equal(await api.contentFailed(1), false)
  await t.waitFor(() => assert.equal(run.loads, 2))
  assert.equal(guide.tables(), undefined)
  assert.deepEqual(await crash(), [0, 'waiting'])
  assert.deepEqual(await crash(), [0, undefined])
  assert.equal((await addon()).state, 'newer')
  assert.equal((await api.contentStatus()).ready.number, next)
  assert.equal(await api.contentFailed(), false)
  // Much later an error has other reasons, until it happens again.
  await api.contentAction('apply')
  await api.desktop()
  assert.equal(guide.used().number, next)
  const later = Date.now() + 20000
  t.mock.method(Date, 'now', () => later)
  assert.equal(await api.contentFailed(1), false)
  await api.unsaved({ logs: 0, rulings: true })
  assert.equal(await api.contentFailed(2), false)
  await api.unsaved({ logs: 0, rulings: false })
  assert.equal(await api.contentFailed(2), true)
  assert.deepEqual(await crash(), [0, 'refused'])
  assert.deepEqual([guide.used().number, guide.waiting(), guide.refused()], [builtIn.number, undefined, next])
})

test('改回自带数据也要先保存，页面用自带的重新打开，插件点了才跟着换', async (t) => {
  const { logs } = game(t)
  const run = desktopWith(t, inFull, { directory: logs })
  const { api, guide, addon } = run
  await api.contentAction('own')
  assert.equal(run.loads, 0)
  guide.keep(complete)
  guide.open()
  kit.install(logs, { root: resolve('addon/ForeverLens'), data: guide.lua() })
  assert.equal((await addon()).state, 'current')
  assert.equal((await api.contentStatus()).newer, true)
  await api.unsaved({ logs: 0, rulings: true })
  assert.equal((await api.contentAction('own')).error, 'unsaved')
  assert.deepEqual([run.loads, guide.used().number], [0, next])
  await api.unsaved({ logs: 0, rulings: false })
  await api.contentAction('own')
  assert.equal(run.loads, 1)
  assert.equal((await api.crash()).data, undefined, 'the player knows')
  assert.equal((await addon()).state, 'newer')
  const { number, newer, ready } = await api.contentStatus()
  assert.deepEqual([number, newer, ready], [builtIn.number, undefined, undefined])
  const { options } = await api.addonAction('update')
  assert.deepEqual([options.addon.state, options.addon.updated], ['current', 'data'])
})

test('页面还没打开就崩溃时新数据也只是先让开，换回自带数据照样出错就不怪新数据', async (t) => {
  const run = desktopWith(t, { copy })
  const { api, win, guide } = run
  const gone = async (count) => {
    win.webContents.emit('render-process-gone', {}, { reason: 'killed', exitCode: 9 })
    await t.waitFor(() => assert.equal(run.loads, count))
  }
  guide.keep(newest)
  guide.open()
  await gone(1)
  const { count, data } = await api.crash()
  assert.deepEqual([count, data, guide.used().number, guide.waiting().number], [1, 'waiting', builtIn.number, next])
  // The same page fails without them, so the next time counts as the first one again.
  await api.desktop()
  assert.equal(await api.contentFailed(1), false)
  await api.contentAction('apply')
  await gone(3)
  assert.deepEqual([(await api.crash()).data, guide.refused()], ['waiting', 0])
  // A page that has begun and ends later has other reasons.
  await api.desktop()
  await api.contentAction('apply')
  await api.desktop()
  const later = Date.now() + 90000
  t.mock.method(Date, 'now', () => later)
  await gone(5)
  assert.deepEqual([(await api.crash()).data, guide.used().number], [undefined, next])
})

test('发布者的命令：内容变了才加一号，签名后的两个文件互相对得上', (t) => {
  const lua = 'ForeverLens_Journal/Guides.lua'
  const digest = digestOf(copy), but = (changed, text) => digestOf((name) => (name === changed ? text : own[name]))
  assert.match(digest, /^[0-9a-f]{64}$/)
  assert.equal(but('src/content.json', '{}'), digest)
  assert.equal(but('src/gear/odds.json', JSON.stringify(JSON.parse(own['src/gear/odds.json']), null, 2)), digest)
  assert.notEqual(but('src/gear/odds.json', '{"bosses":{}}'), digest)
  // The addon has texts that no table holds. Its first line only repeats the number.
  assert.equal(but(lua, files(7)[lua]), digest)
  assert.notEqual(but(lua, own[lua] + '-- another line\n'), digest)
  const start = { number: 4, date: '2026-12-31', program: '1.7.0', guides: '2026-12-19' }
  const first = numbered(start, digest, day)
  assert.deepEqual(first, { ...start, date: day, digest })
  assert.equal(numbered(first, digest, '2027-02-02'), first)
  assert.deepEqual(numbered(first, '0'.repeat(64), '2027-02-02'), { ...first, number: 5, date: '2027-02-02', digest: '0'.repeat(64) })
  // New texts leave the code as it is, a new helper function does not.
  const code = codeOf(own), more = codeOf({ ...own, [lua]: own[lua] + 'local function more()\nend\n' })
  assert.equal(codeOf(files(next)), code)
  assert.notEqual(more, code)
  // A version that is out would refuse data with new code, so they must not name it.
  const known = { ...first, code }
  assert.equal(fitting(known, code, () => true), known)
  assert.deepEqual(fitting(known, more, () => false), { ...known, program: running, code: more })
  assert.throws(() => fitting(known, more, (version) => version === running), /Raise the version/)

  const folder = join(temp(t), 'release', 'ForeverLens-Guides-' + next)
  const content = { number: next, date: day, program: '1.7.0' }
  const header = writePack(folder, files(next), content, signer, publicKey, 1)
  assert.deepEqual(readdirSync(folder).sort(), [pack.packName(next), pack.listName].sort())
  assert.deepEqual(verifyPack(folder, own, publicKey), header)
  assert.throws(() => writePack(folder, files(next), content, signer, publicKey, 1), /exists already/)
  assert.throws(() => verifyPack(folder, own), (error) => error.reason === 'integrity')
  const list = join(folder, pack.listName)
  const text = readFileSync(list)
  writeFileSync(list, made(next + 1).subarray(0, text.length))
  assert.throws(() => verifyPack(folder, own, publicKey), /another pack/)
  writeFileSync(list, text)
  writeFileSync(join(folder, 'more.txt'), 'x')
  assert.throws(() => verifyPack(folder, own, publicKey))
  // Nothing is left of an attempt that fails the app's own checks.
  const bad = join(temp(t), 'bad')
  assert.throws(() => writePack(bad, { ...files(next), 'src/gear/odds.json': '{}' }, content, signer, publicKey, 1))
  assert.deepEqual(readdirSync(dirname(bad)), [])
})

test('发布者的命令在刚检出的目录里就能用，只改译文也换编号，已发布的版本不收新代码', (t) => {
  if (!existsSync('.git')) return t.skip('No Git checkout')
  const root = temp(t)
  const at = (name) => join(root, name)
  // What Git holds, without the pictures. The build writes the rest of the addon data.
  const built = ['ForeverLens/Locales.lua', 'ForeverLens/ManaGear.lua', ...pack.luaFiles.filter((name) => !name.endsWith('/Odds.lua'))]
  const left = new Set(built.map((name) => join('addon', name)))
  for (const name of ['addon', 'art/banners/index.json', 'art/manifest.json', 'desktop', 'scripts', 'src', 'addon-catalog.mjs', 'package.json'])
    cpSync(name, at(name), {
      recursive: true,
      filter: (file) => !left.has(relative('', file)) && (statSync(file).isDirectory() || /\.(?:[cm]?[jt]sx?|json|lua|css|toc)$/.test(file)),
    })
  const change = (name, from, to) => {
    const text = readFileSync(at(name), 'utf8')
    assert.ok(text.includes(from), name)
    writeFileSync(at(name), text.replace(from, to))
  }
  // Without this computer's Git settings.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)))
  Object.assign(env, { GIT_CONFIG_GLOBAL: at('settings'), GIT_CONFIG_NOSYSTEM: '1' })
  writeFileSync(at('settings'), '[user]\nname = Sample\nemail = 1234567+sample@users.noreply.github.com\n')
  const run = (...args) => spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8' })
  // The pack was signed with another key, which is told only when everything else is there.
  writePack(at('published'), files(next, { base: whole }), { number: next, date: day, program: '1.7.0' }, signer, publicKey, 1)
  assert.match(run('scripts/content-pack.mjs', '--verify', 'published').stderr, /integrity/)
  const key = publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
  change('desktop/update-manifest.cjs', /'(MCowBQYDK2VwAyEA[\w+/=]+)'/.exec(readFileSync('desktop/update-manifest.cjs', 'utf8'))[1], key)
  assert.match(run('scripts/content-pack.mjs', '--verify', 'published').stdout, new RegExp('^Verified guide data ' + next + ' · ' + day))

  writeFileSync(at('number.mjs'), "import { renumber } from './scripts/content-pack.mjs'\nrenumber()\n")
  const content = () => JSON.parse(readFileSync(at('src/content.json'), 'utf8'))
  const renumber = () => {
    const { status, stderr } = run('number.mjs')
    assert.equal(status, 0, stderr)
    return content()
  }
  const first = renumber()
  assert.ok(first.digest && first.code)
  const german = 'src/locales/raids-deDE.json', [line] = Object.values(JSON.parse(readFileSync(german, 'utf8')))[0]
  change(german, JSON.stringify(line), JSON.stringify(line + ' Neu.'))
  const second = renumber()
  assert.deepEqual([second.number, second.code], [first.number + 1, first.code])
  assert.ok(readFileSync(at('addon/ForeverLens_Journal/Guides.lua'), 'utf8').startsWith('-- Guide data ' + second.number + ' · ' + second.date + '\n'))
  assert.deepEqual(renumber(), second)

  const git = (...args) => execFileSync('git', args, { cwd: root, env, stdio: 'pipe' })
  git('init', '-q')
  git('commit', '-q', '--allow-empty', '-m', 'Release')
  git('tag', 'v' + running)
  change('scripts/addon-data.mjs', "  'F.odds = {',", "  'local function later(x) return x end',\n  'F.odds = {',")
  assert.match(run('number.mjs').stderr, /Raise the version in package\.json/)
  assert.deepEqual(content(), second)
})
