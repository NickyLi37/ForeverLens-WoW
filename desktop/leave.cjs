const { app, dialog } = require('electron')

// Saving 1 GB of logs takes about 7 s. A page that needs much longer may never answer.
const patience = 30000

// Asks before the program ends while the page holds something that is not saved. A beforeunload
// handler in the page would keep the window open without a word.
function leaving(win, { label, show, silent }) {
  let logs = 0,
    rulings = false,
    step = 'open',
    // When the page was told to save, as long as it has not answered.
    saving = 0,
    question
  function quit() {
    step = 'quit'
    question?.abort()
    app.quit()
  }
  function stay() {
    step = 'open'
    saving = 0
    question?.abort()
  }
  async function ask() {
    step = 'asking'
    const lost = [
      logs &&
        label(
          logs + ' 份导入的日志',
          logs + (logs === 1 ? ' imported log' : ' imported logs'),
          logs + ' 份匯入的紀錄',
        ),
      rulings && label('判定', 'rulings', '判定'),
    ].filter(Boolean)
    const mine = (question = new AbortController())
    // Logging off or Quit in the Dock's menu can find the window closed or behind the game.
    show()
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      message: label('退出前保存到本机吗？', 'Save on this computer before quitting?', '結束前儲存到本機嗎？'),
      detail: label('还没有保存：', 'Not saved yet: ', '尚未儲存：') + lost.join(label('、', ', ', '、')),
      buttons: [
        label('保存到本机', 'Save', '儲存到本機'),
        label('不保存', 'Don’t Save', '不儲存'),
        label('取消', 'Cancel', '取消'),
      ],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      signal: mine.signal,
    })
    // Saving has ended meanwhile, or the page is gone and with it what the question was about.
    if (step !== 'asking' || question !== mine) return
    if (response === 1) quit()
    else if (response === 0 && !win.isDestroyed()) {
      step = 'saving'
      if (!saving) win.webContents.send('save-and-leave')
      saving = Date.now()
    } else stay()
  }
  return {
    /** Stops a quit or a closing window when there is something to ask. */
    holds(event) {
      if (silent || step === 'quit' || !(logs || rulings)) return false
      if (win.isDestroyed() || win.webContents.isCrashed()) return false
      event.preventDefault()
      if (step === 'open' || (step === 'saving' && Date.now() - saving > patience)) void ask()
      return true
    },
    pending: () => logs > 0 || rulings,
    unsaved(state) {
      logs = Number.isInteger(state?.logs) && state.logs > 0 ? state.logs : 0
      rulings = state?.rulings === true
    },
    /** The page answers whether saving worked. It shows the reason when it did not. */
    leave(saved) {
      if (!saving) return
      if (saved === true) return quit()
      stay()
      show()
    },
    /** Another page takes over. It says what was lost, so it has to be seen. */
    reset() {
      logs = 0
      rulings = false
      if (step !== 'asking' && step !== 'saving') return
      stay()
      show()
    },
  }
}
module.exports = { leaving }
