declare module '*/error-text.cjs' {
  export function safeRecord(text: string): string
}
type Provider = { base: string; model: string; hasKey: boolean; stored: boolean }
type UpdateState = {
  current: string
  mode: 'manual' | 'notify' | 'auto'
  phase: 'idle' | 'checking' | 'ahead' | 'current' | 'available' | 'downloading' | 'verifying' | 'ready' | 'installing' | 'error'
  published?: string
  version?: string
  size?: number
  /** How much of the installer is on the disk. It stays there when a download stops. */
  received?: number
  /** The connection broke, and the download goes on by itself. */
  waiting?: true
  /** The installer is here and was checked. */
  ready?: true
  error?:
    | 'network' | 'unavailable' | 'integrity' | 'disk' | 'install' | 'unsaved' | 'busy'
    /** A chosen file that no signed list names, that cannot be checked now, or that is not newer. */
    | 'mismatch' | 'unlisted' | 'old'
}
/** The guide data in use, and what is known about newer ones. */
type GuideData = { number: number; date: string }
type ContentState = GuideData & {
  /** The data in use came later than the program, which still has its own. */
  newer?: true
  mode: UpdateState['mode']
  phase: 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'verifying' | 'ready' | 'error'
  /** Stored and checked. They are used from the next start, or when the player says so. */
  ready?: GuideData
  next?: GuideData & { size: number }
  received?: number
  waiting?: true
  error?:
    | 'network' | 'unavailable' | 'integrity' | 'disk' | 'unsaved' | 'busy'
    /** Not for this version, not newer than the data here, or made for a newer program. */
    | 'content' | 'old' | 'program'
  /** The desktop version that the newer data need. */
  needs?: string
}
type ContentAction = 'check' | 'download' | 'cancel' | 'choose' | 'apply' | 'own' | UpdateState['mode']
type UpdateAction = 'check' | 'download' | 'cancel' | 'install' | 'choose' | UpdateState['mode']
interface Window {
  lens?: {
    systemLanguages?: readonly string[]
    updateStatus: () => Promise<UpdateState | null>
    updateAction: (action: UpdateAction) => Promise<UpdateState | null>
    onUpdate: (receive: (state: UpdateState) => void) => () => void
    /** Tables of newer guide data, by the name of their block in the page. */
    content: () => Record<string, string> | null
    /** `times`: how often in a row the page could not draw itself. Nothing when its code stopped. */
    contentFailed: (times?: number) => Promise<boolean>
    contentStatus: () => Promise<ContentState>
    contentAction: (action: ContentAction) => Promise<ContentState>
    onContent: (receive: (state: ContentState) => void) => () => void
    desktop: () => Promise<import('./feed.ts').DesktopState>
    desktopSettings: (
      settings: Partial<import('./feed.ts').DesktopOptions>,
    ) => Promise<import('./feed.ts').DesktopState>
    addonAction: (
      action: 'install' | 'repair' | 'update' | 'clear' | 'check' | 'source' | 'target',
    ) => Promise<import('./feed.ts').DesktopState>
    rescan: () => Promise<import('./feed.ts').DesktopState>
    directory: (auto?: boolean) => Promise<import('./feed.ts').DesktopState>
    logs: () => Promise<import('./feed.ts').LogFile[]>
    readLog: (file: string) => Promise<void>
    watchLog: (file: string) => Promise<void>
    noteError: (error: { name: string; message: string; stack: string }) => Promise<void>
    diagnostics: () => Promise<import('./diagnostics.ts').Computer>
    openFile: (name: 'errors' | 'settings') => Promise<void>
    quick: () => Promise<void>
    brief: (packet: {
      data: import('./brief.ts').QuickData | null
      notify: boolean
    }) => Promise<void>
    updates: (receive: (v: import('./feed.ts').HostMessage) => void) => () => void
    onLog: (receive: (v: import('./feed.ts').LogMessage) => void) => () => void
    onLink: (receive: (v: import('./feed.ts').BriefLink) => void) => () => void
    onSettings: (receive: () => void) => () => void
    unsaved: (state: import('./vault.ts').Unsaved) => Promise<void>
    onSaveAndLeave: (receive: () => void) => () => void
    leave: (saved: boolean) => Promise<void>
    crash: () => Promise<import('./Rescue.tsx').Crash>
    onDownloadEnd: (receive: (end: import('./storage.ts').DownloadEnd) => void) => () => void
    onSelect: (receive: (id: string) => void) => () => void
    settings: () => Promise<Provider>
    configure: (p: {
      base: string
      model: string
      key: string
      remember: boolean
    }) => Promise<Provider>
    forget: () => Promise<Provider>
    ask: (request: {
      text: string
      base: string
      model: string
      locale: import('./locale.ts').Locale
      reviewed: true
    }) => Promise<string>
    /** The answer as far as it has come, a few times a second. */
    onAnswer: (receive: (text: string) => void) => () => void
    cancel: () => Promise<void>
    reference: (name: string) => Promise<void>
  }
}

declare const __APP_VERSION__: string
