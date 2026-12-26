import { PortraitSetting } from './EnemyPortrait.tsx'
import { useState, type ReactNode } from 'react'
import {
  Activity,
  AppWindow,
  ArrowUpRight,
  Check,
  CircleAlert,
  FolderOpen,
  Gauge,
  Info,
  Keyboard,
  PanelsTopLeft,
  Radio,
  RefreshCw,
  Settings2,
  TriangleAlert,
} from 'lucide-react'
import {
  failed,
  unusable,
  type DesktopOptions,
  type DesktopState,
  type LiveInfo,
} from './feed.ts'
import type { Fight } from './model.ts'
import { readerProblem } from './logProblems.ts'
import { Modal } from './Details.tsx'
import { ProjectLinks } from './Reference.tsx'
import { englishTerm, hostError } from './locale.ts'
import { folder, mac, shortcutChoices, shortcutLabel, textSizes } from './platform.ts'

const entries: Record<LiveInfo['state'], [string, string]> = {
  off: ['监控已暂停', 'Paused'],
  starting: ['正在连接日志', 'Connecting'],
  waiting: ['等待新日志', 'Waiting for a log'],
  reading: ['正在读取', 'Reading'],
  active: ['战斗记录中', 'Recording'],
  settling: ['正在结算', 'Finalizing'],
  ready: ['实时监控中', 'Live'],
  unmade: ['等待第一次启动游戏', 'Waiting for the game’s first start'],
  missing: ['请选择日志文件夹', 'Select Logs folder'],
  invalid: ['不是无限服的日志', 'Not a Forever log'],
  newer: ['日志版本太新', 'Newer log version'],
  older: ['日志版本太旧', 'Older log version'],
  headless: ['日志开头缺失', 'Log start missing'],
  blocked: ['日志暂时读不了', 'Cannot read log'],
  oversize: ['日志已损坏', 'Damaged log'],
  error: ['需要重新扫描', 'Rescan required'],
}
const stateLabel = (info: LiveInfo, en: boolean) =>
  entries[info.state][en ? 1 : 0] +
  (info.state === 'reading' && info.total
    ? ' ' + Math.min(99, Math.round((info.read / info.total) * 100)) + '%'
    : '')
