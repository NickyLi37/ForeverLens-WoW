// Run after npm run build. The real program, hidden, with guide data that are newer than its own.
// A key made here stands in for the publisher's, which only works from the source tree.
import electronPath from 'electron'
import { _electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { contentFiles, makePack } from '../scripts/content-pack.mjs'
import { raidLog } from './fixture.ts'

const root = process.cwd()
const temp = await mkdtemp(path.join(tmpdir(), 'ForeverLens-guides-'))
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const own = contentFiles()
const content = JSON.parse(own['src/content.json'])
/** The project's own data under another number and day, with some tables changed. */
function pack(number, date, change = {}) {
  const files = Object.fromEntries(Object.entries(own).map(([name, text]) =>
    [name, text.replace(/^-- Guide data .*/, '-- Guide data ' + number + ' · ' + date)]))
  files['src/content.json'] = JSON.stringify({ ...content, number, date, program: '1.6.0' })
  return makePack({ ...files, ...change }, { number, date, program: '1.6.0' }, (bytes) => sign(null, bytes, privateKey), 4)
}
const raids = JSON.parse(own['src/guides/raids.json'])
raids[3491].tank = ['换成新数据里的坦克打法。', 'The new tank advice.']
const newer = pack(content.number + 1, '2027-01-08', { 'src/guides/raids.json': JSON.stringify(raids) })
const newest = pack(content.number + 2, '2027-01-15')
// Nothing is wrong with this one until the page of the talents tries to use it.
const talents = JSON.parse(own['src/gear/talents.json'])
for (const tree of Object.values(talents)) tree.nodes = []
const useless = pack(content.number + 3, '2027-01-22', { 'src/gear/talents.json': JSON.stringify(talents) })

const profile = path.join(temp, 'profile'), shelf = path.join(profile, 'guide-data')
const stored = path.join(shelf, 'ForeverLens-Guides.flpack'), picked = path.join(temp, 'picked.flpack')
await mkdir(shelf, { recursive: true })
const game = path.join(temp, '_forever_')
await mkdir(path.join(game, 'Logs'), { recursive: true })
if (process.platform === 'darwin') await mkdir(path.join(game, 'World of Warcraft.app'))
else await writeFile(path.join(game, 'Wow.exe'), 'TEST')
await writeFile(path.join(profile, 'desktop-v5.json'),
  JSON.stringify({ enabled: false, directory: path.join(game, 'Logs'), pop: 'off' }))
// Runs before the program and lets this key sign, nothing else.
await writeFile(path.join(temp, 'key.pem'), publicKey.export({ type: 'spki', format: 'pem' }))
await writeFile(path.join(temp, 'key.cjs'), `
const manifest = require(${JSON.stringify(path.join(root, 'desktop/update-manifest.cjs'))})
const key = require('node:crypto').createPublicKey(require('node:fs').readFileSync(${JSON.stringify(path.join(temp, 'key.pem'))}))
const { signed } = manifest
manifest.signed = (bytes, signature) => signed(bytes, signature, key)
`)
let app
async function start() {
  app = await _electron.launch({
    executablePath: electronPath,
    args: ['-r', path.join(temp, 'key.cjs'), root, '--test-hidden', '--user-data-dir=' + profile],
    timeout: 60000,
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(30000)
  const problems = []
  page.on('request', (r) => { if (/^https?:/.test(r.url())) problems.push(r.url()) })
  const lens = (name, value) => page.evaluate(([name, value]) => window.lens[name](value), [name, value])
  const at = (s) => page.locator(s).first()
  return {
    page, at, lens, problems,
    foot: (date) => at('.home-foot:has-text("' + date + '")').waitFor(),
    until: (test, value) => page.waitForFunction(test, value, { polling: 100 }),
    addon: async () => (await lens('desktop')).options.addon,
  }
}
const firstLine = async (name) => (await readFile(path.join(game, 'Interface/AddOns', name), 'utf8')).split('\n')[0]
try {
  await writeFile(stored, newer)
  // The window for files stays closed in a test, so its answer is given here.
  const picks = ({ lens, until }) => async (bytes) => {
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
    }, picked)
    await writeFile(picked, bytes)
    await lens('contentAction', 'choose')
    await until(async () => !['idle', 'verifying'].includes((await window.lens.contentStatus()).phase))
    return lens('contentStatus')
  }
  {
    const program = await start()
    const { page, at, lens, foot, addon, problems } = program
    const choose = picks(program)
    await foot('2027-01-08')
    await at('.lang-btn').selectOption('zh-CN')
    await at('header nav [data-page=journal]').dispatchEvent('click')
    await at('.journal-search input').fill('寒嚎')
    await at('.journal :text("换成新数据里的坦克打法。")').waitFor()
    // What is installed into the game is the same as what the page shows.
    assert.equal((await addon()).state, 'missing')
    await lens('addonAction', 'install')
    assert.equal((await addon()).state, 'current')
    assert.equal(await firstLine('ForeverLens_Journal/Guides.lua'), '-- Guide data ' + (content.number + 1) + ' · 2027-01-08')
    console.log('PASS a stored file of newer guide data is in use from the start, on the page and in the addon')

    assert.equal((await choose(newer)).error, 'old')
    assert.deepEqual((await choose(newest)).ready, { number: content.number + 2, date: '2027-01-15' })
    const loaded = page.waitForEvent('load')
    await lens('contentAction', 'apply').catch(() => {})
    await loaded
    await foot('2027-01-15')
    assert.equal((await addon()).data.number, content.number + 1)
    const { options } = await lens('addonAction', 'update')
    assert.deepEqual([options.addon.state, options.addon.updated], ['current', 'data'])
    for (const name of ['ForeverLens_Journal/Guides.lua', 'ForeverLens_BiS/BestData.lua'])
      assert.equal(await firstLine(name), '-- Guide data ' + (content.number + 2) + ' · 2027-01-15')
    console.log('PASS a picked file is used at once, and the addon follows on request')

    await lens('contentAction', 'own').catch(() => {})
    await foot(content.date)
    assert.equal(await page.locator('.message').count(), 0)
    assert.equal((await addon()).state, 'newer')
    assert.equal((await lens('addonAction', 'update')).options.addon.state, 'current')
    for (const name of ['ForeverLens_Journal/Guides.lua', 'ForeverLens_BiS/BestData.lua'])
      assert.equal(await firstLine(name), '-- Guide data ' + content.number + ' · ' + content.date)
    console.log('PASS the player goes back to the data of the program, and the addon follows on request')

    assert.equal((await choose(useless)).ready.number, content.number + 3)
    await lens('contentAction', 'apply').catch(() => {})
    await foot('2027-01-22')
    // It fails right after the start. Loading it again would lose the log, so it goes on as it is.
    const file = 'WoWCombatLog-010126_235945.txt'
    await at('input[type=file]').setInputFiles({ name: file, mimeType: 'text/plain', buffer: Buffer.from(raidLog(20)) })
    await at('.message:has-text("已读取 1 份日志")').waitFor()
    const talents = () => at('header nav [data-page=talents]').dispatchEvent('click')
    await talents()
    await at('.message:text-is("页面出错，已回到主页。")').waitFor()
    await foot('2027-01-22')
    await at('.home-page:has-text("模拟首领")').waitFor()
    await at('button[title="另存个人复盘"]').dispatchEvent('click')
    await at('dialog .credits .gold').dispatchEvent('click')
    await at('.message:has-text("已保存到本机")').waitFor()
    // Now nothing is lost by it. These data get a second try at the next start.
    await at('.brand-home').dispatchEvent('click')
    await talents()
    await at('.message:text-is("页面出错，已重新打开。攻略数据暂时改用自带的。")').waitFor()
    await foot(content.date)
    await at('.home-page:has-text("模拟首领")').waitFor()
    const { number, ready } = await lens('contentStatus')
    assert.deepEqual([number, ready.number], [content.number, content.number + 3])
    assert.deepEqual(problems, [])
    await app.close()
    console.log('PASS the page goes back to its own data when it cannot work with the newer ones, and loses no log')
  }
  {
    const program = await start()
    const { at, lens, foot } = program
    await foot('2027-01-22')
    await at('header nav [data-page=talents]').dispatchEvent('click')
    await at('.message:text-is("页面出错，已重新打开。攻略数据已改回自带的。")').waitFor()
    await foot(content.date)
    const { number, ready } = await lens('contentStatus')
    assert.deepEqual([number, ready], [content.number, undefined])
    assert.deepEqual((await readdir(shelf)).filter((name) => name.endsWith('.flpack')), [])
    assert.equal((await picks(program)(useless)).ready.number, content.number + 3)
    await app.close()
    console.log('PASS data that failed at two starts are given up, until the player picks them again')
  }
  const changed = Buffer.from(newest)
  changed[changed.length - 100] ^= 1
  await writeFile(stored, changed)
  const { lens, foot } = await start()
  await foot(content.date)
  assert.equal((await lens('contentStatus')).number, content.number)
  assert.match((await lens('diagnostics')).errors, /GuideData: integrity/)
  console.log('PASS a file that was changed on the disk is not used')
} finally {
  await app?.close().catch(() => {})
  await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(() => {})
}
