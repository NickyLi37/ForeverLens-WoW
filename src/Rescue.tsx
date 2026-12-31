import { Component, useEffect, useState, type ReactNode } from 'react'
import { Check, ClipboardCopy, RotateCcw, TriangleAlert, X } from 'lucide-react'
import { currentLocale, hostError, theme } from './locale.ts'
import { diagnostics } from './diagnostics.ts'
import { reason, watchErrors } from './reason.ts'
import { ProjectLinks } from './Reference.tsx'
import { forget, type SavedLog } from './vault.ts'

/** How often the page has crashed in a row, and whether unsaved work went with it. */
export type Crash = {
  count: number
  memory: boolean
  lost: boolean
  /** Newer guide data were in use when it failed. They wait for the next start, or were given up. */
  data?: 'waiting' | 'refused'
}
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
const ownData = {
  waiting: ['攻略数据暂时改用自带的。', 'The built-in guide data are in use for now.'],
  refused: ['攻略数据已改回自带的。', 'It is back to the built-in guide data.'],
}
/** Why the page starts again, in one line. */
export function setback(
  cause: keyof typeof causes,
  result: keyof typeof results,
  lost = false,
  data?: Crash['data'],
): string {
  const en = +(currentLocale() === 'en')
  return [causes[cause][en] + results[result][en], lost && gone[en], data && ownData[data][en]]
    .filter(Boolean)
    .join(['', ' '][en])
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
async function diagnosticText() {
  const api = window.lens!
  const look = {
    locale: currentLocale(),
    light: theme(),
    masked: localStorage.getItem('foreverlens.masked') === 'true',
    width: innerWidth,
    height: innerHeight,
    ratio: devicePixelRatio,
  }
  const [host, computer, update] = await Promise.all([
    api.desktop(), api.diagnostics(), api.updateStatus(),
  ])
  return diagnostics(host, computer, update, look)
}

/** What a problem report needs, for the clipboard. Nothing sends it anywhere. */
export function Diagnostics(props: {
  en: boolean
  /** When the last error happened, or empty. Left out where one has just happened. */
  last?: string
  fail: (text: string) => void
  children?: ReactNode
}) {
  const { en, last, fail, children } = props
  const [copied, mark] = useState(false)
  const [preview, show] = useState<string>()
  const [opened, expand] = useState(false)
  const locale = currentLocale()
  useEffect(() => {
    if (!opened) return
    let here = true
    show(undefined)
    diagnosticText().then(
      (text) => here && show(text),
      () => here && show(''),
    )
    return () => { here = false }
  }, [opened, locale])
  const copy = async () => {
    try {
      // An error can arrive while the player is reading. Copy exactly what was previewed.
      await navigator.clipboard.writeText(opened && preview ? preview : await diagnosticText())
      mark(true)
      setTimeout(() => mark(false), 2100)
    } catch {
      fail(en ? 'Could not copy.' : '没能复制。')
    }
  }
  return (
    <div className="diagnostics">
      <p>
        {last && (en ? 'Last error ' : '最近一次出错 ') + last + (en ? '. ' : '。')}
        {en ? 'Diagnostics hold no names and no log lines.' : '诊断信息不含角色名和日志内容。'}
      </p>
      <div className="project-links">
        <button className="detect-path" disabled={opened && !preview} onClick={copy}>
          {copied ? <Check /> : <ClipboardCopy />}
          {copied ? (en ? 'Copied' : '已复制') : en ? 'Copy diagnostics' : '复制诊断信息'}
        </button>
        {children}
        {last !== '' && (
          <button
            className="detect-path"
            onClick={() => window.lens!.openFile('errors').catch((e) => fail(hostError(e)))}
          >
            {en ? 'Open error record' : '打开错误记录'}
          </button>
        )}
      </div>
      <details onToggle={(e) => expand(e.currentTarget.open)}>
        <summary>{en ? 'Preview diagnostics' : '预览诊断信息'}</summary>
        {opened && (
          <pre tabIndex={0}>{preview === '' ? (en ? 'Could not load preview.' : '无法预览。') : preview ?? '…'}</pre>
        )}
      </details>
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
      {window.lens && <Diagnostics en={en} fail={tell} />}
      <ProjectLinks en={en} />
    </main>
  )
}
