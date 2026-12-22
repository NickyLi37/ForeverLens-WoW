import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, appendFile, writeFile, readFile, rm, utimes, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { LogFollower, logName } from '../desktop/follower.ts'
import { raidLog } from './fixture.ts'
import { parseLog } from '../src/parser.ts'
import { combineFiles } from '../src/feed.ts'
import { roster } from '../src/analysis.ts'
import { reviewFight } from '../src/reviewRules.ts'
import { packDecisions, restoreDecisions } from '../src/reviewArchive.ts'
import type { Notebook, Notes } from '../src/reviewMetrics.ts'

const file = 'WoWCombatLog-010126_235945.txt'
const file2 = 'WoWCombatLog-010226_000056.txt'
const sample = raidLog(20) + '\r\n'
const rows = sample.trim().split('\r\n')
const cut = rows.findIndex((x) => x.includes('ENCOUNTER_END'))
const first = rows.slice(0, cut).join('\r\n') + '\r\n'
const end = rows[cut] + '\r\n'
const second = rows.slice(cut + 1).join('\r\n') + '\r\n'
async function folder(t: TestContext, size?: number) {
  const root = await mkdtemp(path.join(tmpdir(), 'forever-read-test-'))
  t.after(async () => {
    if (
      path.dirname(root) === path.resolve(tmpdir()) &&
      path.basename(root).startsWith('forever-read-test-')
    )
      await rm(root, { recursive: true, force: true, maxRetries: 4 })
  })
  return {
    root,
    watch: new LogFollower(root, size),
    a: path.join(root, file),
    b: path.join(root, file2),
  }
}

test('跟读不会把写入间隔当成团灭；仅结束标记触发一次战报', async (t) => {
  const { watch, a } = await folder(t)
  assert.equal((await watch.poll(0)).info.state, 'waiting')
  await writeFile(a, first)
  const started = await watch.poll(1)
  assert.equal(started.info.state, 'active')
  assert.equal(started.info.advanced, true)
  assert.equal((await watch.poll(80000)).updates.length, 0)
  const split = Buffer.from(end).indexOf('模拟') + 1
  await appendFile(a, Buffer.from(end).subarray(0, split))
  assert.equal((await watch.poll(80001)).info.state, 'active')
  assert.equal((await watch.poll(90000)).updates.length, 0)
  await appendFile(a, Buffer.from(end).subarray(split))
  assert.equal((await watch.poll(90001)).info.state, 'settling')
  const { updates } = await watch.poll(92000)
  assert.equal(updates.length, 1)
  assert.deepEqual(updates[0].book.fights, parseLog(first + end, file).fights)
  assert.deepEqual(updates[0].fresh, [updates[0].book.fights[0].id])
  assert.equal((await watch.poll(99000)).updates.length, 0)
  assert.equal(await readFile(a, 'utf8'), first + end)
})

test('跨日和小块 UTF-8 跟读与整份解析逐事件相同，旧结果不会触发战后弹窗', async (t) => {
  const { a, watch } = await folder(t, 5107)
  await writeFile(a, sample)
  let now = 0
  const updates = []
  let cycle
  do {
    cycle = await watch.poll(now++)
    updates.push(...cycle.updates)
  } while (cycle.again)
  updates.push(...(await watch.poll(now + 13000)).updates)
  assert.deepEqual(
    updates.flatMap((x) => x.book.fights),
    parseLog(sample, file).fights,
  )
  assert.equal(updates.flatMap((x) => x.fresh).length, 0)
  assert.equal(watch.stream?.pos, Buffer.byteLength(sample))
})

test('启动时同一首领连续两次尝试，只有新写入的 END 被标记为新场次', async (t) => {
  const { a, watch } = await folder(t)
  await writeFile(a, first + end)
  assert.equal((await watch.poll(1)).updates.length, 0)
  await appendFile(a, second.trimEnd())
  const earlier = await watch.poll(2)
  assert.deepEqual(earlier.updates[0].fresh, [])
  const later = await watch.poll(2500)
  assert.equal(later.updates[0].fresh.length, 1)
  assert.equal(later.updates[0].book.fights[0].result, 'kill')
  await appendFile(a, '\r\n')
  assert.equal((await watch.poll(5000)).updates.length, 0)
})

