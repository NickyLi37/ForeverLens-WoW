import { useState, useSyncExternalStore } from 'react'
import { ArrowDownToLine, CircleAlert, CircleCheck, Download, FileCheck2, Pause, RefreshCw, RotateCw, X } from 'lucide-react'
import { hostError } from './locale.ts'
import { OtherSource } from './Reference.tsx'

// Only the live bar and the settings dialog need download progress. Opening settings
// should show the same snapshot immediately, without re-rendering the whole replay.
type Host = NonNullable<Window['lens']>
export function watched<T>(
  ask: (api: Host) => Promise<T | null> | undefined,
  listen: (api: Host, receive: (state: T) => void) => () => void,
) {
  let state: T | null = null
  let stop: (() => void) | undefined
  const listeners = new Set<() => void>()
  function publish(next: T | null) {
    state = next
    for (const notify of listeners) notify()
  }
  function subscribe(notify: () => void) {
    const api = window.lens
    const first = api && !listeners.size ? ask(api) : undefined
    if (!api || (!first && !listeners.size)) return () => {}
    listeners.add(notify)
    if (first) {
      const unsubscribe = listen(api, publish)
      stop = unsubscribe
      void first.then((initial) => {
        if (stop === unsubscribe && !state) publish(initial)
      }, () => {})
    }
    return () => {
      listeners.delete(notify)
      if (!listeners.size) {
        stop?.()
        stop = undefined
        state = null
      }
    }
  }
  const read = () => state
  return () => useSyncExternalStore(subscribe, read)
}
export const useUpdate = watched<UpdateState>(
  (api) => api.updateStatus?.(),
  (api, receive) => api.onUpdate(receive),
)

export const percent = ({ size, received = 0 }: { size?: number; received?: number }) => size ? Math.floor(100 * received / size) : 0
export const mb = (bytes: number) => (bytes / 1_000_000).toFixed(1) + ' MB'

const isReady = ({ phase, ready }: UpdateState) => phase === 'ready' || !!ready
const isInterrupted = ({ phase, version, received }: UpdateState) =>
  (phase === 'error' && !!version) || (phase === 'available' && !!received)
/** Is there something for the player to do about the program? `hint` is the version that the addon names. */
export const hasUpdate = (update: UpdateState, hint?: string) =>
  ['available', 'downloading'].includes(update.phase) || isReady(update) || isInterrupted(update) ||
  (!!hint && !update.version)

export function UpdateButton({ update, hint, open, en }: {
  update: UpdateState
  hint?: string
  open: () => void
  en: boolean
}) {
  const { phase, version } = update
  const ready = isReady(update)
  const interrupted = isInterrupted(update)
  const localHint = !!hint && !version
  const active = hasUpdate(update, hint)
  const name = en ? 'Desktop updates' : '桌面端更新'
  const label = ready ? (en ? 'Ready to install' : '可安装更新')
    : phase === 'downloading' ? (en ? 'Downloading ' : '下载中 ') + percent(update) + '%'
    : interrupted ? (en ? 'Update incomplete' : '更新未完成')
    : phase === 'available' ? (en ? 'Update to v' : '可更新至 v') + version
    : localHint ? (en ? 'New version ' : '有新版本 ') + hint
    : name
  return (
    <button
      className={'desktop-update' + (active ? ' active' : '') + (localHint ? ' new-version' : '')}
      aria-haspopup="dialog"
      aria-label={active ? name + ' · ' + label : name}
      title={active ? name + ' · ' + label : name}
      onClick={open}
    >
      {ready ? <CircleCheck /> : interrupted ? <CircleAlert /> : <ArrowDownToLine />}
      <span>{label}</span>
    </button>
  )
}

