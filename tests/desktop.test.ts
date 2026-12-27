import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs, { mkdtempSync, readFileSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { parseLog } from '../src/parser.ts'
import { raidLog } from './fixture.ts'
import { findEvents, csvCell, eventTable } from '../src/finder.ts'
import { roster } from '../src/analysis.ts'
import { csvName } from '../src/csv.ts'
import { preferences, setFightLocale } from '../src/locale.ts'
import { evidence, tips } from '../src/evidence.ts'
const require = createRequire(import.meta.url)
const { assistant, endpoint } = require('../desktop/assistant.cjs')
const { settings, logsWithin, detectDirectory } = require('../desktop/preferences.cjs')
const kit = require('../desktop/addon.cjs')
function temporary(t: TestContext) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'foreverlens-test-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4 }))
  return dir
}
// Fake storage never touches an OS account or keychain.
const storage = {
  isAsyncEncryptionAvailable: async () => true,
  encryptStringAsync: async (s: string) => Buffer.from(s).reverse(),
  decryptStringAsync: async (b: Buffer) => ({ result: b.reverse().toString(), shouldReEncrypt: false }),
}
const sample = { base: 'https://a.example/v1', model: 'local', key: 'test-only', remember: false }
const fight = parseLog(raidLog(), 'private.txt').fights[0],
  r = roster(fight, false)
test('无限专属：拒绝其他客户端的日志头', () =>
  assert.throws(
    () => parseLog(raidLog().replace('PROJECT_ID,18', 'PROJECT_ID,1'), 'other.txt'),
    /无限/,
  ))
