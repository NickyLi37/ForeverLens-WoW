import { build, Platform, Arch } from 'electron-builder'
import { macIcon } from './icon.mjs'
import { execFileSync } from 'node:child_process'
import { readFile, realpath, unlink } from 'node:fs/promises'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { exampleBattle } from './demo.mjs'
import { profile } from './art/profile.mjs'
import addonKit from './desktop/addon.cjs'
import { chromiumLanguages, runtimeFolder } from './scripts/verify-package.mjs'
import { signing } from './scripts/signing.mjs'
// `node package.mjs` makes the Windows installer. `--mac` makes an application
// for the Apple silicon Mac it runs on, signed for that Mac alone.
const mac = process.argv.includes('--mac')
if (mac && (process.platform !== 'darwin' || process.arch !== 'arm64'))
  throw Error('The macOS build runs on an Apple silicon Mac')
const runtime = path.resolve(runtimeFolder(mac ? 'mac' : 'windows'))
const unpacked = path.resolve(mac ? 'release/mac-arm64' : 'release/win-unpacked')
const inside = mac ? 'ForeverLens.app/Contents/Resources' : 'resources'
const shipped = mac ? 'Electron.app/Contents/Resources' : 'resources'
if (mac) await macIcon()
const bundle = addonKit.readPayload(path.resolve('addon/ForeverLens'))
const pkg = JSON.parse(await readFile('package.json', 'utf8'))
if (bundle.version !== pkg.addonVersion) throw Error('Bundled addon differs from package.json addonVersion')
const html = await readFile('dist/ForeverLens.html', 'utf8')
if (!html.includes('data-art-profile="' + profile + '"'))
  throw Error('Rebuild the HTML with the selected art profile')
const seed = html.match(
  /id="seed" type="application\/octet-stream" data-mode="demo">([A-Za-z0-9+/=]+)<\/script>/,
)?.[1]
if (!seed || gunzipSync(Buffer.from(seed, 'base64')).toString() !== exampleBattle())
  throw Error('拒绝打包非演示数据')
const makeInstaller = () =>
  build({
    targets: mac
      ? Platform.MAC.createTarget(['dir'], Arch.arm64)
      : Platform.WINDOWS.createTarget(['nsis'], Arch.x64),
    publish: 'never',
    config: {
      appId: 'org.foreverlens.desktop',
      productName: 'ForeverLens',
      // The default macOS NSIS executable is Intel-only. Use the checked
      // universal toolset on Apple Silicon when packaging a Windows runtime.
      ...(!mac && process.platform === 'darwin' && process.arch === 'arm64'
        ? { toolsets: { nsis: '1.2.1' } }
        : {}),
      asar: true,
      publish: null,
      // Local electronDist carries the Electron demo. Only drop that
      // unmodified generated copy from this build's output.
      async afterPack({ appOutDir }) {
        const demo = path.join(unpacked, inside, 'default_app.asar')
        if (path.resolve(appOutDir) !== unpacked || (await realpath(demo)) !== demo)
          throw Error('Unexpected build path')
        if (!(await readFile(demo)).equals(await readFile(path.join(runtime, shipped, 'default_app.asar'))))
          throw Error('Unexpected Electron demo')
        await unlink(demo)
      },
      electronDist: runtime,
      directories: { output: 'release' },
      files: [
        'dist/ForeverLens.html',
        'dist/Brief.html',
        'desktop/*.cjs',
        'src/content.json',
        'src/links.json',
        'src/guides/sources.json',
        'src/gear/best.json',
        'src/gear/plans.json',
        'desktop/brand.ico',
        'package.json',
        'licenses/**',
        'LICENSE',
        '!node_modules/**/*',
      ],
      extraResources: [
        { from: 'dist/watcher.cjs', to: 'watcher.cjs' },
        { from: 'addon/ForeverLens', to: 'AddOns/ForeverLens', filter: addonKit.members },
        {
          from: 'addon/ForeverLens_Journal',
          to: 'AddOns/ForeverLens_Journal',
          filter: addonKit.subAddons.ForeverLens_Journal,
        },
        {
          from: 'addon/ForeverLens_BiS',
          to: 'AddOns/ForeverLens_BiS',
          filter: addonKit.subAddons.ForeverLens_BiS,
        },
      ],
      mac: {
        icon: 'desktop/brand.icns',
        target: 'dir',
        // No Developer ID is involved. The bundle is signed for this Mac below.
        identity: null,
        category: 'public.app-category.utilities',
      },
      win: {
        icon: 'desktop/brand.ico',
        target: 'nsis',
        artifactName: 'ForeverLens-Setup-${version}-x64.exe',
        requestedExecutionLevel: 'asInvoker',
        electronLanguages: chromiumLanguages,
        ...(mac ? {} : signing(process.env, runtime)),
      },
      nsis: {
        oneClick: false,
        perMachine: false,
        packElevateHelper: false,
        allowElevation: false,
        allowToChangeInstallationDirectory: true,
        createDesktopShortcut: true,
        createStartMenuShortcut: true,
        shortcutName: '无限战纪 ForeverLens',
        runAfterFinish: false,
        deleteAppDataOnUninstall: false,
        // The app verifies and runs the full installer, so it needs no differential block map.
        differentialPackage: false,
        include: 'desktop/installer.nsh',
        uninstallDisplayName: '无限战纪 ForeverLens',
        // NSIS uses the first language when the Windows UI has no match.
        installerLanguages: ['en_US', 'zh_CN', 'zh_TW'],
        language: '2052',
      },
      npmRebuild: false,
      compression: 'normal',
    },
  })
if (mac) {
  await makeInstaller()
  // Packing changes the bundle, and Apple silicon refuses to start one whose
  // signature no longer matches. An ad hoc signature is enough for this Mac.
  const bundle = path.join(unpacked, 'ForeverLens.app')
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'inherit' })
  execFileSync('codesign', ['--verify', '--deep', '--strict', bundle], { stdio: 'inherit' })
} else
  try {
    await makeInstaller()
  } catch (error) {
    // NSIS first writes an uninstaller stub and then reuses the same output
    // path. Windows can briefly hold the stub open. Retry only that failure.
    const message = String(error?.message)
    if (!/makensis\.exe/i.test(message) || !message.includes("Can't open output file")) throw error
    console.warn('NSIS could not reopen its output. Retrying this build once.')
    await new Promise((resolve) => setTimeout(resolve, 3500))
    await makeInstaller()
  }
