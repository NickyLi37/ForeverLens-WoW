import { Component, useEffect, useState, type ReactNode } from 'react'
import { Check, ClipboardCopy, RotateCcw, TriangleAlert, X } from 'lucide-react'
import { currentLocale, hostError } from './locale.ts'
import { reason, watchErrors } from './reason.ts'
import { ProjectLinks } from './Reference.tsx'
import { forget, type SavedLog } from './vault.ts'

/** How often the page has crashed in a row, and whether unsaved work went with it. */
export type Crash = { count: number; memory: boolean; lost: boolean }
const causes = {
  memory: ['内存不足', 'The page ran out of memory'],
  crash: ['页面崩溃', 'The page crashed'],
  error: ['页面出错', 'The page failed'],
}
const results = {
  opened: ['，已重新打开。', ' and was opened again.'],
  home: ['，已回到主页。', '. This is the home page.'],
  without: ['，这次没有载入存档。', ', so the saved logs were left out.'],
}
const gone = ['没有保存的内容丢了。', 'What was not saved is gone.']
/** Why the page starts again, in one line. */
export function setback(
  cause: keyof typeof causes,
  result: keyof typeof results,
  lost = false,
): string {
  const en = +(currentLocale() === 'en')
  return causes[cause][en] + results[result][en] + (lost ? ['', ' '][en] + gone[en] : '')
}

/** Which saved logs could not be read at the start, and what helps. */
export function unreadable(logs: SavedLog[]): string {
  const en = currentLocale() === 'en'
  const count = (why: SavedLog['unread']) => logs.filter((log) => log.unread === why).length
  const [broken, newer] = [count('broken'), count('newer')]
  const many = (n: number, one: string, more: string) => n + (n === 1 ? one : more)
  return [
    broken &&
      (en
        ? many(broken, ' saved log', ' saved logs') +
          ' cannot be read and can be removed in the settings.'
        : broken + ' 份存档读不出来，可在设置里移除。'),
    newer &&
      (en
        ? many(newer, ' saved log comes', ' saved logs come') +
          ' from a newer version. Update ForeverLens.'
        : newer + ' 份存档来自较新的版本，请更新无限战纪。'),
  ]
    .filter(Boolean)
    .join(en ? ' ' : '')
}

const record = watchErrors((error) => void window.lens?.noteError(error).catch(() => {}))
export class Boundary extends Component<{ failed: () => void; children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    record(error)
    this.props.failed()
  }
  render() {
    return !this.state.failed && this.props.children
  }
}

function ClearArchive({ en, clear }: { en: boolean; clear: () => void }) {
  const [asked, ask] = useState(false)
  return (
    <button
      className={asked ? 'warn-status' : undefined}
      // Neither a held Enter nor the second half of a double click may answer the question.
      onKeyDown={(e) => e.repeat && e.preventDefault()}
      onClick={(e) => e.detail < 2 && (asked ? clear() : ask(true))}
      onBlur={() => ask(false)}
    >
      {asked ? (en ? 'Confirm' : '确认清除') : en ? 'Clear saved logs' : '清除存档'}
    </button>
  )
}
/** The way to the errors that the desktop program has written down. Nothing else sends them on. */
export function ErrorRecord(props: { en: boolean; last?: string; fail: (text: string) => void }) {
  const { en, last, fail } = props
  const [copied, mark] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(await window.lens!.errorRecord())
      mark(true)
      setTimeout(() => mark(false), 2100)
    } catch {
      fail(en ? 'Could not copy. Open the record instead.' : '没能复制，请改用「打开」。')
    }
  }
  return (
    <div className="desktop-row error-record">
      <span>
        {en ? 'Error record' : '错误记录'}
        <small>
          {last && (en ? 'Last error ' : '最近一次 ') + last + (en ? '. ' : '。')}
          {en
            ? 'Only on this computer, without names or log lines.'
            : '只存在这台电脑上，不含角色名和日志内容。'}
        </small>
      </span>
      <button className="detect-path" onClick={copy}>
        {copied ? <Check /> : <ClipboardCopy />}
        {copied ? (en ? 'Copied' : '已复制') : en ? 'Copy' : '复制'}
      </button>
      <button
        className="detect-path"
        onClick={() => window.lens!.openFile('errors').catch((e) => fail(hostError(e)))}
      >
        {en ? 'Open' : '打开'}
      </button>
    </div>
  )
}
/** The message after a start without the archive. */
export function LeftOut(props: { text: string; en: boolean; clear: () => void; close: () => void }) {
  const { text, en, clear, close } = props
  return (
    <div className="message left-out">
      <TriangleAlert />
      <span>{text}</span>
      <ClearArchive en={en} clear={clear} />
      <button className="square" title={en ? 'Dismiss' : '关闭提示'} onClick={close}>
        <X />
      </button>
    </div>
  )
}
/** Stands in for the app when it cannot be shown at all. `lost` tells of unsaved work. */
export function Stopped({ lost }: { lost: boolean }) {
  const en = currentLocale() === 'en'
  const [problem, tell] = useState(lost ? gone[+en] : '')
  // Nothing can be saved from here, so quitting need not ask.
  useEffect(() => void window.lens?.unsaved({ logs: 0, rulings: false }), [])
  const clear = () =>
    forget().then(
      () => location.reload(),
      (e) => tell((en ? 'Not removed. ' : '没有清除。') + reason(e, en)),
    )
  return (
    <main className="stopped">
      <TriangleAlert />
      <h1>{en ? 'The page failed' : '页面出错了'}</h1>
      <div>
        <button className="gold" onClick={() => location.reload()}>
          <RotateCcw />
          {en ? 'Open again' : '重新打开'}
        </button>
        {window.lens && <ClearArchive en={en} clear={clear} />}
      </div>
      <p role="status">{problem}</p>
      {window.lens && <ErrorRecord en={en} fail={tell} />}
      <ProjectLinks en={en} />
    </main>
  )
}
