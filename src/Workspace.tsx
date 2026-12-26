import { useModules } from './Modules.tsx'
import { useEffect, useRef, useState } from 'react'
import { useNavStrip } from './NavStrip.tsx'
import {
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  CircleHelp,
  Crown,
  Download,
  House,
  LibraryBig,
  List,
  Menu,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  Settings2,
  ShieldAlert,
} from 'lucide-react'
import { Recent } from './Home.tsx'
import type { Fight } from './model.ts'

declare const BRAND_URL: string
declare const DAY_BRAND_URL: string

const entries = [
  ['night', '今日总结', CalendarDays],
  ['summary', '战斗总览', BookOpen],
  ['battle', '站位回放', ScanLine],
  ['review', '机制复盘', ShieldAlert],
  ['analysis', '数据分析', ChartNoAxesCombined],
  ['journal', '首领图鉴', LibraryBig],
  ['best', 'BiS 配装', Crown],
  ['talents', '推荐天赋', Network],
] as const

type Entry = (typeof entries)[number][0] | 'home'
const railKey = 'foreverlens.compactNavigation'
const wide = window.matchMedia('(min-width: 1300px)')
const narrow = window.matchMedia('(max-width: 984px)')
const phone = window.matchMedia('(max-width: 640px)')
const nativeMenu = 'showPopover' in HTMLElement.prototype
const flat = window.matchMedia('(max-height: 800px)')
const placement = () => (wide.matches ? 'wide' : narrow.matches ? 'top' : 'compact')

