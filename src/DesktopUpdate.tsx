import { useState, useSyncExternalStore } from 'react'
import { ArrowDownToLine, CircleAlert, CircleCheck, Download, RefreshCw, RotateCw, X } from 'lucide-react'
import { hostError } from './locale.ts'

// Only the live bar and the settings dialog need download progress. Opening settings
// should show the same snapshot immediately, without re-rendering the whole replay.
let state: UpdateState | null = null
const listeners = new Set<() => void>()
let stop: (() => void) | undefined
function publish(next: UpdateState | null) {
  state = next
  for (const notify of listeners) notify()
}
function subscribe(notify: () => void) {
  const api = window.lens
  if (!api?.updateStatus) return () => {}
  listeners.add(notify)
  if (listeners.size === 1) {
    const unsubscribe = api.onUpdate(publish)
    stop = unsubscribe
    void api.updateStatus().then((initial) => {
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
export const useUpdate = () => useSyncExternalStore(subscribe, read)

const percent = ({ size, received = 0 }: UpdateState) => size ? Math.floor(100 * received / size) : 0
const mb = (bytes: number) => (bytes / 1_000_000).toFixed(1) + ' MB'

export function UpdateButton({ update, hint, open, en }: {
  update: UpdateState
  hint?: string
  open: () => void
  en: boolean
}) {
  const { phase, version } = update
  const ready = phase === 'ready'
  const interrupted = phase === 'error' && !!version
  const localHint = !!hint && !version
  const active = phase === 'available' || ready || phase === 'downloading' || interrupted || localHint
  const name = en ? 'Desktop updates' : '桌面端更新'
  const label = ready ? (en ? 'Ready to install' : '可安装更新')
    : phase === 'available' ? (en ? 'Update to v' : '可更新至 v') + version
    : phase === 'downloading' ? (en ? 'Downloading ' : '下载中 ') + percent(update) + '%'
    : interrupted ? (en ? 'Update incomplete' : '更新未完成')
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
  const { phase, mode, version, size, received = 0, error } = update
  const [failure, fail] = useState('')
  const [sending, setSending] = useState(false)
  const checking = phase === 'checking'
  const downloading = phase === 'downloading'
  const verifying = phase === 'verifying'
  const installing = phase === 'installing'
  const retry = phase === 'error'
  const install = phase === 'ready' || (retry && !!version && ['unsaved', 'install', 'busy'].includes(error || ''))
  const download = phase === 'available' || (retry && !!version && !install)
  const message = {
    network: t('连接失败，请检查网络后重试。', 'Check your connection and try again.'),
    unavailable: t('暂时无法获取更新，请稍后重试或打开发布页。', 'Updates are unavailable. Try later or open the release page.'),
    integrity: t('更新校验失败，已停止安装。请重新检查更新。', 'Verification failed. Installation blocked. Check for updates again.'),
    disk: t('无法保存更新，请检查磁盘空间和写入权限。', 'Check free space and write permissions.'),
    install: t('无法启动安装程序，请重试或打开发布页。', 'Could not start the installer. Retry or open the release page.'),
    unsaved: t('请先保存日志和判定，再安装更新。', 'Save your logs and rulings before installing.'),
    busy: t('请等当前操作结束，或暂停日志监控后再安装。', 'Wait for the current task to finish or pause log monitoring before installing.'),
  }
  const status = {
    idle: '',
    checking: t('正在检查更新…', 'Checking for updates…'),
    ahead: t('当前版本高于 GitHub 最新正式版 v', 'This build is newer than the latest GitHub release v') + update.published,
    current: t('已是最新版本', 'Up to date'),
    available: t('发现新版本', 'Update available'),
    downloading: t('正在下载', 'Downloading'),
    verifying: t('正在本机校验已下载的更新…', 'Verifying the downloaded update offline…'),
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
          disabled={sending || checking || downloading || verifying || installing}
          onChange={(e) => act(e.target.value as UpdateState['mode'])}
        >
          <option value="manual">{t('仅手动检查', 'Manual only')}</option>
          <option value="notify">{t('自动检查并提醒', 'Check and notify')}</option>
          <option value="auto">{t('自动检查并下载', 'Auto-download')}</option>
        </select>
      </label>
      <p>
        {mode === 'manual'
          ? t('手动检查或开启自动更新时会连接 GitHub。', 'Checking now or enabling automatic updates connects to GitHub.')
          : t('启动时检查 GitHub，持续运行时每天检查一次。', 'Checks GitHub at startup and daily while running.')}
        {t('由你决定何时重启安装，游戏插件保持不变。', ' You choose when to restart and install. Your WoW addons stay unchanged.')}
      </p>
      <div role="status">
        {version && <strong>v{version}{size ? ' · ' + mb(size) : ''}</strong>}
        {(failure || status[phase]) && <p className={failure || retry ? 'warn-status' : ''}>{failure || status[phase]}</p>}
      </div>
      {downloading && (
        <div className="update-progress">
          <progress value={received} max={size} aria-label={t('下载进度', 'Download progress')} />
          {mb(received)} · {percent(update)}%
        </div>
      )}
      {!installing && !verifying && (
        <div className="update-actions">
          {(checking || downloading) && (
            <button className="detect-path" data-update="cancel" disabled={sending} onClick={() => act('cancel')}>
              <X /> {t('取消', 'Cancel')}
            </button>
          )}
          {install && (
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
              {retry ? t('重新下载', 'Retry download') : t('下载更新', 'Download update')}
            </button>
          )}
          {!checking && !downloading && (
            <button className={install || download ? 'detect-path' : 'gold'} data-update="check" disabled={sending} onClick={() => act('check')}>
              <RefreshCw /> {retry ? t('重新检查更新', 'Check again') : t('检查更新', 'Check for updates')}
            </button>
          )}
        </div>
      )}
    </>
  )
}