const bad = (info: LiveInfo) => failed(info.state)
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
  const basic = info.advanced === false
  const tone = bad(info) || conflict ? 'alert' : !o.enabled ? 'paused' : basic ? 'caution' : ''
  return (
    <section className="live-bar" aria-label={t('桌面工具', 'Desktop tools')}>
      <div className="wrap">
        <button
          className={'live-state ' + tone}
          title={
            tone === 'caution'
              ? t('未开启高级战斗日志', 'Advanced Combat Logging is off')
              : t('日志与快捷键设置', 'Logs and shortcuts')
          }
          onClick={open}
        >
          {conflict || tone === 'caution' ? <TriangleAlert /> : <Radio />}
          {!o.directory ? t('选择日志文件夹', 'Choose log folder') : stateLabel(info, en)}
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
              : ''}
        </span>
        {other && (
          <button className="latest-pull" onClick={jump}>
            <Activity />
            {t('新战报', 'Latest')} · {en ? englishTerm(other.name) : other.name} <ArrowUpRight />
          </button>
        )}
        <span className="grow" />
        {o.newVersion && (
          <button className="new-version" onClick={() => window.lens?.reference('releases')}>
            {t('有新版本 ', 'New version ') + o.newVersion} <ArrowUpRight />
          </button>
        )}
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
          folder('旧插件已备份到 Interface\\' + addon.backup + '。原有子插件也会用相同后缀单独备份。请重启游戏。'),
          folder('Backup saved to Interface\\' + addon.backup + '. Existing modules are backed up separately with the same suffix. Restart WoW.'),
        ),
      ]
    return [
      t('已安装', 'Installed'),
      t(
        '重启游戏后生效，输入 /fl 打开。',
        'Restart WoW, then type /fl to open it.',
      ),
    ]
  }
  if (addon.state === 'missing')
    return [
      t('待安装', 'Ready to install'),
      t(
        folder('将 ForeverLens、ForeverLens_Journal 和 ForeverLens_BiS 一起安装到 Interface\\AddOns。重启游戏后生效。'),
        folder('Installs ForeverLens, ForeverLens_Journal and ForeverLens_BiS in Interface\\AddOns. Restart WoW to load them.'),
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
      addon.version === addon.expectedVersion ? t('旧版单目录插件', 'Single-folder edition') : t('版本较旧', 'Outdated'),
      updating
        ? t(
            '请先退出游戏。旧插件及已有子插件将分别备份到 Interface，原有设置不受影响。',
            'Close WoW first. Each existing addon folder will be backed up under Interface. Your settings stay intact.',
          )
        : t(
            '可更新到 v' + addon.expectedVersion + ' 的三目录版本。攻略和 BiS 会在打开时加载。',
            'Update to the three-folder edition of v' + addon.expectedVersion + '. The journal and BiS load on demand.',
          ),
    ]
  if (addon.state === 'different') {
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
          addon.file + ' 缺失或内容不同。请保留现有文件，核对 ForeverLens、ForeverLens_Journal 和 ForeverLens_BiS 三个目录，修复后点「重新检查」。',
          addon.file + ' is missing or differs. Keep your files. Check ForeverLens, ForeverLens_Journal and ForeverLens_BiS, then repair and recheck.',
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
      folder('选择游戏目录下的 _forever_\\Logs 即可检测插件，也可手动复制随附的三个插件目录。'),
      folder('Select _forever_\\Logs in your game directory or copy all three bundled addon folders manually.'),
    ),
  ]
}
const keys = shortcutChoices()
export function DesktopControls({
  moduleSettings,
  host,
  close,
  en,
  hidden,
  children,
}: {
  host: DesktopState
  close: () => void
  en: boolean
  hidden: boolean
  children: ReactNode
  moduleSettings: ReactNode
}) {
  const { info, options: o } = host
  const t = (cn: string, us: string) => (en ? us : cn)
  const api = window.lens!
  const [updating, setUpdating] = useState(false)
  const [addonLabel, addonHint] = addonMessage(o.addon, updating, t)
  const installed = o.addon.state !== 'missing' && o.addon.state !== 'unavailable'
  const updatable = o.addon.state === 'older'
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  async function doTask(job: () => Promise<DesktopState>) {
    if (busy) return
    setBusy(true)
    try {
      fail('')
      await job()
    } catch (e) {
      fail(hostError(e))
    } finally {
      setBusy(false)
    }
  }
  const edit = (patch: Partial<DesktopOptions>) => doTask(() => api.desktopSettings(patch))
  const toggle = (
    name: 'enabled' | 'follow' | 'autoPop' | 'manaPop' | 'tray' | 'pinned',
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
          {t('设置', 'Settings')}
        </>
      }
      close={close}
    >
      <div className="ctrl-jumps" role="group" aria-label={t('跳转到设置项', 'Jump to settings')}>
        {[
          ['log-options', t('日志与插件', 'Logs & addon')],
          ['module-options', t('显示模块', 'Visible modules')],
          ['key-options', t('快捷键', 'Shortcuts')],
          ['window-options', t('窗口行为', 'Window behavior')],
        ].map(([id, label]) => (
          <button key={id} aria-controls={id} onClick={() => {
            const area = document.getElementById(id)
            area?.focus({ preventScroll: true })
            area?.scrollIntoView({ block: 'start' })
          }}>{label}</button>
        ))}
      </div>
      <div className="desktop-body">
        <section id="log-options" tabIndex={-1}>
          <div className="ctrl-heading">
            <FolderOpen />
            {t('无限服战斗日志', 'WoW Forever combat logs')}
            <b className={bad(info) ? 'warn-status' : info.state === 'off' ? 'idle-status' : ''}>{label}</b>
          </div>
          <div className="log-path">
            <div>
              <strong data-raw={(!!o.directory && !hidden) || undefined}>
                {!o.directory
                  ? t('尚未选择文件夹', 'No folder selected')
                  : hidden
                    ? folder('…\\_forever_\\Logs')
                    : o.directory}
              </strong>
              <span>
                {info.state === 'unmade'
                  ? t('启动一次游戏后会出现日志文件夹', 'This folder appears once the game has run')
                  : info.file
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
                        '安装插件可自动记录，也可在游戏里输入 /combatlog。',
                        'Install the addon for automatic logging, or type /combatlog in the game.',
                      )}
              </span>
            </div>
            <button
              className="choose-folder"
              disabled={busy}
              onClick={() => doTask(() => api.directory())}
            >
              {t('选择文件夹', 'Browse')}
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
              {unusable(info.state)
                ? readerProblem(info.state)
                : t(
                    '请检查文件夹和读取权限后重新扫描。',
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
          {toggle('enabled', t('启动时实时监控最新日志', 'Watch the latest log at launch'))}
          {toggle(
            'follow',
            t('战后自动切换到新战报', 'Jump to completed fights'),
            t(
              '击杀打开总览，团灭打开机制复盘；正在回放时仅顶部提醒。',
              'Kills open Overview and wipes open Review without interrupting replays.',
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
        {moduleSettings}
        <section id="key-options" tabIndex={-1}>
          <div className="ctrl-heading">
            <Keyboard />
            {t('全局快捷键', 'Global shortcuts')}
          </div>
          {keyControl('briefKey', t('显示 / 隐藏战后速览', 'Toggle quick review'), o.briefOK)}
          {keyControl('mainKey', t('显示 / 隐藏主窗口', 'Toggle main window'), o.mainOK)}
        </section>
        <section id="window-options" tabIndex={-1}>
          <div className="ctrl-heading">
            <AppWindow />
            {t('窗口行为', 'Window behavior')}
          </div>
          <PortraitSetting en={en} />
          <div className="text-size">
            <span id="text-size">{t('文字大小', 'Text size')}</span>
            <div className="at-switch" role="group" aria-labelledby="text-size">
              {textSizes.map((textSize) => (
                <button
                  key={textSize}
                  aria-pressed={o.textSize === textSize}
                  onClick={() => edit({ textSize })}
                >
                  {Math.round(textSize * 100)}%
                </button>
              ))}
            </div>
          </div>
          {toggle(
            'manaPop',
            t('首领战后自动显示回蓝', 'Show mana after each boss fight'),
            t(
              '监控日志时，击杀或团灭后显示记录者的实得和溢出。' +
                (mac ? '置顶时小窗会显示在所有桌面。' : '建议游戏使用窗口化或无边框模式。'),
              'Show the recorder’s gains and overflow after a kill or wipe while watching logs. ' +
                (mac ? 'When pinned, the window appears on all Spaces.' : 'Use windowed or borderless mode.'),
            ),
          )}
          {toggle(
            'autoPop',
            t('团灭后自动弹出速览', 'Show quick review after a wipe'),
            t('不抢占游戏焦点。', 'Leaves the game in focus.'),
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
        {children}
        <section>
          <div className="ctrl-heading">
            <Info />
            ForeverLens v{__APP_VERSION__}
            {o.newVersion && (
              <b className="accent">{t('有新版本 ', 'New version ') + o.newVersion}</b>
            )}
          </div>
          <ProjectLinks en={en} />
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
