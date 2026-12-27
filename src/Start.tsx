import { ArrowRight, FileUp, FolderOpen, Gauge, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { quietLog, type DesktopState, type LogRow } from './feed.ts'
import { InstanceArt } from './InstanceBook.tsx'
import type { Report } from './logProblems.ts'
import { logTime } from './RecentLogs.tsx'
import { folder } from './platform.ts'

type View = {
  title?: string
  note?: string
  /** For whoever is about to hand over a log. */
  local?: true
  /** A file or folder, spelled as it is on the disk. */
  path?: string
  /** From 0 to 1 while a log is being read. */
  progress?: number
  action?: [label: string, icon: typeof FileUp, run: () => void]
}

/** The banner of the home page while there is no fight of one's own to show. */
export function StartBanner({
  host,
  rows,
  en,
  hidden,
  open,
  choose,
  rescan,
  setup,
  importLog,
  demo,
}: {
  /** The desktop program, once it has answered. A browser has none. */
  host?: DesktopState
  rows: LogRow[]
  en: boolean
  hidden: boolean
  open: (log: LogRow) => void
  choose: () => void
  rescan: () => void
  /** Opens the settings, where the addon can be installed. */
  setup: () => void
  importLog: () => void
  demo?: () => void
}) {
  const t = (cn: string, us: string) => (en ? us : cn)
  const view = ((): View => {
    const title = t('打开你的战斗日志', 'Open your combat logs')
    const pick: View['action'] = [t('选择日志文件夹', 'Choose log folder'), FolderOpen, choose]
    const again: View['action'] = [t('重新扫描', 'Rescan'), RefreshCw, rescan]
    if (!host)
      return window.lens
        ? {}
        : {
            title,
            note: folder(t('日志在游戏目录的 _forever_\\Logs 里', 'They are in the game folder, under _forever_\\Logs')),
            local: true,
            action: [t('导入日志', 'Import logs'), FileUp, importLog],
          }
    const { info, options } = host
    if (!options.directory)
      return {
        title,
        note: options.keptSettings
          ? t(
              '设置文件读不出来，已恢复默认。请重新选游戏目录里的 _forever_ 文件夹',
              'The settings file could not be read. Pick the _forever_ folder of the game again',
            )
          : t('选游戏目录里的 _forever_ 文件夹', 'Pick the _forever_ folder of the game'),
        local: true,
        action: pick,
      }
    const install: View['action'] =
      options.addon.state === 'missing'
        ? [t('安装插件', 'Install the addon'), Gauge, setup]
        : undefined
    const log = rows.find((r) => r.state === 'reading')
    if (
      log ||
      ['starting', 'reading', 'settling'].includes(info.state) ||
      (info.file && !rows.length)
    )
      return {
        title: t('正在读取', 'Reading'),
        path: hidden ? '' : (log?.file ?? info.file),
        progress: log?.progress ?? (info.total ? info.read / info.total : 0),
      }
    switch (info.state) {
      case 'unmade':
        return {
          title: t('启动一次游戏后会出现日志文件夹', 'The log folder appears once the game has run'),
          action: install,
        }
      case 'missing':
        return {
          title: t('找不到日志文件夹', 'Log folder not found'),
          path: hidden ? '' : options.directory,
          action: pick,
        }
      case 'invalid':
        return {
          title: t('这不是无限服的日志', 'This log is not from WoW Forever'),
          note: t('请从游戏的 _forever_ 文件夹里选。', 'Pick the one in the _forever_ folder.'),
          action: pick,
        }
      case 'newer':
        return {
          title: t('这个版本的日志还读不了', 'This log version is not supported yet'),
          note: t('请更新无限战纪。', 'Please update ForeverLens.'),
        }
      case 'older':
        return { title: t('最新日志的版本太旧，读不了', 'The version of the newest log is too old') }
      case 'headless':
        return {
          title: t('最新日志的开头缺失，读不了', 'The beginning of the newest log is missing'),
          action: again,
        }
      case 'oversize':
        return { title: t('最新的日志已经损坏', 'The newest log is damaged'), action: again }
      case 'blocked':
      case 'error':
        return { title: t('日志暂时读不了', 'The log cannot be read right now'), action: again }
    }
    if (!rows.length)
      return { title: t('文件夹里还没有日志', 'No logs in this folder yet'), action: install }
    if (info.state === 'held')
      return {
        title: t('首领战记录中', 'A boss fight is being recorded'),
        note: t(
          '游戏还没写完这一场，剩下的一写到就显示',
          'The game has not written the rest of it yet. It shows as soon as it is there',
        ),
      }
    const quiet = quietLog(rows)
    const next = quiet ? quiet.next : rows.find((r) => r.state === 'new')
    return {
      title: quiet
        ? t('最新的日志还没有首领战', 'No boss fight in the newest log yet')
        : rows.some((r) => r.engaged)
          ? t('首领战记录中', 'A boss fight is being recorded')
          : t('还没有打开日志', 'No log is open'),
      action: next && [t('读取 ', 'Load ') + logTime(next), ArrowRight, () => open(next)],
    }
  })()
  const { title, note, local, path, progress, action } = view
  const reading = progress !== undefined
  const Icon = action?.[1]
  return (
    <section className="home-current home-start" aria-label={title} aria-busy={reading || !title}>
      <InstanceArt zone="海加尔峰" wide />
      <div className="current-title">
        <h1>{title}</h1>
        {(note || path || reading) && (
          <div>
            {note && <span>{note}</span>}
            {path && <span data-raw>{path}</span>}
            {reading && <span>{Math.floor(progress * 100) + '%'}</span>}
          </div>
        )}
        {local && <p>{t('日志只在这台电脑上解析', 'Logs are read on this computer only')}</p>}
      </div>
      <div className="current-actions">
        {action && Icon && (
          <button className="start-action" onClick={action[2]}>
            <Icon />
            {action[0]}
          </button>
        )}
        {demo && title && !reading && (
          <button className="home-resume home-demo" onClick={demo}>
            {t('先看演示', 'Try the demo')}
          </button>
        )}
      </div>
      {reading && <i className="start-progress" style={{ width: progress * 100 + '%' }} />}
    </section>
  )
}

export function loaded(logs: number, pulls: number, en: boolean) {
  if (!en) return '已读取 ' + logs + ' 份日志，' + pulls + ' 次首领战。'
  const count = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's')
  return 'Loaded ' + count(logs, 'log') + ', ' + count(pulls, 'boss pull') + '.'
}
/** An import at work: which log, and how much of it is read. */
export function ReadingLog(props: { title: string; file: string; part: number; hidden: boolean }) {
  const percent = Math.round(props.part * 100)
  return (
    <div className="reading-log">
      <span>{props.title}</span>
      <b>{percent + '%'}</b>
      {!props.hidden && <small data-raw>{props.file}</small>}
      <i role="progressbar" aria-label={props.title} aria-valuenow={percent}>
        <i style={{ width: percent + '%' }} />
      </i>
    </div>
  )
}
/** What came of an import when something needs a look. It stays until it is closed. */
export function ImportReport({
  report,
  en,
  hidden,
  close,
}: {
  report: Report
  en: boolean
  hidden: boolean
  close: () => void
}) {
  return (
    <section className="import-report" role="alert">
      <TriangleAlert />
      <div>
        {report.logs > 0 && <strong>{loaded(report.logs, report.pulls, en)}</strong>}
        <ul>
          {report.lines.map(({ file, text }, i) => (
            <li key={i}>
              <b data-raw={!hidden || undefined}>
                {hidden ? (en ? 'Log ' + (i + 1) : '第 ' + (i + 1) + ' 份日志') : file}
              </b>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </div>
      <button title={en ? 'Dismiss' : '关闭提示'} onClick={close}>
        <X />
      </button>
    </section>
  )
}
