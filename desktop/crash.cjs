const { app, BrowserWindow, dialog } = require('electron')

// Electron's own box shows an English stack with the user's folders in it.
let reported = false
function report(error) {
  if (reported) return
  reported = true
  const kind = String(error?.code || error?.name || 'Error')
  dialog.showErrorBox(
    '无限战纪 · ForeverLens',
    '程序出错（' + kind + '），请退出后重新打开。\n' +
      'Something went wrong (' + kind + '). Quit and open ForeverLens again.',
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
module.exports = { reviving }
