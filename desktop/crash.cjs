const { app, BrowserWindow, dialog } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { writePrivateFile } = require('./preferences.cjs')
const { describe, safeRecord } = require('./error-text.cjs')

// The last errors stay on this computer, in a text file that the player can read and copy.
// Nothing sends it anywhere.
const record = () => path.join(app.getPath('userData'), 'errors.txt')
const kept = 20
function errors() {
  try {
    return fs.readFileSync(record(), 'utf8').slice(0, 256 * 1024)
  } catch {
    return ''
  }
}
const day = /^\d{4}-\d\d-\d\d \d\d:\d\d/
const each = (text) =>
  text.split(/\n\n(?=\d{4}-\d\d-\d\d )/).map((x) => x.trim()).filter((x) => day.test(x))
/** The last few errors of the file, the newest first. */
const newest = (count) => safeRecord(each(errors()).slice(0, count).join('\n\n'))
let latest
/** When the newest error in the file happened, or empty. */
const lastError = () => (latest ??= day.exec(errors())?.[0] ?? '')
const noted = new Map()
/** Adds an error to the file, the newest first. `where` is the page, the reader or the program. */
function note(error, where) {
  const text = describe(error)
  // A page that keeps drawing the same mistake counts once in a while.
  const now = Date.now()
  if (now - noted.get(text) < 600000) return
  noted.set(text, now)
  try {
    const local = new Date(now - new Date(now).getTimezoneOffset() * 60000).toISOString()
    const head = [
      local.slice(0, 19).replace('T', ' '), 'ForeverLens ' + app.getVersion(),
      process.platform + ' ' + process.arch, where,
    ].join(' · ')
    writePrivateFile(record(), [head + '\n' + text, ...each(errors())].slice(0, kept).join('\n\n') + '\n')
    latest = day.exec(head)[0]
  } catch {
    // A full disk must not turn one error into two.
  }
}

// Electron's own box shows an English stack with the user's folders in it.
let reported = false
function report(error) {
  note(error, 'program')
  if (reported) return
  reported = true
  const kind = String(error?.code || error?.name || 'Error')
  dialog.showErrorBox(
    '无限战纪 · ForeverLens',
    '程序出错（' + kind + '），请退出后重新打开。反馈时可在「设置 → 关于」复制诊断信息。\n' +
      'Something went wrong (' + kind + '). Quit and open ForeverLens again. ' +
      'To report it, copy the diagnostics in Settings → About.',
  )
  if (!BrowserWindow.getAllWindows().length) app.exit(1)
}
process.on('uncaughtException', report)
process.on('unhandledRejection', report)

// Opens the page again after its process ended. The page asks how often that has happened in a
// row, and leaves the archive out the second time.
function reviving(win, label) {
  const none = { count: 0, memory: false, lost: false }
  let crash = none,
    count = 0,
    last = 0,
    lost = false
  function reopen(memory) {
    crash = { count, memory, lost }
    // The old page is still being taken down when the event arrives.
    setImmediate(() => {
      if (!win.isDestroyed()) win.webContents.reload()
    })
  }
  return {
    crash() {
      const answer = crash
      crash = none
      return answer
    },
    /** `opened` tells whether the page got as far as showing the app. */
    gone(reason, opened, unsaved) {
      const now = Date.now()
      count = opened && now - last > 60000 ? 1 : count + 1
      last = now
      lost = unsaved || (count > 1 && lost)
      const memory = reason === 'oom'
      if (count < 3) return reopen(memory)
      const ask = async () => {
        const { response } = await dialog.showMessageBox(win, {
          type: 'error',
          message: label('页面反复崩溃', 'The page keeps crashing', '頁面反覆當掉'),
          buttons: [label('重新打开', 'Open Again', '重新開啟'), label('退出', 'Quit', '結束')],
          defaultId: 0,
          cancelId: 1,
          noLink: true,
        })
        if (response === 1) app.quit()
        else {
          count = 2
          reopen(memory)
        }
      }
      // Not over the game while the window is hidden.
      if (win.isVisible()) void ask()
      else win.once('show', ask)
    },
  }
}
module.exports = { reviving, note, newest, lastError, record }
