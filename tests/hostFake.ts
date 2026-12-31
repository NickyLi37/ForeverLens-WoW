import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import threads from 'node:worker_threads'
import type { TestContext } from 'node:test'
const require = createRequire(import.meta.url)

export type Area = { x: number; y: number; width: number; height: number }
type Platform = 'win32' | 'darwin'

class Contents extends EventEmitter {
  mainFrame = { url: '' }
  sent: [name: string, ...values: any[]][] = []
  send(...message: [string, ...any[]]) {
    this.sent.push(message)
  }
  isDestroyed() {
    return false
  }
  isCrashed() {
    return false
  }
  isLoadingMainFrame() {
    return false
  }
  setWindowOpenHandler() {}
  setZoomFactor() {}
  reload() {
    this.emit('reload')
  }
}

/** Keeps the state a real window would be in after the calls of the host. */
class Window extends EventEmitter {
  webContents = new Contents()
  visible = false
  minimized = false
  focused = false
  gone = false
  /** On all Spaces of a Mac, also above a full-screen game. */
  spaces = false
  top: boolean
  options: any
  platform: Platform
  constructor(options: any, platform: Platform) {
    super()
    this.options = options
    this.platform = platform
    this.top = !!options.alwaysOnTop
  }
  isDestroyed() {
    return this.gone
  }
  isVisible() {
    return this.visible
  }
  isMinimized() {
    return this.minimized
  }
  isFocused() {
    return this.focused
  }
  isMaximized() {
    return false
  }
  isFullScreen() {
    return false
  }
  isVisibleOnAllWorkspaces() {
    return this.spaces
  }
  setVisibleOnAllWorkspaces(on: boolean, { visibleOnFullScreen }: { visibleOnFullScreen: boolean }) {
    if (on !== visibleOnFullScreen) throw Error('A full-screen game would hide the window')
    this.spaces = on
  }
  setAlwaysOnTop(on: boolean) {
    if (this.gone) throw Error('Object has been destroyed')
    this.top = on
  }
  setMenu() {}
  getBounds() {
    const { x, y, width, height } = this.options
    return { x, y, width, height }
  }
  /** Windows activates a window that it restores. */
  restore() {
    this.minimized = false
    if (this.platform === 'win32') this.focus()
  }
  show() {
    this.visible = true
    this.emit('show')
  }
  /** Brings a window back from the task bar of Windows, but not from the Dock of a Mac. */
  showInactive() {
    this.visible = true
    if (this.platform === 'win32') this.minimized = false
  }
  focus() {
    this.focused = true
    this.emit('focus')
  }
  /** The player clicks something else, for example the game. */
  blur() {
    this.focused = false
    this.emit('blur')
  }
  minimize() {
    this.minimized = true
    this.focused = false
    this.emit('minimize')
  }
  hide() {
    this.visible = this.focused = false
    this.emit('hide')
  }
  loadURL(url: string) {
    return Promise.resolve().then(() => {
      this.webContents.mainFrame.url = url
      this.emit('ready-to-show')
    })
  }
  destroy() {
    this.gone = true
    this.emit('closed')
  }
}

/** Stands in for the thread that follows a log. */
class Reader extends EventEmitter {
  posted: any[] = []
  stopped = false
  data: any
  constructor(data: any) {
    super()
    this.data = data
  }
  postMessage(message: any) {
    this.posted.push(message)
  }
  async terminate() {
    this.stopped = true
    return 0
  }
}

/** Waits for what the host does once a page has loaded. */
export const settled = () => new Promise((resolve) => setImmediate(resolve))

/**
 * desktop/host.cjs in plain Node, as on the given system. Electron and the threads are stand-ins,
 * the profile is a folder of the test, and nothing looks for a game on this computer.
 */
