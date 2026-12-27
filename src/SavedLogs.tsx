import { useState } from 'react'
import { ChevronRight, HardDrive } from 'lucide-react'
import { dayOf } from './analysis.ts'
import { storage } from './platform.ts'
import type { SavedLog } from './vault.ts'

/** Leads to the logs that the start has left closed. A list without them looks like a loss. */
export function MoreSaved({ logs, open, en }: { logs: SavedLog[]; open: () => void; en: boolean }) {
  const { length } = logs
  if (!length) return null
  return (
    <button className="home-link more-saved" onClick={open}>
      {en ? length + (length === 1 ? ' more saved log' : ' more saved logs') : '另有 ' + length + ' 份存档'}
      <ChevronRight />
    </button>
  )
}

const everything = Symbol()
export function SavedLogs({
  logs,
  open,
  remove,
  hidden,
  en,
}: {
  /** Missing when the archive cannot be opened. */
  logs?: SavedLog[]
  open: (file: string) => Promise<void>
  /** One log, or all of them. */
  remove: (file?: string) => Promise<void>
  hidden: boolean
  en: boolean
}) {
  const [asked, ask] = useState<string | typeof everything>()
  // The log that is being opened, or that something is being removed.
  const [busy, working] = useState<string | true>()
  const button = (what: string | typeof everything, label: string, name: string) => (
    <button
      className={'detect-path' + (asked === what ? ' warn-status' : '')}
      aria-label={asked === what ? undefined : name}
      disabled={!!busy}
      onKeyDown={(e) => e.repeat && e.preventDefault()}
      onClick={async (e) => {
        // The second half of a double click must not answer the question.
        if (e.detail > 1) return
        if (asked !== what) return ask(what)
        working(true)
        await remove(what === everything ? undefined : what)
        working(undefined)
        ask(undefined)
      }}
      onBlur={() => !busy && ask(undefined)}
    >
      {asked === what ? (en ? 'Confirm' : '确认' + label) : label}
    </button>
  )
  const newest = [...(logs ?? [])].sort((a, b) => b.started.localeCompare(a.started))
  return (
    <section className="saved-logs" id="saved-options" tabIndex={-1}>
      <div className="ctrl-heading">
        <HardDrive />
        {en ? 'Local archive' : '本机存档'}
        {newest.length > 0 && (
          <b className="idle">{storage(newest.reduce((sum, log) => sum + log.size, 0))}</b>
        )}
      </div>
      {newest.length ? (
        <>
          <ul>
            {newest.map((log) => {
              // An archive of 1.0.2 or earlier has no entry for each log.
              const day = log.started
                ? dayOf(log.started) + ' ' + log.started.slice(11, 16)
                : en
                  ? 'Archive of an older version'
                  : '旧版存档'
              const count = log.fights + (en ? (log.fights === 1 ? ' fight' : ' fights') : ' 场')
              const from =
                log.app === __APP_VERSION__ || !log.started
                  ? ''
                  : en
                    ? ', saved by ' + log.app
                    : '，由 ' + log.app + ' 保存'
              const status =
                log.unread === 'newer'
                  ? (en ? 'needs ' : '需更新到 ') + log.app
                  : log.unread
                    ? (en ? 'unreadable' : '读不出来') + from
                    : !!log.started && count
              return (
                <li key={log.file} title={hidden ? undefined : log.file}>
                  <time>{day}</time>
                  <span className={log.unread === 'broken' ? 'warn-status' : undefined}>
                    {status}
                  </span>
                  <span>{storage(log.size)}</span>
                  {log.started && !log.unread && (
                    <button
                      className="detect-path"
                      aria-label={(en ? 'Open ' : '打开 ') + day}
                      disabled={!!busy}
                      onClick={async () => {
                        working(log.file)
                        await open(log.file)
                        working(undefined)
                      }}
                    >
                      {busy === log.file ? (en ? 'Opening…' : '正在打开') : en ? 'Open' : '打开'}
                    </button>
                  )}
                  {button(log.file, en ? 'Remove' : '移除', (en ? 'Remove ' : '移除 ') + day)}
                </li>
              )
            })}
          </ul>
          {button(everything, en ? 'Remove all' : '清除全部', en ? 'Remove all' : '清除全部')}
        </>
      ) : (
        <p>
          {logs
            ? en ? 'Nothing is saved.' : '还没有存档'
            : en ? 'The saved logs cannot be opened.' : '存档打不开'}
        </p>
      )}
    </section>
  )
}
