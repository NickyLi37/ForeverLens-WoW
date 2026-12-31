import { ModuleControls, VisibleModules, useModulePreferences } from './Modules.tsx'
import { useNavStrip } from './NavStrip.tsx'
import { addEncounterNames, hostError, setFightLocale } from './locale.ts'
import { catalog } from './catalog.ts'
import { DesktopControls, LiveBar, useTuckedBar } from './DesktopControls.tsx'
import { useDesktop } from './useDesktop.ts'
import { combineFiles, idle, logRows, lostLogs, quietLog, unusable, type LogRow } from './feed.ts'
import { LogError, logProblems, readerProblem, withLine, type Report } from './logProblems.ts'
import { LostLogs, RecentLogs, logTime } from './RecentLogs.tsx'
import { ImportReport, ReadingLog, StartBanner, loaded } from './Start.tsx'
import { FightHead, type Section } from './FightHead.tsx'
import { RaidHome, toMember } from './Raid.tsx'
import { chooseDefault, lastBoss, reportLocation } from './summary.ts'
import type { Seek } from './watch.ts'
import { raidTheme } from './art.ts'
import { WorkspaceRail, useWorkspace } from './Workspace.tsx'
import { Attempts } from './Attempts.tsx'
import { foldPulls, previousAttempt } from './attempts.ts'
import { hasRuling } from './reviewMetrics.ts'
import {
  fillResults, forget, inOrder, isHeld, keepResults, openSaved, remember, restore, savedEvenings, savedLogs,
  previousImports, savedResults, type SavedLog,
} from './vault.ts'
import type { Result } from './results.ts'
import { MoreSaved, SavedLogs } from './SavedLogs.tsx'
import { Boundary, LeftOut, setback, Stopped, unreadable } from './Rescue.tsx'
import { useHistory } from './useHistory.ts'
import { pending, useUnsaved } from './useUnsaved.ts'
import { carryDecisions } from './reviewArchive.ts'
import { assignImports } from './sameLog.ts'
import { reason } from './reason.ts'
import { ArrowLeft, GitCompareArrows } from 'lucide-react'
import { Insights } from './Insights.tsx'
import { ProjectLinks, Reference } from './Reference.tsx'
import { Review } from './Review.tsx'
import { firstLoss } from './reviewRules.ts'
import type { Mode as ReviewMode } from './Coaching.tsx'
import { TalentPlans } from './TalentPlans.tsx'
import { Best, type BestChoice } from './Best.tsx'
import { OpenBest } from './Loadout.tsx'
import { Journal } from './Journal.tsx'
import { PortraitSetting } from './EnemyPortrait.tsx'
import { RecordingNote } from './RecordingNote.tsx'
import { SaveReport } from './SaveReport.tsx'
import { HomePage, HomeSearch } from './Home.tsx'
import { NightPage, type NightChoice, type NightView } from './Night.tsx'
import { nights } from './night.ts'
import { homeData } from './homeData.ts'
import { readChoices } from './counted.ts'
import { currentLocale, languageChoice, selectedLanguage, theme, preferences } from './locale.ts'
import { Globe, Sun, Moon } from 'lucide-react'
import { Finder } from './Finder.tsx'
import { chord, defaultShortcuts, folder, shortcutLabel, spoken } from './platform.ts'
import type { Query } from './finder.ts'
import { Assistant } from './Assistant.tsx'
import { Sparkles, Search } from 'lucide-react'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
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
import { preload, readFile, saveBook, demo, type Book, type Profile } from './storage.ts'
import { classes, fightName, fmt, isPull, metrics, roster, type Roster } from './analysis.ts'
import { forgetMembers, numberMembers } from './memberCodes.ts'
import { namesSomebody } from './playerNames.ts'
import { Battle, Stats, Badge, section, type Period } from './Battle.tsx'
import { Deaths, Library, Member, Modal } from './Details.tsx'
import { Timeline } from './Timeline.tsx'

// A drill-down should reopen the same filters, page and selected event. While
// the replay is running, avoid rebuilding the hidden report on every frame. It is
// rebuilt with the roster, so that names are not kept in it once they are hidden.
const KeepReport = memo(
  ({ active, children }: { active: boolean; r: Roster; children: ReactNode }) => (
    <div hidden={!active}>{children}</div>
  ),
  (before, after) => !before.active && !after.active && before.r === after.r,
)

// The default global shortcuts, written the way this system prints them.
const hotkeys = Object.fromEntries(
  Object.entries(defaultShortcuts()).map(([name, key]) => [
    name,
    shortcutLabel(key).replaceAll('+', ' + '),
  ]),
) as Record<'mainKey' | 'briefKey', string>

type Page =
  | 'home'
  | 'night'
  | 'summary'
  | 'battle'
  | 'analysis'
  | 'compare'
  | 'find'
  | 'review'
  | 'journal'
  | 'best'
  | 'talents'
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
const fold = (books: Book[]) => foldPulls(books, hasRuling)
const first = (books: Book[]) => {
  const all = fold(books).fights
  return lastBoss(all) ?? chooseDefault(all)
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
  const loss = f.result === 'wipe' && firstLoss(f, r)
  if (loss) return Math.max(0.01, loss.t - 1)
  return mechanic?.t ?? Math.floor(f.duration * 0.37 * 10) / 10
}
const clamp = (t: number, f: Fight) => Math.min(f.duration, Math.max(0, t))
/** The tabs about one member at a time. */
const isPersonal = (section: Section) =>
  ['casts', 'aura', 'supplies', 'mana', 'loadout'].includes(section)

