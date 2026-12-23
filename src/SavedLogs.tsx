import { useState } from 'react'
import { HardDrive } from 'lucide-react'
import { dayOf } from './analysis.ts'
import type { SavedLog } from './vault.ts'

const everything = Symbol()
export function SavedLogs({
  logs,
  remove,
  hidden,
  en,
}: {
  /** Missing when the archive cannot be opened. */
  logs?: SavedLog[]
  /** One log, or all of them. */
  remove: (file?: string) => Promise<void>
  hidden: boolean
  en: boolean
}) {
  const [asked, ask] = useState<string | typeof everything>()
  const [busy, working] = useState(false)
  const amount = (bytes: number) =>
    bytes < 1048576
      ? Math.ceil(bytes / 1024) + ' KB'
      : (bytes / 1048576).toFixed(bytes < 104857600 ? 1 : 0) + ' MB'
  const button = (what: string | typeof everything, label: string, name: string) => (
    <button
      className={'detect-path' + (asked === what ? ' warn-status' : '')}
      aria-label={asked === what ? undefined : name}
      disabled={busy}
      onKeyDown={(e) => e.repeat && e.preventDefault()}
      onClick={async (e) => {
        // The second half of a double click must not answer the question.
        if (e.detail > 1) return
        if (asked !== what) return ask(what)
        working(true)
        await remove(what === everything ? undefined : what)
        working(false)
        ask(undefined)
      }}
      onBlur={() => !busy && ask(undefined)}
    >
      {asked === what ? (en ? 'Confirm' : '确认' + label) : label}
    </button>
  )
  const newest = [...(logs ?? [])].sort((a, b) => b.started.localeCompare(a.started))
  return (
    <section className="saved-logs">
      <div className="ctrl-heading">
        <HardDrive />
        {en ? 'Local archive' : '本机存档'}
        {newest.length > 0 && (
          <b className="idle">{amount(newest.reduce((sum, log) => sum + log.size, 0))}</b>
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
                  <span>{amount(log.size)}</span>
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
