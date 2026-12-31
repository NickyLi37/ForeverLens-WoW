import { ArrowRight, Check, Radio, RotateCcw, ScrollText, TriangleAlert } from 'lucide-react'
import type { LogFile, LogRow, quietLog } from './feed.ts'

const two = (n: number) => String(n).padStart(2, '0')
/** When a log was begun, by its name, or else when it was last written. */
export function logTime({ file, changed }: LogFile) {
  const name = /-(\d\d)(\d\d)\d\d_(\d\d)(\d\d)\d\d\./.exec(file)
  if (name) return `${name[1]}/${name[2]} ${name[3]}:${name[4]}`
  const d = new Date(changed)
  return `${two(d.getMonth() + 1)}/${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}
export function logSize(bytes: number) {
  const mb = bytes / 1048576
  if (mb >= 1000) return (mb / 1024).toFixed(1) + ' GB'
  return mb >= 1 ? Math.round(mb) + ' MB' : Math.ceil(bytes / 1024) + ' KB'
}

/** Stands above the numbers of an evening when these logs of it could not be read. */
export function LostLogs({ logs, again, en }: {
  logs: LogFile[]
  /** Missing where another try would not help. */
  again?: () => void
  en: boolean
}) {
  const times = logs.map(logTime).join(en ? ', ' : '、')
  return (
    <p className="night-rest night-lost" role="status">
      <TriangleAlert />
      {en
        ? `The log${logs.length > 1 ? 's' : ''} from ${times} cannot be read, so these numbers are incomplete`
        : times + ' 的日志读不了，数字不全'}
      {again && (
        <button className="more" onClick={again}>
          <RotateCcw />
          {en ? 'Read again' : '再读一次'}
        </button>
      )}
    </p>
  )
}

/** The newest logs of the chosen folder. A click reads one, or shows one that is read. */
export function RecentLogs({
  rows,
  quiet,
  more,
  current,
  open,
  en,
  hidden,
}: {
  rows: LogRow[]
  quiet: ReturnType<typeof quietLog>
  /** The way to saved logs that are not open. */
  more?: React.ReactNode
  current?: string
  open: (log: LogRow) => void
  en: boolean
  hidden: boolean
}) {
  const mark = (r: LogRow) => {
    if (r.state === 'reading') return <span>{Math.round(r.progress * 100) + '%'}</span>
    if (r.state === 'failed') return <span>{en ? 'Unreadable' : '读不了'}</span>
    if (r.followed)
      return (
        <span>
          <Radio />
          {en ? 'Live' : '监控中'}
        </span>
      )
    if (r.state === 'new') return <span>{en ? 'Load' : '读取'}</span>
    return (
      <span>
        <Check />
        <b className="sr-only">{en ? 'Loaded' : '已读取'}</b>
      </span>
    )
  }
  const found = (r: LogRow) =>
    r.bosses
      ? en
        ? r.bosses + (r.bosses > 1 ? ' boss pulls' : ' boss pull')
        : r.bosses + ' 次首领战'
      : en
        ? 'no boss fight'
        : '没有首领战'
  return (
    <section className="home-logs" aria-labelledby="logs-head">
      <div className="home-heading">
        <h2 id="logs-head">
          <ScrollText />
          {en ? 'Recent logs' : '最近日志'}
        </h2>
        {quiet && (
          <span className="home-meta">
            {rows[0].followed
              ? en
                ? 'No boss fight in the newest log yet'
                : '最新的日志还没有首领战'
              : en
                ? 'No boss fight in the newest log'
                : '最新的日志没有首领战'}
          </span>
        )}
        {quiet?.next && (
          <button className="home-link home-previous-log" onClick={() => open(quiet.next!)}>
            {(en ? 'Load ' : '读取 ') + logTime(quiet.next)}
            <ArrowRight />
          </button>
        )}
        {more}
      </div>
      <div className="home-log-list">
        {rows.map((r) => (
          <button
            className="home-log fl-pick"
            key={r.file}
            data-log={r.file}
            data-state={r.state}
            data-followed={r.followed}
            aria-current={r.file === current ? 'true' : undefined}
            aria-busy={r.state === 'reading'}
            title={hidden ? undefined : r.file}
            onClick={() => open(r)}
          >
            <time>{logTime(r)}</time>
            {mark(r)}
            <small>
              {logSize(r.size)}
              {(r.bosses || (r.bosses === 0 && r.state === 'read' && !r.engaged)) &&
                ' · ' + found(r)}
            </small>
            {r.state === 'reading' && <i style={{ width: r.progress * 100 + '%' }} />}
          </button>
        ))}
      </div>
    </section>
  )
}
