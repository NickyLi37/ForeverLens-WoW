import { PortraitSetting } from './EnemyPortrait.tsx'
import { useRef, useState, type ReactNode } from 'react'
import { UpdateButton, UpdateControls, useUpdate } from './DesktopUpdate.tsx'
import {
  Activity,
  AppWindow,
  ArrowLeftRight,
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
import { ErrorRecord } from './Rescue.tsx'
import { englishTerm, hostError } from './locale.ts'
import { folder, mac, shortcutChoices, shortcutLabel, storage, textSizes } from './platform.ts'

const entries: Record<LiveInfo['state'], [string, string]> = {
  off: ['监控已暂停', 'Paused'],
  starting: ['正在连接日志', 'Connecting'],
  waiting: ['等待新日志', 'Waiting for a log'],
  reading: ['正在读取', 'Reading'],
  active: ['战斗记录中', 'Recording'],
  held: ['游戏还没写完这一场', 'Waiting for the rest of this fight'],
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
const shortName = (file: string) => file.replace(/^WoWCombatLog-/i, '').replace(/\.txt$/i, '')
export function LiveBar({
  host,
  open,
  quick,
  follow,
  jump,
  other,
  en,
  hidden,
}: {
  host: DesktopState
  open: () => void
  quick: () => void
  /** Watches another log instead. */
  follow: (file: string) => void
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
  const update = useUpdate()
  const held = info.state === 'held'
  const tone =
    bad(info) || conflict ? 'alert' : !o.enabled ? 'paused' : basic ? 'caution' : held ? 'held' : ''
  return (
    <section className="live-bar" aria-label={t('桌面工具', 'Desktop tools')}>
      <div className="wrap">
        <button
          className={'live-state ' + tone}
          title={
            tone === 'caution'
              ? t('未开启高级战斗日志', 'Advanced Combat Logging is off')
              : tone === 'held'
                ? t('游戏分批写日志，写完这一批后会自动更新。', 'The game writes its log in batches. The rest shows as soon as it is there.')
                : t('打开设置', 'Open settings')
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
              ? shortName(info.file)
              : ''}
        </span>
        {info.other && (
          <button
            className="other-log"
            title={t('两份日志同时在写，现在监控的是另一份。', 'Two logs are being written. The other one is being watched.')}
            onClick={() => follow(info.other!)}
          >
            <ArrowLeftRight />
            {hidden
              ? t('改为监控另一份日志', 'Watch the other log')
              : t('改为监控 ', 'Watch ') + shortName(info.other)}
          </button>
        )}
        {other && (
          <button className="latest-pull" onClick={jump}>
            <Activity />
            <span>
              {t('新战报', 'Latest')} · {en ? englishTerm(other.name) : other.name}
            </span>
            <ArrowUpRight />
          </button>
        )}
        <span className="grow" />
        {o.newVersion && !update && (
          <button className="new-version" onClick={() => window.lens?.reference('releases')}>
            {t('有新版本 ', 'New version ') + o.newVersion} <ArrowUpRight />
          </button>
        )}
        {update && (
          <UpdateButton
            update={update}
            hint={o.newVersion}
            en={en}
            open={() => {
              open()
              requestAnimationFrame(() =>
                document.querySelector<HTMLElement>('.ctrl-jumps [aria-controls=about-options]')?.click(),
              )
            }}
          />
        )}
        <button className="open-brief" onClick={quick}>
          <PanelsTopLeft />
          {t('战后速览', 'Quick review')}
          {key && <kbd>{shortcutLabel(o.briefKey)}</kbd>}
        </button>
        <button className="desktop-config" onClick={open}>
          <Settings2 />
          <span>{t('设置', 'Settings')}</span>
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
  if (addon.state === 'current')
    return [
      addon.updated ? t('已更新', 'Updated') : t('已安装', 'Installed'),
      t('重启游戏后生效，输入 /fl 打开。', 'Restart WoW, then type /fl to open it.'),
    ]
  if (addon.state === 'missing')
    return [
      t('待安装', 'Ready to install'),
      t(
        folder('将 ForeverLens、ForeverLens_Journal 和 ForeverLens_BiS 一起安装到 Interface\\AddOns。重启游戏后生效。'),
        folder('Installs ForeverLens, ForeverLens_Journal and ForeverLens_BiS in Interface\\AddOns. Restart WoW to load them.'),
      ),
    ]
  if (addon.state === 'unavailable') {
    if (addon.link === 'Interface' || addon.link === 'AddOns')
      return [
        t('不能自动安装', 'Copy by hand'),
        t(
          addon.link + ' 是指向别处的链接，无限战纪不往那里写文件。点「查看随附插件」，把那里的三个文件夹复制进 AddOns 即可。',
          addon.link + ' is a link to another place, and ForeverLens does not write there. Show the bundled addon and copy its three folders into AddOns.',
        ),
      ]
    return [
      t('未定位游戏', 'Game not found'),
      addon.link
        ? t(
            addon.link + ' 是指向别处的链接。请直接选它指向的那个文件夹。',
            addon.link + ' is a link to another place. Pick the folder it points to.',
          )
        : t(
            '选好游戏目录里的 _forever_ 文件夹就能安装插件，也可以手动复制随附的三个文件夹。',
            'Pick the _forever_ folder of the game to install the addon, or copy its three folders by hand.',
          ),
    ]
  }
  if (addon.state === 'incomplete') {
    const [first, ...rest] = addon.gaps
    return [
      t('不完整', 'Incomplete'),
      t(
        '缺少 ' + first + (rest.length ? ' 等 ' + addon.gaps.length + ' 项' : '') + '。点「修复」补上，其他文件不动。',
        'Missing: ' + first + (rest.length ? ' and ' + rest.length + ' more' : '') + '. Repair adds what is missing and leaves the rest alone.',
      ),
    ]
  }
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
      updating
        ? t(
            '请先退出游戏。旧插件会移到 Interface 文件夹，插件里的设置不变。',
            'Close WoW first. The old addon moves to the Interface folder. Your addon settings stay.',
          )
        : addon.version === addon.expectedVersion
          ? t(
              '这是较早的 v' + addon.version + '，可更新为新版（含攻略与配装两个子插件）。',
              'This is an earlier build of v' + addon.version + '. The new one comes with its two sub-addons, for guides and for gear.',
            )
          : t(
              '可更新到 v' + addon.expectedVersion + '，含攻略和配装两个子插件。',
              'Update to v' + addon.expectedVersion + ', with its two sub-addons for guides and for gear.',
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
    if (addon.link)
      return [
        t('请检查插件目录', 'Check addon folder'),
        t(
          addon.link + ' 是指向别处的链接，无限战纪不往那里写文件。删掉这个链接，再点「重新检查」。',
          addon.link + ' is a link to another place, and ForeverLens does not write there. Delete the link, then recheck.',
        ),
      ]
    if (addon.file)
      return [
        t('请检查插件文件', 'Check addon files'),
        t(
          addon.file + ' 和随附的不一样。请用原来的安装方式重装。也可以退出游戏，删掉 AddOns 里的 ForeverLens、ForeverLens_Journal 和 ForeverLens_BiS，点「重新检查」后再安装，插件里的设置不会丢。',
          addon.file + ' is not the bundled one. Install the addon again the way you did before. Or close WoW, delete ForeverLens, ForeverLens_Journal and ForeverLens_BiS from AddOns, recheck and install. Your addon settings stay.',
        ),
      ]
  }
  return [
    t('请检查插件目录', 'Check addon folder'),
    t('无法检查现有插件目录，未改动任何文件。', 'Cannot check the existing addon folder. No files were changed.'),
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
  const update = useUpdate()
  const [updating, setUpdating] = useState(false)
  const [addonLabel, addonHint] = addonMessage(o.addon, updating, t)
  const installed = o.addon.state !== 'missing' && o.addon.state !== 'unavailable'
  const updatable = o.addon.state === 'older'
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const places = [
    ['log-options', t('日志', 'Logs')],
    ['addon-options', t('插件', 'Addon')],
    ['module-options', t('显示模块', 'Visible modules')],
    ['key-options', t('快捷键', 'Shortcuts')],
    ['window-options', t('窗口行为', 'Window behavior')],
    ['saved-options', t('本机存档', 'Local archive')],
    ['about-options', t('关于', 'About')],
  ]
  const body = useRef<HTMLDivElement>(null)
  const [here, reach] = useState('log-options')
  const landed = useRef(-1)
  /** The section on the reading line. The line sinks with the page, so that the last ones count too. */
  function locate() {
    const { scrollTop, scrollHeight, clientHeight } = body.current!
    // The last sections cannot come up to the top. A click names them all the same.
    if (scrollTop === landed.current) return
    landed.current = -1
    const line =
      body.current!.getBoundingClientRect().top +
      (clientHeight * scrollTop) / Math.max(1, scrollHeight - clientHeight)
    const passed = places.filter(
      ([id]) => document.getElementById(id)!.getBoundingClientRect().top <= line + 1,
    )
    reach(passed.at(-1)?.[0] ?? places[0][0])
  }
  function visit(id: string) {
    const area = document.getElementById(id)!
    area.focus({ preventScroll: true })
    area.scrollIntoView({ block: 'start' })
    landed.current = body.current!.scrollTop
    reach(id)
  }
  async function doTask(job: () => Promise<unknown>) {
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
        {places.map(([id, label]) => (
          <button
            key={id}
            aria-controls={id}
            aria-current={id === here ? 'true' : undefined}
            onClick={() => visit(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="desktop-body" ref={body} onScroll={locate}>
        <section id="log-options" tabIndex={-1}>
          {o.keptSettings && (
            <div className="desktop-row kept-settings">
              <TriangleAlert />
              <span>
                {t('设置文件读不出来，已恢复默认', 'The settings file could not be read. Defaults are in place.')}
                <small>
                  {t('原文件还在，改名为 ', 'The old file is kept as ')}
                  <span data-raw>{o.keptSettings}</span>
                </small>
              </span>
              <button className="detect-path" onClick={() => doTask(() => api.openFile('settings'))}>
                {t('显示原文件', 'Show the old file')}
              </button>
            </div>
          )}
          <div className="ctrl-heading">
            <FolderOpen />
            {t('无限服战斗日志', 'WoW Forever combat logs')}
            <b
              className={
                bad(info) ? 'warn-status' : ['off', 'held'].includes(info.state) ? 'idle' : ''
              }
            >
              {label}
            </b>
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
        <section className="addon-controls" id="addon-options" tabIndex={-1} data-addon={o.addon.state}>
          <div className="ctrl-heading">
            <Gauge />
            {t('游戏内插件', 'In-game addon')}
            <b
              aria-live="polite"
              className={
                o.addon.state === 'current' || o.addon.state === 'newer'
                  ? ''
                  : o.addon.state === 'different' || o.addon.state === 'incomplete'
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
            {o.addon.state === 'incomplete' && (
              <button
                className="detect-path addon-install"
                disabled={busy}
                onClick={() => doTask(() => api.addonAction('repair'))}
              >
                {t('修复', 'Repair')}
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
          {o.oldAddons.folders.length > 0 && (
            <div className="desktop-row old-addons">
              <span>
                {t('更新换下来的旧插件 · ', 'Replaced by updates · ') + storage(o.oldAddons.size)}
                <small data-raw>
                  {o.oldAddons.folders.map((name) => <span key={name}>{name}</span>)}
                </small>
              </span>
              <button
                className="detect-path"
                disabled={busy}
                onClick={() => doTask(() => api.addonAction('clear'))}
              >
                {mac ? t('移到废纸篓', 'Move to Trash') : t('移到回收站', 'Move to Recycle Bin')}
              </button>
            </div>
          )}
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
          {toggle(
            'manaPop',
            t('首领战后自动弹出速览', 'Show quick review after each boss fight'),
            t(
              '监控日志时，击杀和团灭后都会弹出（无回蓝记录的战斗除外），不抢游戏焦点。',
              'While watching logs, after kills and wipes alike, unless the fight has no mana data. Leaves the game in focus.',
            ),
          )}
          {toggle('autoPop', t('团灭后自动弹出速览', 'Show quick review after a wipe'))}
          {toggle(
            'pinned',
            t('战后速览置顶', 'Keep quick review on top'),
            mac
              ? t('置顶时小窗会显示在所有桌面。', 'When pinned, the window appears on all Spaces.')
              : t('建议游戏使用窗口化或无边框模式。', 'Run the game in windowed or borderless mode.'),
          )}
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
        <section id="about-options" tabIndex={-1}>
          <div id="update-options" data-phase={update?.phase}>
            <div className="ctrl-heading">
              <Info />
              {update ? t('桌面端更新', 'Desktop updates') + ' · ' : ''}ForeverLens v{update?.current || __APP_VERSION__}
              {o.newVersion && !update?.version && (
                <b className="accent">{t('插件提示 v', 'Addon reports v') + o.newVersion}</b>
              )}
            </div>
            {update && <UpdateControls update={update} en={en} />}
            <ProjectLinks en={en} />
          </div>
          {o.lastError && <ErrorRecord en={en} last={o.lastError} fail={fail} />}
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
