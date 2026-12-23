import { useState } from 'react'
import {
  Activity,
  AppWindow,
  ArrowUpRight,
  Check,
  CircleAlert,
  FolderOpen,
  Gauge,
  Keyboard,
  PanelsTopLeft,
  Radio,
  RefreshCw,
  Settings2,
  TriangleAlert,
} from 'lucide-react'
import type { DesktopOptions, DesktopState, LiveInfo } from './feed.ts'
import type { Fight } from './model.ts'
import { Modal } from './Details.tsx'
import { englishTerm } from './locale.ts'
import { folder, mac, shortcutChoices, shortcutLabel } from './platform.ts'

const entries: Record<LiveInfo['state'], [string, string]> = {
  off: ['监控已暂停', 'Paused'],
  starting: ['正在连接日志', 'Connecting'],
  waiting: ['等待新日志', 'Waiting for a log'],
  reading: ['同步战报', 'Reading'],
  active: ['战斗记录中', 'Recording'],
  settling: ['正在结算', 'Finalizing'],
  ready: ['实时监控中', 'Live'],
  missing: ['请选择日志目录', 'Select Logs folder'],
  invalid: ['非无限服 v22 日志', 'Expected Forever v22'],
  blocked: ['日志暂不可读', 'Cannot read log'],
  oversize: ['异常日志行', 'Invalid record'],
  error: ['需要重新扫描', 'Rescan required'],
}
const stateLabel = (info: LiveInfo, en: boolean) =>
  entries[info.state][en ? 1 : 0] +
  (info.state === 'reading' && info.total
    ? ' ' + Math.min(99, Math.round((info.read / info.total) * 100)) + '%'
    : '')
const bad = (info: LiveInfo) =>
  ['invalid', 'blocked', 'missing', 'oversize', 'error'].includes(info.state)
