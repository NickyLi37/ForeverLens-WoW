import { closeSync, fstatSync, lstatSync, openSync, readFileSync, readdirSync, readSync } from 'node:fs'
import { join, relative } from 'node:path'
import { listPackage, extractFile } from '@electron/asar'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { portraitMarkup } from './portraits.mjs'
import { fittingMarkup } from './fitting.mjs'
import { profile } from '../art/profile.mjs'
import { verifyEmbeddedArt } from './artwork.mjs'
import { exampleBattle } from '../demo.mjs'
import addon from '../desktop/addon.cjs'
import { isSigned, sameProgram } from './signing.mjs'

// The outer NSIS launcher can be 32-bit. Check the selected Electron binary
// and the actual unpacked application, independent of the build host and filename.
// https://learn.microsoft.com/en-us/windows/win32/debug/pe-format
function checkX64(path) {
  const fd = openSync(path, 'r')
  try {
    const size = fstatSync(fd).size
    const header = Buffer.alloc(64)
    const invalid = 'Invalid or truncated PE header in ' + path
    assert.equal(readSync(fd, header, 0, 64, 0), 64, invalid)
    assert.equal(header.readUInt16LE(0), 0x5a4d, invalid) // MZ
    const offset = header.readUInt32LE(0x3c)
    assert.ok(offset >= 64 && offset + 26 <= size, invalid)
    assert.equal(readSync(fd, header, 0, 26, offset), 26, invalid)
    assert.equal(header.readUInt32LE(0), 0x4550, invalid) // PE\0\0
    const optionalSize = header.readUInt16LE(20)
    assert.ok(optionalSize >= 2 && offset + 24 + optionalSize <= size, invalid)
    assert.equal(header.readUInt16LE(4), 0x8664, 'Expected Windows x64 (AMD64) in ' + path)
    assert.equal(header.readUInt16LE(24), 0x20b, 'Expected PE32+ in ' + path)
  } finally {
    closeSync(fd)
  }
}

// Each system's Electron runtime has a folder of its own. npm installs the one
// for the computer doing the build. A Windows package made on another system
// reads the Windows runtime from FL_ELECTRON_WIN or .cache/electron/win32-x64.
export function runtimeFolder(target, host = process.platform, env = process.env) {
  const installed = 'node_modules/electron/dist'
  if (target === 'mac') return installed
  return env.FL_ELECTRON_WIN || (host === 'win32' ? installed : '.cache/electron/win32-x64')
}

// The interface speaks these languages. The other Chromium translations stay out of the installer.
export const chromiumLanguages = ['en-US', 'zh-CN', 'zh-TW']

export function verifyWindowsRuntime(electron, root, lock) {
  const version = lock.packages?.['node_modules/electron']?.version
  assert.ok(typeof version === 'string' && version.length, 'Missing locked Electron version')
  for (const [dir, exe] of [
    [electron, 'electron.exe'],
    [root, 'ForeverLens.exe'],
  ]) {
    const actual = readFileSync(join(dir, 'version'), 'utf8').trim().replace(/^v/, '')
    assert.equal(actual, version, 'Electron version differs from package-lock.json in ' + dir)
    checkX64(join(dir, exe))
  }
  return version
}

// A thin 64-bit Mach-O file for Apple silicon. A universal build starts differently.
// https://developer.apple.com/documentation/kernel/mach_header_64
function checkArm64(path) {
  const header = Buffer.alloc(8)
  const fd = openSync(path, 'r')
  try {
    assert.equal(readSync(fd, header, 0, 8, 0), 8, 'Truncated program ' + path)
  } finally {
    closeSync(fd)
  }
  assert.equal(header.readUInt32LE(0), 0xfeedfacf, 'Expected a 64-bit Mach-O program in ' + path)
  assert.equal(header.readUInt32LE(4), 0x0100000c, 'Expected Apple silicon (arm64) in ' + path)
}

