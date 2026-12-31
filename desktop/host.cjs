const {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  dialog,
  Menu,
  Tray,
  screen,
  shell,
} = require('electron')
const { spawn } = require('node:child_process')
const { createUpdater, githubFetch, modes, registeredInstall, updateArgs } = require('./updater.cjs')
const { addonsOf } = require('./content.cjs')
const { contentUpdates } = require('./content-updates.cjs')
const pack = require('./content-pack.cjs')
const companion = require('./addon.cjs')
const { leaving } = require('./leave.cjs')
const { reviving, note, newest, lastError, record } = require('./crash.cjs')
const { systemName } = require('./report.cjs')
const { zooming } = require('./zoom.cjs')
const { shows } = require('./page.cjs')
const { newerVersion } = require('./release.cjs')
const { Worker } = require('node:worker_threads')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const { pathToFileURL } = require('node:url')
const {
  options, settings, keys, logsWithin, recentLogs, detectDirectory, keyLabel, staysOpen,
} = require('./preferences.cjs')
const pocketPage = path.join(__dirname, '../dist/Brief.html')
const testing = process.argv.includes('--test-hidden')
const mac = process.platform === 'darwin'
const icon = path.join(__dirname, 'brand.ico')
function installed() {
  if (!app.isPackaged || testing) return false
  const uninstaller = path.join(path.dirname(process.execPath), 'Uninstall ForeverLens.exe')
  try { return fs.lstatSync(uninstaller).isFile() } catch { return false }
}
function installUpdate(file) {
  // The current-user NSIS installer reads the existing installation folder. Its
  // --force-run flag opens the new app only after a successful silent upgrade.
  return new Promise((resolve, reject) => {
    if (!installed() || !registeredInstall(path.dirname(process.execPath))) return reject(Error('No matching installation'))
    const child = spawn(file, [...updateArgs, '--force-run'], {
      cwd: path.dirname(file), detached: true, stdio: 'ignore', windowsHide: true,
    })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
      app.quit()
    })
  })
}
const blank = (state) => ({
  state,
  file: '',
  read: 0,
  total: 0,
  lines: 0,
  advanced: null,
  changed: 0,
})

