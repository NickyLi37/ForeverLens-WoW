import { useNavStrip } from './NavStrip.tsx'
import { addEncounterNames, setFightLocale, t as translate } from './locale.ts'
import { catalog } from './catalog.ts'
import { DesktopControls, LiveBar } from './DesktopControls.tsx'
import { useDesktop } from './useDesktop.ts'
import { combineFiles, type RaidSection } from './feed.ts'
import { Masthead, RaidHome } from './Raid.tsx'
import { chooseDefault, reportLocation } from './summary.ts'
import { raidTheme } from './art.ts'
import { WorkspaceRail, useWorkspace } from './Workspace.tsx'
import { Attempts } from './Attempts.tsx'
import { remember, restore, forget } from './vault.ts'
import { carryDecisions } from './reviewArchive.ts'
import { ArrowLeft, GitCompareArrows } from 'lucide-react'
import { Insights } from './Insights.tsx'
import { Reference } from './Reference.tsx'
import { Review } from './Review.tsx'
import { Journal } from './Journal.tsx'
import { RecordingNote } from './RecordingNote.tsx'
import { HomePage, HomeSearch } from './Home.tsx'
import { homeData } from './homeData.ts'
import { currentLocale, languageChoice, selectedLanguage, theme, preferences } from './locale.ts'
import { Globe, Sun, Moon } from 'lucide-react'
import { Finder } from './Finder.tsx'
import { chord, defaultShortcuts, folder, shortcutLabel, spoken } from './platform.ts'
import type { Query } from './finder.ts'
import { Assistant } from './Assistant.tsx'
import { Sparkles, Search } from 'lucide-react'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  FolderOpen,
  ChartNoAxesCombined,
  FileUp,
  Eye,
  EyeOff,
  CircleHelp,
  Skull,
  HardDrive,
  Download,
  LoaderCircle,
  X,
  Info,
  TriangleAlert,
} from 'lucide-react'
import type { Fight, LogEvent, Metric } from './model.ts'
import { preload, readFile, saveBook, demo, type Book } from './storage.ts'
import { classes, fmt, roster } from './analysis.ts'
import { Battle, Stats, Badge, section, type Period } from './Battle.tsx'
import { Deaths, Library, Member, Modal } from './Details.tsx'
import { Timeline } from './Timeline.tsx'

// A drill-down should reopen the same filters, page and selected event. While
// the replay is running, avoid rebuilding the hidden report on every frame.
const KeepReport = memo(
  ({ active, children }: { active: boolean; children: ReactNode }) => (
    <div hidden={!active}>{children}</div>
  ),
  (before, after) => !before.active && !after.active,
)

// Opening the dialog again always starts at the report without names.
function SaveReport({ en, save }: { en: boolean; save: (names: boolean) => void }) {
  const [names, keep] = useState(false)
  return (
    <>
      <div role="radiogroup" aria-label={en ? 'Names' : '姓名'}>
        <label className="option">
          <input type="radio" name="names" checked={!names} onChange={() => keep(false)} />
          <span>
            {en ? 'Without names' : '不含姓名'}
            <small>
              {en
                ? 'Players become codes such as Tank 1. Dates and log file names are left out too.'
                : '队员写成「坦克 1」这类代号，日期和日志文件名也去掉。'}
            </small>
          </span>
        </label>
        <label className="option">
          <input type="radio" name="names" checked={names} onChange={() => keep(true)} />
          <span>{en ? 'With names' : '保留姓名'}</span>
        </label>
      </div>
      <p>
        {en
          ? 'Get permission from the other players before you save or share their data.'
          : '保存或分享他人的数据前，请先取得许可。'}
      </p>
      <button className="gold" onClick={() => save(names)}>
        <Download />
        {en ? 'Save HTML' : '保存 HTML'}
      </button>
    </>
  )
}

// The default global shortcuts, written the way this system prints them.
const hotkeys = Object.fromEntries(
  Object.entries(defaultShortcuts()).map(([name, key]) => [
    name,
    shortcutLabel(key).replaceAll('+', ' + '),
  ]),
) as Record<'mainKey' | 'briefKey', string>

type Page = 'home' | 'summary' | 'battle' | 'analysis' | 'compare' | 'find' | 'review' | 'journal'
type View =
  | 'control'
  | 'library'
  | 'locate'
  | 'assistant'
  | 'help'
  | 'death'
  | 'member'
  | 'archive'
  | null
const order = (a: Fight, b: Fight) => b.started.localeCompare(a.started)
const first = (books: Book[]) => {
  const all = books.flatMap((b) => b.fights).sort(order)
  return chooseDefault(all)
}
// Preview a logged mechanic once actors have begun reporting their positions.
function initialTime(f: Fight) {
  const r = roster(f, false)
  const mechanic = r.spells.find(
    (e) =>
      e.kind === 'cast' &&
      r.actors.get(e.dst)?.kind === 'player' &&
      e.t > f.duration * 0.12 &&
      e.t < f.duration * 0.8,
  )
  if (r.deaths.length && f.result === 'wipe') return Math.max(0.01, r.deaths[0].t - 1)
  return mechanic?.t ?? Math.floor(f.duration * 0.37 * 10) / 10
}
const clamp = (t: number, f: Fight) => Math.min(f.duration, Math.max(0, t))