export function LiveBar({
  host,
  open,
  quick,
  jump,
  other,
  en,
  hidden,
}: {
  host: DesktopState
  open: () => void
  quick: () => void
  jump: () => void
  other?: Fight
  en: boolean
  hidden: boolean
}) {
  const { info, options: o } = host
  const t = (cn: string, us: string) => (en ? us : cn)
  const key = !!o.briefKey && o.briefOK
  const conflict = !o.mainOK || !o.briefOK
  return (
    <section className="live-bar" aria-label={t('桌面工具', 'Desktop tools')}>
      <div className="wrap">
        <button
          className={'live-state ' + (bad(info) || conflict ? 'alert' : !o.enabled ? 'paused' : '')}
          title={t('日志与快捷键设置', 'Logs and shortcuts')}
          onClick={open}
        >
          {conflict ? <TriangleAlert /> : <Radio />}
          {!o.directory ? t('选择日志目录', 'Choose log folder') : stateLabel(info, en)}
          {info.state === 'reading' && (
            <span className="read-progress">
              <i style={{ width: (100 * info.read) / (info.total || 1) + '%' }} />
            </span>
          )}
        </button>
        <span className="live-source">
          {conflict
            ? t('快捷键冲突', 'Shortcut conflict')
            : info.file && !hidden
              ? info.file.replace(/^WoWCombatLog-/i, '').replace(/\.txt$/i, '')
              : t('仅在本机处理', 'Local only')}
        </span>
        {other && (
          <button className="latest-pull" onClick={jump}>
            <Activity />
            {t('新战报', 'Latest')} · {en ? englishTerm(other.name) : other.name} <ArrowUpRight />
          </button>
        )}
        <span className="grow" />
        <button className="open-brief" onClick={quick}>
          <PanelsTopLeft />
          {t('战后速览', 'Quick review')}
          {key && <kbd>{shortcutLabel(o.briefKey)}</kbd>}
        </button>
        <button className="desktop-config" onClick={open}>
          <Settings2 />
          <span>{t('日志与快捷键', 'Logs & shortcuts')}</span>
        </button>
      </div>
    </section>
  )
}
function addonMessage(
  addon: DesktopOptions['addon'],
  updating: boolean,
  t: (cn: string, us: string) => string,
): [string, string] {
  if (addon.state === 'current') {
    if (addon.backup)
      return [
        t('已更新', 'Updated'),
        t(
          folder('旧插件在 Interface\\' + addon.backup + '，不再需要时可以删除。'),
          folder('The old addon is in Interface\\' + addon.backup + '. Delete it when you no longer need it.'),
        ),
      ]
    if (addon.edition === 'store')
      return [
        t('已安装 · 独立版', 'Installed · Standalone'),
        t(
          '独立版支持桌面复盘，无需重复安装。进本用 /fl status 检查日志，脱战后用 /fl 查看战报。',
          'No second install is needed. Use /fl status in the instance to check logging and /fl after combat to view reports.',
        ),
      ]
    return [
      t('已安装 · 配套版', 'Installed · Companion'),
      t(
        '安装后请重启游戏。进本用 /fl status 检查日志，脱战后用 /fl 看战报，用 /fl settings 调整设置。',
        'Restart WoW after installing or updating. Use /fl status in the instance to check logging, /fl after combat for reports and /fl settings for preferences.',
      ),
    ]
  }
  if (addon.state === 'missing')
    return [
      t('待安装', 'Ready to install'),
      t(
        folder('安装到当前无限服的 Interface\\AddOns\\ForeverLens，重启游戏即可在进本时自动记录日志。'),
        folder('Installs to Interface\\AddOns\\ForeverLens for this Forever client. Restart WoW for automatic instance logging.'),
      ),
    ]
  if (addon.state === 'newer')
    return [
      t('已安装', 'Installed'),
      t(
        '比桌面端随附的 v' + addon.expectedVersion + ' 新，可以直接使用。',
        'Newer than the bundled v' + addon.expectedVersion + ' and ready to use.',
      ),
    ]
  if (addon.state === 'older')
    return [
      t('版本较旧', 'Outdated'),
      addon.edition === 'store'
        ? t(
            '桌面端随附的插件为 v' + addon.expectedVersion + '。你装的是独立版，请在下载它的插件网站更新。',
            'The bundled addon is v' + addon.expectedVersion + '. Yours is the standalone edition. Update it on the addon site it came from.',
          )
        : updating
          ? t(
              '请先退出游戏。旧插件会移到 Interface 文件夹备份，插件设置不变。',
              'Close the game first. The old addon moves to the Interface folder as a backup. Your addon settings stay.',
            )
          : t(
              '桌面端随附的插件为 v' + addon.expectedVersion + '，可以直接更新。',
              'The bundled addon is v' + addon.expectedVersion + '. You can update here.',
            ),
    ]
  if (addon.state === 'different') {
    if (addon.mixed)
      return [
        t('检测到混装', 'Mixed editions'),
        t(
          '目录中同时有独立版和配套版的文件。退出游戏后，选择一个渠道重新安装完整插件，再点「重新检查」。',
          'This folder mixes standalone and companion files. Exit WoW, reinstall one complete edition from a single source, then recheck.',
        ),
      ]
    if (addon.unreadable && addon.file)
      return [
        t('暂时无法读取', 'Cannot read file'),
        t(
          '无法读取 ' + addon.file + '。如果插件管理器正在更新，请等更新完成后点「重新检查」。',
          'Cannot read ' + addon.file + '. If your addon manager is updating, wait for it to finish, then recheck.',
        ),
      ]
    if (addon.file)
      return [
        t('请检查插件文件', 'Check addon files'),
        t(
          addon.file + folder(' 缺失或内容不同。已保留现有文件，请通过原安装渠道修复，或删除 AddOns\\ForeverLens，再点「重新检查」。'),
          addon.file + folder(' is missing or differs. Your files are unchanged. Repair the addon using the original installer, or delete AddOns\\ForeverLens, then recheck.'),
        ),
      ]
    return [
      t('请检查插件目录', 'Check addon folder'),
      t('无法检查现有插件目录，未改动任何文件。', 'Cannot check the existing addon folder. No files were changed.'),
    ]
  }
  return [
    t('未定位游戏', 'Game not found'),
    t(
      folder('选择游戏目录下的 _forever_\\Logs 即可检测插件，也可手动复制随附文件。'),
      folder('Select _forever_\\Logs in your game directory to detect the addon, or copy the bundled files manually.'),
    ),
  ]
}
const keys = shortcutChoices()
export function DesktopControls({
  host,
  close,
  en,
  hidden,
}: {
  host: DesktopState
  close: () => void
  en: boolean
  hidden: boolean
}) {
  const { info, options: o } = host
  const t = (cn: string, us: string) => (en ? us : cn)
  const api = window.lens!
  const [updating, setUpdating] = useState(false)
  const [addonLabel, addonHint] = addonMessage(o.addon, updating, t)
  const installed = o.addon.state !== 'missing' && o.addon.state !== 'unavailable'
  const updatable = o.addon.state === 'older' && !o.addon.edition
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  async function doTask(job: () => Promise<DesktopState>) {
    if (busy) return
    setBusy(true)
    try {
      fail('')
      await job()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const edit = (patch: Partial<DesktopOptions>) => doTask(() => api.desktopSettings(patch))
  const toggle = (
    name: 'enabled' | 'follow' | 'autoPop' | 'tray' | 'pinned',
    label: string,
    subtitle?: string,
  ) => (
    <label className="desktop-toggle">
      <span>
        {label}
        {subtitle && <small>{subtitle}</small>}
      </span>
      <input
        data-option={name}
        type="checkbox"
        role="switch"
        checked={o[name]}
        disabled={busy || (name === 'enabled' && !o.directory)}
        onChange={(e) => edit({ [name]: e.target.checked })}
      />
    </label>
  )
  const keyControl = (name: 'mainKey' | 'briefKey', label: string, ok: boolean) => (
    <label className="key-control">
      <span>{label}</span>
      <select
        value={o[name]}
        disabled={busy}
        onChange={(e) => edit({ [name]: e.target.value })}
        data-key={name}
      >
        <option value="">{t('停用', 'Off')}</option>
        {keys.map((k) => (
          <option key={k} value={k} disabled={o[name === 'mainKey' ? 'briefKey' : 'mainKey'] === k}>
            {shortcutLabel(k)}
          </option>
        ))}
      </select>
      {!ok ? (
        <small className="hotkey-fail">
          <CircleAlert />
          {t('快捷键已被占用，请更换', 'Shortcut in use — choose another.')}
        </small>
      ) : o[name] ? (
        <small>
          <Check />
          {t('已启用', 'Active')}
        </small>
      ) : (
        <small />
      )}
    </label>
  )
  const label = stateLabel(info, en)
  return (
    <Modal
      title={
        <>
          <Settings2 />
          {t('日志与快捷键', 'Logs & shortcuts')}
        </>
      }
      close={close}
    >
      <div className="desktop-body">
        <section>
          <div className="ctrl-heading">
            <FolderOpen />
            {t('无限服战斗日志', 'WoW Forever combat logs')}
            <b className={bad(info) ? 'warn-status' : ''}>{label}</b>
          </div>
          <div className="log-path">
            <div>
              <strong>
                {!o.directory
                  ? t('尚未选择文件夹', 'No folder selected')
                  : hidden
                    ? folder('…\\_forever_\\Logs')
                    : o.directory}
              </strong>
              <span>
                {info.file
                  ? (hidden ? t('当前日志', 'Current log') : info.file) +
                    ' · ' +
                    info.lines.toLocaleString() +
                    t(' 行', ' lines')
                  : installed
                    ? t(
                        '进本后用 /fl status 检查日志，未开启时输入 /fl log on。',
                        'Check /fl status inside the instance. Use /fl log on if logging is off.',
                      )
                    : t(
                        '安装插件可自动记录。手动记录时请先确认日志未开启，再输入 /combatlog。',
                        'Install the addon for automatic logging. Only use /combatlog if logging is off.',
                      )}
              </span>
            </div>
            <button
              className="choose-folder"
              disabled={busy}
              onClick={() => doTask(() => api.directory())}
            >
              {t('选择目录', 'Browse')}
            </button>
            <button
              className="rescan"
              title={t('重新扫描', 'Rescan')}
              disabled={busy || !o.enabled || !o.directory}
              onClick={() => doTask(() => api.rescan())}
            >
              <RefreshCw />
            </button>
          </div>
          {!o.directory && (
            <button className="detect-path" onClick={() => doTask(() => api.directory(true))}>
              {t('自动查找无限服', 'Locate Forever automatically')}
            </button>
          )}
          {bad(info) && (
            <p className="warn-status">
              {info.state === 'invalid'
                ? t(
                    '请确认目录属于 _forever_，文件含 v22 和 PROJECT_ID 18。',
                    'Select a Forever folder with v22, PROJECT_ID 18 logs.',
                  )
                : t(
                    '请检查目录和读取权限后重新扫描。',
                    'Check the folder and read access, then rescan.',
                  )}
            </p>
          )}
          {info.advanced === false && (
            <p className="warn-status">
              {t(
                '未开启高级战斗日志，站位坐标与资源数据可能缺失。',
                'Advanced Combat Logging is off; position and resource data may be missing.',
              )}
            </p>
          )}
          {toggle(
            'enabled',
            t('启动时实时监控最新日志', 'Watch the latest log at launch'),
            t(
              '仅只读访问本地文件；暂停后已加载的战报会保留。',
              'Read-only local access. Pausing keeps loaded fights.',
            ),
          )}
          {toggle(
            'follow',
            t('战后自动切换到新战报', 'Jump to completed fights'),
            t(
              '击杀打开总览，团灭打开机制复盘；正在回放时仅顶部提醒。',
              'Kills open Overview and wipes open Wipe Review without interrupting replays.',
            ),
          )}
        </section>
        <section className="addon-controls" data-addon={o.addon.state}>
          <div className="ctrl-heading">
            <Gauge />
            {t('游戏内插件', 'In-game addon')}
            <b
              aria-live="polite"
              className={
                o.addon.state === 'current' || o.addon.state === 'newer'
                  ? ''
                  : o.addon.state === 'different'
                    ? 'warn-status'
                    : 'idle'
              }
            >
              {addonLabel}
              {o.addon.version && ' · v' + o.addon.version}
            </b>
          </div>
          <p>{addonHint}</p>
          <div className="addon-actions">
            {o.addon.state === 'missing' && (
              <button
                className="detect-path addon-install"
                disabled={busy}
                onClick={() => doTask(() => api.addonAction('install'))}
              >
                {t('安装无限服插件', 'Install for Forever')}
              </button>
            )}
            {updatable && (
              <button
                className="detect-path addon-install"
                disabled={busy}
                onKeyDown={(e) => e.repeat && e.preventDefault()}
                onClick={(e) => {
                  // The second half of a double click must not answer the question.
                  if (e.detail > 1) return
                  if (!updating) return setUpdating(true)
                  doTask(async () => {
                    const next = await api.addonAction('update')
                    setUpdating(false)
                    return next
                  })
                }}
              >
                {updating
                  ? t('已退出游戏，开始更新', 'Game closed, update now')
                  : t('更新插件', 'Update addon')}
              </button>
            )}
            {installed && (
              <button
                className="detect-path"
                disabled={busy}
                onClick={() => doTask(() => api.addonAction('target'))}
              >
                {t('定位已装插件', 'Show installed files')}
              </button>
            )}
            {(!installed || o.addon.state === 'different' || updatable) && (
              <button
                className="detect-path"
                disabled={busy}
                onClick={() => doTask(() => api.addonAction('source'))}
              >
                {t('查看随附插件', 'Show bundled addon')}
              </button>
            )}
            <button
              className="detect-path addon-check"
              disabled={busy}
              onClick={() => doTask(() => api.addonAction('check'))}
            >
              <RefreshCw />
              {t('重新检查', 'Recheck')}
            </button>
          </div>
        </section>
        <section>
          <div className="ctrl-heading">
            <Keyboard />
            {t('全局快捷键', 'Global shortcuts')}
          </div>
          {keyControl('briefKey', t('显示 / 隐藏战后速览', 'Toggle quick review'), o.briefOK)}
          {keyControl('mainKey', t('显示 / 隐藏主窗口', 'Toggle main window'), o.mainOK)}
        </section>
        <section>
          <div className="ctrl-heading">
            <AppWindow />
            {t('窗口行为', 'Window behavior')}
          </div>
          {toggle(
            'autoPop',
            t('团灭后自动弹出速览', 'Show quick review after a wipe'),
            t(
              '仅在新团灭结束后弹出，不会抢占游戏焦点。',
              'Appears only on new wipes without stealing game focus.',
            ),
          )}
          {toggle('pinned', t('战后速览置顶', 'Keep quick review on top'))}
          {mac ? (
            // macOS keeps a closed window's program in the Dock, so there is nothing to choose.
            <p className="dock-note">
              {t(
                '关闭主窗口后，无限战纪留在程序坞继续监控。按 ⌘Q 完全退出。',
                'Closing the main window keeps ForeverLens in the Dock, still watching logs. Press ⌘Q to quit.',
              )}
            </p>
          ) : (
            toggle(
              'tray',
              t('关闭主窗口后最小化到托盘继续监控', 'Keep watching logs in tray on close'),
              t('右键托盘图标即可完全退出。', 'Right-click the tray icon to quit completely.'),
            )
          )}
        </section>
        {error && (
          <div role="alert" className="warn-status">
            {error}
          </div>
        )}
      </div>
    </Modal>
  )
}