/** `guide` holds the guide data in use, for the page and for the addon. */
function desktop(win, cancelRequest, guide) {
  const dir = app.getPath('userData')
  const prefs = settings(dir, testing)
  const posFile = path.join(dir, 'brief-position.json')
  let config = prefs.get(),
    registered = {},
    info = blank('off'),
    worker,
    reader,
    generation = 0
  const wanted = []
  let panel,
    tray,
    exiting = false,
    brief = null,
    initialized = false,
    isClosing = false,
    raised = false,
    displayRequested
  let lastPopped = '',
    popSeq = 0,
    pendingTimer
  function canSend() {
    return !exiting && !win.isDestroyed() && !win.webContents.isDestroyed()
  }
  const send = (name, ...values) => {
    if (canSend()) win.webContents.send(name, ...values)
  }
  const bundle = () => ({ root: path.join(addonsOf(app), 'ForeverLens'), data: guide.lua() })
  let newVersion,
    oldAddons,
    compared
  const addonInstalled = () => {
    compared = guide.used().number
    try {
      const folder = companion.openable(config.directory, bundle(), 'target')
      newVersion = path.basename(folder) === 'ForeverLens' ? newerVersion(folder, app.getVersion()) : ''
    } catch {
      newVersion = ''
    }
    const { folders, size } = companion.replaced(config.directory)
    oldAddons = { folders: folders.map((folder) => path.basename(folder)), size }
    return companion.status(config.directory, bundle())
  }
  let addon = addonInstalled()
  const state = () => ({
    options: {
      ...config, ...registered, addon, oldAddons, newVersion,
      keptSettings: prefs.kept(), lastError: lastError(),
    },
    generation,
    info,
  })
  const emit = (compressed) => send('desktop-update', { ...state(), compressed })
  const infoPanel = () => ({
    brief,
    popSeq,
    pinned: config.pinned,
    watch: info.state,
    en: config.locale === 'en',
    locale: config.locale,
  })
  const updatePanel = () => {
    if (panel && !panel.isDestroyed() && !panel.webContents.isLoadingMainFrame())
      panel.webContents.send('brief-update', infoPanel())
  }
  function showMain() {
    if (!canSend() || testing) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }
  const panelShown = () => !!panel && !panel.isDestroyed() && panel.isVisible()
  // macOS leaves a program in front after its last window hides, so the game
  // would not get the keyboard back. Hiding the program hands it over.
  function stepAside() {
    if (mac && !testing && !exiting && !win.isVisible() && !panelShown()) app.hide()
  }
  function toggleMain() {
    if (win.isVisible() && win.isFocused() && !win.isMinimized()) {
      win.hide()
      stepAside()
    } else showMain()
  }
  function setPanelBounds() {
    let saved, display
    try {
      const b = JSON.parse(fs.readFileSync(posFile, 'utf8'))
      // The place counts as long as the head of the window can still be reached there.
      if ([b.x, b.y, b.width, b.height].every(Number.isFinite))
        display = screen
          .getAllDisplays()
          .find(
            ({ workArea: r }) =>
              b.x + 64 >= r.x &&
              b.x + 64 <= r.x + r.width &&
              b.y >= r.y &&
              b.y + 64 <= r.y + r.height,
          )
      if (display) saved = b
    } catch {}
    display ??= screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    const area = display.workArea
    const width = Math.max(380, Math.min(saved?.width || 460, 760, area.width))
    const height = Math.max(410, Math.min(saved?.height || 584, 920, area.height - 24))
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
    return {
      width,
      height,
      x: saved
        ? clamp(saved.x, area.x, Math.max(area.x, area.x + area.width - width))
        : area.x + area.width - width - 24,
      y: saved
        ? clamp(saved.y, area.y, Math.max(area.y, area.y + area.height - height))
        : area.y + Math.round((area.height - height) / 2),
    }
  }
  function rememberBounds() {
    if (!panel || panel.isDestroyed() || panel.isMaximized() || panel.isMinimized()) return
    try {
      fs.writeFileSync(posFile, JSON.stringify(panel.getBounds()))
    } catch {}
  }
  // A full-screen game has its own Space on macOS. Only the quick review window may follow it,
  // pinned or opened by itself. Never move the main window or activate it.
  function panelSpaces() {
    if (!mac || !panel || panel.isDestroyed()) return
    const visible = config.pinned || raised
    if (panel.isVisibleOnAllWorkspaces() !== visible)
      panel.setVisibleOnAllWorkspaces(visible, {
        visibleOnFullScreen: visible,
        skipTransformProcessType: true,
      })
  }
  // A window that opens by itself has to lie above the game even when it is not pinned. The first
  // click takes it down again, or it would stay above the game that is clicked next.
  function raise(on) {
    if (raised === on || panel.isDestroyed()) return
    raised = on
    if (!config.pinned) panel.setAlwaysOnTop(on)
  }
  function openPanel(active = true) {
    if (exiting) return
    displayRequested = active ? 'focus' : 'silent'
    function display() {
      if (exiting || !panel || panel.isDestroyed() || !displayRequested) return
      updatePanel()
      if (testing) {
        displayRequested = undefined
        return
      }
      if (displayRequested === 'focus') {
        if (panel.isMinimized()) panel.restore()
        panel.show()
        panel.focus()
      } else if (!panel.isFocused()) {
        raise(true)
        panelSpaces()
        // On Windows restore() takes the keyboard from the game, and showInactive() brings a
        // minimised window back without that. On a Mac only restore() fetches it from the Dock.
        if (mac && panel.isMinimized()) panel.restore()
        panel.showInactive()
      }
      displayRequested = undefined
    }
    if (panel && !panel.isDestroyed()) {
      if (!panel.webContents.isLoadingMainFrame()) display()
      return
    }
    panel = new BrowserWindow({
      ...setPanelBounds(),
      minWidth: 380,
      minHeight: 410,
      maxWidth: 760,
      maxHeight: 920,
      title: '无限战纪 · 战后速览',
      backgroundColor: '#121822',
      frame: false,
      show: false,
      icon,
      alwaysOnTop: config.pinned,
      fullscreenable: false,
      maximizable: false,
      webPreferences: {
        backgroundThrottling: !testing,
        sandbox: true,
        webSecurity: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false,
        spellcheck: false,
        preload: path.join(__dirname, 'brief-preload.cjs'),
      },
    })
    panelSpaces()
    panel.setMenu(null)
    panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    panel.webContents.on('will-navigate', (e) => e.preventDefault())
    panel.webContents.on('will-attach-webview', (e) => e.preventDefault())
    panel.once('ready-to-show', display)
    panel.on('close', (e) => {
      if (!exiting) {
        e.preventDefault()
        rememberBounds()
        panel.hide()
      }
    })
    panel.on('closed', () => {
      panel = undefined
      raised = false
    })
    panel.on('focus', () => raise(false))
    // It leaves the Space of the game with the player, not from under the pointer.
    for (const name of ['blur', 'hide', 'minimize'])
      panel.on(name, () => {
        raise(false)
        panelSpaces()
      })
    panel.webContents.on('render-process-gone', (_e, details) => {
      pageGone(details, 'quick window')
      panel?.destroy()
    })
    for (const name of ['moved', 'resized'])
      panel.on(name, () => {
        clearTimeout(pendingTimer)
        pendingTimer = setTimeout(rememberBounds, 450)
      })
    panel.loadURL(pathToFileURL(pocketPage).href).catch(() => {
      if (panel && !panel.isDestroyed()) panel.destroy()
    })
  }
  function togglePanel() {
    if (panel?.isVisible() && !panel.isMinimized()) {
      panel.hide()
      displayRequested = undefined
      stepAside()
    } else openPanel()
  }
  function showLink(data) {
    if (
      !brief ||
      !data ||
      data.id !== brief.id ||
      !['battle', 'summary', 'review', 'casts'].includes(data.page)
    )
      return
    if (
      data.time !== undefined &&
      (!['battle', 'casts'].includes(data.page) ||
        !Number.isFinite(data.time) || data.time < 0 || data.time > brief.duration)
    )
      return
    if (
      data.section !== undefined &&
      !((data.page === 'battle' && data.section === 'mana') ||
        (data.page === 'summary' &&
          ['damage', 'heal', 'taken', 'enemies', 'casts', 'death', 'interrupt', 'dispel', 'aura', 'supplies', 'mana'].includes(
            data.section,
          )))
    )
      return
    if (
      data.member !== undefined &&
      (!Number.isInteger(data.member) || data.member < 0 || data.member >= brief.team.length)
    )
      return
    panel?.hide()
    showMain()
    send('brief-link', {
      id: brief.id,
      page: data.page,
      time: data.time,
      section: data.section,
      member: data.member,
    })
  }
  const label = (cn, enText, tw) =>
    config.locale === 'en' ? enText : config.locale === 'zh-TW' ? tw : cn
  const leave = leaving(win, {
    label,
    show: showMain,
    silent: testing && !process.argv.includes('--test-quit'),
  })
  function blocked() {
    if (leave.pending()) return 'unsaved'
    if (!initialized || !canSend() || reader || ['reading', 'active', 'settling', 'held'].includes(info.state))
      return 'busy'
  }
  // Guide data have a session and addresses of their own, on every system.
  let shelf
  const guides = contentUpdates({
    dir,
    current: app.getVersion(),
    guide,
    fetch: (...request) => {
      shelf ??= githubFetch(require('electron').session.fromPartition('guide-data', { cache: false }), pack.allowedURL)
      return shelf(...request)
    },
    emit: (data) => send('content-update', data),
  })
  guides.start()
  // Newer data must not keep the page from starting. `times` says how often in a row it could not draw
  // itself. Without it the page's code has stopped, which only counts before the app has begun. The page
  // then starts again, so it goes on with them as long as something in it is not saved.
  let started = 0
  /** What has become of newer data, until the page has asked. */
  let setAside
  function newDataFailed(times) {
    // The page that was loaded again fails with the program's own data too. Newer ones were not the reason.
    if (initialized && times && !guide.tables() && !setAside) guide.acquit()
    const again = times > 1 || (times > 0 && Date.now() - started < 15000)
    const result = (!initialized || (again && !leave.pending())) && guide.setAside()
    setAside = result || setAside
    return !!result
  }
  let updater
  // A package of the Microsoft Store is read-only and gets its updates from there. The installer
  // would put a second copy beside it.
  if (process.platform === 'win32' && process.arch === 'x64' && !process.windowsStore && (testing || installed())) {
    // Dedicated, memory-only session. GitHub redirects release attachments to
    // its asset host. Check every hop, including the initial request.
    const updates = require('electron').session.fromPartition('updates', { cache: false })
    updater = createUpdater({
      dir,
      current: app.getVersion(),
      fetch: githubFetch(updates),
      emit: (data) => send('app-update', data),
      blocked,
      install: installUpdate,
    })
    updater.start()
  }
  /** The page only learns that a file was chosen, not which one. */
  async function chosenFile(title, extension) {
    const page = win.webContents.mainFrame
    const picked = await dialog.showOpenDialog(win, {
      title,
      filters: [{ name: 'ForeverLens', extensions: [extension] }],
      properties: ['openFile', 'dontAddToRecent'],
    })
    if (canSend() && win.webContents.mainFrame === page && !picked.canceled) return picked.filePaths[0]
  }
  const revival = reviving(win, label)
  const zoom = zooming(win, () => config.textSize, (textSize) => {
    try {
      change({ textSize })
    } catch {
      showMain()
    }
  })
  function openControl() {
    showMain()
    send('open-control')
  }
  // The same commands sit in the Windows tray menu and in the macOS Dock menu.
  function commands() {
    const mark = (key, ok) => (key && ok ? '    ' + keyLabel(key) : '')
    return [
      {
        label:
          label('打开无限战纪', 'Open ForeverLens', '開啟無限戰紀') + mark(config.mainKey, registered.mainOK),
        click: showMain,
      },
      {
        label: label('战后速览', 'Quick review', '戰後速覽') + mark(config.briefKey, registered.briefOK),
        click: togglePanel,
      },
      { type: 'separator' },
      {
        label: label('实时监控无限服日志', 'Watch Forever logs', '即時監控無限服紀錄'),
        type: 'checkbox',
        checked: config.enabled,
        enabled: !!config.directory,
        click: () => {
          try {
            change({ enabled: !config.enabled })
          } catch {
            showMain()
          }
        },
      },
      { label: label('设置…', 'Settings…', '設定…'), click: openControl },
    ]
  }
  // macOS shows one menu bar for the whole program. Without a menu of our own
  // it falls back to Electron's, and copy and paste need the Edit entries.
  function menuBar() {
    const name = label('无限战纪', 'ForeverLens', '無限戰紀')
    const gap = config.locale === 'en' ? ' ' : ''
    return [
      {
        label: app.name,
        submenu: [
          { role: 'about', label: label('关于', 'About', '關於') + gap + name },
          { type: 'separator' },
          {
            label: label('设置…', 'Settings…', '設定…'),
            accelerator: 'Command+,',
            click: openControl,
          },
          { type: 'separator' },
          { role: 'hide', label: label('隐藏', 'Hide', '隱藏') + gap + name },
          { role: 'hideOthers', label: label('隐藏其他', 'Hide Others', '隱藏其他') },
          { role: 'unhide', label: label('全部显示', 'Show All', '顯示全部') },
          { type: 'separator' },
          { role: 'quit', label: label('退出', 'Quit', '結束') + gap + name },
        ],
      },
      {
        label: label('编辑', 'Edit', '編輯'),
        submenu: [
          { role: 'undo', label: label('撤销', 'Undo', '還原') },
          { role: 'redo', label: label('重做', 'Redo', '重做') },
          { type: 'separator' },
          { role: 'cut', label: label('剪切', 'Cut', '剪下') },
          { role: 'copy', label: label('拷贝', 'Copy', '拷貝') },
          { role: 'paste', label: label('粘贴', 'Paste', '貼上') },
          { role: 'selectAll', label: label('全选', 'Select All', '全選') },
        ],
      },
      { label: label('显示', 'View', '顯示方式'), submenu: zoom.menu(label) },
      {
        role: 'window',
        label: label('窗口', 'Window', '視窗'),
        submenu: [
          { role: 'minimize', label: label('最小化', 'Minimize', '縮到最小') },
          { role: 'zoom', label: label('缩放', 'Zoom', '縮放') },
          { role: 'close', label: label('关闭', 'Close', '關閉') },
          { type: 'separator' },
          { role: 'front', label: label('前置全部窗口', 'Bring All to Front', '將全部移至最上層') },
        ],
      },
    ]
  }
  function rebuildMenus() {
    if (mac) {
      Menu.setApplicationMenu(Menu.buildFromTemplate(menuBar()))
      app.dock?.setMenu(Menu.buildFromTemplate(commands()))
    }
    if (!tray) return
    tray.setToolTip(label('无限战纪 · 战后复盘', 'ForeverLens · Raid review', '無限戰紀 · 戰後復盤'))
    tray.setContextMenu(
      Menu.buildFromTemplate([
        ...commands(),
        { type: 'separator' },
        { label: label('退出无限战纪', 'Quit ForeverLens', '離開無限戰紀'), click: () => app.quit() },
      ]),
    )
  }
  function register(prev) {
    // Tests use isolated, unregistered keys unless explicitly testing the
    // native shortcut path. A conflict never replaces the other program's key.
    registered =
      testing && !process.argv.includes('--test-keys')
        ? { briefOK: true, mainOK: true }
        : keys(globalShortcut, prev, config, { briefKey: togglePanel, mainKey: toggleMain })
    rebuildMenus()
  }
  const launch = (data) =>
    new Worker(
      app.isPackaged
        ? path.join(process.resourcesPath, 'watcher.cjs')
        : path.join(__dirname, '../dist/watcher.cjs'),
      { workerData: data },
    )
  function stop() {
    generation++
    if (worker) {
      void worker.terminate()
      worker = undefined
    }
  }
  const pageGone = ({ reason, exitCode }, where) =>
    note({ name: 'PageGone', message: reason + ' (' + exitCode + ')' }, where)
  /** A thread ends with an error, or only with a number. */
  const readerGone = (error) =>
    note(error?.name ? error : { name: 'ReaderGone', message: 'exit code ' + error }, 'reader')
  async function listed(file) {
    const dir = config.directory
    const logs = await recentLogs(dir, Infinity)
    if (dir !== config.directory || !logs.some((x) => x.file === file))
      throw Error('这份日志已不在列表里 / This log is no longer on the list.')
  }
  // To the bin, where the player can still get them back from.
  async function binOldAddons() {
    try {
      for (const folder of companion.replaced(config.directory).folders) await shell.trashItem(folder)
    } catch {
      throw Error(
        '没能移走旧插件，可能有文件正被占用。退出游戏后再试，或者手动删除。 / ' +
          'The old addon could not be moved. Close the game and try again, or delete it by hand.',
      )
    }
  }
  // Earlier logs are read one after the other, beside the one being followed.
  function readNext() {
    if (reader || !wanted.length) return
    const file = wanted[0]
    let job,
      over = false
    const end = () => {
      if (reader !== job) return
      reader = undefined
      wanted.shift()
      if (!over) send('desktop-log', { info: { ...blank('error'), file } })
      readNext()
    }
    try {
      job = reader = launch({ directory: config.directory, file })
      job.on('message', (message) => {
        if (reader !== job) return
        over = message.info.state !== 'reading'
        send('desktop-log', message)
      })
      job.on('error', (error) => {
        readerGone(error)
        end()
      })
      job.on('exit', end)
    } catch {
      end()
    }
  }
  function stopReading() {
    wanted.length = 0
    void reader?.terminate()
    reader = undefined
  }
  function start() {
    stop()
    info = blank(config.enabled ? (config.directory ? 'starting' : 'missing') : 'off')
    emit()
    updatePanel()
    if (!config.enabled || !config.directory) return
    const serial = generation
    const fault = (error) => {
      if (serial !== generation || exiting) return
      readerGone(error)
      stop()
      info = blank('error')
      emit()
      updatePanel()
    }
    try {
      worker = launch({ directory: config.directory })
      worker.on('message', (message) => {
        if (exiting || serial !== generation) return
        if (!message?.info) return fault(message?.fault)
        const statusChanged = info.state !== message.info.state
        info = message.info
        emit(message.compressed)
        if (statusChanged) updatePanel()
      })
      worker.on('error', fault)
      worker.on('exit', fault)
    } catch (error) {
      fault(error)
    }
  }
  function change(patch, directory) {
    const prev = config
    const next = options(config, patch)
    if (directory !== undefined) next.directory = directory
    if (next.tray && !tray && !testing)
      throw Error('无法使用系统托盘 / The system tray is not available.')
    prefs.save(next)
    config = next
    // The bundle includes full-resolution textures. Checking it on every
    // pin, language or shortcut change blocks the main process unnecessarily.
    if (directory !== undefined) addon = addonInstalled()
    // The same folder can be chosen again while the page waits for one of its logs.
    if (prev.directory !== next.directory) stopReading()
    if (
      prev.briefKey !== next.briefKey ||
      prev.mainKey !== next.mainKey ||
      !registered.briefOK ||
      !registered.mainOK
    )
      register(prev)
    if (prev.pinned !== next.pinned && panel) {
      raised = false
      panel.setAlwaysOnTop(next.pinned)
      panelSpaces()
    }
    if (prev.textSize !== next.textSize) zoom.apply()
    if (prev.enabled !== next.enabled || prev.directory !== next.directory) start()
    else {
      emit()
      updatePanel()
    }
    rebuildMenus()
    return state()
  }
  // A second, isolated preload only receives a bounded text-and-icons summary,
  // and may request navigation in this already-open fight. No model or disk IPC.
  ipcMain.handle('brief-command', (e, data) => {
    if (
      !panel ||
      panel.isDestroyed() ||
      e.sender !== panel.webContents ||
      e.senderFrame !== panel.webContents.mainFrame ||
      !shows(e.senderFrame?.url, pocketPage)
    )
      return
    switch (data?.type) {
      case 'open':
        showLink(data.link)
        break
      case 'hide':
        panel.hide()
        stepAside()
        break
      case 'pin':
        change({ pinned: !config.pinned })
        break
      case 'main':
        panel.hide()
        showMain()
        break
      case 'settings':
        panel.hide()
        showMain()
        send('open-control')
        break
      case 'select':
        if (typeof data.id === 'string' && brief?.fights.some((f) => f?.id === data.id))
          send('brief-select', data.id)
        break
      case 'error':
        note(data.error, 'quick window')
        emit()
        break
    }
    return infoPanel()
  })
  // macOS keeps the program in the Dock, whose menu carries the tray's commands.
  if (mac) config.tray = false
  else if (!testing) {
    try {
      tray = new Tray(icon)
      tray.on('double-click', showMain)
      tray.on('click', showMain)
    } catch {
      // Keep all other preferences editable if tray support has disappeared.
      config.tray = false
    }
  }
  register()
  win.on('close', (e) => {
    if (!isClosing && !exiting && staysOpen({ testing, tray: config.tray, hasTray: !!tray })) {
      e.preventDefault()
      // A full-screen window leaves an empty space behind unless it steps out first.
      if (mac && win.isFullScreen()) {
        win.once('leave-full-screen', () => win.hide())
        win.setFullScreen(false)
      } else win.hide()
      return
    }
    if (leave.holds(e)) return
    isClosing = true
    dispose()
  })
  // Clicking the Dock icon brings the window back once it has been shown.
  let presented = false
  win.once('show', () => {
    presented = true
  })
  app.on('activate', () => {
    if (presented) showMain()
  })
  function dispose() {
    if (exiting) return
    exiting = true
    updater?.stop()
    guides.stop()
    clearTimeout(pendingTimer)
    rememberBounds()
    stop()
    stopReading()
    globalShortcut.unregisterAll()
    tray?.destroy()
    if (panel && !panel.isDestroyed()) panel.destroy()
  }
  app.on('before-quit', (e) => {
    if (!leave.holds(e)) dispose()
  })
  app.on('second-instance', showMain)
  function resetPage() {
    cancelRequest()
    leave.reset()
    if (!initialized) return
    stop()
    stopReading()
    initialized = false
    brief = null
    info = blank('off')
    updatePanel()
  }
  win.webContents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) resetPage()
  })
  win.webContents.on('render-process-gone', (_e, details) => {
    if (!exiting) {
      pageGone(details, 'page')
      if (!initialized) newDataFailed()
      revival.gone(details.reason, initialized, leave.pending())
    }
    resetPage()
  })
  return {
    updateStatus: () => updater?.status() ?? null,
    updateAction: async (command) => {
      // One choice and one look for both. The guide data show them where the program has no updater.
      if (updater && (modes.includes(command) || command === 'check')) await guides.action(command)
      if (command !== 'choose') return updater?.action(command) ?? null
      const file = updater && await chosenFile(
        label('选择已下载的安装包', 'Pick a downloaded installer', '選擇已下載的安裝檔'), 'exe',
      )
      return (file ? updater.choose(file) : updater?.status()) ?? null
    },
    contentStatus: () => guides.status(),
    contentAction: async (command) => {
      if (command === 'choose') {
        const file = await chosenFile(label('选择攻略数据文件', 'Pick a guide data file', '選擇攻略資料檔案'), pack.extension)
        return file ? guides.choose(file) : guides.status()
      }
      // The page starts again with the new data, or with the program's own, as when the program is opened.
      if (command === 'apply' ? guide.waiting() : command === 'own' && guide.tables()) {
        const error = blocked()
        if (error) return { ...guides.status(), error }
        if (command === 'apply') guide.open()
        else guide.giveUp()
        win.webContents.reload()
      }
      return guides.action(command)
    },
    contentFailed: (times) => {
      if (!newDataFailed(times)) return false
      setImmediate(() => !win.isDestroyed() && win.webContents.reload())
      return true
    },
    unsaved: leave.unsaved,
    leave: leave.leave,
    crash: () => {
      const answer = { ...revival.crash(), data: setAside }
      setAside = undefined
      return answer
    },
    desktop: () => {
      if (!initialized) {
        initialized = true
        started = Date.now()
        // The page was loaded with other guide data than the addon was compared with.
        if (compared !== guide.used().number) addon = addonInstalled()
        guides.refresh()
        start()
      }
      return state()
    },
    desktopSettings: (p) => change(p),
    addonAction: async (action) => {
      let updated = false
      try {
        if (action === 'install') companion.install(config.directory, bundle())
        else if (action === 'repair') companion.repair(config.directory, bundle())
        else if (action === 'update') updated = companion.update(config.directory, bundle()).updated ?? true
        else if (action === 'clear') await binOldAddons()
        else if (action !== 'check') {
          const folder = companion.openable(config.directory, bundle(), action)
          if (!testing) shell.showItemInFolder(folder)
        }
      } finally {
        // What was done just now stays on show until the player looks for himself.
        updated ||= action !== 'check' && addon.updated
        addon = { ...addonInstalled(), ...(updated && { updated }) }
        emit()
      }
      return state()
    },
    rescan: () => {
      addon = addonInstalled()
      start()
      return state()
    },
    directory: async (auto) => {
      if (auto === true) {
        const found = !testing && detectDirectory()
        if (!found)
          throw Error('没找到无限服，请手动选游戏目录里的 _forever_ 文件夹。 / Forever was not found. Pick the _forever_ folder of the game.')
        return change({ enabled: true }, found)
      }
      if (auto !== undefined && auto !== false) throw Error('无效设置 / Invalid preferences.')
      const page = win.webContents.mainFrame
      const picked = await dialog.showOpenDialog(win, {
        title: label(
          '选游戏目录里的 _forever_ 文件夹',
          'Pick the _forever_ folder of the game',
          '選遊戲目錄裡的 _forever_ 資料夾',
        ),
        defaultPath: config.directory || undefined,
        properties: ['openDirectory', 'dontAddToRecent'],
      })
      if (!canSend() || win.webContents.mainFrame !== page || picked.canceled || !picked.filePaths.length)
        return state()
      return change({ enabled: true }, logsWithin(picked.filePaths[0]))
    },
    logs: () => recentLogs(config.directory),
    readLog: async (file) => {
      await listed(file)
      if (!wanted.includes(file)) wanted.push(file)
      readNext()
    },
    /** Of two logs that are written at the same time, the player picks which one to follow. */
    watchLog: async (file) => {
      await listed(file)
      worker?.postMessage({ follow: file })
    },
    noteError: (error) => {
      note(error, 'page')
      emit()
    },
    diagnostics: () => ({
      version: app.getVersion(),
      system: systemName(),
      memory: Math.round(os.totalmem() / 2 ** 30),
      errors: newest(5),
    }),
    openFile: async (name) => {
      if (testing) return
      if (name === 'settings' && prefs.kept()) shell.showItemInFolder(path.join(dir, prefs.kept()))
      // The system answers with what went wrong, or with nothing.
      if (name === 'errors' && (await shell.openPath(record())))
        throw Error('打不开错误记录 / Could not open the error record.')
    },
    quick: () => openPanel(),
    brief: (packet) => {
      if (packet?.data === null) {
        brief = null
        updatePanel()
        return
      }
      const summary = packet?.data
      if (
        typeof summary?.id !== 'string' || !summary.id ||
        !Number.isFinite(summary.duration) || summary.duration < 0 ||
        !Array.isArray(summary.team) || !Array.isArray(summary.deaths) ||
        !Array.isArray(summary.fights) || !summary.fights.some((f) => f?.id === summary.id) ||
        JSON.stringify(summary).length > 1600000
      )
        throw Error('Invalid brief')
      brief = summary
      updatePanel()
      const wantPop =
        config.pop !== 'off' &&
        (brief.result === 'wipe' || (config.pop === 'all' && brief.result === 'kill'))
      if (wantPop && packet.notify === true && !brief.example && brief.id !== lastPopped) {
        lastPopped = brief.id
        popSeq++
        updatePanel()
        openPanel(false)
      }
    },
  }
}
module.exports = { desktop }
