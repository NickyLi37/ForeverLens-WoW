import { useRef, useState, useEffect } from 'react'
import type { Locale } from './locale.ts'
import type { Fight } from './model.ts'
import { briefData } from './brief.ts'
import { decompressFeed } from './feed.ts'
import type { BriefLink, DesktopState, Feed, HostMessage } from './feed.ts'

type Inputs = {
  selected?: Fight
  all: Fight[]
  locale: Locale
  en: boolean
  light: boolean
  hidden: boolean
  example: boolean
  idle: boolean
  receive: (feed: Feed[], follow: boolean) => Fight | undefined
  showControl: () => void
  jump: (to: BriefLink) => void
  error: (msg: string) => void
}
export function useDesktop(data: Inputs) {
  const [host, update] = useState<DesktopState>()
  const [briefId, change] = useState('')
  const [latest, setLatest] = useState('')
  const current = useRef(data)
  current.current = data
  const staged = useRef<Feed[]>([])
  const batches = useRef<Feed[]>([])
  const showWipe = useRef(''),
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
    let order = Promise.resolve()
    function accept(message: HostMessage) {
      if (closed || message.generation < generation) return
      if (message.generation > generation) {
        staged.current = []
        batches.current = []
        generation = message.generation
      }
      const { compressed, ...state } = message
      order = order
        .then(async () => {
          if (closed || state.generation !== generation) return
          const input = compressed ? await decompressFeed(compressed) : []
          if (closed || state.generation !== generation) return
          update(state)
          staged.current.push(...input)
          if (staged.current.length && !['reading', 'settling'].includes(state.info.state)) {
            batches.current.push(...staged.current.splice(0))
            setFlush((i) => i + 1)
          }
        })
        .catch(() => {
          if (!closed)
            current.current.error(
              current.current.en
                ? 'Reading failed. Rescan the logs.'
                : '读取失败，请重新扫描日志。',
            )
        })
    }
    const remove = [
      api.updates(accept),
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
        if (!closed) current.current.error(e.message)
      })
    return () => {
      closed = true
      remove.forEach((x) => x())
    }
  }, [])
  useEffect(() => {
    if (!data.idle || !batches.current.length) return
    const finished = current.current.receive(batches.current.splice(0), !!host?.options.follow)
    if (finished) {
      showWipe.current = host?.options.autoPop && finished.result === 'wipe' ? finished.id : ''
      change(finished.id)
      setLatest(finished.id)
    }
  }, [flush, data.idle, host?.info.state, host?.options.follow, host?.options.autoPop])
  useEffect(() => {
    const api = window.lens
    if (api && host && host.options.locale !== data.locale)
      api
        .desktopSettings({ locale: data.locale })
        .catch((e) => current.current.error(e.message))
  }, [host?.options.locale, data.locale])
  useEffect(() => {
    const api = window.lens
    if (!api) return
    if (!brief) {
      void api.brief({ data: null, notify: false }).catch((e) => current.current.error(e.message))
      return
    }
    const notify = showWipe.current === brief.id
    const pop = openRequested.current
    showWipe.current = ''
    openRequested.current = false
    const payload = briefData(brief, data.all, data.en, data.light, data.hidden, data.example)
    api
      .brief({ data: payload, notify })
      .then(() => {
        if (pop) return api.quick()
      })
      .catch((e) => current.current.error(e.message))
  }, [brief, data.all, data.locale, data.light, data.hidden, data.example, request])
  return {
    host,
    ready,
    reset: () => change(''),
    quick: () => {
      openRequested.current = true
      change(data.selected?.id || '')
      setRequest((i) => i + 1)
    },
  }
}