// plutil and codesign ship with macOS, the only system that builds this bundle.
const plist = (path) =>
  JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', path]).toString())

function verifyMacBundle(root, pkg, lock) {
  const version = lock.packages?.['node_modules/electron']?.version
  assert.ok(typeof version === 'string' && version.length, 'Missing locked Electron version')
  const source = runtimeFolder('mac')
  assert.equal(
    readFileSync(join(source, 'version'), 'utf8').trim().replace(/^v/, ''),
    version,
    'Electron version differs from package-lock.json in ' + source,
  )
  const names = (dir) => readdirSync(join(root, dir)).sort()
  assert.deepEqual(names(''), ['Contents'])
  assert.deepEqual(names('Contents'), [
    'Frameworks',
    'Info.plist',
    'MacOS',
    'PkgInfo',
    'Resources',
    '_CodeSignature',
  ])
  assert.deepEqual(names('Contents/MacOS'), ['ForeverLens'])
  assert.deepEqual(names('Contents/Frameworks'), [
    'Electron Framework.framework',
    'ForeverLens Helper (GPU).app',
    'ForeverLens Helper (Plugin).app',
    'ForeverLens Helper (Renderer).app',
    'ForeverLens Helper.app',
    'Mantle.framework',
    'ReactiveObjC.framework',
    'Squirrel.framework',
  ])
  const info = plist(join(root, 'Contents/Info.plist'))
  assert.equal(info.CFBundleIdentifier, 'org.foreverlens.desktop')
  assert.equal(info.CFBundleExecutable, 'ForeverLens')
  assert.equal(info.CFBundleName, 'ForeverLens')
  assert.equal(info.CFBundleIconFile, 'icon.icns')
  assert.equal(info.CFBundleShortVersionString, pkg.version)
  assert.equal(info.CFBundleVersion, pkg.version)
  const framework = plist(
    join(root, 'Contents/Frameworks/Electron Framework.framework/Versions/A/Resources/Info.plist'),
  )
  assert.equal(framework.CFBundleVersion, version, 'Electron version differs in the bundle')
  checkArm64(join(root, 'Contents/MacOS/ForeverLens'))
  // Fails when a file was changed, added or removed after signing.
  execFileSync('codesign', ['--verify', '--deep', '--strict', root], { stdio: 'pipe' })
  // codesign describes a signature on its error stream.
  const shown = spawnSync('codesign', ['--display', '--verbose=2', root], { encoding: 'utf8' })
  assert.equal(shown.status, 0, 'Unreadable signature')
  return { electron: version, signature: shown.stderr }
}