export function useWorkspace() {
  const [mode, setMode] = useState(placement)
  const [small, setSmall] = useState(phone.matches)
  const [low, setLow] = useState(flat.matches)
  const [compact, collapse] = useState(() => {
    try {
      return localStorage.getItem(railKey) === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    const update = () => {
      setMode(placement())
      setSmall(phone.matches)
      setLow(flat.matches)
    }
    const queries = [phone, wide, narrow, flat]
    queries.forEach((q) => q.addEventListener('change', update))
    return () => queries.forEach((q) => q.removeEventListener('change', update))
  }, [])
  const layout = mode === 'wide' && compact ? 'compact' : mode
  const toggle = () => {
    collapse(!compact)
    try {
      localStorage.setItem(railKey, compact ? '0' : '1')
    } catch {
      // An offline file may be opened without access to persistent storage.
    }
  }
  return { layout, small, low, toggle: mode === 'wide' ? toggle : undefined }
}

export function WorkspaceRail({
  en,
  light,
  active,
  navigate,
  library,
  help,
  archive,
  settings,
  current,
  recent,
  pick,
  layout,
  small,
  toggle,
}: {
  en: boolean
  light: boolean
  active: Entry
  navigate: (id: Entry) => void
  library: () => void
  help: () => void
  archive: () => void
  settings: () => void
  current?: Fight
  recent: Fight[]
  pick: (fight: Fight) => void
} & ReturnType<typeof useWorkspace>) {
  const modules = useModules()
  const home = en ? 'Home' : '主页'
  const title = en ? 'ForeverLens · Home' : '无限战纪 · 返回主页'
  const expanded = layout === 'wide'
  const fold = expanded
    ? en
      ? 'Collapse sidebar'
      : '收起侧栏'
    : en
      ? 'Expand sidebar'
      : '展开侧栏'
  // Phones show the name under the icon, and so does the narrow rail.
  const below = layout === 'compact'
  const short = en
    ? ['Daily', 'Overview', 'Replay', 'Review', 'Analysis', 'Journal', 'BiS', 'Talents']
    : ['今日总结', '总览', '回放', '复盘', '分析', '图鉴', 'BiS', '天赋']
  const menu = useRef<HTMLDivElement>(null)
  const [openMenu, setOpenMenu] = useState(false)
  useEffect(() => {
    if (!small) setOpenMenu(false)
  }, [small])
  function action(fn: () => void) {
    return () => {
      if (nativeMenu) menu.current?.hidePopover()
      else setOpenMenu(false)
      fn()
    }
  }
  const nav = useNavStrip<HTMLElement>(active + en + small, layout !== 'top')
  const primary = (
    <div className="rail-entries">
      <button
        title={home}
        aria-current={active === 'home' ? 'page' : undefined}
        onClick={action(() => navigate('home'))}
      >
        <House />
        <span>{home}</span>
      </button>
      <button
        className="home-library"
        title="战斗列表"
        aria-label="战斗列表"
        aria-haspopup="dialog"
        disabled={!current}
        onClick={action(library)}
      >
        <List />
        <span>{below ? (en ? 'Fights' : '列表') : '战斗列表'}</span>
      </button>
    </div>
  )
  const options = (
    <div className="rail-entries rail-options">
      <button
        title="另存个人复盘"
        aria-label="另存个人复盘"
        disabled={!current}
        aria-haspopup="dialog"
        onClick={action(archive)}
      >
        <Download />
        <span>{below ? (en ? 'Save' : '另存') : '另存个人复盘'}</span>
      </button>
      <button className="rail-settings" title={en ? 'Settings' : '设置'}
        aria-label={en ? 'Settings' : '设置'} aria-haspopup="dialog" onClick={action(settings)}>
        <Settings2 /><span>{en ? 'Settings' : '设置'}</span>
      </button>
      <button
        title="使用帮助"
        aria-label="使用帮助"
        aria-haspopup="dialog"
        onClick={action(help)}
      >
        <CircleHelp />
        <span>{below ? (en ? 'Help' : '帮助') : '使用帮助'}</span>
      </button>
    </div>
  )
  return (
    <div className="workspace-rail">
      <div className="rail-brand"
        onBlur={(e) => {
          if (openMenu && !e.currentTarget.contains(e.relatedTarget)) setOpenMenu(false)
        }}
        onKeyDown={(e) => {
          if (openMenu && e.key === 'Escape') {
            e.stopPropagation()
            setOpenMenu(false)
            e.currentTarget.querySelector<HTMLButtonElement>('.rail-trigger')?.focus()
          }
        }}
      >
        {small && (
          <>
            <button
              className="rail-trigger"
              title={en ? 'More actions' : '更多操作'}
              popoverTarget={nativeMenu ? 'workspace-menu' : undefined}
              aria-expanded={nativeMenu ? undefined : openMenu}
              onClick={nativeMenu ? undefined : () => setOpenMenu(!openMenu)}
            >
              <Menu />
            </button>
            <div id="workspace-menu" popover={nativeMenu ? 'auto' : undefined} ref={menu}
              hidden={!nativeMenu && !openMenu}>
              {primary}
              {options}
            </div>
          </>
        )}
        <button
          className="brand-home"
          type="button"
          title={title}
          aria-label={title}
          aria-current={active === 'home' ? 'page' : undefined}
          onClick={() => navigate('home')}
        >
          <img
            alt=""
            width="50"
            height="28"
            draggable={false}
            src={light ? DAY_BRAND_URL : BRAND_URL}
          />
          <span className="brand-type">
            {en ? 'ForeverLens' : '无限战纪'}
            <small>{en ? 'WoW Forever' : 'ForeverLens'}</small>
          </span>
        </button>
        {toggle && (
          <button
            className="rail-toggle"
            aria-label={fold}
            title={fold}
            aria-expanded={expanded}
            aria-controls="rail-content"
            onClick={toggle}
          >
            {expanded ? <PanelLeftClose /> : <PanelLeftOpen />}
          </button>
        )}
      </div>
      <div className="rail-content" id="rail-content">
        {!small && primary}
        <nav {...nav} className="rail-entries" aria-label={en ? 'Report navigation' : '战报导航'}>
          {entries.map(([page, label, Icon], i) => {
            if (page === 'journal' && !modules.guide && !modules.loot) return null
            if ((page === 'best' || page === 'talents') && !modules[page]) return null
            return (
            <button
              key={page}
              data-page={page}
              className={page === 'journal' ? 'home-journal' : undefined}
              aria-current={active === page ? 'page' : undefined}
              disabled={!current && page !== 'journal' && page !== 'best' && page !== 'talents'}
              onClick={() => navigate(page)}
              title={label}
              aria-label={label}
            >
              <Icon />
              <span>{layout === 'top' || below ? short[i] : label}</span>
            </button>
            )
          })}
        </nav>
        {expanded && (
          <Recent fights={recent} en={en} current={current} pick={pick} library={library} />
        )}
        {!small && options}
      </div>
    </div>
  )
}