function App({
  initial,
  problem,
  saved = '',
  focusFight = '',
  start,
}: {
  initial: Book[]
  problem: string
  saved?: string
  focusFight?: string
  start?: ReturnType<typeof reportLocation>
}) {
  const rail = useWorkspace()
  const [lang, setLang] = useState(selectedLanguage)
  const [locale, setLocale] = useState(currentLocale)
  const en = locale === 'en'
  const [light, setLight] = useState(theme())
  const setLanguage = (value: string) => {
    const selection = languageChoice(value)
    preferences(selection, light)
    setLang(selection)
    setLocale(currentLocale())
  }
  useEffect(() => {
    if (lang !== 'auto') return
    const sync = () => {
      preferences('auto', light)
      setLocale(currentLocale())
    }
    window.addEventListener('languagechange', sync)
    return () => window.removeEventListener('languagechange', sync)
  }, [lang, light])
  const [snapshot, dateSaved] = useState(saved)
  const [savedFight, setSavedFight] = useState(focusFight)
  const [confirmAction, confirm] = useState('')
  const firstFight = () =>
    initial.flatMap((b) => b.fights).find((a) => a.id === focusFight) || first(initial)
  const [books, load] = useState(initial),
    [example, showExample] = useState(demo && !saved)
  const [id, select] = useState(() => firstFight()?.id)
  const [modal, open] = useState<View>(null),
    [hidden, hide] = useState(false)
  const [actor, choose] = useState('')
  const [page, browse] = useState<Page>(start?.view ?? 'home')
  const [expanded, expand] = useState(false)
  const [filtered, filter] = useState(false)
  const homeScroll = useRef(0)
  const previousPage = useRef<Page>('summary')
  const journalOrigin = useRef<Page>('home')
  const [journalZone, showZone] = useState<string>()
  const [journalBoss, showBoss] = useState<number>()
  const [journalCard, showCard] = useState<number>()
  const [query, refine] = useState<Query>({})
  const [searchKey, restart] = useState(0)
  const [raidTarget, requestMember] = useState<
    | {
        pull: string
        who?: string
        section: RaidSection
      }
    | undefined
  >(() => (start?.section ? { pull: start.id, section: start.section, who: start.who } : undefined))
  const holding = useRef(false)
  const onHold = useCallback((state: boolean) => {
    holding.current = state
  }, [])
  const [origin, rememberView] = useState<{
    y: number
    follow?: string
    from: 'summary' | 'review' | 'compare' | 'analysis' | 'find'
    original?: string
  }>()
  function returnToDetail() {
    const y = origin?.y || 0
    if (origin?.from === 'compare' && origin.original) pick(origin.original, 'compare')
    else navigate(origin?.from || 'summary')
    requestAnimationFrame(() => window.scrollTo(0, y))
  }
  function fromOverview(time: number, follow?: string) {
    const y = window.scrollY
    jump(time)
    const from = page === 'review' || page === 'analysis' || page === 'find' ? page : 'summary'
    rememberView({ y, follow, from })
  }
  function navigate(p: Page, zone?: string, encounter?: number, card?: number) {
    if (page === 'home') homeScroll.current = p === 'home' ? 0 : window.scrollY
    if (p === 'home' && page !== 'home' && page !== 'journal') previousPage.current = page
    if (p === 'journal' && page !== 'journal') journalOrigin.current = page
    showZone(zone)
    showBoss(encounter)
    showCard(card)
    rememberView(undefined)
    open(null)
    mark('')
    run(false)
    browse(p)
    if (p === 'home' && homeScroll.current > 0)
      requestAnimationFrame(() => {
        if (document.querySelector('.home-page')) window.scrollTo(0, homeScroll.current)
      })
    else window.scrollTo(0, 0)
  }
  function find(q: Query) {
    refine(q)
    restart((k) => k + 1)
    navigate('find')
  }
  const [selected, death] = useState<LogEvent>(),
    [focus, mark] = useState('')
  const [metric, setMetric] = useState<Metric>('damage'),
    [period, changePeriod] = useState<Period>('now')
  const [t, setT] = useState(() => start?.time ?? (firstFight() ? initialTime(firstFight()) : 0)),
    [rate, speed] = useState(1),
    [playing, run] = useState(false)
  const [message, tell] = useState(problem),
    [busy, working] = useState(''),
    [drops, dropping] = useState(false)
  const input = useRef<HTMLInputElement>(null),
    notify = useRef(0)
  const all = useMemo(() => books.flatMap((b) => b.fights).sort(order), [books])
  const directory = useMemo(() => homeData(all), [all])
  const landing = page === 'home' ? directory : null
  const analysisNav = useNavStrip<HTMLDivElement>(page + en)
  const f = all.find((x) => x.id === id) ?? all[0]
  function showSupplies(who?: string) {
    if (!f) return
    requestMember({ pull: f.id, section: 'supplies', who })
    navigate('summary')
  }
  const comparison =
    origin?.from === 'compare'
      ? all.find((x) => x.id === origin.original)
      : page === 'compare'
        ? f
        : undefined
  const r = useMemo(() => {
    setFightLocale(f)
    return f ? roster(f, hidden) : null
  }, [f, hidden, locale])
  const previous = useRef<number>(0)
  const tick = useRef(t)
  tick.current = t
  const say = (s: string) => {
    tell(s)
    clearTimeout(notify.current)
    notify.current = window.setTimeout(() => tell(''), 6500)
  }
  function jump(n: number) {
    if (page !== 'battle') navigate('battle')
    setT(clamp(n, f))
    open(null)
    run(false)
    const panel = document.querySelector('.replay')
    if (modal && panel && panel.getBoundingClientRect().top < 0)
      panel.scrollIntoView({ block: 'start' })
  }
  function pick(key: string, target?: Page) {
    const next = all.find((a) => a.id === key)
    if (!next) return
    desktop.reset()
    select(key)
    refine({})
    previousPage.current = 'summary'
    navigate(target || (page === 'journal' || page === 'home' ? 'summary' : page))
    setT(initialTime(next))
    run(false)
    open(null)
    mark('')
    choose('')
    changePeriod('now')
  }
  function show(type: View) {
    confirm('')
    run(false)
    open(type)
    mark('')
  }
  function events(id = '', term = '', kind = 'all') {
    const [from, to] = section(period, f, t)
    find({ who: id, free: term, kind, ...(id && period !== 'all' ? { from, to } : {}) })
  }
  function inspect(id: string) {
    const a = r?.actors.get(id)
    if (a?.kind === 'player') {
      choose(id)
      show('member')
    } else events(id)
  }
  function focusSearch(selector: string) {
    const input = document.querySelector<HTMLInputElement>(selector)
    input?.focus()
    input?.select()
  }
  function findInFight() {
    if (page !== 'find') navigate('find')
    requestAnimationFrame(() => focusSearch('#fastsearch'))
  }
  const play = useCallback(() => {
    if (!f) return
    if (tick.current >= f.duration) setT(0)
    run((p) => !p)
  }, [f])
  useEffect(() => {
    if (!playing || !f) return
    let raf = 0
    previous.current = performance.now()
    let base = tick.current
    const frame = (time: number) => {
      const next = clamp(base + ((time - previous.current) * rate) / 1000, f)
      setT(next)
      if (next >= f.duration) {
        run(false)
        return
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [playing, rate, f])
  useEffect(() => {
    const onkey = (e: KeyboardEvent) => {
      if (modal || busy || e.isComposing || e.defaultPrevented) return
      if (
        page === 'home' &&
        (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || e.key === '/')
      ) {
        e.preventDefault()
        show('locate')
        return
      }
      if (page === 'journal' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        focusSearch('.journal-search input')
        return
      }
      if (f && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        findInFight()
        return
      }
      if (page !== 'battle') return
      if (
        modal ||
        !f ||
        busy ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target as HTMLElement)?.matches('input,select,textarea,[contenteditable=true]') ||
        (e.code === 'Space' && (e.target as HTMLElement)?.matches('button'))
      )
        return
      if (e.code === 'Space') {
        e.preventDefault()
        play()
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        jump(tick.current + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 5 : 1))
      }
      if (e.key === 'Home') {
        e.preventDefault()
        jump(0)
      }
    }
    const blur = () => {
      if (document.hidden) run(false)
    }
    window.addEventListener('keydown', onkey)
    document.addEventListener('visibilitychange', blur)
    return () => {
      window.removeEventListener('keydown', onkey)
      document.removeEventListener('visibilitychange', blur)
    }
  }, [modal, f, play, busy, page])
  const importFiles = async (files: File[]) => {
    if (!files.length || busy) return
    open(null)
    run(false)
    tell('')
    const batch: Book[] = [],
      errors: string[] = []
    for (const [i, file] of files.entries()) {
      const progress = (x: number) =>
        working('读取日志 ' + (i + 1) + ' / ' + files.length + '　' + Math.round(x * 100) + '%')
      progress(0)
      try {
        batch.push(await readFile(file, progress))
      } catch (e) {
        errors.push(
          (en ? 'Log ' + (i + 1) + ': ' : '第 ' + (i + 1) + ' 份日志　') +
            translate(e instanceof Error ? e.message : String(e)),
        )
      }
    }
    working('')
    if (batch.length) {
      const combined = new Map((example ? [] : books).map((b) => [b.file, b]))
      for (const b of batch) {
        carryDecisions(combined.get(b.file), b)
        combined.set(b.file, b)
      }
      const next = first(batch)
      showExample(false)
      previousPage.current = 'summary'
      desktop.reset()
      navigate('summary')
      refine({})
      load([...combined.values()])
      select(next.id)
      setT(initialTime(next))
      mark('')
      changePeriod('now')
      const items = batch.flatMap((b) => b.fights)
      say(
        '已读取 ' +
          batch.length +
          ' 份日志，识别 ' +
          items.filter((x) => x.result !== 'pack').length +
          ' 次首领战。' +
          (errors[0] || batch.flatMap((b) => b.warnings)[0] || ''),
      )
    } else say(errors[0] || '没有可用的战斗记录')
  }
  async function snapshotAction(action: 'write' | 'remove') {
    if (snapshot && confirmAction !== action) {
      confirm(action)
      return
    }
    open(null)
    working(action === 'remove' ? '清除存档…' : '正在将当前战斗列表保存到本机…')
    try {
      if (action === 'remove') {
        await forget()
        dateSaved('')
        setSavedFight('')
        say('已清除本机存档，当前打开的战报与原始日志不受影响。')
      } else {
        dateSaved(await remember(books, id))
        setSavedFight(id)
        say(
          en
            ? 'Saved locally. Click Resume on the home screen to reopen this pull.'
            : '已保存到本机，下次可在主页点「继续复盘」回到这场战斗。',
        )
      }
    } catch {
      say('保存未完成，请检查本地磁盘空间。')
    } finally {
      working('')
    }
  }
  async function archive(names: boolean) {
    open(null)
    working('正在打包便携复盘 HTML…')
    try {
      await saveBook(books, names)
      say('已导出便携复盘 HTML，包含当前全部已导入的战斗记录。')
    } catch {
      say('导出失败，请检查浏览器下载设置与可用内存。')
    } finally {
      working('')
    }
  }
  const desktop = useDesktop({
    selected: f,
    all,
    locale,
    en,
    light,
    hidden,
    example,
    idle: !busy && !drops && (!example || !modal || modal === 'control'),
    receive(updates, follow) {
      const { books: merged, ready } = combineFiles(example ? [] : books, updates)
      if (!merged.length) return
      const keep = merged.some((b) => b.fights.some((a) => a.id === id))
      const mayLeave =
        !playing &&
        !modal &&
        !origin &&
        !focus &&
        !holding.current &&
        ['summary', 'review', 'home'].includes(page)
      const shouldJump = !!ready && follow && mayLeave
      const target = shouldJump ? ready : !keep || example ? first(merged) : undefined
      showExample(false)
      load(merged)
      if (target) {
        previousPage.current = 'summary'
        select(target.id)
        refine({})
        if (page === 'home' && !shouldJump) {
          // Reading an existing file on startup should populate the home page, not leave it.
          run(false)
          mark('')
          rememberView(undefined)
        } else if (modal === 'control') {
          browse('summary')
          run(false)
          mark('')
          rememberView(undefined)
        } else navigate(shouldJump && target.result === 'wipe' ? 'review' : 'summary')
        setT(initialTime(target))
        changePeriod('now')
        choose('')
      }
      if (ready && shouldJump)
        say(
          en
            ? 'New report · ' + (ready.result === 'wipe' ? 'Wipe review' : 'Kill')
            : '已生成战报 · ' + (ready.result === 'wipe' ? '团灭复盘' : '击杀总览'),
        )
      return ready
    },
    jump(to) {
      const pull = all.find((x) => x.id === to.id)
      if (!pull || busy) return
      pick(to.id, to.page)
      const person =
        to.member != null ? pull.actors.filter((a) => a.kind === 'player')[to.member] : undefined
      if (to.page === 'summary')
        requestMember({ pull: to.id, section: to.section || 'damage', who: person?.id })
      if (to.page === 'battle' && to.time != null) {
        setT(clamp(to.time, pull))
        rememberView({
          y: 0,
          from: 'review',
          follow: person?.samples.length ? person.id : undefined,
        })
      }
    },
    showControl: () => show('control'),
    error: say,
  })
  const replay = f && r ? { f, r, t, seek: jump } : null
  const current = books.find((b) => b.file === f?.file)
  const inAnalysis = page === 'analysis' || page === 'find' || page === 'compare'
  const navPage = inAnalysis ? 'analysis' : page
  const journalBack =
    journalOrigin.current === 'home' || !f
      ? en
        ? 'Back to home'
        : '返回主页'
      : en
        ? 'Back to report'
        : '返回战报'
  const member = r?.actors.get(actor)
  const openHomeFight = (fight: Fight) => pick(fight.id, 'summary')
  const openJournal = (zone: string, encounter?: number) => navigate('journal', zone, encounter)
  const close = () => open(null)
  const showDeaths = (e?: LogEvent) => {
    death(e)
    show('death')
  }
  return (
    <div
      className={
        'app realm-' + (f ? raidTheme(f) : 'neutral') + (page === 'home' ? ' at-home' : '')
      }
      data-layout={rail.layout}
      data-view={page}
      onDragOver={(e) => {
        e.preventDefault()
        dropping(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) dropping(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        dropping(false)
        void importFiles(Array.from(e.dataTransfer.files))
      }}
    >
      <header className="workspace-header">
        <button className="skip-main" onClick={() => document.querySelector('main')?.focus()}>
          {en ? 'Skip to content' : '跳到主要内容'}
        </button>
        <WorkspaceRail
          {...rail}
          en={en}
          light={light}
          active={navPage}
          current={f}
          recent={directory.recent}
          navigate={(id) =>
            origin?.from === id ||
            (id === 'analysis' && (origin?.from === 'compare' || origin?.from === 'find'))
              ? returnToDetail()
              : navigate(id)
          }
          library={() => show('library')}
          archive={() => show('archive')}
          help={() => show('help')}
          pick={(fight) => pick(fight.id)}
        />
        <div className="wrap workspace-tools">
          {page === 'journal' ? (
            <button
              className="workspace-back"
              title={journalBack}
              onClick={() => navigate(f ? journalOrigin.current : 'home')}
            >
              <ArrowLeft /> <span>{journalBack}</span>
            </button>
          ) : (
            <button
              className={landing ? 'workspace-search home-search' : 'workspace-search'}
              aria-haspopup={landing ? 'dialog' : undefined}
              aria-keyshortcuts="Control+k Meta+k"
              title={
                landing
                  ? en
                    ? 'Find an instance or boss (' + spoken('K') + ')'
                    : '搜索副本或首领 (' + spoken('K') + ')'
                  : en
                    ? 'Find an event in this fight (' + spoken('K') + ')'
                    : '查找本场战斗事件 (' + spoken('K') + ')'
              }
              disabled={!f && !landing}
              onClick={() => (landing ? show('locate') : findInFight())}
            >
              <Search />
              <span>
                {landing
                  ? en
                    ? 'Find an instance or boss'
                    : '搜索副本或首领'
                  : en
                    ? 'Find an event in this fight'
                    : '查找本场战斗事件'}
              </span>
              <kbd>{chord('K')}</kbd>
            </button>
          )}
          <div className="grow" />
          {!landing && (
            <button
              className="lensAi"
              title="复盘助手"
              disabled={!f}
              onClick={() => show('assistant')}
            >
              <Sparkles />
              <span>复盘助手</span>
            </button>
          )}
          <button
            className={'square ' + (hidden ? 'on' : '')}
            aria-pressed={hidden}
            title={hidden ? '恢复姓名' : '隐藏角色姓名'}
            onClick={() => {
              if (!hidden) {
                refine({ ...query, free: '', spell: '' })
                restart((k) => k + 1)
              }
              hide(!hidden)
            }}
          >
            {hidden ? <EyeOff /> : <Eye />}
          </button>
          <label className="lang-picker" title={
            (en ? 'Language' : locale === 'zh-TW' ? '語言' : '语言') + ' · ' +
            (en ? 'English' : locale === 'zh-TW' ? '繁體中文' : '简体中文')
          }>
            <Globe aria-hidden="true" />
            <select
              className="lang-btn"
              aria-label={en ? 'Language' : '语言'}
              value={lang}
              onChange={(event) => setLanguage(event.currentTarget.value)}
            >
              <option value="auto">{en ? 'System language' : '跟随系统'}</option>
              <option lang="zh-CN" value="zh-CN" data-raw>简体中文</option>
              <option lang="zh-TW" value="zh-TW" data-raw>繁體中文</option>
              <option lang="en" value="en" data-raw>English</option>
            </select>
          </label>
          <button
            className="theme-btn square"
            aria-pressed={light}
            title={light ? '切换到深色' : '切换到浅色'}
            onClick={() => {
              preferences(lang, !light)
              setLight(!light)
            }}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          <button
            className="gold importBtn"
            aria-label={en ? 'Import logs' : '导入日志'}
            title={en ? 'Import logs' : '导入日志'}
            disabled={!!busy}
            onClick={() => {
              run(false)
              input.current?.click()
            }}
          >
            <FileUp />
            <span>导入日志</span>
          </button>
          <input
            ref={input}
            type="file"
            accept=".txt,.log,text/plain"
            multiple
            hidden
            onChange={(e) => {
              void importFiles(Array.from(e.target.files || []))
              e.target.value = ''
            }}
          />
        </div>
      </header>
      {desktop.host && (
        <LiveBar
          host={desktop.host}
          open={() => show('control')}
          quick={desktop.quick}
          en={en}
          hidden={hidden}
          other={desktop.ready?.id !== f?.id ? desktop.ready : undefined}
          jump={() => {
            if (desktop.ready)
              pick(desktop.ready.id, desktop.ready.result === 'wipe' ? 'review' : 'summary')
          }}
        />
      )}
      {modal === 'control' && desktop.host && (
        <DesktopControls host={desktop.host} en={en} close={close} hidden={hidden} />
      )}
      {landing ? (
        <HomePage
          data={landing}
          en={en}
          files={books.length}
          notice={<RecordingNote books={books} en={en} />}
          demo={example}
          current={f}
          saved={!!snapshot && f?.id === savedFight}
          expanded={expanded}
          expand={expand}
          filtered={filtered}
          filter={filter}
          pick={openHomeFight}
          journal={openJournal}
          library={() => show('library')}
          showRecent={rail.layout !== 'wide'}
          resume={() => navigate(previousPage.current)}
          replay={() => navigate('battle')}
          supplies={() => showSupplies()}
          importLog={() => input.current?.click()}
        />
      ) : page === 'journal' ? (
        <main className="wrap" tabIndex={-1}>
          <Journal
            inspect={(key, spell) => {
              pick(key, 'find')
              refine({
                spell: [spell]
                  .flat()
                  .map((id) => '#' + id)
                  .join(' '),
              })
              restart((k) => k + 1)
            }}
            initialZone={journalZone}
            initialEncounter={journalBoss}
            initialCard={journalCard}
            all={all}
            demo={example}
            current={f}
            en={en}
            pick={pick}
            importLog={() => input.current?.click()}
          />
        </main>
      ) : f && r && replay ? (
        <main className="wrap" tabIndex={-1}>
          <Masthead
            f={f}
            r={r}
            all={all}
            pick={pick}
            demo={example}
            library={() => show('library')}
            overview={page === 'summary'}
            back={origin ? returnToDetail : undefined}
            replay={() => {
              navigate('battle')
              setT(0)
              run(true)
            }}
          />
          {page === 'summary' && <RecordingNote books={books} pull={f} en={en} />}
          {(page === 'review' || origin?.from === 'review') && (
            <KeepReport active={page === 'review'} key={f.id + String(hidden)}>
              <Review
                f={f}
                r={r}
                all={all}
                openPull={(key) => pick(key, 'review')}
                seek={fromOverview}
                find={find}
                journal={(encounter, card) =>
                  navigate(
                    'journal',
                    catalog.find((b) => b.encounter === encounter)?.zone,
                    encounter,
                    card,
                  )
                }
                en={en}
              />
            </KeepReport>
          )}
          {(page === 'summary' || origin?.from === 'summary') && (
            <div hidden={page !== 'summary'}>
              <RaidHome
                demo={example}
                journal={(zone) => navigate('journal', zone)}
                inactive={page !== 'summary'}
                request={raidTarget}
                consumed={() => requestMember(undefined)}
                onHold={onHold}
                key={f.id}
                f={f}
                r={r}
                all={all}
                pick={pick}
                library={() => show('library')}
                hidden={hidden}
                seek={fromOverview}
                find={find}
              />
            </div>
          )}
          {inAnalysis && (
            <div
              {...analysisNav}
              className="analysis-tools"
              role="group"
              aria-label={en ? 'Analysis tools' : '分析工具'}
            >
              {(
                [
                  ['analysis', en ? 'Breakdown' : '统计明细', ChartNoAxesCombined],
                  ['find', '事件查找', Search],
                  ['compare', '尝试对比', GitCompareArrows],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  data-tool={id}
                  aria-pressed={page === id}
                  aria-keyshortcuts={id === 'find' ? 'Control+k Meta+k' : undefined}
                  onClick={() => navigate(id)}
                >
                  <Icon />
                  {label}
                  {id === 'find' && <kbd>{chord('K')}</kbd>}
                </button>
              ))}
            </div>
          )}
          {comparison && (
            <KeepReport active={page === 'compare'} key={comparison.id}>
              <Attempts
                key={comparison.id}
                f={comparison}
                all={all}
                hidden={hidden}
                pick={pick}
                seek={(key, time, follow) => {
                  const y = window.scrollY
                  pick(key, 'battle')
                  setT(time)
                  rememberView({ y, follow, from: 'compare', original: comparison.id })
                }}
              />
            </KeepReport>
          )}
          {(page === 'analysis' || origin?.from === 'analysis') && (
            <KeepReport active={page === 'analysis'} key={f.id + String(hidden)}>
              <Insights {...replay} seek={fromOverview} inspect={find} supplies={showSupplies} />
            </KeepReport>
          )}
          {(page === 'find' || origin?.from === 'find') && (
            <KeepReport active={page === 'find'} key={f.id + searchKey}>
              <Finder
                {...replay}
                seek={fromOverview}
                query={query}
                setQuery={refine}
                ask={() => show('assistant')}
              />
            </KeepReport>
          )}
          {page === 'battle' && (
            <>
              <div className="dashboard">
                <Battle
                  key={f.id}
                  {...replay}
                  initialCamera={origin?.follow}
                  playing={playing}
                  play={play}
                  rate={rate}
                  speed={speed}
                  focus={focus}
                  detail={inspect}
                  help={() => show('help')}
                />
                <Stats
                  {...replay}
                  metric={metric}
                  setMetric={setMetric}
                  period={period}
                  changePeriod={changePeriod}
                  detail={inspect}
                  highlight={mark}
                />
              </div>
              <Timeline
                {...replay}
                details={() => events('', '', f.result === 'pack' ? 'all' : 'boss')}
                death={showDeaths}
              />
            </>
          )}
          <footer>
            <span>
              <HardDrive />
              {hidden ? '本地战斗日志' : f.file}
            </span>
            <span>{fmt(f.events.length)} 条事件</span>
            <span className="grow" />
            {!!current?.warnings.length && (
              <button className="more" onClick={() => show('help')}>
                <TriangleAlert />
                解析提示
              </button>
            )}
            <span>ForeverLens v{__APP_VERSION__}</span>
          </footer>
        </main>
      ) : (
        <main className="wrap empty" tabIndex={-1}>
          <h1>打开本地战斗日志</h1>
          <p>点击导入日志，或拖入 WoWCombatLog 文本。</p>
        </main>
      )}
      {modal === 'locate' && landing && (
        <HomeSearch
          data={landing}
          en={en}
          close={close}
          pick={openHomeFight}
          journal={openJournal}
        />
      )}
      {modal === 'assistant' && replay && (
        <Assistant {...replay} hidden={hidden} query={page === 'find' ? query : {}} close={close} />
      )}
      {modal === 'library' && f && (
        <Modal
          wide
          title={
            <>
              <FolderOpen />
              <span>战斗列表</span>
            </>
          }
          close={close}
        >
          <Library all={all} books={books} current={f} pick={pick} hidden={hidden} />
        </Modal>
      )}
      {modal === 'member' && replay && member && r && (
        <Modal
          title={
            <>
              <Badge a={member} />
              {r.name(actor)} <small>{classes[member.spec || 0]?.[0] || ''}</small>
            </>
          }
          close={close}
        >
          <Member
            {...replay}
            initial={metric}
            range={section(period, f, t)}
            actor={member}
            events={(s, k) => events(actor, s, k)}
          />
        </Modal>
      )}
      {modal === 'death' && replay && (
        <Modal
          wide
          title={
            <>
              <Skull />
              <span>阵亡复盘</span>
              <small>{f.name}</small>
            </>
          }
          close={close}
        >
          <Deaths {...replay} selected={selected} />
        </Modal>
      )}
      {modal === 'archive' && (
        <Modal
          title={
            <>
              <Download />
              <span>另存个人复盘</span>
            </>
          }
          close={close}
        >
          <div className="prose">
            <p>
              将当前 {books.length} 份日志解析出的 {all.length} 场战斗和播放器打包为一个离线
              HTML，下次可直接打开。
            </p>
            {window.lens && (
              <>
                <h3>本机存档</h3>
                <p>
                  {snapshot
                    ? '上次保存于 ' + snapshot + '，下次启动会自动载入。'
                    : en
                      ? 'Save your session locally to reopen this fight via Resume on the home screen.'
                      : '保存后，下次可在主页点「继续复盘」直接回到当前战斗。'}{' '}
                  本机存档保留原始角色名、打断分工与复核结论，修改后请重新保存；便携 HTML
                  不含手工分工与复核结论。
                </p>
                <div className="credits">
                  <button
                    className="gold"
                    disabled={example}
                    onKeyDown={(e) => e.repeat && e.preventDefault()}
                    onClick={(e) => e.detail > 1 || snapshotAction('write')}
                  >
                    <HardDrive />
                    {example
                      ? '导入日志后可保存'
                      : confirmAction === 'write'
                        ? '确认覆盖上次存档'
                        : snapshot
                          ? '更新本机存档'
                          : '保存到本机'}
                  </button>
                  {snapshot && (
                    <button
                      className="more"
                      onKeyDown={(e) => e.repeat && e.preventDefault()}
                      onClick={(e) => e.detail > 1 || snapshotAction('remove')}
                    >
                      {confirmAction === 'remove' ? '确认清除存档' : '清除本机存档'}
                    </button>
                  )}
                </div>
                <h3>可携带的离线文件</h3>
              </>
            )}
            <SaveReport en={en} save={archive} />
          </div>
        </Modal>
      )}
      {modal === 'help' && (
        <Modal
          title={
            <>
              <CircleHelp />
              <span>使用帮助</span>
            </>
          }
          close={close}
        >
          <div className="prose">
            <h3>无限战纪 · ForeverLens</h3>
            <p>
              {en
                ? 'Click the logo to return home. An instance with logs opens its latest kill or, if none, its latest attempt. Other instances open the journal. Press ' +
                  spoken('K') +
                  ' to search the current page.'
                : '点击左上角「无限战纪」返回主页。有记录的副本优先打开最近击杀，否则打开最近尝试。暂无记录的副本直接打开首领图鉴。按 ' +
                  spoken('K') +
                  ' 可搜索当前页面。'}
            </p>
            <p>
              {en
                ? 'In the journal, search for an instance, boss, mechanic, item name or ID. Start a search with item: to restrict it to loot. Switch between Guide and Loot without losing the selected boss.'
                : '在图鉴中可按副本、首领、机制、物品名称或 ID 搜索。以 item: 开头可只查掉落。切换「攻略」和「掉落」时会保留当前首领。'}
            </p>
            <p>
              {en
                ? 'After import, the latest raid kill opens first. Choose an instance or boss on the left and a pull in the header. Select any member for DPS, HPS and ability details. In Event Search, select an event to see the two seconds on either side, or double-click to replay it.'
                : '导入后默认打开最近的团本击杀。左侧切换副本与首领，标题栏切换尝试场次。点击成员可查看每秒伤害、每秒治疗与技能明细。在事件查找中，点选事件可查看前后各 2 秒的记录，双击可跳到回放。'}
            </p>
            <p>
              「数据分析」里可以筛选统计明细、查找事件，或把两次尝试放在一起对比。外部资料链接会在系统浏览器中打开。
            </p>
            <div className="credits">
              <Reference site="wowhead">Wowhead 无限</Reference>
              <Reference site="wow">魔兽世界官网</Reference>
              <Reference site="wcl">Warcraft Logs 无限</Reference>
            </div>
            {desktop.host && (
              <>
                <h3>{en ? 'Between pulls' : '两次尝试之间的复盘'}</h3>
                <p>
                  {en
                    ? 'Open Logs & shortcuts to pick ' +
                      folder('_forever_\\Logs') +
                      ' and check the companion addon. While the desktop app is running, press ' +
                      hotkeys.briefKey +
                      ' for Quick Review and ' +
                      hotkeys.mainKey +
                      ' to toggle the main window. Clicking a death or cast jumps back a few seconds in replay.'
                    : '在「日志与快捷键」里选择 ' +
                      folder('_forever_\\Logs') +
                      ' 并检查插件状态。桌面端运行期间，默认按 ' +
                      hotkeys.briefKey +
                      ' 呼出战后速览，' +
                      hotkeys.mainKey +
                      ' 显示/隐藏主窗口；点击速览里的阵亡或读条可直接回看事发前几秒。'}
                </p>
                <p>
                  {en
                    ? 'In WoW, /fl opens post-combat stats and /fl status checks logging. Because the addon reads Blizzard’s post-combat meter sessions rather than the raw log file, totals can differ slightly. The desktop app reads log files directly with no game reload needed.'
                    : '游戏内用 /fl 打开战后统计、/fl status 检查日志状态。插件读取游戏开放的统计分段，口径可能与完整日志略有出入；桌面端只读日志文件，无需重载游戏界面。'}
                </p>
              </>
            )}
            <h3>{en ? 'Did my flask count?' : '为什么使用过合剂却没有记录？'}</h3>
            <p>
              {en
                ? 'Open Supplies and check Flask at pull. A snapshot confirms the effect. An earlier aura or snapshot supports an inference (≈). One flask can last several pulls. Select Flask casts and include pre-pull casts to check when you drank it. Reimport the raw log for evidence missing from older saves.'
                : '打开「消耗品」看「开场合剂」。快照可确认当时的效果，≈ 表示根据战前光环或此前快照推定。一瓶能持续多场。想查哪次喝的，点「合剂施放」并勾选「含战前施放」。旧存档缺少这些记录时，请重新导入原始日志。'}
            </p>
            <h3>{en ? 'Buffs & debuffs' : '增益与减益'}</h3>
            <p>
              {en
                ? 'Choose the raid, a boss, or a player, then filter by aura name or #spellID. Click any bar to replay that moment. Stripes and ≈ indicate estimated start/end boundaries, and overlapping intervals count once per target.'
                : '在总览中选定全团、首领或某位队员，按名称或 #技能编号 查找光环，点击覆盖条即可回看当时站位与层数。斜纹与 ≈ 表示起止边界缺失，同一目标的重叠区间不重复计入覆盖率。'}
            </p>
            <h3>读取本地日志</h3>
            <p>
              从游戏目录的 <code>_forever_\Logs</code> 拖入或多选 WoWCombatLog
              文件即可分析；新导入会自动替换演示数据，同名文件按最新导入覆盖。选择「另存个人复盘」可保存本机存档或导出便携
              HTML。
            </p>
            <h3>回放与站位</h3>
            <p>
              总览页的「战斗回放」从开怪起播，「站位回放」页默认定位到亮点或团灭首次阵亡前。从个人明细跳转会自动跟随该队员，点「返回明细」保留原有筛选与位置。快捷键：空格暂停/播放，←
              / → 步进 1 秒，Shift + 方向键步进 5 秒，Home
              回到开战；拖动地图平移，双击复位；点队员看技能，点阵亡看死前 8 秒。
            </p>
            <p>
              地图上北下南，首领周围虚线为 10 / 20
              码参考圈（不代表具体技能范围）；圆环反映近期采样血量，箭头表示朝向，人群密集时细线指向真实落点。首次采样前不绘制单位，采样间隔超过
              4 秒或单步位移超过 38 码不做连线插值，超过 5 秒未更新则淡化显示。
            </p>
            <h3>{en ? 'Wipe Review' : '机制复盘'}</h3>
            <p>
              {en
                ? 'Select a wipe to review deaths, key casts and ways to improve. Check assignments and crowd control before drawing conclusions.'
                : '选择一次未击杀的尝试，查看阵亡顺序、关键读条和改进建议。判断原因时，请结合当时的战术分工和控制效果。'}
            </p>
            <h3>数据口径</h3>
            <p>
              伤害统计扣除过杀，并计入可归属的宠物与召唤物，打在敌方护盾上的也算；有效治疗扣除过量治疗（含对友方宠物的治疗），护盾吸收单列；承伤仅计成员本人。速率按当前选区时长计算，列表不给个人评分，小怪按交战间隔自动切分。
            </p>
            <p>
              仅支持《魔兽世界：无限》（PROJECT_ID 18）v22
              完整战斗日志。所有常规复盘均在本机完成，只有主动点击发送给 AI
              时才会提交预览框中的内容；隐藏姓名只影响界面，导出时另选是否保留姓名。
            </p>
            {current && (
              <>
                <h3>
                  本场日志 · v{current.version || '未知'} · {fmt(current.lines)} 行
                </h3>
                {current.warnings.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </>
            )}
          </div>
        </Modal>
      )}
      {(drops || busy) && (
        <div className="cover" role="status">
          {drops ? (
            <>
              <FileUp />
              松开以导入本地日志
            </>
          ) : (
            <>
              <LoaderCircle />
              {busy}
            </>
          )}
        </div>
      )}
      {!!message && (
        <div role="status">
          <button className="message" title={en ? 'Dismiss' : '关闭提示'} onClick={() => tell('')}>
            <Info />
            {message}
            <X />
          </button>
        </div>
      )}
    </div>
  )
}
addEncounterNames(catalog)
const root = createRoot(document.getElementById('app')!)
async function startup() {
  let problem = ''
  try {
    const record = await restore()
    if (record) {
      root.render(
        <App
          initial={record.books}
          saved={record.date}
          focusFight={record.fight}
          problem="已载入上次保存的本机存档。"
        />,
      )
      return
    }
  } catch {
    problem = '本机存档读取失败，可重新导入日志并保存。'
  }
  const initial = await preload()
  // Private offline reports may open at a particular pull. An explicit
  // URL bookmark takes priority over a starting view in the file.
  const bookmark = window.location.hash || document.getElementById('app')?.dataset.bookmark
  const start =
    !demo && !window.lens && bookmark
      ? reportLocation(
          initial.flatMap((b) => b.fights),
          bookmark,
        )
      : undefined
  root.render(<App initial={initial} start={start} focusFight={start?.id} problem={problem} />)
}
startup().catch(() =>
  root.render(
    <App initial={[]} problem="无法载入内置数据。请使用新版 Edge 或 Chrome 并重新导入日志。" />,
  ),
)