export function host(
  t: TestContext,
  { platform = 'win32', prefs = {}, version = '1.5.1', guides, packaged = false }: {
    platform?: Platform
    /** The saved settings, or the text of a damaged file. */
    prefs?: object | string
    version?: string
    /** The store of guide data for this profile, in place of the program's own. */
    guides?: (profile: string) => any
    /** Installed on a 64-bit Windows: the uninstaller lies beside the program. */
    packaged?: boolean
  } = {},
) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'lens-host-'))
  // Without a saved folder the host would look for the game by itself. A folder that cannot be
  // one is left out without a search.
  const file = path.join(profile, 'desktop-v5.json')
  fs.writeFileSync(
    file,
    typeof prefs === 'string' ? prefs : JSON.stringify({ directory: 'none', enabled: false, ...prefs }),
  )
  const world = {
    displays: [{ x: 0, y: 0, width: 1920, height: 1040 }] as Area[],
    cursor: { x: 10, y: 10 },
    /** What went to the bin, and the files that were shown in their folder or opened. */
    binned: [] as string[],
    shown: [] as string[],
    opened: [] as string[],
    /** What the system says when it cannot open a file. */
    refuses: '',
    /** Boxes the program opened by itself. */
    boxes: [] as string[][],
    menu: [] as any[],
  }
  const windows: Window[] = []
  const readers: Reader[] = []
  const ipc = new Map<string, (event: any, data: any) => any>()
  const app = Object.assign(new EventEmitter(), {
    name: 'ForeverLens',
    isPackaged: packaged,
    getPath: () => profile,
    getVersion: () => version,
    hide() {},
    quit() {},
    exit() {},
  })
  const within = (p: { x: number; y: number }, r: Area) =>
    p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height
  const electron = {
    app,
    // The network is out of reach.
    session: {
      fromPartition: () => ({
        setUserAgent() {},
        webRequest: { onBeforeRequest() {}, onBeforeRedirect() {} },
        fetch: async () => { throw Error('No network in a test') },
      }),
    },
    ipcMain: { handle: (name: string, fn: any) => ipc.set(name, fn) },
    BrowserWindow: Object.assign(
      function (options: any) {
        const window = new Window(options, platform)
        windows.push(window)
        return window
      },
      { getAllWindows: () => windows.filter((w) => !w.gone) },
    ),
    globalShortcut: {
      isRegistered: () => false,
      register: () => true,
      unregister() {},
      unregisterAll() {},
    },
    dialog: {
      showErrorBox: (...text: string[]) => world.boxes.push(text),
      showMessageBox: async () => ({ response: 1 }),
      showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
    },
    Menu: {
      buildFromTemplate: (entries: any[]) => entries,
      setApplicationMenu: (entries: any[]) => (world.menu = entries),
    },
    Tray: class extends EventEmitter {
      setToolTip() {}
      setContextMenu(entries: any[]) {
        world.menu = entries
      }
      destroy() {}
    },
    screen: {
      getCursorScreenPoint: () => world.cursor,
      getAllDisplays: () => world.displays.map((workArea) => ({ workArea })),
      getDisplayNearestPoint: (p: { x: number; y: number }) => ({
        workArea: world.displays.find((r) => within(p, r)) ?? world.displays[0],
      }),
    },
    shell: {
      showItemInFolder: (item: string) => world.shown.push(item),
      openPath: async (item: string) => {
        if (!world.refuses) world.opened.push(item)
        return world.refuses
      },
      trashItem: async (folder: string) => {
        world.binned.push(folder)
        fs.rmSync(folder, { recursive: true })
      },
    },
  }
  const system = Object.getOwnPropertyDescriptor(process, 'platform')!
  const pretend = () => Object.defineProperty(process, 'platform', { ...system, value: platform })
  const machine = Object.getOwnPropertyDescriptor(process, 'arch')!
  if (packaged) {
    Object.defineProperty(process, 'arch', { ...machine, value: 'x64' })
    const resources = path.join(profile, 'resources')
    fs.mkdirSync(resources)
    // Removing the temporary profile must never traverse a junction into the checkout.
    fs.cpSync(path.resolve('addon'), path.join(resources, 'AddOns'), { recursive: true })
    Object.assign(process, { resourcesPath: resources })
    const look = fs.lstatSync
    t.mock.method(fs, 'lstatSync', ((file: string, ...more: []) =>
      path.basename(String(file)) === 'Uninstall ForeverLens.exe'
        ? { isFile: () => true }
        : look(file, ...more)) as typeof fs.lstatSync)
  }
  const { Worker } = threads
  const listeners = ['uncaughtException', 'unhandledRejection'] as const
  const before = listeners.map((name) => process.rawListeners(name))
  pretend()
  Object.assign(threads, {
    Worker: function (_file: string, { workerData }: { workerData: any }) {
      const reader = new Reader(workerData)
      readers.push(reader)
      return reader
    },
  })
  const id = require.resolve('electron')
  const forget = () => {
    delete require.cache[id]
    const own = path.resolve('desktop') + path.sep
    for (const key of Object.keys(require.cache)) if (key.startsWith(own)) delete require.cache[key]
  }
  forget()
  require.cache[id] = { exports: electron } as NodeJS.Module
  const win = new Window({}, platform)
  win.visible = true
  const guide = guides?.(profile) ?? require('../desktop/content.cjs').guideData(app)
  const api = require('../desktop/host.cjs').desktop(win, () => {}, guide)
  /** The handlers of the program for errors nobody caught, taken off the test itself. */
  const failing = listeners.map((name, i) => {
    const own = process.rawListeners(name).find((fn) => !before[i].includes(fn as any)) as any
    process.off(name, own)
    return own as (error: unknown) => void
  })
  t.after(() => {
    app.emit('before-quit', { preventDefault() {} })
    Object.assign(threads, { Worker })
    Object.defineProperty(process, 'platform', system)
    Object.defineProperty(process, 'arch', machine)
    delete (process as { resourcesPath?: string }).resourcesPath
    forget()
    fs.rmSync(profile, { recursive: true, force: true })
  })
  const command = (data: object) => {
    const { webContents } = panel()
    // The address of the page is compared by the rules of the system the test runs on.
    Object.defineProperty(process, 'platform', system)
    try {
      return ipc.get('brief-command')!({ sender: webContents, senderFrame: webContents.mainFrame }, data)
    } finally {
      pretend()
    }
  }
  const panel = () => windows.filter((w) => !w.gone).at(-1)!
  return { api, win, app, panel, command, world, readers, profile, failing, shell: electron.shell }
}