test('换日志时保留上一份最后一次结算，同名截断重新计数并避免回读旧文件', async (t) => {
  const { a, b, watch } = await folder(t)
  await writeFile(a, first)
  await watch.poll(1)
  await appendFile(a, end)
  await writeFile(b, sample)
  await utimes(b, new Date(), new Date(Date.now() + 3000))
  const x = await watch.poll(2)
  assert.ok(x.again)
  const y = await watch.poll(3)
  assert.equal(y.updates[0].file, file)
  assert.equal(y.updates[0].book.fights[0].result, 'wipe')
  const z = await watch.poll(2003)
  assert.equal(z.updates[0].file, file2)
  assert.equal(z.updates[0].book.fights[0].result, 'kill')
  await writeFile(b, first + end)
  await utimes(b, new Date(), new Date(Date.now() + 4000))
  assert.equal((await watch.poll(2005)).info.state, 'settling')
  const reset = await watch.poll(4005)
  assert.equal(reset.updates[0].reset, true)
  assert.equal(reset.updates[0].book.fights[0].result, 'wipe')
  await unlink(b)
  assert.equal((await watch.poll(9000)).info.state, 'waiting')
  assert.equal((await watch.poll(12000)).updates.length, 0)
})

test('同名等长替换只改中段时重读战斗，历史结果不会再次弹窗', async (t) => {
  const { a, watch } = await folder(t)
  const original = Buffer.from(sample)
  const changed = sample.replace('测试射线', '演示射线')
  assert.notEqual(changed, sample)
  assert.equal(Buffer.byteLength(changed), original.length)
  assert.deepEqual(Buffer.from(changed).subarray(0, 256), original.subarray(0, 256))
  assert.deepEqual(Buffer.from(changed).subarray(-128), original.subarray(-128))
  await writeFile(a, original)
  await watch.poll(1)
  await watch.poll(2200)
  await writeFile(a, changed)
  await utimes(a, new Date(), new Date(Date.now() + 5000))
  const start = await watch.poll(2300)
  const settled = await watch.poll(4400)
  const updates = [...start.updates, ...settled.updates]
  assert.equal(updates[0]?.reset, true)
  assert.deepEqual(updates.flatMap((u) => u.book.fights), parseLog(changed, file).fights)
  assert.deepEqual(updates.flatMap((u) => u.fresh), [])
  assert.equal((await watch.poll(6500)).updates.length, 0)
})

test('首尾仅写入单字节后仍可识别同名日志被替换并增长', async (t) => {
  const { a, watch } = await folder(t)
  await writeFile(a, sample.slice(0, 1))
  await watch.poll(1)
  await appendFile(a, sample.slice(1, -1))
  await watch.poll(2)
  await appendFile(a, sample.slice(-1))
  await watch.poll(3)
  await watch.poll(2200)
  await writeFile(a, sample.replace('ADVANCED_LOG_ENABLED,1', 'ADVANCED_LOG_ENABLED,0') + '\r\n')
  const replaced = await watch.poll(2300)
  assert.equal(replaced.info.advanced, false)
  assert.equal(replaced.updates[0]?.reset, true)
})

test('跨年轮换的两个日志写入时间相同时选较新场次，移走后不回读前一年', async (t) => {
  const { root, watch } = await folder(t)
  const stamp = new Date('2026-01-01T00:00:02Z')
  function syntheticName(secondsAgo: number) {
    const iso = new Date(stamp.getTime() - 1000 * secondsAgo).toISOString()
    const date = iso.slice(5, 7) + iso.slice(8, 10) + iso.slice(2, 4)
    return path.join(root, 'WoWCombatLog-' + date + '_' + iso.slice(11, 19).replaceAll(':', '') + '.txt')
  }
  const older = syntheticName(3)
  const newer = syntheticName(1)
  for (const name of [older, newer]) {
    await writeFile(name, first)
    await utimes(name, stamp, stamp)
  }
  assert.equal((await watch.poll(0)).info.file, path.basename(newer))
  await unlink(newer)
  assert.equal((await watch.poll(1000)).info.state, 'waiting')
  assert.equal((await watch.poll(2000)).info.state, 'waiting')
})

