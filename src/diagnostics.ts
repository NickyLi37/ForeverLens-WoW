import type { DesktopOptions, DesktopState, LiveInfo } from './feed.ts'
import { safeRecord } from '../desktop/error-text.cjs'
import { guideData } from './guideData.ts'
import { traditional } from './traditional.ts'
import { shortcutLabel } from './platform.ts'
import type { Locale } from './locale.ts'

const states: Record<LiveInfo['state'], [string, string]> = {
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
// The words of the addon for its own card after a fight.
export const pops = [
  ['all', '首领战后弹出', 'After boss fights'],
  ['wipe', '仅未击杀时弹出', 'After wipes only'],
  ['off', '不弹出', 'Off'],
] as const
export const stateLabel = (info: LiveInfo, en: boolean) =>
  states[info.state][en ? 1 : 0] +
  (info.state === 'reading' && info.total
    ? ' ' + Math.min(99, Math.round((info.read / info.total) * 100)) + '%'
    : '')

/** What only the desktop program knows, with the memory in GB. `errors` are the newest ones of its
 * record, which holds no name and no folder. */
export type Computer = { version: string; system: string; memory: number; errors: string }
/** How the page looks to the player. */
export type Look = {
  locale: Locale
  light: boolean
  masked: boolean
  width: number
  height: number
  ratio: number
}

function addonLine(addon: DesktopOptions['addon'], t: (cn: string, us: string) => string) {
  const { version } = addon
  if (addon.state === 'current') return version
  if ('expectedVersion' in addon) {
    // The same version, and only its guide data are others.
    if (addon.data)
      return version + t('，攻略数据 ', ', guide data ') + addon.data.number + t('，随附 ', ', bundled ') + addon.expectedData.number
    return version + t('，随附 ', ', bundled ') + addon.expectedVersion
  }
  if (addon.state === 'incomplete') {
    const [first, ...rest] = addon.gaps
    const all = rest.length ? t(' 等 ', ' and others, ') + addon.gaps.length + t(' 项', ' in all') : ''
    return version + t('，缺 ', ', missing ') + first + all
  }
  if (addon.state === 'different') {
    const why = addon.link
      ? addon.link + t(' 是链接', ' is a link')
      : addon.file
        ? addon.file + (addon.unreadable ? t(' 读不了', ' cannot be read') : t(' 被改过', ' was changed'))
        : t('目录读不了', 'folder cannot be read')
    return [version, why].filter(Boolean).join(t('，', ', '))
  }
  const why = addon.state === 'missing' ? t('没装', 'not installed') : t('没找到游戏', 'game not found')
  return why + (addon.link ? t('，', ', ') + addon.link + t(' 是链接', ' is a link') : '')
}

/**
 * What helps with a problem report, as text for the clipboard. Every entry is a version, a number
 * or a choice, so that neither a name nor a folder nor a line of a log can get in.
 */
export function diagnostics(
  { options: o, info }: DesktopState,
  { version, system, memory, errors }: Computer,
  update: UpdateState | null,
  look: Look,
): string {
  const en = look.locale === 'en'
  const t = (cn: string, us: string) => (en ? us : cn)
  const set = (name: string, on: boolean) => name + (on ? t(' 开', ' on') : t(' 关', ' off'))
  const key = (name: string, keys: string, ok: boolean) =>
    name + ' ' + (keys ? shortcutLabel(keys) + (ok ? '' : t('（被占用）', ' (in use)')) : t('停用', 'off'))
  const languages = { en: 'English', 'zh-CN': '简体中文', 'zh-TW': '繁體中文' }
  const rows: [string, (string | false | undefined)[]][] = [
    [t('界面', 'Interface'), [
      languages[look.locale],
      look.light ? t('浅色', 'light') : t('深色', 'dark'),
      look.width + ' × ' + look.height,
      t('缩放 ', 'scale ') + Math.round(look.ratio * 100) + '%',
      t('文字 ', 'text ') + Math.round(o.textSize * 100) + '%',
      set(t('隐藏成员名', 'hide names'), look.masked),
    ]],
    [t('攻略数据', 'Guide data'), [guideData.number + ' · ' + guideData.date]],
    [t('插件', 'Addon'), [addonLine(o.addon, t)]],
    [t('日志', 'Log'), [
      stateLabel(info, en),
      info.lines > 0 && info.lines.toLocaleString('en-US') + t(' 行', ' lines'),
      info.advanced !== null && set(t('高级战斗日志', 'advanced logging'), info.advanced),
    ]],
    [t('设置', 'Settings'), [
      set(t('启动时监控', 'watch at launch'), o.enabled),
      set(t('自动切换', 'jump to fights'), o.follow),
      t('战后速览 ', 'quick review ') + pops.find(([pop]) => pop === o.pop)![en ? 2 : 1].toLowerCase(),
      set(t('置顶', 'on top'), o.pinned),
      set(t('托盘', 'tray'), o.tray),
      !!o.keptSettings && t('设置文件读不出来', 'settings file unreadable'),
    ]],
    [t('快捷键', 'Shortcuts'), [
      key(t('速览', 'quick review'), o.briefKey, o.briefOK),
      key(t('主窗口', 'main window'), o.mainKey, o.mainOK),
    ]],
  ]
  if (update)
    rows.push([t('更新', 'Updates'), [
      { manual: t('仅手动检查', 'manual only'), notify: t('自动检查', 'check'), auto: t('自动下载', 'auto-download') }[update.mode],
      update.error && t('出错 ', 'error ') + update.error,
    ]])
  const text = [
    t('无限战纪 ', 'ForeverLens ') + [version, system, memory + ' GB'].join(' · '),
    ...rows.map(([name, parts]) => name + t('：', ': ') + parts.filter(Boolean).join(t('，', ', '))),
  ].join('\n')
  const safe = safeRecord(errors)
  const list = safe ? t('错误记录', 'Errors') + '\n' + safe : t('没有错误记录', 'No errors')
  const whole = text + '\n\n' + list + '\n'
  return look.locale === 'zh-TW' ? traditional(whole) : whole
}