export function UpdateControls({ update, en }: { update: UpdateState; en: boolean }) {
  const t = (cn: string, us: string) => en ? us : cn
  const { phase, mode, version, size, received = 0, waiting, error } = update
  const ready = phase === 'ready' || !!update.ready
  const [failure, fail] = useState('')
  const [sending, setSending] = useState(false)
  const checking = phase === 'checking'
  const downloading = phase === 'downloading'
  const verifying = phase === 'verifying'
  const installing = phase === 'installing'
  const busy = checking || downloading || verifying || installing
  const retry = phase === 'error'
  const download = !!version && !ready && !busy && phase !== 'current'
  const message = {
    network: received
      ? t('连接断了，已下载的部分还在。', 'The connection was lost. What has been downloaded is kept.')
      : t('连接失败，请检查网络后重试。', 'Check your connection and try again.'),
    unavailable: t('暂时无法获取更新，请稍后重试或打开发布页。', 'Updates are unavailable. Try later or open the release page.'),
    integrity: t('更新校验失败，已停止安装。请重新检查更新。', 'Verification failed. Installation blocked. Check for updates again.'),
    disk: t('无法保存更新，请检查磁盘空间和写入权限。', 'Check free space and write permissions.'),
    install: t('无法启动安装程序，请重试或打开发布页。', 'Could not start the installer. Retry or open the release page.'),
    unsaved: t('请先保存日志和判定，再安装更新。', 'Save your logs and rulings before installing.'),
    busy: t('请等当前操作结束，或暂停日志监控后再安装。', 'Wait for the current task to finish or pause log monitoring before installing.'),
    mismatch: t('这个文件和发布清单对不上，不能安装。请重新下载。', 'This file is not the one that was released, so it cannot be installed. Download it again.'),
    unlisted: t(
      '没找到这个安装包的发布清单，没法核对。把同一处的 ForeverLens-windows-x64.json 也下载到安装包旁边，再选一次。',
      'The release list of this installer was not found, so it cannot be checked. Put ForeverLens-windows-x64.json from the same place beside it and pick it again.',
    ),
    old: t('这个安装包不比现在的版本新。', 'This installer is not newer than the version you have.'),
  }
  const status = {
    idle: '',
    checking: t('正在检查更新…', 'Checking for updates…'),
    ahead: t('当前版本高于 GitHub 最新正式版 v', 'This build is newer than the latest GitHub release v') + update.published,
    current: t('已是最新版本', 'Up to date'),
    available: error
      ? t('未能确认最新版本。', 'Could not check for newer versions.')
      : received ? '' : t('发现新版本', 'Update available'),
    downloading: waiting ? t('连接断了，正在重连…', 'Connection lost. Reconnecting…') : t('正在下载', 'Downloading'),
    verifying: t('正在校验安装包…', 'Checking the installer…'),
    ready: error
      ? t('未能确认最新版本。已下载的版本通过了校验，可离线安装。', 'Could not check for newer versions. The verified download is available offline.')
      : t('已通过校验，可以安装', 'Verified and ready to install'),
    installing: t('正在启动安装程序…', 'Starting the installer…'),
    error: message[error || 'unavailable'],
  }
  async function act(action: UpdateAction) {
    setSending(true)
    fail('')
    try {
      await window.lens!.updateAction(action)
    } catch (e) {
      fail(hostError(e))
    } finally {
      setSending(false)
    }
  }
  return (
    <>
      <label className="key-control">
        <span>{t('更新方式', 'Update preference')}</span>
        <select
          id="update-mode"
          value={mode}
          disabled={sending || busy}
          onChange={(e) => act(e.target.value as UpdateState['mode'])}
        >
          <option value="manual">{t('仅手动检查', 'Manual only')}</option>
          <option value="notify">{t('自动检查并提醒', 'Check and notify')}</option>
          <option value="auto">{t('自动检查并下载', 'Auto-download')}</option>
        </select>
      </label>
      <p>
        {mode === 'manual'
          ? t('只在你检查更新、下载或核对安装包时连接 GitHub。', 'Connects to GitHub only when you check, download or pick an installer.')
          : t('启动时检查 GitHub，持续运行时每天检查一次。', 'Checks GitHub at startup and daily while running.')}
        {t('由你决定何时重启安装，游戏插件保持不变。', ' You choose when to restart and install. Your WoW addons stay unchanged.')}
      </p>
      <div role="status">
        {version && <strong>v{version}{size ? ' · ' + mb(size) : ''}</strong>}
        {(failure || status[phase]) && (
          <p className={failure || retry || waiting ? 'warn-status' : ''}>{failure || status[phase]}</p>
        )}
      </div>
      {!en && retry && (error === 'network' || error === 'unavailable') && <OtherSource />}
      {(downloading || (download && received > 0)) && (
        <div className="update-progress">
          <progress value={received} max={size} aria-label={t('下载进度', 'Download progress')} />
          {mb(received)} · {percent(update)}%
        </div>
      )}
      {!installing && !verifying && (
        <div className="update-actions">
          {checking && (
            <button className="detect-path" data-update="cancel" disabled={sending} onClick={() => act('cancel')}>
              <X /> {t('取消', 'Cancel')}
            </button>
          )}
          {downloading && (
            <button className="detect-path" data-update="cancel" disabled={sending} onClick={() => act('cancel')}>
              <Pause /> {t('暂停', 'Pause')}
            </button>
          )}
          {ready && !busy && (
            <button
              className="gold"
              data-update="install"
              disabled={sending}
              onKeyDown={(e) => e.repeat && e.preventDefault()}
              onClick={(e) => e.detail < 2 && act('install')}
            >
              <RotateCw /> {t('重启桌面端并安装', 'Restart app and install')}
            </button>
          )}
          {download && (
            <button className="gold" data-update="download" disabled={sending} onClick={() => act('download')}>
              <Download />
              {received
                ? t('继续下载', 'Continue')
                : retry ? t('重新下载', 'Retry download') : t('下载更新', 'Download update')}
            </button>
          )}
          {!checking && !downloading && (
            <>
              <button className={ready || download ? 'detect-path' : 'gold'} data-update="check" disabled={sending} onClick={() => act('check')}>
                <RefreshCw /> {retry ? t('重新检查更新', 'Check again') : t('检查更新', 'Check for updates')}
              </button>
              <button className="detect-path" data-update="choose" disabled={sending} onClick={() => act('choose')}>
                <FileCheck2 /> {t('选择已下载的安装包', 'Pick a downloaded installer')}
              </button>
            </>
          )}
        </div>
      )}
    </>
  )
}
