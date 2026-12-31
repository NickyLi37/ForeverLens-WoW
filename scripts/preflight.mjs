// Validate only the staged Git blobs, including the reviewed game artwork.
import { PNG } from 'pngjs'
import { execFileSync } from 'node:child_process'
import { posix } from 'node:path'
import { createHash } from 'node:crypto'
import { TextDecoder } from 'node:util'
import assert from 'node:assert/strict'
import { codeOf, digestOf } from './content-pack.mjs'
import { portraitFile, readPortraits } from './portraits.mjs'
import { motionFile } from './motion.mjs'
import { fittingFile, readFitting } from './fitting.mjs'
import { artFile, boardFile, checkImage, checkLibrary } from './artwork.mjs'

function git(args, input) {
  return execFileSync('git', args, { input, maxBuffer: 160 * 1024 * 1024, windowsHide: true })
}
// Empty when Git refuses. Its own message can quote an address, so it is not shown.
function ask(...args) {
  const quiet = { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }
  try {
    return execFileSync('git', args, quiet).toString('utf8')
  } catch {
    return ''
  }
}
// A pushed commit shows the address of its author and committer for good. Name the commits and
// the way out, never the address.
const noreply = /^(?:\d+\+)?[a-z\d_-]+(?:\[bot\])?@users\.noreply\.github\.com$/i
for (const role of ['AUTHOR', 'COMMITTER']) {
  // Git refuses an identity without a name as well. Lend it one to see the address alone.
  const address = /<(.*)>/.exec(ask('-c', 'user.name=x', 'var', 'GIT_' + role + '_IDENT'))?.[1]
  if (!noreply.test(address || ''))
    throw Error(
      'New commits need a GitHub noreply address. Run:\n' +
        '  git config user.email "ID+NAME@users.noreply.github.com"\n' +
        'Yours is shown at https://github.com/settings/emails',
    )
  if (!ask('var', 'GIT_' + role + '_IDENT'))
    throw Error('New commits need a name. Run:\n  git config user.name "NAME"')
}
// Published is what the main branch of the repository in package.json holds. Any other remote may
// be an older private repository, with commits that must not get out.
const home = /^(?:\w+:\/\/)?(?:[^@/]+@)?github\.com[:/]NickyLi37\/ForeverLens-WoW(?:\.git)?\/?$/i
const remotes = ask('remote', '-v').split('\n').map((line) => line.split(/\t| \(/))
const remote = remotes.find(([name]) =>
  remotes.every(([other, url]) => other !== name || home.test(url)),
)?.[0]
const main = 'refs/remotes/' + remote + '/main'
const range = remote && ask('rev-parse', '--verify', '--quiet', main) ? main + '..HEAD' : 'HEAD'
if (ask('rev-parse', '--verify', '--quiet', 'HEAD')) {
  const exposed = git(['rev-list', '--format=%h%x09%ae%x09%ce', range])
    .toString('utf8')
    .split('\n')
    .filter((line) => line.includes('\t'))
    .map((line) => line.split('\t'))
    // GitHub commits what is merged or edited on its website with an address of its own.
    .filter(
      ([, author, committer]) =>
        !noreply.test(author) || !(noreply.test(committer) || committer === 'noreply@github.com'),
    )
  // A rebase would redo every merge, and lose what was settled by hand in one. This changes
  // nothing but the name and address of the commits above.
  if (exposed.length)
    throw Error(
      'Unpublished commits without a GitHub noreply address: ' +
        exposed.map(([id]) => id).join(', ') +
        '. If they are all yours, commit or stash your changes and run:\n' +
        '  git filter-branch -f --env-filter "' +
        'printenv GIT_AUTHOR_EMAIL | grep -q users.noreply.github.com || unset GIT_AUTHOR_NAME GIT_AUTHOR_EMAIL; ' +
        'printenv GIT_COMMITTER_EMAIL | grep -q noreply.github.com || unset GIT_COMMITTER_NAME GIT_COMMITTER_EMAIL" ' +
        range +
        '\nGit first warns about filter-branch and waits ten seconds. All files stay as they are.',
    )
}
const allow = [
  /^(?:\.gitignore|\.gitattributes|\.npmrc|LICENSE|package(?:-lock)?\.json|tsconfig\.json)$/,
  /^(?:README(?:\.zh-CN)?|CHANGELOG|CONTRIBUTING|SECURITY|TESTING)\.md$/,
  /^(?:addon-(?:catalog|faces|icon|art)|build|demo|icon|package)\.mjs$/,
  /^demo\.d\.mts$/,
  /^\.github\/(?:ISSUE_TEMPLATE\/(?:bug_report|guide|loot)|pull_request_template)\.md$/,
  /^\.github\/workflows\/(?:check|provenance)\.yml$/,
  /^src\/(?:desktop\.d\.ts|[A-Za-z][A-Za-z0-9_-]*\.(?:tsx?|mjs|css)|(?:abilities|consumables|content|dispellable|en|links|spellVariants)\.json|guides\/(?:raids|dungeons|sources|hotfixes|trash)\.json|gear\/(?:items|enchants|talents|loot|lootLocales|lootDetails|odds|worn|talentTips|best|plans|units)\.json)$/,
  /^src\/locales\/(?:(?:raids-|dungeons-)?(?:deDE|esES|esMX|frFR|koKR|ptBR|ruRU)|zhTW|encounters|spells|trash|guide-esMX|guide-spells-esMX)\.json$/,
  /^tests\/(?:[A-Za-z][\w-]*(?:\.test)?\.(?:ts|mjs)|addon\/(?:(?:run|preview|measure|probe)\.py|(?:mock|spec(?:-[a-z]+)?)\.lua))$/,
  /^scripts\/(?:addon-(?:data|locales)\.mjs|content-pack\.mjs|release-key\.mjs|data-check\.mjs|gear-sources\.json|locales\.mjs|loot\.mjs|loot-review\.mjs|world-drops\.mjs|loot-sources\.json|odds\.mjs|odds-counts\.(?:mjs|json)|submission\.py|listing\.html|artwork\.mjs|gamedata\.mjs|gear-icons\.json|media\.mjs|preflight\.mjs|python\.mjs|reconcile\.mjs|signing\.mjs|verify-package\.mjs|release\.py)$/,
  /^desktop\/(?:[\w-]+\.(?:ts|cjs|mjs)|installer\.nsh|mark\.svg|emblem\.png)$/,
  /^addon\/ForeverLens\/(?:[A-Z][A-Za-z]*\.lua|ForeverLens\.toc|LICENSE|NOTICE)$/,
  /^addon\/ForeverLens_Journal\/(?:[A-Z][A-Za-z]*\.lua|ForeverLens_Journal\.toc)$/,
  /^addon\/ForeverLens_BiS\/(?:[A-Z][A-Za-z]*\.lua|ForeverLens_BiS\.toc)$/,
  /^addon\/ForeverLensProbe\/(?:Probe\.lua|ForeverLensProbe\.toc)$/,
  /^art\/(?:profile\.mjs|manifest\.json|checksums\.json|banners\/(?:index|prompts)\.json|maps\/sources\.json)$/,
  artFile,
  portraitFile,
  /^art\/portraits\/index\.json$/,
  /^scripts\/(?:bake-portraits\.mjs|portraits\.(?:py|mjs))$/,
  /^scripts\/update-(?:sign|feed)\.mjs$/,
  motionFile,
  /^art\/motion\/index\.json$/,
  /^scripts\/motion\.(?:py|mjs)$/,
  fittingFile,
  /^art\/fitting\/index\.json$/,
  /^scripts\/(?:bake-fitting\.mjs|fitting-add\.mjs|fitting\.(?:py|mjs))$/,
  /^licenses\/(?:ASSETS\.md|THIRD_PARTY\.md|WoWSims-MIT)$/,
  boardFile,
  /^design\/(?:README\.md|[a-z]+(?:-[a-z]+)*\.mjs|boards\/[a-z]\d-[a-z-]+\.mjs)$/,
  /^docs\/(?:[A-Z]+\.md|screenshots\/(?:addon(?:-(?:home|start|empty|fights|settings|spirits|mana|enemies|deaths|guide|loot|best|talents))?|talents|home|spirits|guide|portrait|loot|night|overview|member|replay|review|supplies|mana|enemies|best)-(?:en|zh)\.png)$/,
]
const checks = [
  [
    'personal path',
    /(?:[a-z]:[\\/]+Users[\\/]+|\/(?:Users|home)\/[a-z0-9_]+\/|file:\/\/\/[A-Z]:)/i,
  ],
  ['report link', /warcraftlogs\.com\/reports\/[a-z\d]{8,}/i],
  ['player or guild page', /warcraftlogs\.com\/(?:character|user|guild)\b/i],
  ['private key', /-----BEGIN (?:\w+ )*PRIVATE KEY-----/],
  [
    'credential',
    /\b(?:github_pat_[a-zA-Z\d_]{20,}|gh[pousr]_[\w]{20,}|sk-(?:proj-)?[\w-]{20,}|AKIA[A-Z0-9]{16})\b/,
  ],
  ['embedded auth', /https?:\/\/[^\s@/]+:[^\s@/]+@[^/\s]+/i],
  ['non-fixture player identifier', /\bPlayer-(?!(?:9001|9002|9900|0000)-)\d{2,}-[0-9a-f]{6,}\b/i],
  [
    'personal log file',
    /WoWCombatLog-(?!(?:010126_235945|010226_000056|010326_235945|010426_200000|010526_000056)\.txt)\d{6}_\d{6}/i,
  ],
  ['encoded payload', /[a-zA-Z0-9+/=]{2048}/],
  ['local snapshot', /data-mode=["']private["']>[a-zA-Z0-9+/=]{16,}/],
]
// A pushed message is public for good too, and Git writes the folder of a merged clone into it.
// Name the commits and what was found, never the text.
if (ask('rev-parse', '--verify', '--quiet', 'HEAD')) {
  const told = git(['log', '--format=%h%x00%B%x01', range])
    .toString('utf8')
    .split('\x01')
    .flatMap((entry) => {
      const [id, message = ''] = entry.trim().split('\0')
      const found = checks.find(([, pattern]) => pattern.test(message))
      return found ? [id + ' (' + found[0] + ')'] : []
    })
  if (told.length)
    throw Error('Unpublished commits with private data in the message: ' + told.join(', ') + '. Reword them.')
}
// New styles take their colours from src/tokens.css. Older style sheets still
// spell some out. Each has a ceiling here, and a ceiling only ever comes down.
const spelledColours = {
  'src/assistant.css': 2,
  'src/auras.css': 2,
  'src/home.css': 68,
  'src/journal.css': 23,
  'src/lens.css': 12,
  'src/loadout.css': 8,
  'src/modern.css': 6,
  'src/strategy.css': 10,
  'src/supplies.css': 4,
  'src/workspace.css': 1,
}
const colour = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi
const decoder = new TextDecoder('utf8', { fatal: true })
const files = new Map()
const rows = git(['ls-files', '--stage', '-z'])
  .toString('utf8')
  .split('\0')
  .filter(Boolean)
  .map((line) => {
    const m = /^100644 ([a-f0-9]+) 0\t(.+)$/.exec(line)
    if (!m || !allow.some((r) => r.test(m[2])) || /\/(?:ManaGear|Guides|Locales|Loot|JournalTips|ItemTips|BestData|BiSTips|TalentData|GearCN|GearTW|GearEN)\.lua$/.test(m[2]))
      throw Error(
        'Unexpected Git mode or path. Review the allowlist for ' + (m?.[2] || 'the staged tree'),
      )
    return { sha: m[1], file: m[2] }
  })
assert.ok(rows.length, 'No tracked files')
assert.equal(
  new Set(rows.map((x) => x.file.toLowerCase())).size,
  rows.length,
  'Case-insensitive file collision',
)
const batch = git(['cat-file', '--batch'], rows.map((x) => x.sha + '\n').join(''))
let pos = 0,
  bytes = 0,
  drawn = 0
for (const { sha, file } of rows) {
  const end = batch.indexOf(10, pos)
  const [id, type, size] = batch.toString('ascii', pos, end).split(' ')
  assert.ok(
    id === sha && type === 'blob' && Number(size) > 0 && Number(size) <= 2 * 1024 * 1024,
    'Unexpected Git object for ' + file,
  )
  const data = batch.subarray(end + 1, end + 1 + Number(size))
  assert.equal(data.length, Number(size))
  bytes += data.length
  pos = end + 2 + data.length
  if (fittingFile.test(file) || motionFile.test(file) || portraitFile.test(file)) {
    files.set(file, data)
    continue
  }
  if (artFile.test(file)) {
    files.set(file, checkImage(file, data))
    continue
  }
  // Every clone carries all versions of them, so they stay small.
  if (boardFile.test(file)) {
    assert.ok(data.length <= 256 * 1024, 'Larger than 256 KB: ' + file)
    drawn += data.length
    files.set(file, checkImage(file, data))
    continue
  }
  if (file.endsWith('.png')) {
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    const badge = file === 'desktop/emblem.png'
    const addon = file.startsWith('docs/screenshots/addon-')
    // The addon panel is 904 by 568 and its previews are captured at 1.5x.
    assert.equal(data.readUInt32BE(16), badge ? 1024 : addon ? 1356 : 1440, file)
    const height = data.readUInt32BE(20)
    assert.ok(badge ? height === 1024 : addon ? (height === 852 || height === 903) : height >= 924 && height <= 1600, file)
    let index = 8,
      last = ''
    while (index < data.length) {
      last = data.toString('ascii', index + 4, index + 8)
      if (!['IHDR', 'IDAT', 'IEND', 'sRGB', 'gAMA', 'cHRM', 'pHYs'].includes(last))
        throw Error('Unreviewed PNG metadata in ' + file + ' ' + last)
      index += 12 + data.readUInt32BE(index)
    }
    assert.equal(last, 'IEND')
    // A light-theme capture can slip in when replacing individual images by hand.
    const pixels = PNG.sync.read(data).data
    if (badge) {
      assert.equal(index, data.length)
      assert.equal(pixels[3], 0)
      assert.ok(pixels[4 * (512 * 1024 + 512) + 3] >= 250)
      files.set(file, createHash('sha256').update(data).digest('hex'))
      continue
    }
    let dark = 0, samples = 0
    for (let i = 0; i < pixels.length; i += 4 * 613) {
      if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 3 * 110) dark++
      samples++
    }
    assert.ok(dark > samples / 2, 'Use a dark-theme screenshot for ' + file)
    assert.equal(index, data.length)
    files.set(file, createHash('sha256').update(data).digest('hex'))
    continue
  }
  const text = decoder.decode(data)
  if (text.includes('\0')) throw Error('Binary text in ' + file)
  for (const [name, pattern] of checks)
    if (pattern.test(text)) throw Error('Check ' + name + ' in ' + file)
  if (file.endsWith('.json')) JSON.parse(text)
  if (file.endsWith('.css') && file !== 'src/tokens.css') {
    const found = text.match(colour)?.length || 0
    const ceiling = spelledColours[file] || 0
    if (found > ceiling)
      throw Error(
        file + ' spells out ' + found + ' colours and may hold ' + ceiling +
          '. Use the variables in src/tokens.css',
      )
    if (found < ceiling)
      throw Error('Lower the colour ceiling for ' + file + ' to ' + found + ' in scripts/preflight.mjs')
  }
  files.set(file, text)
}
assert.equal(pos, batch.length)
assert.ok(drawn <= 6 * 1024 * 1024, 'The pictures in design/shots are too large together')
readFitting(files)
readPortraits(files)
const media = checkLibrary(files)
// A staged release can still be the previous version while its successor is being edited.
const homePreviews = files.has('addon/ForeverLens/Home.lua') ? ['addon-home', 'addon-empty'] : []
const spiritPreviews = files.has('addon/ForeverLens/WildSpirits.lua') ? ['addon-spirits', 'addon-settings', 'spirits'] : []
let previews = 0
for (const [lang, file] of [
  ['zh', 'README.zh-CN.md'],
  ['en', 'README.md'],
]) {
  const doc = files.get(file)
  for (const key of ['addon', 'home', 'night', 'overview', 'member', 'replay', 'supplies', 'mana', 'review', 'guide', 'portrait', 'loot', 'best', 'addon-best', 'talents', 'addon-talents', ...homePreviews, ...spiritPreviews, 'addon-start', 'addon-fights', 'addon-mana', 'enemies', 'addon-enemies', 'addon-deaths', 'addon-guide', 'addon-loot']) {
    const path = 'docs/screenshots/' + key + '-' + lang + '.png'
    assert.ok(files.has(path) && doc.includes('](' + path + ')'), 'Missing preview ' + path)
    previews++
  }
}
console.log('PASS', media, 'reviewed game images and atlas,', previews, 'full-art previews')
for (const file of [
  'LICENSE',
  'addon/ForeverLens/NOTICE',
  'README.md',
  'README.zh-CN.md',
  'SECURITY.md',
  'CONTRIBUTING.md',
  'TESTING.md',
  'CHANGELOG.md',
  'docs/RELEASE.md',
  'docs/TALENTS.md',
  'docs/ENEMIES.md',
  'docs/LOCALIZATION.md',
  'docs/SUBMISSION.md',
  'docs/CHINA.md',
  'docs/LISTING.md',
  'scripts/listing.html',
  'scripts/submission.py',
  'tests/submission.mjs',
  'docs/DATA.md',
  'docs/DESIGN.md',
  'design/README.md',
  'docs/LOOT.md',
  'docs/BEST.md',
  'src/gear/best.json',
  'src/gear/plans.json',
  'src/gear/worn.json',
  'src/gear/talentTips.json',
  'addon/ForeverLens_BiS/Best.lua',
  'addon/ForeverLens_Journal/ForeverLens_Journal.toc',
  'addon/ForeverLens_BiS/ForeverLens_BiS.toc',
  'docs/OPENSOURCE.md',
  'scripts/loot-sources.json',
  'src/gear/loot.json',
  'src/gear/lootDetails.json',
  'src/gear/lootLocales.json',
  'src/LootTooltip.tsx',
  'tests/lootTooltip.mjs',
  'scripts/gear-icons.json',
  'tests/loot.test.mjs',
  'art/checksums.json',
  'licenses/ASSETS.md',
  'licenses/THIRD_PARTY.md',
  'licenses/WoWSims-MIT',
  'tests/screenshots.mjs',
  'tests/addonPreview.mjs',
  'tests/addon/preview.py',
  'addon/ForeverLens/ForeverLens.toc',
]) {
  assert.ok(files.has(file), 'Missing ' + file)
}
assert.equal(files.get('LICENSE'), files.get('addon/ForeverLens/LICENSE'))
assert.ok(files.get('addon/ForeverLens/NOTICE').includes(files.get('licenses/WoWSims-MIT').trim()))
assert.match(files.get('LICENSE'), /^MIT License/)
assert.equal(
  files
    .get('.npmrc')
    .split('\n')
    .filter((x) => x.trim() && !x.startsWith('#'))
    .join('\n'),
  'legacy-peer-deps=true',
)
const pkg = JSON.parse(files.get('package.json'))
const lock = JSON.parse(files.get('package-lock.json'))
// This prevents accidental npm publication. GitHub access is managed separately.
assert.equal(pkg.private, true)
assert.equal(pkg.homepage, 'https://github.com/NickyLi37/ForeverLens-WoW#readme')
assert.equal(pkg.repository.url, 'git+https://github.com/NickyLi37/ForeverLens-WoW.git')
for (const version of [pkg.version, pkg.addonVersion]) assert.match(version, /^\d+\.\d+\.\d+$/)
for (const name of ['ForeverLens', 'ForeverLens_Journal', 'ForeverLens_BiS', 'ForeverLensProbe']) {
  const toc = files.get('addon/' + name + '/' + name + '.toc')
  assert.deepEqual(toc.match(/^## Version: .*$/gm), ['## Version: ' + pkg.addonVersion])
}
// The addon shows two addresses, for the player to copy: the thread and the download page of the
// companion app. Both stand in one file, and no other address may slip in anywhere.
const addonLinks = ['https://bbs.nga.cn/read.php?tid=48155549', 'https://github.com/NickyLi37/ForeverLens-WoW/releases']
for (const [file, text] of files) {
  if (!/^addon\/ForeverLens(?:_Journal|_BiS)?\/[^/]+\.lua$/.test(file)) continue
  let rest = String(text)
  if (file === 'addon/ForeverLens/Links.lua')
    for (const url of addonLinks) {
      assert.equal(rest.split('"' + url + '"').length, 2, 'Expected once in ' + file + ': ' + url)
      rest = rest.replace('"' + url + '"', '')
    }
  assert.doesNotMatch(rest, /https?:|github\.(?:com|io)|\bwww\./i, 'Unreviewed address in ' + file)
}
assert.equal(pkg.license, 'MIT')
assert.equal(lock.version, pkg.version)
assert.equal(lock.packages[''].version, pkg.version)
assert.ok(files.get('addon/ForeverLens/Core.lua').includes('F.version = "' + pkg.addonVersion + '"'))
// The two parts name the version they belong to. The addon does not open one of another version.
for (const part of ['ForeverLens_Journal/Journal.lua', 'ForeverLens_BiS/Best.lua'])
  assert.ok(
    files.get('addon/' + part).includes('F.built.' + part.split('/')[0] + ' = "' + pkg.addonVersion + '"'),
    'Update the version in ' + part,
  )
for (const path of ['CHANGELOG.md', 'README.md', 'README.zh-CN.md'])
  assert.ok(files.get(path).includes(pkg.version), 'Update version in ' + path)
for (const path of ['docs/SUBMISSION.md', 'docs/LISTING.md', 'docs/CHINA.md'])
  assert.ok(files.get(path).includes(pkg.addonVersion), 'Update addon version in ' + path)
// The repository entry page and current release notes start in English.
const intro = files.get('README.md')
assert.match(intro, /^# ForeverLens [^\n\p{Script=Han}]+\n/u)
assert.ok(intro.includes('](README.zh-CN.md)'))
const entry = files.get('CHANGELOG.md').split(/^## /m)[1]
assert.ok(entry.startsWith(pkg.version + ' '))
const lead = entry.split('\n').slice(1).join('\n').trimStart().split('\n')[0]
assert.match(lead, /[A-Za-z]{3}/)
assert.doesNotMatch(lead, /\p{Script=Han}/u)
assert.match(entry, /\n.*\p{Script=Han}/u)
// A playtest keeps the links of the last release and says that it is one. What carries a version
// tag must not. `--release` asks the same before there is a tag.
if (process.argv.includes('--release') || /^v\d/m.test(ask('tag', '--points-at', 'HEAD'))) {
  // The number tells the app which guide data are newer, so it must not stand for two different ones.
  // Later data are measured against the code that this version comes with. Git does not hold what is
  // generated for the addon, so that comes from the working tree.
  const { addonData } = await import('./addon-data.mjs')
  const lua = await addonData()
  const { digest, code } = JSON.parse(files.get('src/content.json'))
  if (digest !== digestOf((name) => lua.get(name) ?? files.get(name)) || code !== codeOf(Object.fromEntries(lua)))
    throw Error('The guide data have changed since they got their number. Run npm run content.')
  // A desktop patch links to the addon and the offline viewer of the release before it.
  const linked = { Setup: [pkg.version], Addon: [pkg.addonVersion] }
  const left = []
  for (const path of ['README.md', 'README.zh-CN.md']) {
    const text = files.get(path)
    for (const [name, kind, version] of text.matchAll(
      /(?:releases\/(?:download|tag)\/v|ForeverLens-(\w+)-)(\d+\.\d+\.\d+)/g,
    ))
      if (!(linked[kind] ?? [pkg.version, pkg.addonVersion]).includes(version))
        left.push(path + ': ' + name)
    for (const [mark] of text.matchAll(/play-?test|测试版/gi)) left.push(path + ': ' + mark)
  }
  const [newest] = entry.split('\n')
  if (/play-?test|测试版/i.test(newest)) left.push('CHANGELOG.md: ' + newest)
  for (const [title] of files.get('CHANGELOG.md').matchAll(/^## .*(?:unreleased|未发布).*/gim))
    left.push('CHANGELOG.md: ' + title)
  if (left.length)
    throw Error('Left over from the playtest:\n  ' + [...new Set(left)].join('\n  '))
}
assert.ok(files.get('docs/RELEASE.md').includes('English first, Chinese second.'))
assert.ok(files.get('docs/RELEASE.md').includes('Publish dark screenshots only.'))
for (const [name, item] of Object.entries(lock.packages))
  if (name) {
    if (
      !item.resolved?.startsWith('https://registry.npmjs.org/') ||
      !item.integrity?.startsWith('sha512-')
    )
      throw Error('Review origin or integrity for ' + name)
  }
for (const [file, content] of files) {
  if (!file.endsWith('.md')) continue
  for (const [, url] of content.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (url.startsWith('https://') || url.startsWith('#')) continue
    const target = posix.join(posix.dirname(file), url.split('#')[0])
    if (files.has(target) || [...files.keys()].some((path) => path.startsWith(target + '/')))
      continue
    throw Error(file + ' has broken or external link ' + target)
  }
}
console.log(
  'PASS staged source',
  pkg.version,
  files.size,
  'paths',
  bytes,
  'bytes, allowlist, links, registry, notices and privacy patterns',
)
console.log('Tree', git(['write-tree']).toString('utf8').trim())