type AppProps = {
  initial: Book[]
  /** The built-in demo, which an import replaces. */
  sample?: boolean
  problem: string
  /** The archive was left out. The message about it offers to clear it. */
  leftOut?: boolean
  saved?: string
  /** Missing when the archive cannot be opened. */
  logs?: SavedLog[]
  focusFight?: string
  masked?: boolean
  start?: ReturnType<typeof reportLocation>
}
/** What the app held when it last worked, to go on from there after an error. */
let kept: AppProps | undefined
/** Whether names are hidden. Neither a new page nor the next start may bring them back. */
const mask = {
  get() {
    try {
      return localStorage.getItem('foreverlens.masked') === 'true'
    } catch {
      return false
    }
  },
  set(hidden: boolean) {
    try {
      localStorage.setItem('foreverlens.masked', String(hidden))
    } catch {
      /* A restricted browser forgets it with the page. */
    }
  },
}
function App({
  initial,
  sample = false,
  problem,
  leftOut = false,
  saved = '',
  logs: found,
  focusFight = '',
  masked = false,
  start,
}: AppProps) {
  const rail = useWorkspace()
  const { modules, save } = useModulePreferences()
  const journalVisible = modules.guide || modules.loot
  function visible(p: Page) {
    return p === 'journal' ? journalVisible : p === 'best' || p === 'talents' ? modules[p] : true
  }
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
  const [logs, listLogs] = useState(found)
  const firstFight = () =>
    initial.flatMap((b) => b.fights).find((a) => a.id === focusFight) || first(initial)
  // The desktop program first has to say whether a log folder is set. If so, there is no demo.
  const demoBooks = useRef(sample ? initial : undefined)
  const undecided = sample && !!window.lens
  const [books, load] = useState(undecided ? [] : initial),
    [example, showExample] = useState(sample && !undecided)
  const [id, select] = useState(() => firstFight()?.id)
  const [modal, open] = useState<View>(null),
    [hidden, hide] = useState(masked)
  const [actor, choose] = useState('')
  const [page, browse] = useState<Page>(start?.view ?? 'home')
  const [expanded, expand] = useState(false)
  const [filtered, filter] = useState(false)
  const homeScroll = useRef(0)
  const previousPage = useRef<Page>('summary')
  const journalOrigin = useRef<Page>('home')
  const journalScroll = useRef(0)
  const [nightOf, showNight] = useState<NightChoice | undefined>(() => {
    const [night] = start?.view === 'night' ? nights(initial) : []
    return night && { started: firstFight().started, latest: night.from }
  })
  const [journalZone, showZone] = useState<string>()
  const [journalBoss, showBoss] = useState<number>()
  const [journalCard, showCard] = useState<number>()
  const [journalItem, showItem] = useState<number>()
  const [bestChoice, selectBest] = useState<BestChoice>({ profile: 'hunter/marksmanship' })
  const [query, refine] = useState<Query>({})
  const [searchKey, restart] = useState(0)
  // What is open on 战斗总览: the tab, the metric of the member page and the member. All of it
  // outlasts the fight, so that a step to another pull goes on where one was.
  const [tab, showTab] = useState<{
    section: Section
    metric: Metric
    who: string
    /** The death to look at, on the tabs that show one. */
    at?: { time: number }
  }>({
    section: start?.section ?? 'damage',
    metric: 'damage',
    who: start?.who ?? '',
  })
  /** The tabs about one member at a time go on with whoever is open. The others start on the table. */
  const openSection = useCallback((section: Section, who?: string, time?: number) => {
    const ranking = metrics.find((m) => m === section)
    showTab((was) => ({
      section,
      metric: ranking ?? was.metric,
      who: who ?? (isPersonal(section) ? was.who : ''),
      at: time == null ? undefined : { time },
    }))
  }, [])
  const openMember = useCallback((who: string) => showTab((was) => ({ ...was, who })), [])
  const [reviewing, review] = useState<ReviewMode>('events')
  const holding = useRef(false)
  const onHold = useCallback((state: boolean) => {
    holding.current = state
  }, [])
  const [origin, rememberView] = useState<{
    y: number
    /** What was pressed. It gets the keyboard focus back. */
    row?: Element | null
    follow?: string
    from: 'summary' | 'review' | 'compare' | 'analysis' | 'find' | 'journal'
    original?: string
    /** The boss in the journal. */
    boss?: { zone: string; encounter: number }
  }>()
  function returnToDetail() {
    const { y = 0, row, boss } = origin ?? {}
    if (origin?.from === 'compare' && origin.original) pick(origin.original, 'compare')
    else if (boss) {
      // Where the journal was opened from stays what it was.
      const [from, height] = [journalOrigin.current, journalScroll.current]
      navigate('journal', boss.zone, boss.encounter)
      journalOrigin.current = from
      journalScroll.current = height
    } else navigate(origin?.from || 'summary')
    requestAnimationFrame(() => {
      window.scrollTo(0, y)
      if (!(row instanceof HTMLElement) || row === document.body) return
      // The journal was built anew.
      const label = row.ariaLabel
      const back =
        row.isConnected || !label
          ? row
          : document.querySelector<HTMLElement>(`main [aria-label="${CSS.escape(label)}"]`)
      back?.focus({ preventScroll: true })
    })
  }
  // How far down the Night page one of its pulls was opened. Unlike `origin` this outlasts a
  // jump into the replay and back.
  const [nightScroll, leaveNight] = useState<number>()
  const nightView = useRef<NightView | undefined>(undefined)
  function returnToNight() {
    const y = nightScroll || 0
    const view = nightView.current
    navigate('night')
    nightView.current = view
    requestAnimationFrame(() => {
      window.scrollTo(0, y)
      document.querySelector<HTMLElement>(`.nt [data-pull="${CSS.escape(f.id)}"]`)?.focus()
    })
  }
  /** Back to the page the journal was opened from, at the place where that page was. */
  function leaveJournal() {
    const from = journalOrigin.current
    const y = journalScroll.current
    if (from === 'home' || (!f && !['night', 'best', 'talents'].includes(from))) return navigate('home')
    navigate(from)
    requestAnimationFrame(() => window.scrollTo(0, y))
  }
  const fromOverview: Seek = (time, follow, play) => {
    const y = window.scrollY
    const row = document.activeElement
    jump(time)
    const from = page === 'review' || page === 'analysis' || page === 'find' ? page : 'summary'
    rememberView({ y, row, follow, from })
    if (play && !matchMedia('(prefers-reduced-motion: reduce)').matches) run(true)
  }
  function navigate(p: Page, zone?: string, encounter?: number, card?: number, drop?: number) {
    if (!visible(p)) p = f ? 'summary' : 'home'
    if (page === 'home') homeScroll.current = p === 'home' ? 0 : window.scrollY
    if (p === 'home' && !['home', 'night', 'journal', 'best', 'talents'].includes(page)) previousPage.current = page
    if (p === 'journal' && page !== 'journal') {
      journalOrigin.current = page
      journalScroll.current = window.scrollY
    }
    if (p === 'home' || p === 'night') {
      leaveNight(undefined)
      nightView.current = undefined
    }
    showZone(zone)
    showBoss(encounter)
    showCard(card)
    showItem(drop)
    rememberView(undefined)
    compareWith(undefined)
    open(null)
    mark('')
    run(false)
    browse(p)
    // An opened fight is the reader's choice from now on.
    if (p !== 'home' && p !== 'journal') choseAuto('')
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
  const [against, compareWith] = useState<string>()
  const [selected, death] = useState<LogEvent>(),
    [focus, mark] = useState('')
  const [metric, setMetric] = useState<Metric>('damage'),
    [period, changePeriod] = useState<Period>('now')
  const [t, setT] = useState(() => start?.time ?? (firstFight() ? initialTime(firstFight()) : 0)),
    [rate, speed] = useState(1),
    [playing, run] = useState(false)
  const [message, tell] = useState(problem),
    [report, publish] = useState<Report>(),
    [auto, choseAuto] = useState(''),
    [busy, working] = useState(''),
    [reading, showReading] = useState<{ file: string; part: number }>(),
    [drops, dropping] = useState(false)
  const input = useRef<HTMLInputElement>(null),
    notify = useRef(0)
  const pulls = useMemo(() => fold(books), [books])
  const all = pulls.fights
  const f = pulls.find(id) ?? all[0]
  const directory = useMemo(() => {
    const data = homeData(all, readChoices())
    return journalVisible ? data : { ...data,
      raids: data.raids.filter((z) => z.chosen),
      dungeons: data.dungeons.filter((z) => z.chosen),
    }
    // The daily summary can count a reset after all.
  }, [all, journalVisible, page])
  useEffect(() => {
    if (!visible(page)) browse(f ? 'summary' : 'home')
    if (!visible(journalOrigin.current)) journalOrigin.current = 'home'
    if (!modules.assistant && modal === 'assistant') open(null)
  }, [modules, page, modal, f])
  const landing = page === 'home' ? directory : null
  // The search on these pages looks for instances and bosses instead of events.
  const acrossFights = page === 'home' || page === 'night'
  const analysisNav = useNavStrip<HTMLDivElement>(page + en)
  function showSection(section: Section, who = '') {
    if (!f) return
    openSection(section, who)
    navigate('summary')
  }
  const before = useMemo(
    () => (f?.result === 'wipe' ? previousAttempt(f, all) : undefined),
    [f, all],
  )
  const comparison =
    origin?.from === 'compare'
      ? pulls.find(origin.original)
      : page === 'compare'
        ? f
        : undefined
  // Before anything reads a member's number.
  useMemo(() => numberMembers(books), [books])
  const r = useMemo(() => {
    setFightLocale(f)
    return f ? roster(f, hidden) : null
  }, [f, hidden, locale, books])
  const previous = useRef<number>(0)
  const tick = useRef(t)
  tick.current = t
  const say = (s: string) => {
    tell(s)
    clearTimeout(notify.current)
    notify.current = window.setTimeout(() => tell(''), 6500)
  }
  /** What went wrong the time before is over once the desktop program is asked again. */
  const ask = (job?: Promise<unknown>) => {
    tell('')
    job?.catch((e) => say(hostError(e)))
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
    const next = pulls.find(key)
    if (!next) return
    desktop.reset()
    select(next.id)
    choseAuto('')
    refine({})
    if (page !== 'summary') openMember('')
    previousPage.current = 'summary'
    navigate(target || (page === 'journal' || page === 'best' || page === 'talents' || acrossFights ? 'summary' : page))
    setT(initialTime(next))
    run(false)
    open(null)
    mark('')
    choose('')
    changePeriod('now')
  }
  function show(type: View) {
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
        acrossFights &&
        (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || e.key === '/')
      ) {
        e.preventDefault()
        show('locate')
        return
      }
      if (page === 'best' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        focusSearch('.best-search input')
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
      if (e.key === 'Escape' && !e.repeat && origin && !document.fullscreenElement) {
        // An open list or menu closes first.
        const menu = 'popover' in document.body && document.querySelector(':popover-open')
        if (menu || (e.target as HTMLElement)?.matches('select')) return
        e.preventDefault()
        returnToDetail()
        return
      }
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
  }, [modal, f, play, busy, page, origin])
  const importFiles = async (files: File[]) => {
    if (!files.length || busy) return
    open(null)
    run(false)
    tell('')
    publish(undefined)
    const batch: Book[] = [],
      lines: Report['lines'] = []
    for (const [i, file] of files.entries()) {
      working('读取日志 ' + (i + 1) + ' / ' + files.length)
      const progress = (part: number) => showReading({ file: file.name, part })
      progress(0)
      try {
        const book = await readFile(file, progress)
        batch.push(book)
        if (book.warnings.includes(logProblems.clock))
          lines.push({ file: file.name, text: logProblems.clock })
      } catch (e) {
        const text = e instanceof LogError ? e.message : logProblems.unreadable
        lines.push({ file: file.name, text })
      }
    }
    let bosses = 0
    if (batch.length) {
      const names = new Set(batch.map((b) => b.file))
      const previous = leftOut ? [] : await previousImports(names)
      for (const { file, source } of previous)
        if (names.has(source ?? file)) await reopen(file)
      if (example) forgetMembers()
      const { books, watched } = now.current
      const combined = new Map(books.map((b) => [b.file, b]))
      const onDisk = new Map(desktop.logs.map((log) => [log.file, log.size]))
      const opened = assignImports(books, batch, previous, onDisk)
      for (const b of opened) {
        carryDecisions(combined.get(b.file), b)
        combined.set(b.file, b)
      }
      // The log that is being watched comes back by itself.
      const isOpen = (b: Book) => books.some((x) => x.fights === b.fights)
      work.imported(opened.filter((b) => b.file !== watched || !isOpen(b)))
      // What was known of the others came from another reading.
      desktop.forget(opened.map((b) => b.file).filter((file) => file !== watched))
      const next = first(opened)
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
      bosses = fold(opened).fights.filter(isPull).length
    }
    working('')
    showReading(undefined)
    if (lines.length) publish({ logs: batch.length, pulls: bosses, lines })
    else say(loaded(batch.length, bosses, en))
  }
  async function saveHere() {
    if (example) return false
    open(null)
    const label = en ? 'Saving… ' : '正在保存 '
    working(label)
    try {
      // A log goes on after its last fight.
      const whole = books.map((b) => ({ ...b, read: desktop.seen[b.file]?.read ?? b.read }))
      const { date, logs } = await remember(whole, id, (done) =>
        working(label + Math.round(done * 100) + '%'),
      )
      dateSaved(date)
      listLogs(logs)
      setSavedFight(id)
      work.recount()
      say(en ? 'Saved on this computer.' : '已保存到本机，下次启动直接打开这一晚。')
      return true
    } catch (e) {
      say((en ? 'Not saved. ' : '没有保存。') + reason(e, en))
      return false
    } finally {
      working('')
    }
  }
  const work = useUnsaved(books, example, saveHere)
  useEffect(() => {
    const nothing = !books.length && !!demoBooks.current
    kept = {
      initial: nothing ? demoBooks.current! : books,
      sample: example || nothing,
      problem: '',
      saved: snapshot,
      logs,
      focusFight: id,
      masked: hidden,
    }
  }, [books, example, snapshot, logs, id, hidden])
  useEffect(() => mask.set(hidden), [hidden])
  useEffect(() => {
    if (!example && !leftOut) void keepResults(books)
  }, [books, example, leftOut])
  // How far the pulls of other evenings got, for the page of a boss.
  const [results, setResults] = useState<ReadonlyMap<string, Result[]>>(new Map())
  useEffect(() => {
    if (page !== 'journal' || !window.lens || leftOut) return
    let here = true
    const refresh = () =>
      savedResults().then(
        (map) => here && setResults(map),
        () => {},
      )
    void refresh()
    const leave = fillResults(refresh)
    return () => {
      here = false
      leave()
    }
  }, [page, logs, books, leftOut])
  const pastResults = useMemo(
    () => [...results].flatMap(([file, list]) => (!example && books.some((b) => b.file === file) ? [] : [list])),
    [results, books, example],
  )
  // The next save would bring a removed log back, so it is closed as well. The log that is
  // being watched stays open: only its new fights would arrive after this.
  async function removeSaved(file?: string, keep?: boolean) {
    try {
      await forget(file, keep)
    } catch (e) {
      say((en ? 'Not removed. ' : '没有移除。') + reason(e, en))
      return
    }
    if (leftOut && file === undefined) say(en ? 'Saved logs cleared.' : '存档已清除。')
    const gone = file === undefined ? (logs ?? []).map((log) => log.file) : [file]
    const rest = (logs ?? []).filter((log) => !gone.includes(log.file))
    listLogs(rest)
    // The message from the start may be about a log that is gone now.
    if (!leftOut) tell((text) => (text === problem ? unreadable(rest) : text))
    if (!rest.length) {
      dateSaved('')
      setSavedFight('')
    }
    const stays = (b: Book) => b.file === now.current.watched || !gone.includes(b.file)
    if (now.current.books.every(stays)) return
    let next: Book[] = []
    if (!now.current.books.some(stays)) {
      // The last evening of what else is saved takes the place of the log.
      if (rest.length && !leftOut) next = (await restore(false))?.books ?? []
      // With a log folder there is no demo.
      if (!next.length && !logFolder) demoBooks.current ??= await preload()
    }
    // The watcher may have sent its log meanwhile.
    const { books } = now.current
    desktop.forget(books.filter((b) => !stays(b)).map((b) => b.file))
    const stay = books.filter(stays)
    const left = stay.length ? stay : next
    if (left.some((b) => b.fights.some((x) => x.id === id))) return load(left)
    desktop.reset()
    if (left.length || logFolder) {
      load(left)
      const target = first(left)
      if (target) {
        select(target.id)
        setT(initialTime(target))
      }
    } else showDemo()
    refine({})
    rememberView(undefined)
    mark('')
    choose('')
    changePeriod('now')
    run(false)
    browse('home')
  }
  /** A log that is saved is opened before anything else is done with it, or its rulings go. */
  async function reopen(file: string) {
    const opened = () => now.current.books.find((b) => b.file === file)
    const saved = logs?.find((log) => log.file === file)
    if (opened() || !saved || saved.unread) return opened()
    const book = await openSaved(file)
    if (!book) listLogs(savedLogs())
    else if (!opened()) {
      if (example) forgetMembers()
      flushSync(() => {
        load((list) => inOrder([...(list === demoBooks.current ? [] : list), book]))
        showExample(false)
      })
    }
    return opened()
  }
  async function openArchived(file: string) {
    const book = await reopen(file)
    const fight = book && first([book])
    if (fight) now.current.pick(fight.id, 'summary')
  }
  async function archive(names: boolean, profile: Profile) {
    open(null)
    working('正在打包便携复盘 HTML…')
    try {
      const end = await saveBook(books, names, profile, () => working(''))
      if (end === 'cancelled') return
      if (end === 'interrupted') {
        say(
          en
            ? 'Not exported. Could not write the file. Check disk space or pick another folder.'
            : '没有导出。文件写不进去，请检查磁盘空间或换个位置。',
        )
        return
      }
      // Without names it is no copy of the log.
      if (names) work.exported()
      if (end) say(en ? 'Exported.' : '已导出。')
      else say(en ? 'Download started.' : '已开始下载。')
    } catch (e) {
      say((en ? 'Not exported. ' : '没有导出。') + reason(e, en))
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
    // What made the page fail may be in the archive.
    reopen: async (file) => !leftOut && reopen(file),
    receive(updates, follow, asked) {
      const { books: merged, ready: fresh } = combineFiles(example ? [] : books, updates)
      const ready = fresh && fold(merged).find(fresh.id)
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
      const wanted = asked && page === 'home' && first(merged.filter((b) => b.file === asked))
      // While an existing file is still being read, the best fight so far stays in front.
      const undecided = page === 'home' && id === auto && updates.some((u) => u.opening)
      const found = !keep || example || undecided ? first(merged) : undefined
      const target = shouldJump ? ready : wanted || found
      if (target) choseAuto(target === found && !wanted && !shouldJump ? target.id : '')
      if (example) forgetMembers()
      showExample(false)
      load(merged)
      if (target) {
        previousPage.current = 'summary'
        select(target.id)
        refine({})
        if (acrossFights && !shouldJump) {
          // Reading an existing file on startup should populate these pages, not leave them.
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
      const log = page !== 'home' && desktop.logs.find((x) => x.file === asked)
      if (log) say(en ? 'Loaded the log of ' + logTime(log) : '已读取 ' + logTime(log) + ' 的日志')
      if (ready && shouldJump)
        say(
          en
            ? 'New report · ' + (ready.result === 'wipe' ? 'Wipe' : 'Kill')
            : '已生成战报 · ' + (ready.result === 'wipe' ? '团灭复盘' : '击杀总览'),
        )
      return ready
    },
    jump(to) {
      const pull = pulls.find(to.id)
      if (!pull || busy) return
      // The next frame of a replay that is running would set the time back.
      flushSync(() => run(false))
      pick(to.id, to.page === 'casts' ? 'summary' : to.page)
      const person =
        to.member != null ? pull.actors.filter((a) => a.kind === 'player')[to.member] : undefined
      if (to.page === 'summary') openSection(to.section || 'damage', person?.id ?? '')
      if (to.page === 'casts') openSection('casts', person?.id ?? '', person && to.time)
      if (to.page === 'battle' && to.time != null) {
        setT(clamp(to.time, pull))
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) run(true)
        rememberView({
          y: 0,
          from: to.section === 'mana' ? 'summary' : 'review',
          follow: person?.samples.length ? person.id : undefined,
        })
      }
    },
    showControl: () => show('control'),
    error: say,
    unread: ({ file, state }) =>
      publish((report) => withLine(report, file, readerProblem(state))),
    // After two crashes in a row only what the player asks for is opened.
    rows: (files) =>
      leftOut ? [] : logRows(files, own, desktop.seen, desktop.host?.info ?? idle, logs),
  })
  // For work that goes on after a wait.
  const own = example ? [] : books
  const now = useRef({ books: own, pick, watched: '' })
  now.current = { books: own, pick, watched: desktop.host?.info.file ?? '' }
  // On 战斗总览 a member opens on top of the team, and the tabs about him alone on top of his page.
  const opened = page === 'summary' && r?.actors.has(tab.who) ? tab.who : ''
  useHistory(
    {
      page: JSON.stringify([page, f?.id, journalZone, journalBoss, journalCard]),
      open: page === 'summary' ? JSON.stringify([tab.section, opened]) : '',
      depth: !opened ? 0 : isPersonal(tab.section) ? 2 : 1,
    },
    (place, view) => {
      const [to, fight, zone, encounter, card] = JSON.parse(place)
      if (to === origin?.from && fight === (origin?.original ?? id)) return returnToDetail()
      if (to === 'night' && nightScroll !== undefined) return returnToNight()
      if (fight !== id) pick(fight, to)
      navigate(to, zone ?? undefined, encounter ?? undefined, card ?? undefined)
      if (!view) return
      const [section, who] = JSON.parse(view)
      const same = fight === id
      if (!same || section !== tab.section || who !== tab.who)
        openSection(section, who, same ? tab.at?.time : undefined)
      if (opened && !who) toMember(opened)
    },
  )
  const replay = f && r ? { f, r, t, seek: jump } : null
  const current = books.find((b) => b.file === f?.file)
  const inAnalysis = page === 'analysis' || page === 'find' || page === 'compare'
  const navPage = inAnalysis ? 'analysis' : page
  const journalBack =
    journalOrigin.current === 'best' ? (en ? 'Back to BiS' : '返回 BiS') :
    journalOrigin.current === 'talents' ? (en ? 'Back to talents' : '返回推荐天赋') :
    journalOrigin.current === 'night'
      ? en
        ? 'Back to daily summary'
        : '返回今日总结'
      : journalOrigin.current === 'home' || !f
        ? en
          ? 'Back to home'
          : '返回主页'
        : en
          ? 'Back to report'
          : '返回战报'
  const member = r?.actors.get(actor)
  const openHomeFight = (fight: Fight) => pick(fight.id, 'summary')
  const openJournal = (zone: string, encounter?: number) => navigate('journal', zone, encounter)
  const rows = landing
    ? logRows(desktop.logs, own, desktop.seen, desktop.host?.info ?? idle, logs)
    : []
  async function openLog(log: LogRow) {
    if (log.state === 'reading') return desktop.expect(log.file)
    const book = await reopen(log.file)
    // What is saved of it may turn out to be damaged.
    if (log.state !== 'read' || (!book && log.bosses !== 0)) {
      publish((report) => withLine(report, log.file))
      desktop.read(log)
    }
    const fight = book && first([book])
    if (fight) now.current.pick(fight.id, 'home')
  }
  function showDemo() {
    const list = demoBooks.current ?? []
    const fight = first(list)
    if (!fight) return
    load(list)
    showExample(true)
    select(fight.id)
    setT(initialTime(fight))
  }
  function visitDemo() {
    if (!example) showDemo()
    navigate('summary')
  }
  const showSaved = () => {
    show('control')
    // By way of the strip, which then names the section.
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('.ctrl-jumps [aria-controls=saved-options]')?.click(),
    )
  }
  const closed = (logs ?? []).filter((x) => !x.unread && !own.some((b) => b.file === x.file))
  const moreSaved = <MoreSaved logs={closed} open={showSaved} en={en} />
  const logFolder = desktop.host?.options.directory
  useEffect(() => {
    if (logFolder === undefined || !demoBooks.current) return
    if (!logFolder) {
      if (!books.length) showDemo()
    } else if (example) {
      forgetMembers()
      load((list) => (list === demoBooks.current ? [] : list))
      showExample(false)
      browse('home')
    }
  }, [logFolder])
  const live = desktop.host?.info.state ?? 'off'
  const starting = example || !f || (f.id === auto && ['starting', 'reading'].includes(live))
  const close = () => open(null)
  const showDeaths = (e?: LogEvent) => {
    death(e)
    show('death')
  }
  const tucked = useTuckedBar(desktop.host)
  const liveBar = desktop.host && (
    <LiveBar
      small={tucked}
      host={desktop.host}
      open={() => show('control')}
      quick={desktop.quick}
      follow={(file) => ask(window.lens?.watchLog(file))}
      en={en}
      hidden={hidden}
      other={desktop.ready?.id !== f?.id ? desktop.ready : undefined}
      jump={() => {
        if (desktop.ready)
          pick(desktop.ready.id, desktop.ready.result === 'wipe' ? 'review' : 'summary')
      }}
    />
  )
  return (
    <VisibleModules.Provider value={modules}>
    <OpenBest.Provider value={!modules.best ? undefined : (actor, profile) => {
      selectBest({ profile, actor, horde: bestChoice.horde })
      navigate('best')
    }}>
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
              : id === 'night' && nightScroll !== undefined
                ? returnToNight()
                : navigate(id)
          }
          library={() => show('library')}
          settings={() => show('control')}
          archive={() => show('archive')}
          help={() => show('help')}
          pick={(fight) => pick(fight.id)}
        />
        <div className="wrap workspace-tools">
          {page === 'best' || page === 'talents' ? (
            <button className="workspace-back" onClick={() => navigate(f ? 'summary' : 'home')}>
              <ArrowLeft /><span>{f ? (en ? 'Back to report' : '返回战报') : (en ? 'Back to home' : '返回主页')}</span>
            </button>
          ) : page === 'journal' ? (
            <button
              className="workspace-back"
              title={journalBack}
              onClick={leaveJournal}
            >
              <ArrowLeft /> <span>{journalBack}</span>
            </button>
          ) : (
            <button
              className={acrossFights ? 'workspace-search home-search' : 'workspace-search'}
              aria-haspopup={acrossFights ? 'dialog' : undefined}
              aria-keyshortcuts="Control+k Meta+k"
              title={
                acrossFights
                  ? en
                    ? 'Find an instance or boss (' + spoken('K') + ')'
                    : '搜索副本或首领 (' + spoken('K') + ')'
                  : en
                    ? 'Find an event in this fight (' + spoken('K') + ')'
                    : '查找本场战斗事件 (' + spoken('K') + ')'
              }
              disabled={!f && !acrossFights}
              onClick={() => (acrossFights ? show('locate') : findInFight())}
            >
              <Search />
              <span>
                {acrossFights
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
          {tucked && liveBar}
          {modules.assistant && !acrossFights && page !== 'best' && page !== 'talents' && (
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
            className="square fl-pick"
            aria-pressed={hidden}
            title={hidden ? '恢复姓名' : '隐藏角色姓名'}
            onClick={() => {
              // The search would go on with a name that nobody has any more.
              if (r && namesSomebody(r, [query.free, query.spell].join(' '))) {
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
      {!tucked && liveBar}
      <div className="notices">
        {!!message && (
          <div role="status">
            {leftOut && message === problem ? (
              <LeftOut
                text={message}
                en={en}
                clear={() => void removeSaved()}
                close={() => tell('')}
              />
            ) : (
              <button className="message" title={en ? 'Dismiss' : '关闭提示'} onClick={() => tell('')}>
                <Info />
                {message}
                <X />
              </button>
            )}
          </div>
        )}
        {report && (
          <ImportReport report={report} en={en} hidden={hidden} close={() => publish(undefined)} />
        )}
      </div>
      {modal === 'control' && !desktop.host && (
        <Modal title={en ? 'Settings' : '设置'} close={close}>
          <div className="desktop-body">
            <ModuleControls en={en} save={save} />
            <PortraitSetting en={en} />
          </div>
        </Modal>
      )}
      {modal === 'control' && desktop.host && (
        <DesktopControls moduleSettings={<ModuleControls en={en} save={save} />} host={desktop.host} en={en} close={close} hidden={hidden}>
          <SavedLogs
            logs={logs}
            open={openArchived}
            remove={removeSaved}
            hidden={hidden}
            en={en}
          />
        </DesktopControls>
      )}
      {landing ? (
        <HomePage
          data={landing}
          en={en}
          files={books.length}
          notice={<RecordingNote books={books} time={pulls.time} en={en} />}
          start={
            starting && (
              <StartBanner
                host={desktop.host}
                rows={rows}
                en={en}
                hidden={hidden}
                open={openLog}
                choose={() => ask(window.lens?.directory())}
                rescan={() => ask(window.lens?.rescan())}
                setup={() => show('control')}
                importLog={() => input.current?.click()}
                demo={demoBooks.current?.length ? visitDemo : undefined}
              />
            )
          }
          logs={
            rows.length > 0 ? (
              <RecentLogs
                rows={rows}
                quiet={starting ? undefined : quietLog(rows)}
                more={
                  <MoreSaved
                    logs={closed.filter((x) => !rows.some((r) => r.file === x.file))}
                    open={showSaved}
                    en={en}
                  />
                }
                current={example ? undefined : f?.file}
                open={openLog}
                en={en}
                hidden={hidden}
              />
            ) : moreSaved
          }
          demo={example}
          current={f}
          saved={!!snapshot && !!f && pulls.find(savedFight) === f}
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
          supplies={() => showSection('supplies')}
        />
      ) : page === 'night' ? (
        <main className="wrap" tabIndex={-1}>
          {/* Until then the figures of the last evening are those of a part of it. */}
          {desktop.catchingUp !== undefined && !nightOf && (
            <p className="night-rest" role="status">
              <LoaderCircle />
              {(en ? 'Reading the other logs of this evening · ' : '正在读取这一晚的其他日志 · ') +
                Math.floor(desktop.catchingUp * 100) + '%'}
            </p>
          )}
          <NightPage
            hidden={hidden}
            books={books}
            demo={example}
            en={en}
            chosen={nightOf}
            choose={showNight}
            view={nightView}
            open={(key, death) => {
              const y = window.scrollY
              pick(key, 'summary')
              // Not on the tab that some other fight was left on.
              openSection(death == null ? 'damage' : 'death', '', death)
              leaveNight(y)
            }}
            saved={savedEvenings().filter((evening) =>
              evening.files.some((file) => !own.some((b) => b.file === file)),
            )}
            fetch={async (files) => {
              for (const file of files) await reopen(file)
              // The arrows go when nothing else is left to open. Say why.
              const lost = savedLogs().filter((log) => log.unread && files.includes(log.file))
              if (lost.length) say(unreadable(lost))
              return now.current.books
            }}
            missing={(files) => {
              const lost = desktop.catchingUp === undefined ? lostLogs(files, own, desktop.seen) : []
              // One that is damaged will stay so.
              const again = lost.filter((log) => !unusable(desktop.seen[log.file].state))
              return lost.length > 0 && (
                <LostLogs logs={lost} again={again.length ? () => desktop.retry(again) : undefined} en={en} />
              )
            }}
          />
          {moreSaved}
        </main>
      ) : page === 'talents' ? (
        <main className="wrap" tabIndex={-1}>
          <TalentPlans en={en} choice={bestChoice} change={selectBest} />
        </main>
      ) : page === 'best' ? (
        <main className="wrap" tabIndex={-1}>
          <Best
            en={en}
            choice={bestChoice.actor && f?.actors.includes(bestChoice.actor)
              ? { ...bestChoice, character: r?.name(bestChoice.actor.id) }
              : { ...bestChoice, actor: undefined, character: undefined }}
            change={selectBest}
            journal={(source) => navigate('journal',
              catalog.find((b) => b.encounter === source.encounter)?.zone,
              source.encounter, undefined, source.drop)}
          />
        </main>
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
            initialItem={journalItem}
            all={all}
            past={pastResults}
            demo={example}
            current={f}
            en={en}
            pick={pick}
            watch={(key, time, zone, encounter) => {
              const y = window.scrollY
              const row = document.activeElement
              pick(key, 'battle')
              setT(time)
              rememberView({ y, row, from: 'journal', original: f?.id, boss: { zone, encounter } })
            }}
            importLog={() => input.current?.click()}
          />
        </main>
      ) : f && r && replay ? (
        <main className="wrap" tabIndex={-1}>
          <FightHead
            f={f}
            r={r}
            all={all}
            pick={pick}
            journal={(zone) => navigate('journal', zone)}
            demo={example}
            section={page === 'summary' ? tab.section : undefined}
            open={openSection}
            back={
              origin ? returnToDetail : nightScroll === undefined ? undefined : returnToNight
            }
            fromNight={!origin}
            compare={
              before && (page === 'summary' || page === 'review')
                ? () => {
                    navigate('compare')
                    compareWith(before.id)
                  }
                : undefined
            }
            replay={
              page === 'battle'
                ? undefined
                : () => {
                    navigate('battle')
                    setT(0)
                    run(true)
                  }
            }
          />
          {page === 'summary' && <RecordingNote books={books} time={pulls.time} pull={f} en={en} />}
          {(page === 'review' || origin?.from === 'review') && (
            <KeepReport active={page === 'review'} r={r} key={f.id}>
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
                mode={reviewing}
                view={review}
                en={en}
                demo={example}
              />
            </KeepReport>
          )}
          {(page === 'summary' || origin?.from === 'summary') && (
            <div hidden={page !== 'summary'}>
              <RaidHome
                demo={example}
                journal={(zone) => navigate('journal', zone)}
                inactive={page !== 'summary'}
                {...tab}
                open={openSection}
                select={openMember}
                onHold={onHold}
                f={f}
                r={r}
                all={all}
                before={before}
                pick={pick}
                review={() => navigate('review')}
                hidden={hidden}
                seek={fromOverview}
                find={find}
              />
            </div>
          )}
          {inAnalysis && (
            <div
              {...analysisNav}
              className="analysis-tools fl-switch"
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
            <KeepReport active={page === 'compare'} r={r} key={comparison.id}>
              <Attempts
                key={comparison.id}
                f={comparison}
                all={all}
                against={against}
                hidden={hidden}
                pick={pick}
                seek={(key, time, follow) => {
                  const y = window.scrollY
                  const row = document.activeElement
                  pick(key, 'battle')
                  setT(time)
                  rememberView({ y, row, follow, from: 'compare', original: comparison.id })
                }}
              />
            </KeepReport>
          )}
          {(page === 'analysis' || origin?.from === 'analysis') && (
            <KeepReport active={page === 'analysis'} r={r} key={f.id}>
              <Insights
                {...replay}
                seek={fromOverview}
                inspect={find}
                supplies={(who) => showSection('supplies', who)}
                mana={(who) => showSection('mana', who)}
              />
            </KeepReport>
          )}
          {(page === 'find' || origin?.from === 'find') && (
            <KeepReport active={page === 'find'} r={r} key={f.id + searchKey}>
              <Finder
                {...replay}
                seek={fromOverview}
                query={query}
                setQuery={refine}
                mana={(who) => showSection('mana', who)}
                hidden={hidden}
                ask={modules.assistant ? () => show('assistant') : undefined}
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
            <ProjectLinks en={en} />
          </footer>
        </main>
      ) : (
        <main className="wrap empty" tabIndex={-1}>
          <h1>打开本地战斗日志</h1>
          <p>点击导入日志，或拖入 WoWCombatLog 文本。</p>
        </main>
      )}
      {modal === 'locate' && acrossFights && (
        <HomeSearch
          data={directory}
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
          <Library {...pulls} books={books} current={f} pick={pick} hidden={hidden} />
          {moreSaved}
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
              <small>{fightName(f)}</small>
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
            {window.lens && (
              <>
                <h3>本机存档</h3>
                <p>
                  {en
                    ? 'This evening opens by itself next time, with names, assignments and rulings.'
                    : '下次启动直接打开这一晚，含姓名、分工和判定。'}
                  {snapshot && (en ? ' Last saved ' : '上次保存 ') + snapshot}
                </p>
                <div className="credits">
                  <button className="gold" disabled={example} onClick={saveHere}>
                    <HardDrive />
                    {example ? '导入日志后可保存' : snapshot ? '更新本机存档' : '保存到本机'}
                  </button>
                  {!!logs?.length && (
                    <button className="more" onClick={showSaved}>
                      {en ? 'Manage saved logs' : '管理存档'}
                    </button>
                  )}
                </div>
                <h3>{en ? 'Offline HTML' : '离线 HTML'}</h3>
              </>
            )}
            <p>
              {en
                ? 'One HTML file with ' +
                  all.length +
                  ' fights from ' +
                  books.length +
                  (books.length === 1 ? ' log' : ' logs') +
                  ' that opens offline, without assignments and rulings.'
                : books.length +
                  ' 份日志，' +
                  all.length +
                  ' 场战斗，存为一个离线 HTML，不含分工和判定。'}
            </p>
            <SaveReport en={en} books={books} save={archive} />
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
            <h3>{en ? 'Find' : '查找'}</h3>
            <p>
              {en
                ? 'Press ' +
                  spoken('K') +
                  ' to search the current page. In the journal, prefix with item: to search loot only.'
                : '按 ' + spoken('K') + ' 搜当前页面；在首领图鉴里以「物品：」开头可只搜掉落。'}
            </p>
            <p>
              {en
                ? 'In Events, click any row to inspect ±2 seconds around it, or double-click to jump straight into replay.'
                : '「事件查找」里单击看前后 2 秒上下文，双击直接进站位回放。'}
            </p>
            {desktop.host && (
              <>
                <h3>{en ? 'Between pulls' : '开怪间隙'}</h3>
                <p>
                  {en
                    ? 'Press ' +
                      hotkeys.briefKey +
                      ' for quick review and ' +
                      hotkeys.mainKey +
                      ' to show or hide the main window. Click any death or cast inside quick review to replay it.'
                    : '默认按 ' +
                      hotkeys.briefKey +
                      ' 呼出战后速览，' +
                      hotkeys.mainKey +
                      ' 显隐主窗口；点速览里的阵亡或读条就能直接回看。'}
                </p>
                <p>
                  {en
                    ? 'In game, type /fl for post-fight stats and /fl status to check combat logging.'
                    : '游戏里敲 /fl 看战后战报，敲 /fl status 查日志记录状态。'}
                </p>
              </>
            )}
            <h3>{en ? 'Replay' : '站位回放'}</h3>
            <p>
              {en
                ? 'Space plays/pauses, ← → step 1s (hold Shift for 5s), and Home jumps to pull. Drag to pan, scroll to zoom, double-click to reset, and press Esc to go back.'
                : '空格播放/暂停，← → 步进 1 秒（按住 Shift 跳 5 秒），Home 回到开怪。拖动平移、滚轮缩放、双击复位，按 Esc 回到原页面。'}
            </p>
            <p>
              {en
                ? 'Dashed rings around the boss mark 10 and 20 yards. Unit rings show health, arrows show facing, and thin tethers point to true positions when stacked. Units fade out after 5 seconds without position data.'
                : '首领周围的虚线圈分别是 10 码和 20 码；圆环代表血量、箭头代表朝向，人群重叠时会用细线指向真实站位。超过 5 秒没有位置采样时单位会变淡。'}
            </p>
            <h3>{en ? 'Marks' : '记号'}</h3>
            <p>
              {en
                ? '≈ and striped bars mark estimated starts or ends. In Supplies, ≈ means a flask was inferred from an earlier aura—since one flask covers multiple pulls, switch to Flask casts and include pre-pull casts to see when it was drunk.'
                : '≈ 和斜纹表示起止时间缺失、按推定显示。「消耗品」里的 ≈ 说明合剂是由开怪前的光环推算出来的；一瓶合剂管多场，想看具体什么时候喝的，切到「合剂施放」并勾选「含战前施放」。'}
            </p>
            <h3>{en ? 'Numbers' : '数据口径'}</h3>
            <p>
              {en
                ? 'Damage excludes overkill and includes pets plus damage into enemy shields. Healing excludes overhealing; absorbs count toward rankings and have their own column. Damage taken counts only what each player took directly. Per-second rates use the active time window.'
                : '伤害扣除过杀，计入宠物和打在敌方护盾上的伤害；治疗扣除过量，护盾吸收计入排名并单列一栏；承伤只算成员本人。每秒数值按当前选定区间计算。'}
            </p>
            <p>
              {en
                ? 'Hits taken under crowd control stay team-level unless you explicitly confirm them.'
                : '被控制时吃的技能默认不算个人失误，手动确认后才计入。'}
            </p>
            <h3>{en ? 'Logs' : '日志'}</h3>
            <p>
              {en ? 'Drop one or more WoWCombatLog files from ' : '把 '}
              <code>{folder('_forever_\\Logs')}</code>
              {en
                ? ' onto the window. Use Save report to keep them locally or export a standalone offline HTML.'
                : ' 里的 WoWCombatLog 文件拖进窗口即可（支持多选）。通过「另存个人复盘」可存到本机，或导出成单文件离线 HTML。'}
            </p>
            <p>
              {en
                ? 'All log analysis runs locally. The optional AI assistant only sends what you explicitly review and confirm.'
                : '所有日志均在本机解析；可选的复盘助手只会在你预览并确认后才发送对应内容。'}
            </p>
            <div className="credits">
              <Reference site="wowhead">Wowhead 无限</Reference>
              <Reference site={'wow:' + currentLocale()}>魔兽世界官网</Reference>
              {/* A credit, not a link: uploading a log there shares other people's data. */}
              <span>{en ? 'Boss portraits: Warcraft Logs' : '首领头像来自 Warcraft Logs'}</span>
            </div>
            <p>
              {en
                ? 'Drop chances are adapted from EG Link (Efficient Games, CC BY 4.0) and Forever Drop Tables (CC BY-SA 4.0), and are licensed under CC BY-SA 4.0.'
                : '掉落几率整理自 EG Link（Efficient Games，CC BY 4.0）和 Forever Drop Tables（CC BY-SA 4.0），按 CC BY-SA 4.0 授权。'}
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
              <span>松开以导入本地日志</span>
            </>
          ) : (
            <>
              <LoaderCircle />
              {reading ? (
                <ReadingLog title={busy} {...reading} hidden={hidden} />
              ) : (
                <span>{busy}</span>
              )}
            </>
          )}
        </div>
      )}
    </div>
    </OpenBest.Provider>
    </VisibleModules.Provider>
  )
}
addEncounterNames(catalog)
const root = createRoot(document.getElementById('app')!)
let run = 0
const launch = (props: AppProps) =>
  root.render(
    <Boundary key={++run} failed={() => void recover().catch(() => stop(true))}>
      <App {...props} />
    </Boundary>,
  )
const stop = (lost: boolean) => root.render(<Stopped lost={lost} />)
let failures = 0,
  failed = -Infinity
/** An error while drawing leaves nothing on the page. */
async function recover() {
  const now = performance.now()
  failures = now - failed < 60000 ? failures + 1 : 1
  failed = now
  // Right after the start, or when it happens again, newer guide data can be the reason. Then the
  // program loads the page without them.
  if (await window.lens?.contentFailed?.(failures)) return
  const last = kept
  const open = last && !last.sample ? last.initial : []
  if (last && failures === 1) launch({ ...last, problem: setback('error', 'home') })
  else if (window.lens && failures < 3) {
    // Without a last state the archive has just been opened.
    if (!last) failures = 2
    await startup({
      open: open.filter((b) => !isHeld(b)),
      masked: last?.masked,
      lost: pending(open.filter(isHeld)).rulings,
    })
  } else {
    const { logs, rulings } = pending(open)
    return stop(logs > 0 || rulings)
  }
  // The log that is being watched only sends what is new.
  if (last) void window.lens?.rescan()
}
/** `after` holds what the app goes on with when it failed with the archive. */
async function startup(after?: { open: Book[]; masked?: boolean; lost: boolean }) {
  const en = currentLocale() === 'en'
  const crash = after ? undefined : await window.lens?.crash()
  let leftOut = !!after || (!!crash && crash.count > 1)
  let record: Awaited<ReturnType<typeof restore>>
  let logs: SavedLog[] | undefined
  let trouble = ''
  try {
    record = await restore(leftOut)
    leftOut &&= !!record
    logs = record?.logs ?? []
    trouble = unreadable(logs)
  } catch (e) {
    trouble = reason(e, en)
    // The newer version can still open what it wrote, so nothing offers to clear it.
    leftOut = (e as Error).name !== 'VersionError'
    if (leftOut) trouble = (en ? 'The saved logs cannot be opened. ' : '存档打不开。') + trouble
  }
  const cause = crash?.memory ? 'memory' : crash?.count ? 'crash' : 'error'
  const back =
    (after || crash?.count || crash?.data) &&
    setback(cause, leftOut ? 'without' : after ? 'home' : 'opened', (after ?? crash)?.lost, crash?.data)
  const problem = [back, trouble].filter(Boolean).join(en ? ' ' : '')
  const masked = after?.masked ?? mask.get()
  if (record?.books.length)
    return launch({
      initial: record.books,
      masked,
      saved: record.date,
      logs,
      focusFight: record.fight,
      problem,
    })
  if (after?.open.length) return launch({ initial: after.open, masked, logs, problem, leftOut })
  const initial = await preload()
  // Private offline reports may open at a particular pull. An explicit
  // URL bookmark takes priority over a starting view in the file.
  const bookmark = window.location.hash || document.getElementById('app')?.dataset.bookmark
  const start =
    !demo && !window.lens && bookmark
      ? reportLocation(fold(initial).fights, bookmark)
      : undefined
  launch({
    initial,
    sample: demo,
    masked,
    start,
    focusFight: start?.id,
    logs,
    problem,
    leftOut,
  })
}
startup().catch(() =>
  launch({
    initial: [],
    problem: '无法载入内置数据。请使用新版 Edge 或 Chrome 并重新导入日志。',
  }),
)
