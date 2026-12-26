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
const companion = require('./addon.cjs')
const { leaving } = require('./leave.cjs')
const { reviving } = require('./crash.cjs')
const { zooming } = require('./zoom.cjs')
const { shows } = require('./page.cjs')
const { newerVersion } = require('./release.cjs')
const { Worker } = require('node:worker_threads')
const path = require('node:path')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')
const {
  options, settings, keys, logsWithin, recentLogs, detectDirectory, keyLabel, staysOpen,
} = require('./preferences.cjs')
const pocketPage = path.join(__dirname, '../dist/Brief.html')
const testing = process.argv.includes('--test-hidden')
const mac = process.platform === 'darwin'
const icon = path.join(__dirname, 'brand.ico')
const blank = (state) => ({
  state,
  file: '',
  read: 0,
  total: 0,
  lines: 0,
  advanced: null,
  changed: 0,
})

function desktop(win, cancelRequest) {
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
  const bundle = app.isPackaged
    ? path.join(process.resourcesPath, 'AddOns', 'ForeverLens')
    : path.join(__dirname, '../addon/ForeverLens')
  let newVersion
  const addonInstalled = () => {
    try {
      const folder = companion.openable(config.directory, bundle, 'target')
      newVersion = path.basename(folder) === 'ForeverLens' ? newerVersion(folder, app.getVersion()) : ''
    } catch {
      newVersion = ''
    }
    return companion.status(config.directory, bundle)
  }
  let addon = addonInstalled()
  const state = () => ({
    options: { ...config, ...registered, addon, newVersion },
    generation,
    info,
  })
  const emit = (compressed) => send('desktop-update', { ...state(), compressed })
  const infoPanel = () => ({
    brief,
    manaPop: config.manaPop,
    autoPop: config.autoPop,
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
    const target = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
    let saved = {}
    try {
      saved = JSON.parse(fs.readFileSync(posFile, 'utf8'))
      if (![saved.x, saved.y, saved.width, saved.height].every(Number.isFinite)) saved = {}
      else if (
        !screen
          .getAllDisplays()
          .some(
            ({ workArea: r }) =>
              saved.x + 64 >= r.x &&
              saved.x + 64 <= r.x + r.width &&
              saved.y >= r.y &&
              saved.y + 64 <= r.y + r.height,
          )
      )
        saved = {}
    } catch {
      saved = {}
    }
    const width = Math.max(380, Math.min(saved.width || 460, 760, target.width))
    const height = Math.max(410, Math.min(saved.height || 584, 920, target.height - 24))
    const fit =
      saved.x != null
        ? screen
            .getAllDisplays()
            .find(
              ({ workArea: r }) =>
                saved.x + 64 >= r.x &&
                saved.x + 64 <= r.x + r.width &&
                saved.y >= r.y &&
                saved.y + 64 <= r.y + r.height,
            )?.workArea ?? target
        : target
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
    return {
      width,
      height,
      x:
        saved.x != null
          ? clamp(saved.x, fit.x, Math.max(fit.x, fit.x + fit.width - width))
          : target.x + target.width - width - 24,
      y:
        saved.y != null
          ? clamp(saved.y, fit.y, Math.max(fit.y, fit.y + fit.height - height))
          : target.y + Math.round((target.height - height) / 2),
    }
  }
  function rememberBounds() {
    if (!panel || panel.isDestroyed() || panel.isMaximized() || panel.isMinimized()) return
    try {
      fs.writeFileSync(posFile, JSON.stringify(panel.getBounds()))
    } catch {}
  }
  // A full-screen game has its own Space on macOS. Only the pinned quick
  // review window may follow it. Never move the main window or activate it.
  function panelSpaces() {
    if (!mac || !panel || panel.isDestroyed()) return
    const visible = Boolean(config.pinned)
    if (panel.isVisibleOnAllWorkspaces() !== visible)
      panel.setVisibleOnAllWorkspaces(visible, {
        visibleOnFullScreen: visible,
        skipTransformProcessType: true,
      })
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
      if (panel.isMinimized()) panel.restore()
      if (displayRequested === 'focus') {
        panel.show()
        panel.focus()
      } else if (!panel.isVisible()) panel.showInactive()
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
    })
    panel.webContents.on('render-process-gone', () => panel?.destroy())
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
      !['battle', 'summary', 'review'].includes(data.page)
    )
      return
    if (
      data.time !== undefined &&
      (data.page !== 'battle' || !Number.isFinite(data.time) || data.time < 0 || data.time > brief.duration)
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
      { label: label('日志与快捷键…', 'Logs & shortcuts…', '紀錄與快速鍵…'), click: openControl },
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
            label: label('日志与快捷键…', 'Logs & shortcuts…', '紀錄與快速鍵…'),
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
      job.on('error', end)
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
    const fault = () => {
      if (serial !== generation || exiting) return
      stop()
      info = blank('error')
      emit()
      updatePanel()
    }
    try {
      worker = launch({ directory: config.directory })
      worker.on('message', (message) => {
        if (exiting || serial !== generation) return
        if (message?.fault || !message?.info) {
          fault()
          return
        }
        const statusChanged = info.state !== message.info.state
        info = message.info
        emit(message.compressed)
        if (statusChanged) updatePanel()
      })
      worker.on('error', fault)
      worker.on('exit', fault)
    } catch {
      fault()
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
    if (prev.pinned !== next.pinned) panel?.setAlwaysOnTop(next.pinned)
    if (prev.pinned !== next.pinned || prev.manaPop !== next.manaPop) panelSpaces()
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
  win.webContents.on('render-process-gone', (_e, { reason }) => {
    if (!exiting) revival.gone(reason, initialized, leave.pending())
    resetPage()
  })
  return {
    unsaved: leave.unsaved,
    leave: leave.leave,
    crash: revival.crash,
    desktop: () => {
      if (!initialized) {
        initialized = true
        start()
      }
      return state()
    },
    desktopSettings: (p) => change(p),
    addonAction: (action) => {
      let backup
      try {
        if (action === 'install') companion.install(config.directory, bundle)
        else if (action === 'update') backup = companion.update(config.directory, bundle).backup
        else if (action !== 'check') {
          const folder = companion.openable(config.directory, bundle, action)
          if (!testing) shell.showItemInFolder(folder)
        }
      } finally {
        // Opening a folder must not hide where the old addon went.
        if (action === 'target' || action === 'source') backup = addon.backup
        addon = { ...addonInstalled(), ...(backup && { backup }) }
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
      const dir = config.directory
      const listed = await recentLogs(dir)
      if (dir !== config.directory || !listed.some((x) => x.file === file))
        throw Error('这份日志已不在列表里 / This log is no longer on the list.')
      if (!wanted.includes(file)) wanted.push(file)
      readNext()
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
      const hasManaData = Boolean(
        brief.mana?.tracked && Array.isArray(brief.mana.rows) &&
          (brief.mana.recorder >= 0
            ? brief.mana.rows.some((r) => r?.member === brief.mana.recorder)
            : brief.mana.rows.length > 0),
      )
      const wantPop =
        (config.autoPop && brief.result === 'wipe') ||
        (config.manaPop && hasManaData && (brief.result === 'kill' || brief.result === 'wipe'))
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