test('导出的文件和界面用同一种语言，事件表里的近战和死亡也不例外', (t) => {
  t.after(() => {
    preferences('zh-CN', false)
    setFightLocale()
  })
  setFightLocale(fight)
  const hit = { t: 1, src: '', dst: '', spell: '近战攻击', amount: 5 }
  const list = [
    { ...hit, kind: 'damage' as const, extra: '即死' },
    { ...hit, kind: 'death' as const, spell: '死亡' },
  ]
  const words = () => eventTable(list, r).slice(1).map((row) => [row[1], row[4], row[6]])
  assert.deepEqual(words()[0], ['伤害', '近战攻击', '即死'])
  preferences('en', false)
  assert.deepEqual(eventTable(list, r).flat().filter((x) => /[\u4e00-\u9fff]/.test(String(x))), [])
  preferences('zh-TW', false)
  assert.deepEqual(words()[0], ['傷害', '近戰攻擊', '即死'])
  assert.deepEqual(['施法时间线', '消耗品', '回蓝'].map((what) => csvName(what, fight, false).split('-')[1]),
    ['施法時間軸', '消耗品', '回藍'])
})
test('同名角色的来源、目标、时间和技能 ID 可以组合', () => {
  const who = r.team[1].id
  const found = findEvents(fight, r, {
    src: who,
    kind: 'damage',
    spell: '90001',
    from: 1,
    to: 3,
    amount: 100,
    free: '测试 射线',
  })
  assert.equal(found.length, 1)
  assert.equal(findEvents(fight, r, { src: who, dst: who }).length, 0)
  assert.equal(findEvents(fight, r, { kind: 'last' }).filter((e) => e.kind === 'death').length, 1)
  assert.equal(csvCell('=SUM(1,2)'), '"\'=SUM(1,2)"')
})
test('发给助手的摘要不包含完整标识、成员姓名和日志文件名', () => {
  const msg = evidence(fight, {}, r.name(r.team[1].id) + ' 做了什么').preview
  assert.doesNotMatch(msg, /Player-|Creature-|Pet-|同名|private\.txt|测试乙/)
  assert.match(msg, /队员 02/)
})
test('模型端点只能是 HTTPS 或回环 HTTP，禁止地址中附带密钥', () => {
  assert.equal(endpoint('http://127.0.0.1:8000/v1/'), 'http://127.0.0.1:8000/v1/chat/completions')
  assert.equal(
    endpoint('https://model.example/v1/chat/completions'),
    'https://model.example/v1/chat/completions',
  )
  for (const bad of [
    'http://model.example',
    'https://' + ['user', 'example'].join(':') + '@a.local',
    'file:///path',
    'https://x/?secret=y',
    'https://x/v1#',
    'https://x/v1?',
    'https://x/v1\n',
    'https://x\\other',
    ['https://a.example/v1'],
  ])
    assert.throws(() => endpoint(bad))
})
test('密钥不回传，未选择记住时不落盘，切换服务不沿用旧密钥', async (t) => {
  const dir = temporary(t)
  const api = assistant(dir, storage)
  assert.ok(!('key' in (await api.configure(sample))))
  assert.equal((await assistant(dir, storage).status()).hasKey, false)
  await api.configure({ ...sample, remember: true })
  assert.ok(!readFileSync(path.join(dir, 'provider.dat'), 'utf8').includes('test-only'))
  assert.equal((await assistant(dir, storage).status()).hasKey, true)
  assert.equal((await api.configure({ ...sample, model: 'updated', key: '' })).hasKey, true)
  assert.equal((await api.configure({ ...sample, base: sample.base + '/', key: '' })).hasKey, false)
  await api.configure(sample)
  assert.equal((await api.configure({ ...sample, base: 'https://b.example', key: '' })).hasKey, false)
  await assert.rejects(api.query('never send this'), /Review this request/)
  await assert.rejects(
    api.query({ ...sample, text: 'stale', locale: 'en', reviewed: true }),
    /Review this request/,
  )
  await api.clear()
})
test('只接受明确保存选择，拒绝未受保护的存储和无效的历史配置', async (t) => {
  const dir = temporary(t)
  const file = path.join(dir, 'provider.dat')
  const insecure = assistant(dir, { ...storage, getSelectedStorageBackend: () => 'basic_text' })
  await assert.rejects(insecure.configure({ ...sample, remember: true }), /加密/)
  assert.equal(fs.existsSync(file), false)
  const api = assistant(dir, storage)
  for (const change of [{ remember: 'false' }, { key: 'x\ny' }, { model: [] }, { model: 'a\nb' }])
    await assert.rejects(api.configure({ ...sample, ...change }))
  assert.deepEqual(fs.readdirSync(dir), [])
  const invalid = { ...sample, base: 'https://a.example/?credential=private' }
  const bytes = await storage.encryptStringAsync(JSON.stringify(invalid))
  fs.writeFileSync(file, bytes)
  const restored = await assistant(dir, storage).status()
  assert.deepEqual(restored, { base: '', model: '', hasKey: false, stored: false })
  assert.deepEqual(readFileSync(file), bytes)
})
test('保存中断不丢失原配置，清除操作始终在未完成的保存后生效', async (t) => {
  const dir = temporary(t)
  const api = assistant(dir, storage)
  await api.configure({ ...sample, remember: true })
  const file = path.join(dir, 'provider.dat')
  const before = readFileSync(file)
  t.mock.method(fs, 'renameSync', () => { throw Error('simulated write failure') }, { times: 1 })
  await assert.rejects(api.configure({ ...sample, model: 'changed', remember: true }), /加密/)
  assert.deepEqual(readFileSync(file), before)
  assert.deepEqual(fs.readdirSync(dir), ['provider.dat'])
  assert.equal((await api.status()).model, 'local')
  const save = api.configure({ ...sample, model: 'changed', remember: true })
  const forget = api.clear()
  await Promise.all([save, forget])
  assert.equal((await api.status()).hasKey, false)
  assert.deepEqual(fs.readdirSync(dir), [])
})
test('配置文件被占用时清除失败，状态与重启后一致，解除占用后可重试', async (t) => {
  const dir = temporary(t)
  const api = assistant(dir, storage)
  const saved = await api.configure({ ...sample, remember: true })
  const file = path.join(dir, 'provider.dat')
  const before = readFileSync(file)
  t.mock.method(fs, 'rmSync', () => {
    throw Object.assign(Error('simulated file in use'), { code: 'EBUSY' })
  }, { times: 1 })
  await assert.rejects(api.clear(), { code: 'EBUSY' })
  assert.deepEqual(readFileSync(file), before)
  assert.deepEqual(await api.status(), saved)
  assert.deepEqual(await assistant(dir, storage).status(), saved)
  assert.deepEqual(await api.clear(), { base: '', model: '', hasKey: false, stored: false })
  assert.equal(fs.existsSync(file), false)
  assert.equal((await assistant(dir, storage).status()).hasKey, false)
})
test('仅核对通过的本次请求会发送，清除配置阻止已取消请求返回旧回答', async (t) => {
  let resolveReply!: (value: Response) => void
  const reply = new Promise<Response>((resolve) => { resolveReply = resolve })
  const mock = t.mock.fn(async (_url: string, init: RequestInit) => {
    assert.equal(init.redirect, 'error')
    assert.equal(init.credentials, 'omit')
    assert.equal(JSON.parse(String(init.body)).messages.at(-1).content, request.text)
    return reply
  })
  const api = assistant(temporary(t), storage, mock)
  const { base, model } = await api.configure(sample)
  const request = { base, model, locale: 'en', text: 'synthetic', reviewed: true }
  for (const change of [{ reviewed: false }, { reviewed: 1 }, { model: 'old' }, { locale: 'bad' }])
    await assert.rejects(api.query({ ...request, ...change }), /Review this request/)
  assert.equal(mock.mock.callCount(), 0)
  const query = api.query(request)
  assert.equal(mock.mock.callCount(), 1)
  await assert.rejects(api.query(request), /上一个问题/)
  await api.clear()
  resolveReply(Response.json({ choices: [{ message: { content: 'old' } }] }))
  await assert.rejects(query, /Request stopped/)
  assert.equal(mock.mock.callCount(), 1)
})
test('模型服务出错时说明原因，不等没有结尾的回复', async (t) => {
  // The rest of these replies never comes.
  const endless = (status: number, bytes: number) =>
    new Response(new ReadableStream({ start: (c) => c.enqueue(new Uint8Array(bytes)) }), { status })
  let answer: () => Response, signal: AbortSignal
  const api = assistant(temporary(t), storage, async (_url: string, init: RequestInit) => {
    signal = init.signal!
    return answer()
  })
  const { base, model } = await api.configure(sample)
  const fails = (name: string) => () => { throw Error(name) }
  const cases: [() => Response, RegExp, RegExp][] = [
    [() => endless(500, 1), /返回 HTTP 500/, /returned HTTP 500/],
    [() => endless(200, 2000001), /回复过长/, /too long/],
    [() => Response.json({ choices: [] }), /未收到文本回答/, /has no text/],
    [() => new Response('<html>'), /核对服务地址/, /service address/],
    [fails('net::ERR_CONNECTION_REFUSED'), /连接模型失败/, /Could not connect/],
    [fails("Attempted to redirect, but redirect policy was 'error'"), /连接模型失败/, /Could not connect/],
    [fails('net::ERR_PROXY_CONNECTION_FAILED'), /^系统代理没有连上/, /^The system proxy/],
    [fails('net::ERR_TUNNEL_CONNECTION_FAILED'), /^系统代理没有连上/, /^The system proxy/],
    [() => endless(407, 1), /^系统代理没有连上/, /^The system proxy/],
  ]
  for (const [reply, cn, en] of cases)
    for (const [locale, message] of [['zh-CN', cn], ['en', en]] as const) {
      answer = reply
      await assert.rejects(
        api.query({ base, model, locale, text: 'synthetic', reviewed: true }),
        ({ message: text }: Error) => message.test(text) && !text.includes('net::'),
      )
    }
  answer = () => endless(500, 1)
  await assert.rejects(api.query({ base, model, locale: 'en', text: 'synthetic', reviewed: true }))
  assert.ok(signal!.aborted)
})
test('恢复设置时无效快捷键不影响暂停和目录，不采用其他服或非目录路径', (t) => {
  const dir = temporary(t)
  const game = path.join(dir, 'World of Warcraft', '_forever_')
  const logs = path.join(game, 'Logs')
  const prefs = path.join(dir, 'desktop-v5.json')
  fs.mkdirSync(game, { recursive: true })
  fs.writeFileSync(logs, 'file')
  assert.equal(detectDirectory([logs]), '')
  fs.unlinkSync(logs)
  fs.mkdirSync(logs)
  assert.equal(detectDirectory([logs]), logs)
  const saved = { directory: logs, enabled: false, pinned: false, locale: 'en', mainKey: 'invalid' }
  fs.writeFileSync(prefs, JSON.stringify(saved))
  const restored = settings(dir, true, 'win32').get()
  assert.equal(restored.directory, logs)
  assert.equal(restored.enabled, false)
  assert.equal(restored.pinned, false)
  assert.equal(restored.locale, 'en')
  assert.equal(restored.mainKey, 'Control+Shift+F10')
  // The same file on a Mac falls back to that system's own default.
  assert.equal(settings(dir, true, 'darwin').get().mainKey, 'Command+Alt+0')
  const other = path.join(dir, '_classic_era_ptr_', 'Logs')
  fs.mkdirSync(other, { recursive: true })
  assert.throws(() => logsWithin(other))
  fs.writeFileSync(prefs, JSON.stringify({ directory: other, enabled: true }))
  assert.equal(settings(dir, true).get().enabled, false)
})
test('首次安装写入中断可原地重试，旧版及缺少声明的安装保留原状', (t) => {
  const root = temporary(t)
  const bundle = path.resolve('addon/ForeverLens')
  const game = path.join(root, '_forever_')
  const logs = path.join(game, 'Logs')
  const target = path.join(game, 'Interface', 'AddOns', 'ForeverLens')
  fs.mkdirSync(logs, { recursive: true })
  fs.writeFileSync(path.join(game, 'Wow.exe'), 'synthetic')
  const testVersion = kit.readPayload(bundle).version
  t.mock.method(fs, 'writeFileSync', (fd: number, data: Buffer) => {
    fs.writeSync(fd, data.subarray(0, 5))
    throw Error('simulated disk full')
  }, { times: 1 })
  assert.throws(() => kit.install(logs, bundle), /安装未完成/)
  assert.equal(fs.existsSync(target), false)
  assert.equal(kit.install(logs, bundle).state, 'current')
  assert.deepEqual(readFileSync(path.join(target, 'NOTICE')), readFileSync(path.join(bundle, 'NOTICE')))
  assert.deepEqual(
    readFileSync(path.join(path.dirname(target), 'ForeverLens_Journal', 'Loot.lua')),
    readFileSync(path.join(path.dirname(bundle), 'ForeverLens_Journal', 'Loot.lua')),
  )
  fs.unlinkSync(path.join(target, 'NOTICE'))
  assert.deepEqual(kit.status(logs, bundle), {
    state: 'incomplete', version: testVersion, gaps: ['ForeverLens/NOTICE'],
  })
  const toc = path.join(target, 'ForeverLens.toc')
  fs.writeFileSync(toc, '## Version: 0.8.0\nCore.lua\n')
  assert.deepEqual(kit.status(logs, bundle), {
    state: 'older', version: '0.8.0', expectedVersion: testVersion,
  })
  assert.throws(() => kit.install(logs, bundle), /Existing addon preserved/)
  assert.equal(readFileSync(toc, 'utf8'), '## Version: 0.8.0\nCore.lua\n')
})
test('助手在原名筛选下保留选中事件，问题不外发 GUID', () => {
  const q = { free: r.name(r.team[1].id), kind: 'out' }
  const result = evidence(fight, q, 'Player-0000-ABCD 的输出')
  assert.equal(result.focus.length, 15)
  assert.doesNotMatch(result.preview, /Player-|测试乙|同名/)
  assert.match(tips(fight, q, '输出'), /1,500/)
})