test('结算等待期间仅更新文件时间，不丢失或重复新战斗通知', async (t) => {
  const { watch, a } = await folder(t)
  await watch.poll(0)
  await writeFile(a, first + end)
  assert.equal((await watch.poll(1)).info.state, 'settling')
  await utimes(a, new Date(), new Date(Date.now() + 5000))
  const refreshed = await watch.poll(100)
  const finished = await watch.poll(2200)
  const updates = [...refreshed.updates, ...finished.updates]
  assert.equal(updates.length, 1)
  assert.deepEqual(updates[0].fresh, [updates[0].book.fights[0].id])
  assert.equal((await watch.poll(5000)).updates.length, 0)
})

test('跟读拒绝错误版本、非无限服、超长行、无日志头和非日志文件名', async (t) => {
  const { a, watch, root } = await folder(t)
  for (const n of [
    '../' + file,
    'Archive-' + file,
    'WoWCombatLog.txt.lnk',
    'note.txt',
    'WoWCombatLog-010126_235945.txt.tmp',
    'settings.json',
  ])
    assert.ok(!logName.test(n))
  assert.ok(logName.test('WoWCombatLog.txt'))
  await writeFile(path.join(root, 'unrelated.txt'), sample)
  assert.equal((await watch.poll()).info.state, 'waiting')
  for (const raw of [
    sample.replace('PROJECT_ID,18', 'PROJECT_ID,1'),
    sample.replace(',22,', ',21,'),
    sample.slice(sample.indexOf('ZONE_CHANGE')),
  ]) {
    await writeFile(a, raw)
    const cycle = await new LogFollower(root).poll()
    assert.equal(cycle.info.state, 'invalid')
    assert.equal(cycle.updates.length, 0)
  }
  await writeFile(a, rows[0] + '\r\n' + 'A'.repeat(4001000))
  const long = new LogFollower(root)
  await long.poll()
  assert.equal((await long.poll()).info.state, 'oversize')
  assert.equal((await new LogFollower(root + '-no-such-dir').poll()).info.state, 'missing')
})

test('美洲和半小时时区的日志同样能跟读', async (t) => {
  for (const zone of ['-5', '5.5']) {
    const { watch, a } = await folder(t)
    await writeFile(a, sample.replace(/^(\S+ \S+\.\d{3})8 /gm, (_, time) => time + zone + ' '))
    const updates = [...(await watch.poll(0)).updates, ...(await watch.poll(20000)).updates]
    assert.deepEqual(combineFiles([], updates).books[0].fights, parseLog(sample, file).fights, zone)
  }
})

