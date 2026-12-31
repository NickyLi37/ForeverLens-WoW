import { useCallback, useRef, useState, useEffect } from 'react'
import { hostError, type Locale } from './locale.ts'
import type { Fight } from './model.ts'
import { briefData } from './brief.ts'
import { readChoices } from './counted.ts'
import { decompressFeed, failed, idle } from './feed.ts'
import type {
  BriefLink, DesktopState, Feed, HostMessage, LiveInfo, LogFile, LogMessage, LogRow,
} from './feed.ts'

type Inputs = {
  selected?: Fight
  all: Fight[]
  locale: Locale
  en: boolean
  light: boolean
  hidden: boolean
  example: boolean
  idle: boolean
  receive: (feed: Feed[], follow: boolean, asked?: string) => Fight | undefined
  /** Opens what is saved of a log before new fights of it arrive. */
  reopen: (file: string) => Promise<unknown>
  showControl: () => void
  jump: (to: BriefLink) => void
  error: (msg: string) => void
  /** An earlier log could not be read. */
  unread: (log: LiveInfo) => void
  /** What is known about each of these logs. */
  rows: (logs: LogFile[]) => LogRow[]
}
export function useDesktop(data: Inputs) {
  const [host, update] = useState<DesktopState>()
  const [briefId, change] = useState('')
  const [latest, setLatest] = useState('')
  const current = useRef(data)
  current.current = data
  const staged = useRef<Feed[]>([])
  const batches = useRef<Feed[]>([])
  // The folder's logs, the last known state of each, and the earlier ones read on request.
  const [logs, list] = useState<LogFile[]>([])
  const [seen, note] = useState<Record<string, LiveInfo>>({})
  const history = useRef<Feed[]>([])
  const asked = useRef('')
  // The game begins a log with every start, so an evening can fill several. The ones that nobody
  // asked for are read all the same, one after the other, and change nothing but the numbers.
  const beside = useRef(new Set<string>())
  const completed = useRef(new Set<string>())
  const showAfterPull = useRef(''),
    openRequested = useRef(false)
  const [flush, setFlush] = useState(0)
  const [request, setRequest] = useState(0)
  const ready = data.all.find((x) => x.id === latest)
  const brief = data.all.find((x) => x.id === briefId) || data.selected
  useEffect(() => {
    const api = window.lens
    if (!api) return
    let closed = false,
      generation = -1
    let order = Promise.resolve(),
      earlier = Promise.resolve(),
      part: Feed[] = [],
      opening = false,
      shown = 0,
      directory = '',
      before = { file: '', read: 0 }
    const broken = () => {
      if (!closed)
        current.current.error(
          current.current.en ? 'Reading failed. Rescan the logs.' : '读取失败，请重新扫描日志。',
        )
    }
    function accept(message: HostMessage) {
      if (closed || message.generation < generation) return
      if (message.generation > generation) {
        staged.current = []
        batches.current = []
        completed.current.clear()
        generation = message.generation
      }
      const { compressed, ...state } = message
      order = order
        .then(async () => {
          if (closed || state.generation !== generation) return
          const input = compressed ? await decompressFeed(compressed) : []
          for (const { file } of input) await current.current.reopen(file)
          if (closed || state.generation !== generation) return
          // Nothing is known yet about the logs of another folder.
          if (state.options.directory !== directory) {
            directory = state.options.directory
            beside.current.clear()
            note({})
          }
          update(state)
          if (state.info.file && state.info.state !== 'reading')
            note((all) => ({ ...all, [state.info.file]: state.info }))
          // The reading ends with the first message after it, and that one brings its last fights.
          const { state: now, file, read } = state.info
          opening ||= now === 'starting' || now === 'reading'
          // The end of the log before may arrive with the state of the one that follows it.
          for (const x of input) {
            const from = [state.info, before].find((info) => info.file === x.file)
            staged.current.push({
              ...x,
              ...(from && { read: from.read }),
              ...(opening && { opening }),
            })
          }
          if (file) before = { file, read }
          if (!['starting', 'reading', 'settling'].includes(now)) opening = false
          // Finished fights show while the rest is still being read, twice a second at most.
          // A log that is read anew replaces its fights only when all of it is there.
          const due = staged.current.some((x) => x.reset)
            ? !['reading', 'settling'].includes(now) && !failed(now)
            : now !== 'reading' || Date.now() - shown > 500
          if (staged.current.length && due) {
            shown = Date.now()
            batches.current.push(...staged.current.splice(0))
            setFlush((i) => i + 1)
          }
          complete(state.info)
        })
        .catch(broken)
    }
    function acceptLog({ info, compressed }: LogMessage) {
      earlier = earlier
        .then(async () => {
          const input = compressed ? await decompressFeed(compressed) : []
          for (const { file } of input) await current.current.reopen(file)
          if (closed) return
          const quiet = beside.current.has(info.file)
          if (part[0]?.file !== info.file) part = []
          part.push(...input.map((x) => ({
            ...x, read: info.read, history: true as const, ...(quiet && { opening: true as const }),
          })))
          note((all) => ({ ...all, [info.file]: info }))
          if (info.state === 'reading') return
          beside.current.delete(info.file)
          if (failed(info.state) && !quiet) current.current.unread(info)
          if (part.length) {
            history.current.push(...part.splice(0))
            if (!quiet) asked.current = info.file
            setFlush((i) => i + 1)
          }
          if (!quiet) complete(info)
        })
        .catch(broken)
    }
    /** Fetches what is missing of the evening of a log, from the archive or from the folder. */
    function complete({ file, evening = [] }: LiveInfo) {
      const key = evening.map((log) => log.file).join('|')
      if (evening.length < 2 || completed.current.has(key)) return
      completed.current.add(key)
      for (const log of current.current.rows(evening.filter((x) => x.file !== file)))
        if (log.state === 'new' || log.state === 'failed') read(log, true)
        else if (log.state === 'read')
          void current.current.reopen(log.file).then((book) => {
            // What is saved of it may turn out to be damaged.
            if (!book && log.bosses !== 0) read(log, true)
          }, () => {})
    }
    const remove = [
      api.updates(accept),
      api.onLog(acceptLog),
      api.onLink((to) => {
        if (!closed) current.current.jump(to)
      }),
      api.onSelect((id) => {
        if (!closed && current.current.all.some((x) => x.id === id)) change(id)
      }),
      api.onSettings(() => current.current.showControl()),
    ]
    api
      .desktop()
      .then(accept)
      .catch((e) => {
        if (!closed) current.current.error(hostError(e))
      })
    return () => {
      closed = true
      remove.forEach((x) => x())
    }
  }, [])
  // The start page and the settings say it for as long as it counts. With a fight open there is
  // no start page.
  const kept = host?.options.keptSettings
  useEffect(() => {
    if (kept && current.current.selected)
      current.current.error(
        current.current.en
          ? 'The settings file could not be read. Defaults are in place, and the old file is kept.'
          : '设置文件读不出来，已恢复默认，原文件留着。',
      )
  }, [kept])
  const refresh = useCallback(
    () => void window.lens?.logs().then(list, () => list([])),
    [],
  )
  // A new log file, another folder or the way back from the game can change the list.
  useEffect(() => {
    if (!host) return
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [!host, host?.generation, host?.info.file])
  useEffect(() => {
    if (!data.idle || (!batches.current.length && !history.current.length)) return
    const feeds = [...history.current.splice(0), ...batches.current.splice(0)]
    const finished = current.current.receive(feeds, !!host?.options.follow, asked.current)
    asked.current = ''
    if (finished) {
      const pop = host?.options.pop
      const show = pop === 'all' || (pop === 'wipe' && finished.result === 'wipe')
      showAfterPull.current = show ? finished.id : ''
      change(finished.id)
      setLatest(finished.id)
    }
  }, [flush, data.idle, host?.info.state, host?.options.follow, host?.options.pop])
  useEffect(() => {
    const api = window.lens
    if (api && host && host.options.locale !== data.locale)
      api
        .desktopSettings({ locale: data.locale })
        .catch((e) => current.current.error(hostError(e)))
  }, [host?.options.locale, data.locale])
  useEffect(() => {
    const api = window.lens
    if (!api) return
    const notify = !!brief && showAfterPull.current === brief.id
    const pop = openRequested.current
    showAfterPull.current = ''
    openRequested.current = false
    const payload = brief
      ? briefData(brief, data.all, data.en, data.light, data.hidden, data.example, readChoices())
      : null
    api
      .brief({ data: payload, notify })
      .then(() => {
        if (pop) return api.quick()
      })
      .catch((e) => current.current.error(hostError(e)))
  }, [brief, data.all, data.locale, data.light, data.hidden, data.example, request])
  function read(log: LogFile, quiet = false) {
    if (quiet) beside.current.add(log.file)
    else beside.current.delete(log.file)
    note((all) => ({ ...all, [log.file]: { ...idle, state: 'reading', file: log.file, total: log.size } }))
    window.lens?.readLog(log.file).catch((e) => {
      const quiet = beside.current.delete(log.file)
      // It has left the folder. The figures of its evening still lack it.
      note(({ [log.file]: info, ...all }) =>
        quiet ? { ...all, [log.file]: { ...info, state: 'missing' } } : all)
      refresh()
      if (!quiet) current.current.error(hostError(e))
    })
  }
  const rest = [...beside.current].flatMap((file) => seen[file]?.state === 'reading' ? [seen[file]] : [])
  const share = (key: 'read' | 'total') => rest.reduce((sum, info) => sum + info[key], 0)
  return {
    host,
    ready,
    logs,
    seen,
    read: (log: LogFile) => read(log),
    /** Reads logs that are missing from an evening once more. Nothing opens. */
    retry: (logs: LogFile[]) => logs.forEach((log) => read(log, true)),
    /** The player has clicked a log that is being read by itself. It opens when it is there. */
    expect: (file: string) => void beside.current.delete(file),
    /** How much of the missing logs of an evening is read, from 0 to 1, as long as that goes on. */
    catchingUp: rest.length ? share('read') / (share('total') || 1) : undefined,
    /** These logs were closed, so nothing is known about them any more. */
    forget: (files: string[]) =>
      note((all) =>
        Object.fromEntries(Object.entries(all).filter(([file]) => !files.includes(file))),
      ),
    reset: () => change(''),
    quick: () => {
      openRequested.current = true
      change(data.selected?.id || '')
      setRequest((i) => i + 1)
    },
  }
}
