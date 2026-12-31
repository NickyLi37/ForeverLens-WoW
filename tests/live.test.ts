import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import {
  appendFile, chmod, mkdir, mkdtemp, readFile, rm, stat, unlink, utimes, writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { LogFollower, logName, readLog, type Cycle } from '../desktop/follower.ts'
import { raidLog } from './fixture.ts'
import { parseLog } from '../src/parser.ts'
import { combineFiles, idle, logRows, lostLogs, quietLog, type Feed, type LiveInfo } from '../src/feed.ts'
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
/** The sample was played in China around midnight. Twenty seconds past it these clocks begin at zero. */
const midnight = Date.UTC(2026, 0, 1, 16, 0, 20)
class Follower extends LogFollower {
  poll(now = 0) {
    return super.poll(midnight + now)
  }
}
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
    watch: new Follower(root, size),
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

test('首领倒下却没有结束标记：片刻后就列出推定击杀，标记补到或首领再起时换成新的记录', async (t) => {
  const last = second.trimEnd().split('\r\n')
  assert.match(last.at(-2)!, /UNIT_DIED/)
  const killed = rows[0] + '\r\n' + rows[1] + '\r\n' + last.slice(0, -1).join('\r\n') + '\r\n'
  const at = (seconds: number, row: string) =>
    last.at(-1)!.replace(/:\d\d\.\d+  .*/, `:${seconds}.0008  ${row.replace(/^.*?  /, '')}\r\n`)
  const blow = rows.find((l) => l.includes('SPELL_DAMAGE') && l.includes('测试射线'))!
  const list = (c: Cycle) => c.updates[0]?.book.fights.map((f) => [f.result, f.inferred, f.duration])
  const start = async () => {
    const { watch, a } = await folder(t)
    await watch.poll(0)
    await writeFile(a, killed)
    assert.equal((await watch.poll(1)).info.state, 'active')
    const quiet = await watch.poll(9000)
    assert.deepEqual([quiet.info.state, quiet.updates.length], ['active', 0])
    const shown = await watch.poll(13000)
    assert.equal(shown.info.state, 'ready')
    assert.deepEqual([list(shown), shown.updates[0].fresh], [[['kill', true, 30.1]], []])
    assert.equal((await watch.poll(90000)).updates.length, 0)
    return { watch, a, books: combineFiles([], shown.updates).books }
  }
  // Left for good: nothing new to report.
  const left = await start()
  await appendFile(left.a, at(50, 'ZONE_CHANGE,1,"野外",0'))
  assert.equal((await left.watch.poll(90001)).updates.length, 0)
  // The marker came late. Only now is the kill announced.
  const late = await start()
  await appendFile(late.a, last.at(-1)! + '\r\n')
  assert.equal((await late.watch.poll(93000)).info.state, 'settling')
  const { books, ready } = combineFiles(late.books, (await late.watch.poll(96000)).updates)
  assert.deepEqual([ready?.result, ready?.inferred, books[0].fights.length], ['kill', undefined, 1])
  // It stood up again: the pull goes on.
  const up = await start()
  await appendFile(up.a, at(45, blow) + at(47, blow))
  const again = await up.watch.poll(90001)
  assert.deepEqual([again.info.state, again.updates.length], ['active', 0])
  const over = await up.watch.poll(90001 + 181000)
  assert.equal(over.info.state, 'ready')
  assert.equal(list(over)?.[0][0], 'partial')
  assert.deepEqual(combineFiles(up.books, over.updates).books[0].fights, over.updates[0].book.fights)
})

test('打开一份早已写完的日志：最后一场没有结束标记也马上列出，不说还在战斗', async (t) => {
  const { watch, a } = await folder(t)
  await writeFile(a, first)
  const yesterday = new Date(Date.now() - 20 * 3600e3)
  await utimes(a, yesterday, yesterday)
  const lost = await watch.poll(Date.now())
  assert.equal(lost.info.state, 'ready')
  assert.deepEqual(lost.updates[0].book.fights.map((f) => f.result), ['partial'])
  // The game still has it open: the last line is new although the date of the file is not.
  const now = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString()
  const today = `${+now.slice(5, 7)}/${+now.slice(8, 10)}/${now.slice(0, 4)} ${now.slice(11, 23)}8`
  await writeFile(a, first + rows[cut - 1].replace(/^.*?(?=  )/, today) + '\r\n')
  await utimes(a, yesterday, yesterday)
  const live = await new LogFollower(path.dirname(a)).poll(Date.now())
  assert.deepEqual([live.info.state, live.updates.length], ['active', 0])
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
  assert.deepEqual([x.info.file, x.info.state], [file, 'settling'])
  const y = await watch.poll(2003)
  assert.equal(y.updates[0].file, file)
  assert.equal(y.updates[0].book.fights[0].result, 'wipe')
  // The new log takes over once the old one has rested. What it holds by then is news.
  assert.equal((await watch.poll(10001)).info.file, file)
  const taken = await watch.poll(10002)
  assert.deepEqual([taken.info.file, taken.info.other], [file2, undefined])
  assert.deepEqual(taken.updates.map((u) => [u.file, u.book.fights.length, u.fresh.length]), [
    [file, 0, 0], [file2, 1, 1],
  ])
  const z = await watch.poll(12003)
  assert.equal(z.updates[0].file, file2)
  assert.equal(z.updates[0].book.fights[0].result, 'kill')
  await writeFile(b, first + end)
  await utimes(b, new Date(), new Date(Date.now() + 4000))
  assert.equal((await watch.poll(12005)).info.state, 'settling')
  const reset = await watch.poll(14005)
  assert.equal(reset.updates[0].reset, true)
  assert.equal(reset.updates[0].book.fights[0].result, 'wipe')
  await unlink(b)
  assert.equal((await watch.poll(19000)).info.state, 'waiting')
  assert.equal((await watch.poll(42000)).updates.length, 0)
})

test('旧日志在最后一场之后又记了一段，换文件时补上它的结束时间，不多报战斗', async (t) => {
  const { a, b, watch } = await folder(t)
  await writeFile(a, first + end)
  const updates = [...(await watch.poll(1)).updates, ...(await watch.poll(2500)).updates]
  assert.equal(updates.length, 1)
  await appendFile(a, '01/02/2026 00:20:00.0008  ZONE_CHANGE,1,"主城",0\r\n')
  assert.equal((await watch.poll(3000)).updates.length, 0)
  await writeFile(b, first + end)
  await utimes(b, new Date(), new Date(Date.now() + 3000))
  assert.equal((await watch.poll(4000)).updates.length, 0)
  updates.push(...(await watch.poll(13000)).updates, ...(await watch.poll(16000)).updates)
  assert.deepEqual(updates.map((u) => [u.file, u.book.fights.length]), [[file, 1], [file, 0], [file2, 1]])

  const { books, ready } = combineFiles([], updates)
  assert.deepEqual(books.map((book) => [book.file, book.fights.length]), [[file, 1], [file2, 1]])
  assert.equal(books[0].recordings?.at(-1)?.to, '2026-01-02T00:20:00.000')
  assert.equal(ready?.file, file2)
  assert.deepEqual(combineFiles([], updates.slice(1, 2)).books, [])
})

/** Polls until everything is read, and counts how many bytes of each log that took. The follower
    has to read in small pieces, or a second reading begins and ends between two looks. */
function reader(watch: LogFollower) {
  const at: Record<string, number> = {}
  const bytes: Record<string, number> = {}
  const updates: Feed[] = []
  return {
    bytes,
    updates,
    async read(now: number) {
      let cycle
      do {
        cycle = await watch.poll(now)
        const { file, read } = cycle.info
        // A second reading would begin at zero again, and count twice.
        if (file) {
          bytes[file] = (bytes[file] ?? 0) + (read >= (at[file] ?? 0) ? read - (at[file] ?? 0) : read)
          at[file] = read
        }
        updates.push(...cycle.updates)
      } while (cycle.again)
      return cycle.info
    },
  }
}
const times = (list: string[]) => list.map((id) => list.filter((x) => x === id).length)
/** The same lines, written so many seconds later. */
const moved = (text: string, seconds: number) =>
  text.replace(/^(\d\d)\/(\d\d)\/(\d{4}) (\S{12})/gm, (_, month, day, year, time) => {
    const iso = new Date(Date.parse(`${year}-${month}-${day}T${time}Z`) + seconds * 1000).toISOString()
    return `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)} ${iso.slice(11, 23)}`
  })

test('两份日志同时在写：跟着的那份不换，报出另一份的名字，点了才换，每份只读一遍', async (t) => {
  const { a, b, watch } = await folder(t, 4096)
  const { bytes, updates, read } = reader(watch)
  const block = (text: string, i: number) => {
    const all = Buffer.from(text)
    return all.subarray(Math.floor((i * all.length) / 12), Math.floor(((i + 1) * all.length) / 12))
  }
  const later = sample.replace(/^01\/0(\d)/gm, (_, day) => '01/0' + (+day + 1)).split('\r\n').slice(1).join('\r\n')
  await read(0)
  let now = 0
  for (let i = 0; i < 12; i++) {
    await appendFile(a, block(sample, i))
    const own = await read((now += 1000))
    await appendFile(b, block(sample, i))
    const info = await read((now += 1000))
    assert.deepEqual([own.file, info.file], [file, file])
    // One block is just a log that begins. The next one of the first log makes two.
    assert.deepEqual([own.other, info.other], [i ? file2 : undefined, i ? file2 : undefined])
  }
  await read((now += 3000))
  const size = Buffer.byteLength(sample)
  assert.deepEqual(bytes, { [file]: size })
  const own = parseLog(sample, file).fights
  assert.deepEqual(updates.flatMap((u) => u.book.fights), own)
  assert.deepEqual(times(updates.flatMap((u) => u.fresh)), [1, 1])

  // The player picks the other one. What it holds already is no news.
  updates.length = 0
  watch.follow(file2)
  const picked = await read((now += 1000))
  assert.deepEqual([picked.file, picked.other], [file2, file])
  await read((now += 3000))
  assert.deepEqual(updates.flatMap((u) => u.fresh), [])
  assert.deepEqual(
    updates.filter((u) => u.file === file2).flatMap((u) => u.book.fights),
    parseLog(sample, file2).fights,
  )
  // Both go on. The first log stops in the middle of a pull when the player goes back to it.
  const [half, rest] = [later.slice(0, later.indexOf('ENCOUNTER_END') - 60), later.slice(later.indexOf('ENCOUNTER_END') - 60)]
  updates.length = 0
  await appendFile(b, later)
  await appendFile(a, half)
  await read((now += 1000))
  await read((now += 3000))
  assert.deepEqual(updates.map((u) => [u.file, u.fresh.length]), [[file2, 1], [file2, 1]])
  watch.follow(file)
  assert.equal((await read((now += 1000))).file, file)
  watch.follow(file2)
  await read((now += 1000))
  await appendFile(a, rest)
  updates.length = 0
  watch.follow(file)
  assert.equal((await read((now += 1000))).other, file2)
  await read((now += 3000))
  const whole = combineFiles([{ ...parseLog(sample, file), file }], updates).books[0].fights
  assert.deepEqual(whole, parseLog(sample + later, file).fights)
  assert.deepEqual(updates.flatMap((u) => u.fresh), [])
  // Three times back and forth, and still no byte was read twice.
  const both = size + Buffer.byteLength(later)
  assert.deepEqual(bytes, { [file]: both, [file2]: both })
})

test('看过五份日志再回到最早那份，仍从离开的地方接着读', async (t) => {
  const { a, watch } = await folder(t, 4096)
  const { bytes, read } = reader(watch)
  const names = ['010126_235945', '010226_000056', '010326_235945', '010426_200000', '010526_000056']
    .map((time) => 'WoWCombatLog-' + time + '.txt')
  for (const name of names) await writeFile(path.join(path.dirname(a), name), sample)
  for (const [i, name] of [...names, names[0]].entries()) {
    watch.follow(name)
    assert.equal((await read(i * 1000)).file, name)
  }
  const size = Buffer.byteLength(sample)
  assert.deepEqual(bytes, Object.fromEntries(names.map((name) => [name, size])))
})

test('两份同时写过之后，一份停了三分钟另一份才自动接手，接手前的战斗不弹窗', async (t) => {
  const { a, b, watch } = await folder(t, 1024)
  const { bytes, updates, read } = reader(watch)
  await read(0)
  await writeFile(a, first)
  await read(1000)
  await writeFile(b, first)
  await read(2000)
  await appendFile(a, end)
  await read(3000)
  assert.equal((await read(6000)).other, file2)
  // A break of the raid: both rest, and the offer goes when nothing is written any more.
  assert.deepEqual([(await read(181000)).other, (await read(400000)).file], [file2, file])
  assert.equal((await read(401000)).other, undefined)
  updates.length = 0
  const block = end + '01/02/2026 00:06:50.0008  ZONE_CHANGE,1,"测试区域",0\r\n'
  await appendFile(b, block)
  const taken = await read(402000)
  assert.equal(taken.file, file2)
  await read(405000)
  assert.deepEqual(updates.map((u) => [u.file, u.book.fights[0]?.result, u.fresh.length]), [
    [file, undefined, 0], [file2, 'wipe', 0],
  ])
  // The first one goes on for a moment. That is no reason to go back.
  await appendFile(a, second)
  assert.deepEqual([(await read(406000)).file, (await read(500000)).file], [file2, file2])
  assert.deepEqual(bytes, { [file]: Buffer.byteLength(first + end), [file2]: Buffer.byteLength(first + block) })
})

/** The name of a log that was begun at this moment. */
function begunAt(time: string) {
  const [, year, month, day, hour, minute, second] = /^..(..)-(..)-(..)T(..):(..):(..)/.exec(time)!
  return 'WoWCombatLog-' + month + day + year + '_' + hour + minute + second + '.txt'
}

test('复制进来或被碰过日期的旧日志不会抢走正在写的那份，刚打开时也一样', async (t) => {
  const { root, a: old, b: current, watch } = await folder(t)
  const { updates, read } = reader(watch)
  await writeFile(old, sample)
  await writeFile(current, first)
  // Backed up or copied an hour ago, it carries the later date. Its name says when it was begun.
  await utimes(old, new Date(), new Date(Date.now() + 3600000))
  assert.equal((await read(0)).file, file2)
  await appendFile(current, end)
  await read(20000)
  await utimes(old, new Date(), new Date(Date.now() + 7200000))
  // One more is copied in while the game rests.
  await writeFile(path.join(root, begunAt('2025-12-30T20:00:00')), sample)
  await read(30000)
  assert.deepEqual([(await read(60000)).file, (await read(900000)).other], [file2, undefined])
  assert.ok(updates.every((u) => u.file === file2))
  // When the game does write into the old one, it takes over, and only its next fight is news.
  updates.length = 0
  for (const [i, now] of [901000, 905000].entries()) {
    await appendFile(old, moved(second, 860 + 60 * i))
    assert.equal((await read(now)).file, file)
    await read(now + 3000)
    assert.equal(updates.flatMap((u) => u.fresh).length, i)
  }
  assert.equal(updates.flatMap((u) => u.book.fights).length, 4)
})

test('休息时放进 Logs 的日志，一次放好或慢慢拷完，都不换掉正在写的那份，也不算新战报', async (t) => {
  // The log of a mate was begun after one's own. Its last line can be from a moment ago.
  const line = '01/02/2026 00:09:50.0008  ZONE_CHANGE,1,"测试区域",0\r\n'
  const mate = { name: file2, text: sample + line }
  const copies = [
    { ...mate, text: sample, parts: 1 },
    { ...mate, parts: 1 },
    { ...mate, parts: 5 },
    // Last week's log, and one whose name lost its time.
    { name: begunAt('2025-12-25T20:00:00'), text: moved(sample, -7 * 86400), parts: 6 },
    { name: 'WoWCombatLog.txt', text: moved(sample, -7 * 86400), parts: 6 },
  ]
  for (const [i, { name, text, parts }] of copies.entries()) {
    const { root, a, watch } = await folder(t)
    const { updates, read } = reader(watch)
    await writeFile(a, first)
    await read(0)
    await appendFile(a, end)
    await read(1000)
    await read(3000)
    assert.deepEqual(updates.map((u) => u.fresh.length), [1])
    const copy = path.join(root, name)
    const all = Buffer.from(text)
    let now = 600000
    for (let part = 0; part < parts; part++, now += 900) {
      await appendFile(copy, all.subarray((part * all.length) / parts, ((part + 1) * all.length) / parts))
      const { file: watched, other } = await read(now)
      assert.deepEqual([watched, other], [file, undefined], i + ' ' + part)
    }
    // The file manager gives the copy its old date back, or the sender's.
    for (const time of [1766660000, Date.now() / 1000 + 60]) {
      await utimes(copy, time, time)
      assert.equal((await read((now += 900))).file, file)
    }
    // The raid goes on, and its next pull is announced once. Nobody offers the copy.
    updates.length = 0
    await appendFile(a, moved(second, 580))
    assert.equal((await read((now += 900))).other, undefined)
    await read((now += 3000))
    assert.deepEqual(updates.map((u) => [u.file, u.fresh.length]), [[file, 1]], String(i))
  }
})

test('文件夹里还没有日志时，慢慢拷进来的旧日志照常读，但不算新战报，游戏一开写就跟过去', async (t) => {
  // Some programs begin with an empty file, and every copy can stall for a moment.
  for (const parts of [1, 6])
    for (const begin of ['', moved(sample, -7 * 86400).slice(0, 900)]) {
      const { root, a, watch } = await folder(t)
      const { updates, read } = reader(watch)
      await read(0)
      const name = begunAt('2025-12-25T23:59:45')
      const copy = path.join(root, name)
      await writeFile(copy, begin)
      let now = 1000
      await read(now)
      const rest = Buffer.from(moved(sample, -7 * 86400).slice(begin.length))
      for (let part = 0; part < parts; part++) {
        if (part === 3) for (const _ of [1, 2]) await read((now += 900))
        await appendFile(copy, rest.subarray((part * rest.length) / parts, ((part + 1) * rest.length) / parts))
        assert.equal((await read((now += 900))).file, name)
      }
      await read((now += 3000))
      const { books, ready } = combineFiles([], updates)
      assert.deepEqual([books[0].fights.length, ready, updates.flatMap((u) => u.fresh)], [2, undefined, []])
      // Nothing has to rest first, and what the game writes is news as ever.
      await writeFile(a, first)
      assert.equal((await read((now += 900))).file, file)
      await appendFile(a, end)
      for (const wait of [900, 3000]) await read((now += wait))
      assert.equal(updates.flatMap((u) => u.fresh).length, 1)
    }
})

test('新日志按它自己的时区认，刚开始或刚写过才接手；发现得晚时，之前打完的不算新战报', async (t) => {
  for (const zone of ['8', '-5', '5.5', '']) {
    const { root, a, b } = await folder(t)
    // Without a zone in its lines a log goes by the clock of this computer.
    const wall = [2026, 0, 2, 0, 0, 40] as const
    const start = zone ? Date.UTC(...wall) - +zone * 3600000 : new Date(...wall).getTime()
    const there = (text: string) => text.replace(/^(\S+ \S+\.\d{3})8 /gm, (_, time) => time + zone + ' ')
    const watch = new LogFollower(root)
    const { updates, read } = reader(watch)
    await writeFile(a, there(first + end))
    await read(start)
    // The game begins a new file, which stays empty until its first block is written. Until then
    // only its name says when that was, on the clock of the game.
    await writeFile(b, '')
    const { file: watched } = await read(start + 11000)
    if (!zone) assert.equal(watched, file2)
    await appendFile(b, there(first))
    assert.equal((await read(start + 12000)).file, file2, zone)
    await appendFile(b, there(end))
    await read(start + 13000)
    await read(start + 16000)
    assert.deepEqual(updates.filter((u) => u.file === file2).map((u) => u.fresh.length), [1], zone)
  }
  // Three minutes passed before anybody looked, for example over the reading of a long log.
  const { a, b, watch } = await folder(t)
  const { updates, read } = reader(watch)
  await writeFile(a, first + end)
  await read(0)
  await writeFile(b, moved(sample, 60))
  for (const now of [220000, 221000]) assert.equal((await read(now)).file, file)
  updates.length = 0
  await appendFile(b, moved(second, 160))
  assert.equal((await read(222000)).file, file2)
  await read(225000)
  const { books, ready } = combineFiles([], updates)
  assert.deepEqual([books[0].fights.length, ready?.started], [3, '2026-01-02T00:03:25.000'])
  assert.deepEqual(updates.flatMap((u) => u.fresh), [ready?.id])
})

test('同一晚的几份日志：开始看文件名，结束看最后一行，停四小时以内算一晚，不看文件日期', async (t) => {
  const { root } = await folder(t)
  const row = (time: string, text = 'ZONE_CHANGE,1,"测试区域",0') => {
    const [, y, m, d, clock] = /^(....)-(..)-(..)T(.*)$/.exec(time)!
    return `${+m}/${+d}/${y} ${clock}.0008  ${text}\r\n`
  }
  const head = rows[0].replace(/^.*?  /, '')
  const write = async (from: string, to: string, name = begunAt(from), tail = '') => {
    await writeFile(path.join(root, name), row(from, head) + row(to) + tail)
    return name
  }
  const evening = async (now = 0) => {
    const { info } = await new LogFollower(root).poll(now)
    return [info.file, info.evening?.map((x) => x.file)]
  }
  // New Year's Eve in three parts. The second one was cut off, by a crash that left zeros behind.
  const parts = [
    await write('2025-12-31T19:00:00', '2025-12-31T21:30:00'),
    await write('2026-01-01T00:10:00', '2026-01-01T00:20:00', undefined, '1/1/2026 0\0\0\0'),
    await write('2026-01-01T04:20:00', '2026-01-01T05:00:00'),
  ]
  // The evening before ended more than four hours earlier.
  await write('2025-12-31T13:00:00', '2025-12-31T14:59:59')
  // All were copied from another computer in one go, the oldest one last.
  for (const [i, name] of [...parts].reverse().entries())
    await utimes(path.join(root, name), new Date(), new Date(Date.now() + 1000 * i))
  assert.deepEqual(await evening(), [parts[2], parts])
  // Exactly four hours belong together, a second more does not.
  await write('2025-12-31T13:00:00', '2025-12-31T15:00:00')
  assert.deepEqual((await evening())[1], [begunAt('2025-12-31T13:00:00'), ...parts])
  // The same goes for an earlier log that is read on request.
  const asked: Cycle[] = []
  for await (const cycle of readLog(root, parts[0], 40)) asked.push(cycle)
  assert.deepEqual(asked.slice(0, -1).map((c) => c.info.evening), asked.slice(1).map(() => undefined))
  assert.deepEqual(asked.at(-1)!.info.evening?.map((x) => x.file), [begunAt('2025-12-31T13:00:00'), ...parts])
  assert.equal(asked.at(-1)!.info.evening![1].size, asked.at(-1)!.info.total)

  // Two games at once: the raid ran all evening in the first one, while the second was opened for
  // a moment only. The log after both still belongs to the raid.
  const raid = await write('2026-01-03T19:00:00', '2026-01-03T23:30:00')
  const visit = await write('2026-01-03T19:10:00', '2026-01-03T19:20:00')
  const late = await write('2026-01-03T23:45:00', '2026-01-04T00:30:00')
  assert.deepEqual(await evening(), [late, [raid, visit, late]])
  // A game that is left running for days writes one log all that time.
  const long = await write('2026-01-10T19:00:00', '2026-01-14T23:00:00')
  const next = await write('2026-01-14T23:10:00', '2026-01-14T23:20:00')
  assert.deepEqual(await evening(), [next, [long, next]])
  // Without a time in its name a log begins with its first line.
  const plain = await write('2026-01-15T01:00:00', '2026-01-15T02:00:00', 'WoWCombatLog.txt')
  assert.deepEqual(await evening(), [plain, [long, next, plain]])
})

test('同一晚里打不开的那份也列出来：开始看文件名，结束看文件日期，日期被改过时最多算四小时', async (t) => {
  // On Windows a file mode keeps nobody from reading.
  if (process.platform === 'win32') return
  const { root, b } = await folder(t)
  await writeFile(b, sample)
  const both = async (from: string, to: Date) => {
    const name = begunAt(from)
    const log = path.join(root, name)
    await writeFile(log, sample)
    await utimes(log, to, to)
    await chmod(log, 0)
    const { info } = await new LogFollower(root).poll(0)
    const found = info.evening?.map((x) => x.file)
    const read: Cycle[] = []
    for await (const cycle of readLog(root, name)) read.push(cycle)
    assert.deepEqual(read.map((c) => [c.info.file, c.info.state]), [[name, 'blocked']])
    await unlink(log)
    if (found?.length === 1) return false
    assert.deepEqual(found, [name, file2])
    return true
  }
  // The other one was begun a minute past midnight. An hour here is one of this computer's clock.
  const at = (hour: number) => new Date(2026, 0, 1, hour, 30)
  assert.deepEqual([await both('2026-01-01T17:00:00', at(20)), await both('2026-01-01T17:00:00', at(19))], [true, false])
  const copied = new Date()
  assert.deepEqual([await both('2026-01-01T17:00:00', copied), await both('2026-01-01T15:00:00', copied)], [true, false])
})

test('游戏重开后接着读新的一份，同一晚的前一份列在一起，读完之前不说', async (t) => {
  const { a, b, watch } = await folder(t, 4096)
  await writeFile(a, sample)
  const seen: (string[] | undefined)[] = []
  let info
  do {
    info = (await watch.poll(seen.length)).info
    seen.push(info.evening?.map((x) => x.file))
  } while (info.state === 'reading')
  assert.ok(seen.length > 5)
  assert.deepEqual(seen, [...seen.slice(1).map(() => undefined), [file]])
  await writeFile(b, sample)
  await watch.poll(1000)
  for (let now = 12000; (info = (await watch.poll(now)).info).state === 'reading'; now++)
    assert.equal(info.evening, undefined)
  const both = await Promise.all([a, b].map(async (name) => ({
    file: path.basename(name), size: Buffer.byteLength(sample), changed: (await stat(name)).mtimeMs,
  })))
  assert.deepEqual([info.file, info.evening], [file2, both])
})

test('打到一半日志停了：二十秒后说明游戏还没写完，写到就马上继续', async (t) => {
  const { a, watch } = await folder(t)
  await watch.poll(0)
  await writeFile(a, first)
  const state = async (now: number) => (await watch.poll(now)).info.state
  assert.deepEqual([await state(1), await state(20000), await state(20001)], ['active', 'active', 'held'])
  // The rest comes in one block, the end of the pull with it.
  await appendFile(a, end)
  assert.equal(await state(60000), 'settling')
  const { info, updates } = await watch.poll(62000)
  assert.deepEqual([info.state, updates[0].book.fights[0].result], ['ready', 'wipe'])
  // Between two pulls nothing is missing, however long it takes.
  assert.equal(await state(600000), 'ready')
  // A pull that rests for three minutes is shown as far as it goes. Then nobody waits for it.
  await appendFile(a, second.slice(0, second.indexOf('ENCOUNTER_END') - 60))
  assert.deepEqual([await state(600001), await state(700000), await state(900000)], ['active', 'held', 'ready'])
})

test('仅追加空重置时同步一次摘要，不弹窗；历史重读与归档合并保留重置', async (t) => {
  const { a, watch } = await folder(t)
  await writeFile(a, first + end)
  await watch.poll(1)
  const initial = (await watch.poll(2300)).updates
  const before = combineFiles([], initial).books
  const instant = [
    '01/02/2026 00:19:00.0008  ENCOUNTER_START,9900,"另一场",9,20,249',
    '01/02/2026 00:19:00.0058  ENCOUNTER_END,9900,"另一场",9,20,0,1',
    '',
  ].join('\r\n')
  await appendFile(a, instant)
  const { updates } = await watch.poll(3100)
  assert.equal(updates.length, 1)
  assert.deepEqual(updates[0].book.fights, [])
  assert.deepEqual(updates[0].fresh, [])
  assert.deepEqual((await watch.poll(6000)).updates, [])
  const { books, ready } = combineFiles(before, updates)
  assert.equal(ready, undefined)
  assert.equal(books[0].fights, before[0].fights)
  assert.deepEqual(books[0].emptyResets, [{
    started: '2026-01-02T00:19:00.000', encounter: 9900, name: '另一场', duration: 0.005,
  }])
  assert.ok(books[0].warnings.some((s) => s.includes('瞬间重置')))
  assert.equal(before[0].emptyResets, undefined)
  const saved = structuredClone(books)
  const reread = combineFiles(saved, initial.map((u) => ({ ...u, history: true })))
  assert.deepEqual(reread.books[0].emptyResets, books[0].emptyResets)
  const history = []
  for await (const chunk of readLog(path.dirname(a), file, 5011)) history.push(...chunk.updates)
  assert.deepEqual(combineFiles([], history).books[0].emptyResets, books[0].emptyResets)
})

test('疑似重置进列表但不算新战报：不跳转、不弹窗，后面真正的一场照常通知', async (t) => {
  const { a, watch } = await folder(t)
  await writeFile(a, first + end)
  await watch.poll(1)
  let { books } = combineFiles([], (await watch.poll(2300)).updates)
  // One with a step and a miss, one with nothing between its two markers.
  const boss = rows[cut - 1].match(/Creature-[^,]+,"[^"]+",0x\w+,0x\w+/)![0]
  const player = rows[cut - 1].match(/Player-[^,]+,"[^"]+",0x\w+,0x\w+/)![0]
  const reset = (minute: number, seconds: number, ...between: string[]) =>
    [
      `01/02/2026 00:${minute}:00.0008  ENCOUNTER_START,9902,"模拟首领",9,20,9901`,
      ...between,
      `01/02/2026 00:${minute}:0${seconds.toFixed(3)}8  ENCOUNTER_END,9902,"模拟首领",9,20,0,${seconds * 1000}`,
      '',
    ].join('\r\n')
  let now = 3000
  const read = async (text: string) => {
    await appendFile(a, text)
    const updates = [...(await watch.poll((now += 100))).updates, ...(await watch.poll((now += 3000))).updates]
    const { fresh } = updates.at(-1)!
    const found = combineFiles(books, updates)
    books = found.books
    return { fresh, ready: found.ready }
  }
  const missed = `01/02/2026 00:19:00.5008  SPELL_MISSED,${player},${boss},90001,"测试射线",0x40,RESIST,nil`
  for (const [i, text] of [reset(19, 1.2, missed), reset(20, 0.8)].entries()) {
    const { fresh, ready } = await read(text)
    assert.equal(books[0].fights.length, 2 + i)
    assert.deepEqual([fresh.length, ready], [1, undefined], text)
  }
  assert.deepEqual(books[0].fights.map((f) => f.result), ['wipe', 'wipe', 'wipe'])
  const real = second.trimEnd().replaceAll('/02/2026 00:0', '/02/2026 00:3') + '\r\n'
  const { ready } = await read(reset(21, 1) + real)
  assert.deepEqual([books[0].fights.length, ready?.result, ready], [5, 'kill', books[0].fights.at(-1)])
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
  for (const [raw, state] of [
    [sample.replace('PROJECT_ID,18', 'PROJECT_ID,1'), 'invalid'],
    [sample.replace(',22,', ',21,'), 'older'],
    [sample.replace(',22,', ',23,'), 'newer'],
    [sample.replace(',22,', ',23,').replace('PROJECT_ID,18', 'PROJECT_ID,1'), 'invalid'],
    [sample.slice(sample.indexOf('\n') + 1), 'headless'],
    [' COMBAT_LOG_VERSION,1,'.repeat(16000) + '\n', 'headless'],
  ]) {
    await writeFile(a, raw)
    const began = performance.now()
    const cycle = await new LogFollower(root).poll()
    assert.equal(cycle.info.state, state)
    assert.equal(cycle.updates.length, 0)
    // A made-up line of 344 KB once took ten seconds.
    assert.ok(performance.now() - began < 3000)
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

test('游戏还没建日志文件夹时先等着，文件夹出现后写入的日志算新战斗', async (t) => {
  const { root } = await folder(t)
  const game = path.join(root, '_forever_')
  const logs = path.join(game, 'Logs')
  const watch = new Follower(logs)
  assert.equal((await watch.poll(0)).info.state, 'missing')
  await mkdir(game)
  assert.equal((await watch.poll(1)).info.state, 'unmade')
  assert.equal((await watch.poll(2)).info.state, 'unmade')
  await mkdir(logs)
  assert.equal((await watch.poll(3)).info.state, 'waiting')
  await writeFile(path.join(logs, file), first + end)
  await watch.poll(4)
  const { updates } = await watch.poll(3000)
  assert.deepEqual(updates[0].fresh, [updates[0].book.fights[0].id])
  // Any other folder that is gone is simply missing.
  await mkdir(path.join(root, 'elsewhere'))
  assert.equal((await new LogFollower(path.join(root, 'elsewhere', 'Logs')).poll()).info.state, 'missing')
})

test('按需读取较早的日志：整份算历史，已有战斗和判定不被换掉', async (t) => {
  const { root, a } = await folder(t)
  const read = async (name = file, chunk?: number) => {
    const list: Cycle[] = []
    for await (const cycle of readLog(root, name, chunk)) list.push(cycle)
    return list
  }
  const feeds = (list: Cycle[]) =>
    list.flatMap((c) => c.updates.map((u): Feed => ({ ...u, history: true })))
  // A day later the first pull runs again, and its log stops in the middle of it.
  const nextDay = first.replace(/^01\/0(\d)/gm, (_, day) => '01/0' + (+day + 1))
  await writeFile(a, sample + nextDay.split('\r\n').slice(1).join('\r\n'))
  const cycles = await read(file, 65536)
  assert.ok(cycles.length > 3)
  assert.ok(cycles.slice(0, -1).every((c) => c.info.state === 'reading' && c.again))
  assert.deepEqual(
    [cycles.at(-1)!.info.state, cycles.at(-1)!.info.read, cycles.at(-1)!.again],
    ['ready', (await readFile(a)).length, false],
  )
  assert.deepEqual(cycles.flatMap((c) => c.updates.flatMap((u) => u.fresh)), [])
  const { books, ready } = combineFiles([], feeds(cycles))
  assert.equal(ready, undefined)
  assert.deepEqual(books[0].fights.map((f) => f.result), ['wipe', 'kill', 'partial'])
  const again = combineFiles(books, feeds(await read())).books[0].fights
  assert.deepEqual(again.map((f, i) => f === books[0].fights[i]), [true, true, true])
  assert.deepEqual((await read(file2)).map((c) => c.info.state), ['missing'])
  // The log grew after a trash fight in it was cut off. Only that one is replaced.
  const blow = rows.find((l) => l.includes('  SPELL_DAMAGE,'))!.replace(/^.*?  /, '')
  const trash = (...at: number[]) =>
    at
      .map((s) => `01/02/2026 01:00:${String(s).padStart(2, '0')}.0008  ${blow}\r\n`)
      .join('')
      .replaceAll('91000-00000000AA', '93000-00000000F1')
  await writeFile(path.join(root, file2), sample + trash(0, 2, 4, 6))
  const half = combineFiles([], feeds(await read(file2))).books
  await appendFile(path.join(root, file2), trash(8, 10, 12))
  const whole = combineFiles(half, feeds(await read(file2))).books[0].fights
  assert.deepEqual([half[0].fights[2], whole[2]].map((f) => [f.result, f.duration]), [['pack', 6], ['pack', 12]])
  assert.deepEqual(whole.map((f, i) => f === half[0].fights[i]), [true, true, false])
  assert.deepEqual((await read('../' + file)).map((c) => c.info.state), ['blocked'])
  await writeFile(a, sample.replace('PROJECT_ID,18', 'PROJECT_ID,1'))
  assert.deepEqual((await read()).map((c) => [c.info.state, c.updates.length]), [['invalid', 0]])
})

test('今日总结缺了哪几份日志：同一晚读不了的都算，以前读完过的和其他客户端的不算', () => {
  const evening = [file, 'second', file2].map((name) => ({ file: name, size: 900, changed: 1 }))
  const info = (state: LiveInfo['state'], more = {}): LiveInfo => ({ ...idle, state, ...more })
  const book = (read?: number) => ({ ...parseLog(sample, file), file, read })
  const lost = (state: LiveInfo['state'], read?: number, files = [file2]) =>
    lostLogs(new Set(files), read === undefined ? [] : [book(read)], {
      [file]: info(state), second: info('ready', { evening }), [file2]: info('ready', { evening }),
    }).map((log) => log.file)
  for (const state of ['blocked', 'missing', 'error', 'newer', 'older', 'headless', 'oversize'] as const)
    assert.deepEqual(lost(state), [file], state)
  for (const state of ['off', 'reading', 'waiting', 'ready', 'invalid'] as const) assert.deepEqual(lost(state), [], state)
  // Two of them name it, and it stands there once. The logs of another evening do not know it.
  assert.deepEqual(lost('blocked', undefined, [file2, 'second']), [file])
  assert.deepEqual(lost('blocked', undefined, ['another']), [])
  // Read up to the damage, and read to the end before another program took hold of it.
  assert.deepEqual([lost('oversize', 400), lost('blocked', 900)], [[file], []])
})

test('最近日志列表：标出监控中、已读和读了一半的，最新一份没有首领战时给出上一份', () => {
  const book = (name: string, text = sample) => ({ ...parseLog(text, name), file: name })
  const trash = sample.replace(/.*ENCOUNTER_(START|END).*\r\n/g, '')
  const logs = [file2, file, 'older'].map((name) => ({ file: name, size: 900, changed: 1 }))
  const live = { ...idle, state: 'ready' as const, file: file2, read: 1000, total: 1000 }
  const brief = (rows: ReturnType<typeof logRows>) =>
    rows.map((r) => [r.state, r.followed, r.bosses, r.size])
  const quiet = logRows(logs, [book(file2, trash)], {}, live)
  assert.deepEqual(brief(quiet), [['read', true, 0, 1000], ['new', false, 0, 900], ['new', false, 0, 900]])
  assert.equal(quietLog(quiet)?.next?.file, file)
  // Its first boss is being fought, or that fight is about to appear.
  for (const state of ['active', 'settling'] as const) {
    const busy = logRows(logs, [book(file2, trash)], {}, { ...live, state })
    assert.deepEqual([busy[0].engaged, busy[1].engaged, quietLog(busy)], [true, false, undefined])
  }
  // Half read, then read, then grown while nothing follows it.
  const seen = { [file]: { ...idle, state: 'reading' as const, file, read: 450, total: 900 } }
  const half = logRows(logs, [], seen, live)
  assert.deepEqual([half[1].state, half[1].progress, quietLog(half)], ['reading', 0.5, undefined])
  const done = { [file]: { ...seen[file], state: 'ready' as const, read: 900 } }
  const loaded = logRows(logs, [book(file)], done, live)
  assert.deepEqual([loaded[1].state, loaded[1].bosses, quietLog(loaded)], ['read', 2, undefined])
  assert.equal(quietLog(logRows(logs, [], done, live))?.next?.file, 'older')
  const grown = logs.map((x) => ({ ...x, size: 2000 }))
  assert.deepEqual(logRows(grown, [book(file)], done, live).map((r) => r.state), ['read', 'new', 'new'])
  // Out of the archive. Without a note of an older version it counts as read to the end.
  const saved = (read?: number) => logRows(logs, [{ ...book(file), read }], {}, live)[1].state
  assert.deepEqual([saved(450), saved(900), saved()], ['new', 'read', 'read'])
  // An archive of 1.0 only knows when it was saved. The log may have gone on after that.
  const older = (saved: number) => logRows(logs, [{ ...book(file), saved }], {}, live)[1].state
  assert.deepEqual([older(0), older(1)], ['new', 'read'])
  // Saved and not open: known from the index alone. Up to 1.5.0 it did not count boss pulls.
  const entry = { file, started: '', fights: 3, bosses: 2, size: 1, app: '1.5.1', read: 900 }
  const closed = (change: object) => {
    const rows = logRows(logs, [book(file2, trash)], {}, live, [{ ...entry, ...change }])
    return [rows[1].state, rows[1].bosses, quietLog(rows)?.next?.file]
  }
  assert.deepEqual(closed({}), ['read', 2, undefined])
  assert.deepEqual(closed({ read: 450 }), ['new', 2, file])
  assert.deepEqual(closed({ read: undefined, saved: 0 }), ['new', 2, file])
  assert.deepEqual(closed({ bosses: undefined }), ['read', undefined, undefined])
  assert.deepEqual(closed({ unread: 'broken' }), ['new', 0, file])
  // Once it is open, its fights count.
  const open = logRows(logs, [book(file)], {}, live, [{ ...entry, bosses: 7 }])
  assert.equal(open[1].bosses, 2)
  const feed: Feed = { file, book: parseLog(sample, file), fresh: [], reset: false }
  assert.equal(combineFiles([], [{ ...feed, read: 450 }, feed]).books[0].read, 450)
  // The lines after the last fight count too.
  const tail: Feed = { ...feed, book: { ...feed.book, fights: [] }, read: 900 }
  assert.equal(combineFiles([], [{ ...feed, read: 450 }, tail]).books[0].read, 900)
  // Still reading the newest one, or it has a boss fight: nothing to say.
  assert.equal(quietLog(logRows(logs, [], {}, { ...live, state: 'reading' })), undefined)
  assert.equal(quietLog(logRows(logs, [book(file2)], {}, live)), undefined)
  assert.equal(quietLog([]), undefined)
  assert.deepEqual(quietLog(quiet.slice(0, 1)), {})
  assert.equal(logRows(logs, [], { [file]: { ...idle, state: 'invalid', file } }, live)[1].state, 'failed')
})