test('结算标记后的最后一击仍然计入，遇到短暂静默不提前截断', async (t) => {
  const { a, watch } = await folder(t)
  const original = rows.at(-1)!
  const hit = rows.find((l) => l.includes('SPELL_DAMAGE') && l.includes('测试射线'))!
  const tail = original.split('  ')[0] + '  ' + hit.split('  ')[1]
  await writeFile(a, sample)
  const init = await watch.poll(10)
  assert.equal(init.updates[0].book.fights[0].result, 'wipe')
  await appendFile(a, tail + '\r\n')
  assert.equal((await watch.poll(1000)).updates.length, 0)
  const c = await watch.poll(3000)
  const expected = parseLog(sample + tail, file).fights.at(-1)!
  assert.equal(expected.events.length, parseLog(sample, file).fights.at(-1)!.events.length + 1)
  assert.deepEqual(c.updates[0].book.fights[0], expected)
})
test('结算后写盘暂停超过一分钟，同时间戳的尾击仅修正原战斗，不触发第二次战报', async (t) => {
  const { a, watch } = await folder(t)
  const original = rows.at(-1)!
  const hit = rows.find((l) => l.includes('SPELL_DAMAGE') && l.includes('测试射线'))!
  const tail = original.split('  ')[0] + '  ' + hit.split('  ')[1]
  await watch.poll(0)
  await writeFile(a, sample)
  await watch.poll(10)
  const settled = await watch.poll(2010)
  assert.equal(settled.info.state, 'ready')
  assert.equal(settled.updates[0].fresh.length, 1)
  const old = settled.updates[0].book.fights.at(-1)!
  assert.equal((await watch.poll(61000)).updates.length, 0)
  await appendFile(a, tail + '\r\n')
  await watch.poll(61999)
  const after = await watch.poll(65000)
  const expected = parseLog(sample + tail, file).fights.at(-1)!
  assert.equal(after.updates[0].fresh.length, 0)
  assert.equal(after.updates[0].book.fights.length, 1)
  assert.deepEqual(after.updates[0].book.fights[0], expected)
  assert.equal(old.id, expected.id)
  assert.equal(old.events.length + 1, expected.events.length)
  assert.equal((await watch.poll(75000)).updates.length, 0)
})

test('跟读尾击修正伤害且条数不变，当前页和同批简报采用更新后的数据', async (t) => {
  const { a, watch } = await folder(t)
  const original = rows.at(-1)!
  const time = original.split('  ')[0]
  const source = rows.find((l) => l.includes('  SWING_DAMAGE,'))!.split('  ')[1]
  const landed = rows.find((l) => l.includes('  SWING_DAMAGE_LANDED,'))!.split('  ')[1]
  const input = [...rows.slice(0, -1), time + '  ' + source, original, ''].join('\r\n')
  const tail = time + '  ' + landed.replace(',35,47,-1,', ',35,47,20,') + '\r\n'
  await watch.poll(0)
  await writeFile(a, input)
  const head = await watch.poll(10)
  const settled = await watch.poll(2000)
  const initial = combineFiles([], [...head.updates, ...settled.updates])
  const old = initial.ready!
  assert.equal(old.events.at(-1)?.amount, 35)
  await appendFile(a, tail)
  await watch.poll(3000)
  const after = await watch.poll(6000)
  const corrected = combineFiles(initial.books, after.updates)
  const expected = parseLog(input + tail, file).fights.at(-1)!
  assert.equal(expected.events.length, old.events.length)
  assert.equal(expected.events.at(-1)?.amount, 15)
  assert.deepEqual(corrected.books[0].fights.at(-1), expected)
  assert.equal(corrected.ready, undefined)
  const coalesced = combineFiles([], [...head.updates, ...settled.updates, ...after.updates])
  assert.deepEqual(coalesced.ready, expected)
  assert.equal(coalesced.books[0].fights.length, 2)
})

// Kathris with a curse nobody removed, a splash and a missed kick in both pulls.
function pullsWithFindings() {
  const row = (part: string) => rows.find((l) => l.includes(part))!.split('  ')[1]
  const [one, two] = rows.filter((l) => l.includes('COMBATANT_INFO')).map((l) => l.split(',')[1])
  const unit = (id: string) => {
    const line = rows.find((l) => l.includes(id + ',"'))!
    return line.slice(line.indexOf(id)).split(',').slice(0, 4).join(',')
  }
  const boss = row('SPELL_AURA_APPLIED').split(',').slice(1, 5).join(',')
  const start = row('SPELL_CAST_START')
  const curse = (id: number, name: string) =>
    `SPELL_AURA_APPLIED,${boss},${unit(one)},${id},"${name}",0x20,DEBUFF`
  const hit = ',0x20,300,320,-1,32,0,0,0,nil,nil,nil,ST'
  const extra = ['01/01/2026 23:59:', '01/02/2026 00:00:'].flatMap((minute) =>
    (
      [
        [1, curse(1289435, '受折磨的心智')],
        [2, curse(1269555, '碎裂之魂')],
        [3, `SPELL_DAMAGE,${unit(one)},${unit(two)},1269557,"碎裂之魂"` + hit],
        [6, start],
        [8, start.replace('SPELL_CAST_START', 'SPELL_CAST_SUCCESS')],
        [11, curse(1289434, '疯狂')],
      ] as const
    ).map(([second, text]) => minute + (45 + second) + '.5008  ' + text),
  )
  const text = [...rows, ...extra]
    .sort((a, b) => a.slice(0, 23).localeCompare(b.slice(0, 23)))
    .map((l) => l.replace(/(ENCOUNTER_(?:START|END)),9902,/, '$1,3346,') + '\r\n')
    .join('')
  return { text, one, two }
}