function verifyPackage(mac = process.argv.includes('--mac')) {
  const root = mac ? 'release/mac-arm64/ForeverLens.app' : 'release/win-unpacked'
  const resources = join(root, mac ? 'Contents/Resources' : 'resources')
  const archive = join(resources, 'app.asar')
  const get = (p) => extractFile(archive, join(p))
  const files = listPackage(archive).map((s) => s.replaceAll('\\', '/').replace(/^\//, ''))
  const expected = [
    'LICENSE',
    'package.json',
    'src/content.json',
    'src/links.json',
    'src/guides/sources.json',
    'src/gear/best.json',
    'src/gear/plans.json',
    'dist/ForeverLens.html',
    'dist/Brief.html',
    'desktop/brand.ico',
    'licenses/ASSETS.md',
    'licenses/THIRD_PARTY.md',
    'licenses/WoWSims-MIT',
    ...[
      'addon',
      'assistant',
      'brief-preload',
      'content',
      'content-pack',
      'content-shape',
      'content-updates',
      'crash',
      'download',
      'error-text',
      'guide-links',
      'leave',
      'lua-data',
      'host',
      'main',
      'page',
      'preferences',
      'preload',
      'release',
      'report',
      'update-manifest',
      'updater',
      'zoom',
    ].map((n) => 'desktop/' + n + '.cjs'),
  ]
  const dirs = ['src', 'src/guides', 'src/gear', 'dist', 'licenses', 'desktop']
  assert.deepEqual(files.sort(), expected.concat(dirs).sort(), 'Unexpected ASAR member list')
  for (const path of expected) {
    if (path !== 'package.json')
      assert.ok(get(path).equals(readFileSync(path)), 'Stale or modified ' + path)
  }
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const shipped = JSON.parse(get('package.json'))
  for (const field of ['name', 'version', 'main', 'license']) assert.equal(shipped[field], pkg[field])
  assert.ok(!shipped.scripts && !shipped.devDependencies, 'Build-only scripts or packages')
  const html = get('dist/ForeverLens.html').toString()
  assert.ok(html.includes(portraitMarkup()), 'Missing or stale 3D portraits')
  assert.ok(html.includes(fittingMarkup()), 'Missing or stale 3D outfits')
  assert.ok(html.includes('data-art-profile="' + profile + '"'))
  assert.doesNotMatch(html, /data-mode="private">[\w+/=]{10}/)
  assert.equal(
    (
      html.match(
        /<script id="seed" type="application\/octet-stream" data-mode="\w+">[\w+/=]+<\/script>/g,
      ) || []
    ).length,
    1,
  )
  const seed = [
    ...html.matchAll(
      /id="seed" type="application\/octet-stream" data-mode="demo">([a-zA-Z0-9+/=]+)<\/script>/g,
    ),
  ]
  assert.equal(seed.length, 1)
  const packed = Buffer.from(seed[0][1], 'base64')
  assert.ok(gunzipSync(packed).toString() === exampleBattle(), 'Unexpected report')
  assert.equal(
    packed.toString('hex', 4, 10),
    '0000000000ff',
    'The packed demo names a time or an operating system',
  )
  const notices = get('licenses/THIRD_PARTY.md').toString()
  for (const name of ['react', 'react-dom', 'scheduler', 'lucide-react', 'electron']) {
    const n = readFileSync('node_modules/' + name + '/LICENSE', 'utf8')
      .replaceAll('\r\n', '\n')
      .trim()
    assert.ok(notices.replaceAll('\r\n', '\n').includes(n), name + ' notices require review')
    if (name === 'electron') continue
    for (const page of ['dist/ForeverLens.html', 'dist/Brief.html']) {
      const body = get(page).toString().replaceAll('\r\n', '\n')
      assert.ok(body.includes(n.replaceAll('--', '- -')), name + ' notice missing in ' + page)
    }
  }
  const tree = (base, dir = base) =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name),
        s = lstatSync(path)
      if (s.isSymbolicLink()) throw Error('Links not allowed in output')
      if (s.isDirectory()) return tree(base, path)
      assert.ok(s.isFile() && s.size > 0, 'Missing payload ' + name)
      return relative(base, path).replaceAll('\\', '/')
    })
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  const parts = addon.readPayload(join(resources, 'AddOns/ForeverLens'))
  assert.equal(parts.version, pkg.addonVersion, 'Bundled addon version')
  const bundle = addon.readPayload('addon/ForeverLens')
  // Paths are relative to AddOns in the release ZIP, including the two optional modules.
  const addonFiles = parts.allEntries.map(([name]) => name)
  assert.deepEqual(addonFiles, bundle.allEntries.map(([name]) => name))
  const payload = addonFiles.map((name) => 'AddOns/' + name)
  const equal = (x, y) => assert.ok(readFileSync(x).equals(readFileSync(y)), x + ' differs')
  let entries, runtimeVersion, signature, signed
  if (mac) {
    // The frameworks hold links by design, so only our own files are listed one by one.
    entries = tree(resources)
    assert.deepEqual(
      entries.sort(),
      ['app.asar', 'icon.icns', 'watcher.cjs', ...payload].sort(),
      'Unexpected files in the bundle resources',
    )
    ;({ electron: runtimeVersion, signature } = verifyMacBundle(root, pkg, lock))
  } else {
    const electron = runtimeFolder('windows')
    const native = tree(electron)
      .filter((f) => !/^(?:electron\.exe|resources\/default_app\.asar|locales\/.+)$/.test(f))
      .concat(chromiumLanguages.map((name) => 'locales/' + name + '.pak'))
    entries = tree(root)
    runtimeVersion = verifyWindowsRuntime(electron, root, lock)
    const desktopFiles = [
      'ForeverLens.exe',
      'resources/app.asar',
      'resources/watcher.cjs',
      ...native.map((n) => (n === 'LICENSE' ? 'LICENSE.electron.txt' : n)),
    ]
    assert.deepEqual(
      entries.sort(),
      desktopFiles.concat(payload.map((f) => 'resources/' + f)).sort(),
      'Unexpected files in desktop output',
    )
    signed = isSigned(readFileSync(join(root, 'ForeverLens.exe')))
    for (const f of native) {
      const [original, shipped] = [join(electron, f), join(root, f === 'LICENSE' ? 'LICENSE.electron.txt' : f)]
      if (!signed || !f.endsWith('.dll')) equal(original, shipped)
      // A signature is all that may have come to a library.
      else
        assert.ok(
          isSigned(readFileSync(shipped)) && sameProgram(readFileSync(original), readFileSync(shipped)),
          shipped + ' is unsigned or differs',
        )
    }
  }
  equal('dist/watcher.cjs', join(resources, 'watcher.cjs'))
  for (const [i, [key, data]] of parts.allEntries.entries()) {
    assert.equal(key, bundle.allEntries[i][0])
    assert.ok(data.equals(bundle.allEntries[i][1]), 'Mismatch in addon ' + key)
  }
  assert.equal(profile, 'full')
  verifyEmbeddedArt(html)
  equal('art/raid-faces.tga', join(resources, 'AddOns/ForeverLens/RaidFaces.tga'))
  if (mac) {
    const summary = {
      profile,
      version: pkg.version,
      addonVersion: parts.version,
      bundle: root,
      electron: runtimeVersion,
      adhoc: /Signature=adhoc/.test(signature),
      addon: addonFiles,
      packageFiles: entries.length,
      asarFiles: expected.length,
    }
    if (process.argv.includes('--json')) console.log(JSON.stringify(summary))
    else
      console.log(
        'PASS ' +
          profile +
          ' v' +
          pkg.version +
          ' for macOS on Apple silicon, ' +
          entries.length +
          ' resource files, ' +
          expected.length +
          ' ASAR files, ' +
          addonFiles.length +
          ' addon files, locked runtime, bundle identity, ' +
          (summary.adhoc ? 'ad hoc signature for this Mac' : 'signature') +
          ', notices and demo seed',
      )
    return
  }
  const installer = 'ForeverLens-Setup-' + pkg.version + '-x64.exe'
  const setup = readFileSync(join('release', installer))
  assert.ok(
    setup.length > 50000000 && setup.toString('ascii', 0, 2) === 'MZ',
    'Missing NSIS executable',
  )
  assert.equal(isSigned(setup), signed, 'Sign the program and its installer, or neither of them')
  const summary = {
    profile,
    version: pkg.version,
    addonVersion: parts.version,
    installer,
    sha256: createHash('sha256').update(setup).digest('hex'),
    signed,
    electron: runtimeVersion,
    addon: addonFiles,
    packageFiles: entries.length,
    asarFiles: expected.length,
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(summary))
  else
    console.log(
      'PASS ' +
        profile +
        ' v' +
        pkg.version +
        ', ' +
        entries.length +
        ' payload files, ' +
        expected.length +
        ' ASAR files, ' +
        addonFiles.length +
        ' addon files, locked Windows x64 runtime, ' +
        (signed ? 'signed' : 'unsigned') +
        ', notices and demo seed\nSHA-256 ' +
        summary.sha256,
    )
}

if (import.meta.main ?? import.meta.filename === process.argv[1]) verifyPackage()
