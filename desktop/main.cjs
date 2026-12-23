const { app, BrowserWindow, ipcMain, session, safeStorage, shell } = require('electron')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const { assistant } = require('./assistant.cjs')
const { referenceURL } = require('./guide-links.cjs')
const { desktop } = require('./host.cjs')
const { shows } = require('./page.cjs')
const home = path.join(__dirname, '../dist/ForeverLens.html')
const sites = {
  wowhead: 'https://www.wowhead.com/forever',
  wow: 'https://worldofwarcraft.blizzard.com/en-us/forever',
  wcl: 'https://forever.warcraftlogs.com/',
  releases: 'https://github.com/NickyLi37/ForeverLens-WoW/releases',
  issues: 'https://github.com/NickyLi37/ForeverLens-WoW/issues',
}
app.setName('ForeverLens')
app.setAppUserModelId('org.foreverlens.desktop')
let win
function main() {
  // Chromium follows the system's proxy, Node does not. The session lives in memory,
  // so that neither a cookie nor the name of the service reaches the disk.
  const online = session.fromPartition('assistant', { cache: false })
  online.setUserAgent('ForeverLens', '*')
  const ai = assistant(app.getPath('userData'), safeStorage, (url, init) => online.fetch(url, init))
  const actions = {
    settings: ai.status,
    configure: ai.configure,
    forget: ai.clear,
    ask: ai.query,
    cancel: ai.cancel,
    reference: async (key) => {
      const reference = referenceURL(key)
      if (reference) {
        await shell.openExternal(reference)
        return
      }
      if (typeof key === 'string' && /^(item|spell)=[1-9][0-9]{0,8}$/.test(key)) {
        await shell.openExternal('https://www.wowhead.com/forever/' + key)
        return
      }
      if (typeof key !== 'string' || !Object.hasOwn(sites, key)) throw Error('未知资料地址')
      await shell.openExternal(sites[key])
    },
  }
  createWindow()
  Object.assign(actions, desktop(win, ai.cancel))
  for (const [name, fn] of Object.entries(actions))
    ipcMain.handle(name, async (e, arg) => {
      if (
        !win || win.isDestroyed() ||
        e.sender !== win.webContents ||
        e.senderFrame !== win.webContents.mainFrame ||
        !shows(e.senderFrame?.url, home)
      )
        return { ok: false, error: '来源无效' }
      try {
        return { ok: true, data: await fn(arg) }
      } catch (error) {
        if (error?.syscall || error?.path)
          return { ok: false, error: '请检查本机文件与访问权限 / Check local files and permissions.' }
        return { ok: false, error: String(error.message || '操作失败').slice(0, 400) }
      }
    })
  win.on('closed', () => ai.cancel())
  win.loadURL(pathToFileURL(home).href).catch((error) => {
    // Closing the window, a crash or opening the page again ends the first attempt.
    if (!win.isDestroyed() && !['ERR_ABORTED', 'ERR_FAILED'].includes(error.code)) throw error
  })
}
// The copy buttons and the full-screen replay need these two permissions. Reading the
// clipboard and everything else stays denied, and so does any other page or frame.
const needed = ['clipboard-sanitized-write', 'fullscreen']
const mayUse = (contents, permission, { isMainFrame, requestingUrl }) =>
  needed.includes(permission) &&
  !!win && !win.isDestroyed() && contents === win.webContents &&
  isMainFrame && shows(requestingUrl, home)
function createWindow() {
  session.defaultSession.setPermissionRequestHandler((contents, permission, done, details) =>
    done(mayUse(contents, permission, details)),
  )
  session.defaultSession.setPermissionCheckHandler((contents, permission, _origin, details) =>
    mayUse(contents, permission, details),
  )
  session.defaultSession.on('will-download', (_e, item) => {
    const url = item.getURL()
    if (!url.startsWith('blob:')) return item.cancel()
    item.once('done', (_event, state) => {
      if (!win.isDestroyed()) win.webContents.send('download-end', { url, state })
    })
  })
  win = new BrowserWindow({
    width: 1510,
    height: 986,
    minWidth: 1040,
    minHeight: 720,
    backgroundColor: '#0e1116',
    title: '无限战纪 · ForeverLens',
    icon: path.join(__dirname, 'brand.ico'),
    show: false,
    webPreferences: {
      additionalArguments: [
        '--fl-languages=' + app.getPreferredSystemLanguages().filter((s) => /^[a-z0-9_-]+$/i.test(s)).join(','),
      ],
      backgroundThrottling: !process.argv.includes('--test-hidden'),
      // A replay that goes full screen in a test must not take over the tester's screen.
      disableHtmlFullscreenWindowResize: process.argv.includes('--test-hidden'),
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      spellcheck: false,
      webviewTag: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  })
  win.setMenu(null)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  // The page may only open itself again.
  win.webContents.on('will-navigate', (e) => {
    if (!shows(e.url, home)) e.preventDefault()
  })
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())
  if (!process.argv.includes('--test-hidden')) win.once('ready-to-show', () => win.show())
}
if (!app.requestSingleInstanceLock()) app.quit()
else app.whenReady().then(main)
app.on('window-all-closed', () => app.quit())