test('保存后重新读取同一份日志，手工判定和指定的打断、驱散队员都还在', async (t) => {
  const { root, a } = await folder(t)
  const { text, one, two } = pullsWithFindings()
  await writeFile(a, text)
  // What the monitor sends when it starts on this file, or when asked to scan again.
  const scan = async () => {
    const follower = new LogFollower(root)
    const first = await follower.poll(0)
    return [...first.updates, ...(await follower.poll(20000)).updates]
  }
  const { books } = combineFiles([], await scan())
  assert.deepEqual(
    books[0].fights.map((f) => f.result),
    ['wipe', 'kill'],
  )
  const notebook: Notebook = new WeakMap()
  const [wipe, kill] = books[0].fights.map((f) => {
    const { issues } = reviewFight(f, roster(f, true))
    const [splash, kick, curse] = (['spread', 'interrupt', 'dispel'] as const).map((kind) =>
      issues.findIndex((i) => i.kind === kind),
    )
    assert.ok(splash >= 0 && kick >= 0 && curse >= 0)
    return { splash, kick, curse }
  })
  const rulings: Notes[] = [
    {
      [wipe.splash]: { verdict: 'confirmed' },
      [wipe.kick]: { assigned: two, verdict: 'confirmed' },
      [wipe.curse]: { assigned: one, verdict: 'check' },
    },
    { [kill.splash]: { verdict: 'excused' }, [kill.kick]: { assigned: one, verdict: 'confirmed' } },
  ]
  books[0].fights.forEach((f, i) => notebook.set(f, rulings[i]))
  const kept = (list: typeof books) => list[0].fights.map((f) => notebook.get(f))

  // Saved, closed and opened again. The program starts with the restored report.
  const saved = JSON.parse(JSON.stringify({ books, review: packDecisions(books, notebook) }))
  restoreDecisions(saved.books, saved.review, notebook)
  let current: typeof books = saved.books
  assert.deepEqual(kept(current), rulings)
  // First the monitor reads the file, then the leader scans again. A file whose timestamp
  // was touched is read from the start, and the second pull only arrives later.
  for (const reset of [false, false, true]) {
    const updates = await scan()
    assert.equal(updates.length, 2)
    updates[0].reset = reset
    const before = current[0].fights
    for (const u of updates) current = combineFiles(current, [u], notebook).books
    assert.equal(current[0].fights.length, 2)
    assert.ok(current[0].fights.every((f, i) => f !== before[i]))
    assert.deepEqual(kept(current), rulings)
  }
  // A class first seen in a later pull completes the earlier fight in a copy.
  const vague = structuredClone(current)
  vague[0].fights.forEach((f, i) => notebook.set(f, rulings[i]))
  delete vague[0].fights[0].actors.find((x) => x.id === one)!.spec
  const later = combineFiles(vague, (await scan()).slice(1), notebook).books
  assert.ok(later[0].fights[0].actors.find((x) => x.id === one)!.spec)
  assert.deepEqual(kept(later), rulings)
  assert.deepEqual(packDecisions(later, notebook), saved.review)
})
