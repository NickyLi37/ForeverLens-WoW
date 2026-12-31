import { useState } from 'react'
import { ArrowDownToLine, BookOpen, Download, FileCheck2, Pause, RefreshCw, RotateCcw, RotateCw, X } from 'lucide-react'
import { mb, percent, watched } from './DesktopUpdate.tsx'
import { guideData } from './guideData.ts'
import { hostError } from './locale.ts'

export const useGuideData = watched(
  (api) => api.contentStatus?.(),
  (api, receive) => api.onContent(receive),
)
/** Newer data that wait for the player: for a download, or for the page to load again. */
const offered = (data: ContentState | null) => data?.ready ?? data?.next

export const hasGuideData = (data: ContentState | null) => !!offered(data)

/** In the bar at the top, only while there is something newer and nothing to do about the program. */
export function GuideDataButton({ open, en }: { open: () => void; en: boolean }) {
  const label = en ? 'New guide data' : '有新攻略数据'
  return (
    <button
      className="desktop-update active" aria-haspopup="dialog" aria-label={label} title={label} data-guide-data
      onClick={open}
    >
      <ArrowDownToLine />
      <span>{label}</span>
    </button>
  )
}

/** `alone`: this system has no updates for the program, so the way to look for some is here. */
export function GuideDataControls({ data, alone, en }: { data: ContentState | null; alone: boolean; en: boolean }) {
  const t = (cn: string, us: string) => (en ? us : cn)
  const [failure, fail] = useState('')
  const [sending, setSending] = useState(false)
  async function act(action: ContentAction) {
    setSending(true)
    fail('')
    try {
      const { error } = await window.lens!.contentAction(action)
      if ((action === 'apply' || action === 'own') && error) fail(message(error))
    } catch (e) {
      fail(hostError(e))
    } finally {
      setSending(false)
    }
  }
  const { phase, next, ready, received = 0, waiting, needs, mode } = data ?? ({ phase: 'idle' } as ContentState)
  const message = (error: ContentState['error']) => ({
    network: received
      ? t('连接断了，已下载的部分还在。', 'The connection was lost. What has been downloaded is kept.')
      : t('连接失败，请检查网络后重试。', 'Check your connection and try again.'),
    unavailable: t('暂时下载不了，请稍后再试。', 'The download is not available. Try again later.'),
    integrity: t('这份数据没有通过校验，没有启用。', 'These data did not pass the check and are not used.'),
    content: t('这份数据不适合现在的桌面端，没有启用。', 'These data do not fit this version of the app and are not used.'),
    disk: t('无法保存，请检查磁盘空间和写入权限。', 'Check free space and write permissions.'),
    old: t('这份数据不比现在的新。', 'These data are not newer than the ones you have.'),
    program: t('新数据需要桌面端 v', 'The new data need desktop v') + needs + t('，请先更新桌面端。', '. Update the app first.'),
    unsaved: t('请先保存日志和判定。', 'Save your logs and rulings first.'),
    busy: t('正在读取日志，结束后再试。', 'A log is being read. Try again when that is done.'),
  })[error || 'network']
  const checking = phase === 'checking', downloading = phase === 'downloading', verifying = phase === 'verifying'
  const busy = checking || downloading || verifying
  const status = checking ? t('正在检查更新…', 'Checking for updates…')
    : downloading ? (waiting ? t('连接断了，正在重连…', 'Connection lost. Reconnecting…') : t('正在下载', 'Downloading'))
    : verifying ? t('正在核对…', 'Checking the file…')
    : phase === 'error' ? message(data?.error)
    : ready ? t('已下载，下次打开桌面端时启用。', 'Downloaded. They are used from the next start.')
    : phase === 'current' ? t('没有更新的数据。', 'There are no newer data.')
    : ''
  const newer = offered(data)
  const wrong = !!failure || phase === 'error' || !!waiting
  return (
    <div id="guide-data" className="update-box" data-phase={phase}>
      <div className="ctrl-heading">
        <BookOpen />
        {t('攻略数据', 'Guide data')} · {guideData.date}
      </div>
      <p>{t('攻略、掉落、BiS 配装和天赋，可单独更新。', 'Guides, drops, BiS gear and talents can be updated on their own.')}</p>
      {data && (
        <>
          {alone && (
            <label className="key-control">
              <span>{t('更新方式', 'Update preference')}</span>
              <select
                id="guide-data-mode"
                value={mode}
                disabled={sending || busy}
                onChange={(e) => act(e.target.value as UpdateState['mode'])}
              >
                <option value="manual">{t('仅手动检查', 'Manual only')}</option>
                <option value="notify">{t('自动检查并提醒', 'Check and notify')}</option>
                <option value="auto">{t('自动检查并下载', 'Auto-download')}</option>
              </select>
            </label>
          )}
          <div role="status">
            {newer && <strong>{newer.date}{!ready && next ? ' · ' + mb(next.size) : ''}</strong>}
            {(failure || status) && <p className={wrong ? 'warn-status' : ''}>{failure || status}</p>}
          </div>
          {next && (downloading || (!busy && received > 0)) && (
            <div className="update-progress">
              <progress value={received} max={next.size} aria-label={t('下载进度', 'Download progress')} />
              {mb(received)} · {percent({ size: next.size, received })}%
            </div>
          )}
          {!verifying && (
            <div className="update-actions">
              {busy && (
                <button className="detect-path" data-guides="cancel" disabled={sending} onClick={() => act('cancel')}>
                  {downloading ? <Pause /> : <X />} {downloading ? t('暂停', 'Pause') : t('取消', 'Cancel')}
                </button>
              )}
              {!busy && ready && (
                <button className="gold" data-guides="apply" disabled={sending} onClick={() => act('apply')}>
                  <RotateCw /> {t('现在启用', 'Use now')}
                </button>
              )}
              {!busy && next && (
                <button className="gold" data-guides="download" disabled={sending} onClick={() => act('download')}>
                  <Download /> {received ? t('继续下载', 'Continue') : t('更新攻略数据', 'Update guide data')}
                </button>
              )}
              {!busy && alone && (
                <button className={newer ? 'detect-path' : 'gold'} data-guides="check" disabled={sending} onClick={() => act('check')}>
                  <RefreshCw /> {t('检查更新', 'Check for updates')}
                </button>
              )}
              {!busy && (
                <button className="detect-path" data-guides="choose" disabled={sending} onClick={() => act('choose')}>
                  <FileCheck2 /> {t('选择数据文件', 'Pick a data file')}
                </button>
              )}
              {!busy && data.newer && (
                <button className="detect-path" data-guides="own" disabled={sending} onClick={() => act('own')}>
                  <RotateCcw /> {t('改回自带数据', 'Use built-in data')}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
