// One number per member on every page and in every file that leaves the app without names.
import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleBattle } from '../demo.mjs'
import { exportRoster, playerNames, roster } from '../src/analysis.ts'
import { evidence } from '../src/evidence.ts'
import { analyze, defaults } from '../src/insights.ts'
import { preferences, setFightLocale, t } from '../src/locale.ts'
import { forgetMembers, memberNumbers, numberMembers } from '../src/memberCodes.ts'
import type { Fight } from '../src/model.ts'
import { withoutNames } from '../src/nameless.ts'
import { nightReport, nights } from '../src/night.ts'
import { parseLog } from '../src/parser.ts'

const file = 'demo.txt'
const book = { file, ...parseLog(exampleBattle(), file) }
const team = (f: Fight) => f.actors.filter((a) => a.kind === 'player')

test('同一名成员在各场、今日总结和不含姓名的 HTML 里是同一个编号', () => {
  forgetMembers()
  // The second pull lists the same people in another order and has lost two of them.
  const [first, second] = [book.fights[0], structuredClone(book.fights[1])]
  second.actors = [...second.actors.filter((a) => a.kind !== 'player'), ...team(second).reverse().slice(2)]
  const books = [{ ...book, fights: [first, second] }]
  numberMembers(books)
  const seen = new Map<string, string>()
  for (const f of books[0].fights)
    for (const { id } of team(f)) {
      const name = roster(f, true).name(id)
      assert.match(name, /^队员 \d\d$/)
      assert.equal(seen.get(id) ?? name, name)
      seen.set(id, name)
    }
  assert.equal(new Set(seen.values()).size, seen.size)
  // A list in its own order, as the evening's table has it.
  const [night] = nights(books)
  const members = nightReport(night).groups[0].all.members.map((m) => m.actor)
  for (const [id, name] of playerNames(members, true)) assert.equal(name, seen.get(id))
  const plain = withoutNames(books)
  plain[0].fights.forEach((f, i) =>
    f.actors.forEach((a, n) => {
      const { id, kind } = books[0].fights[i].actors[n]
      if (kind === 'player') assert.equal(a.name.slice(-2), seen.get(id)!.slice(-2))
    }),
  )
  forgetMembers()
})

test('后来的日志接着编号，没登记过的队伍按自己的顺序编号', () => {
  forgetMembers()
  assert.deepEqual([...memberNumbers(['b', 'a'])], [['b', 1], ['a', 2]])
  numberMembers([book])
  const known = team(book.fights[0]).map((a) => a.id)
  const before = memberNumbers(known)
  const other = structuredClone(book.fights[0])
  other.started = '2030-01-01T20:00:00.000'
  other.actors.unshift({ ...team(other)[0], id: 'Player-9900-0000FFFF', name: '新来的' })
  numberMembers([book, { fights: [other] }])
  assert.deepEqual(memberNumbers(known), before)
  assert.equal(memberNumbers(['Player-9900-0000FFFF']).get('Player-9900-0000FFFF'), before.size + 1)
  forgetMembers()
})

test('打开不含姓名的文件后，编号和文件里的代号一致，后来的日志接着编号', () => {
  forgetMembers()
  // The export was made while two logs were open, so its members do not begin at 1 and are not in order.
  const older = structuredClone(book.fights[0])
  older.started = '2020-01-01T20:00:00.000'
  for (const a of team(older)) a.id += 'F'
  numberMembers([{ fights: [older] }, book])
  const [plain] = withoutNames([{ ...book, fights: [...book.fights].reverse() }])
  const codes = new Map(plain.fights.flatMap(team).map((a) => [a.id, +a.name.match(/\d+$/)![0]]))
  assert.ok([...codes.values()].every((n) => n > team(older).length))
  forgetMembers()
  numberMembers([plain, { fights: [older] }])
  assert.deepEqual(new Map(memberNumbers([...codes.keys()])), codes)
  const added = [...memberNumbers(team(older).map((a) => a.id)).values()]
  assert.equal(Math.min(...added), Math.max(...codes.values()) + 1)
  assert.equal(new Set([...added, ...codes.values()]).size, added.length + codes.size)
  forgetMembers()
})

test('问到队员 100 时不会把队员 10 也算进来', () => {
  forgetMembers()
  const f = structuredClone(book.fights[0])
  const [tenth, hundredth] = team(f)
  const guests = (from: number, to: number) =>
    Array.from({ length: to - from }, (_, i) => ({ ...tenth, id: 'Player-1-' + (from + i) }))
  numberMembers([{ fights: [{ ...f, actors: [...guests(1, 10), tenth, ...guests(11, 100), hundredth] }] }])
  assert.equal(roster(f, true).name(tenth.id), '队员 10')
  assert.equal(roster(f, true).name(hundredth.id), '队员 100')
  const asked = (question: string) => evidence(f, {}, question, true).selected.map((a) => a.id)
  assert.deepEqual(asked('队员 100 受到了什么伤害？'), [hundredth.id])
  assert.deepEqual(asked('队员 10 受到了什么伤害？'), [tenth.id])
  forgetMembers()
})

test('繁体界面里编号写成隊員，按编号搜索照样找得到', () => {
  const [f] = book.fights
  forgetMembers()
  numberMembers([book])
  const simplified = roster(f, true)
  preferences('zh-TW', false)
  setFightLocale(f)
  const r = roster(f, true)
  const [a] = r.team
  assert.equal(r.name(a.id), simplified.name(a.id).replace('队员', '隊員'))
  // A name is left alone in a sentence, so the word itself has to be right.
  assert.ok(!t('先看 ' + r.name(a.id)).includes('队'))
  const asked = (text: string) => analyze(f, r, { ...defaults(f), text }).total.value
  assert.ok(asked(r.name(a.id)) > 0 && asked(r.name(a.id)) < asked(''))
  preferences('zh-CN', false)
  forgetMembers()
})

test('离开应用的内容默认不带角色名，勾选保留姓名才带', () => {
  const [f] = book.fights
  const shown = roster(f, false)
  const names = team(f).map((a) => shown.name(a.id))
  const written = team(f).map((a) => exportRoster(f, shown, false).name(a.id))
  assert.ok(written.every((name) => /^队员 \d\d$/.test(name)))
  assert.equal(written.filter((name) => names.includes(name)).length, 0)
  assert.equal(exportRoster(f, shown, true), shown)
})
