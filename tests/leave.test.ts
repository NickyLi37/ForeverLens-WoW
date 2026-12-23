import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)

const [save, discard, cancel] = [0, 1, 2]
/** The quit logic with stand-ins for the program, its window and the system's questions. */
function program(t: TestContext) {
  const log: string[] = []
  const questions: { answer: (n: number) => Promise<void>; signal: AbortSignal }[] = []
  const app = {
    quit: () => void log.push(leave.holds({ preventDefault() {} }) ? 'held' : 'quit'),
  }
  const win = {
    isDestroyed: () => false,
    webContents: { isCrashed: () => false, send: (name: string) => log.push(name) },
  }
  const dialog = {
    showMessageBox: (parent: typeof win, { signal, cancelId }: any) =>
      new Promise((resolve) => {
        assert.equal(parent, win)
        log.push('question')
        signal.addEventListener('abort', () => resolve({ response: cancelId }))
        const answer = async (response: number) => {
          resolve({ response })
          await new Promise(setImmediate)
        }
        questions.push({ answer, signal })
      }),
  }
  const id = require.resolve('electron')
  require.cache[id] = { exports: { app, dialog } } as NodeJS.Module
  delete require.cache[require.resolve('../desktop/leave.cjs')]
  t.after(() => delete require.cache[id])
  const leave = require('../desktop/leave.cjs').leaving(win, {
    label: (cn: string) => cn,
    show: () => log.push('show'),
    silent: false,
  })
  leave.unsaved({ logs: 1, rulings: false })
  return { log, questions, app, leave }
}

test('退出时先把窗口叫到前面再问，存的时候再按不会重复问，存完就退出', async (t) => {
  const { log, questions, app, leave } = program(t)
  app.quit()
  app.quit()
  await questions[0].answer(save)
  app.quit()
  leave.leave(true)
  assert.deepEqual(log, ['show', 'question', 'held', 'held', 'save-and-leave', 'held', 'quit'])
})

test('取消就留下，下次再问，不保存就退出', async (t) => {
  const { log, questions, app, leave } = program(t)
  app.quit()
  await questions[0].answer(cancel)
  // The page was not told to save, so its word does not count.
  leave.leave(true)
  app.quit()
  await questions[1].answer(discard)
  assert.deepEqual(log, ['show', 'question', 'held', 'show', 'question', 'held', 'quit'])
})

test('没存成就留下，窗口给出原因', async (t) => {
  const { log, questions, app, leave } = program(t)
  app.quit()
  await questions[0].answer(save)
  leave.leave(false)
  assert.deepEqual(log.slice(-2), ['save-and-leave', 'show'])
  app.quit()
  assert.equal(questions.length, 2)
})

test('很久没有存完时可以再问，存完后问题自己关掉，选了取消就留下', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 })
  for (const answer of [undefined, cancel]) {
    const { log, questions, app, leave } = program(t)
    app.quit()
    await questions[0].answer(save)
    t.mock.timers.setTime(Date.now() + 31000)
    app.quit()
    assert.equal(questions.length, 2)
    if (answer) await questions[1].answer(answer)
    leave.leave(true)
    assert.ok(questions[1].signal.aborted)
    assert.equal(log.at(-1), answer ? 'held' : 'quit')
    assert.equal(log.filter((x) => x === 'save-and-leave').length, 1)
  }
})

test('问的时候页面崩溃，问题作废，不会存下换上来的演示数据', async (t) => {
  const { log, questions, app, leave } = program(t)
  app.quit()
  leave.reset()
  assert.ok(questions[0].signal.aborted)
  await questions[0].answer(save)
  assert.deepEqual(log, ['show', 'question', 'held', 'show'])
  app.quit()
  assert.equal(log.at(-1), 'quit')
})
