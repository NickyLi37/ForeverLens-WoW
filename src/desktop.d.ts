type Provider = { base: string; model: string; hasKey: boolean; stored: boolean }
type UpdateState = {
  current: string
  mode: 'manual' | 'notify' | 'auto'
  phase: 'idle' | 'checking' | 'ahead' | 'current' | 'available' | 'downloading' | 'verifying' | 'ready' | 'installing' | 'error'
  published?: string
  version?: string
  size?: number
  received?: number
  error?: 'network' | 'unavailable' | 'integrity' | 'disk' | 'install' | 'unsaved' | 'busy'
}
type UpdateAction = 'check' | 'download' | 'cancel' | 'install' | UpdateState['mode']
interface Window {
  lens?: {
    systemLanguages?: readonly string[]
    updateStatus: () => Promise<UpdateState | null>
    updateAction: (action: UpdateAction) => Promise<UpdateState | null>
    onUpdate: (receive: (state: UpdateState) => void) => () => void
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
    errorRecord: () => Promise<string>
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
    cancel: () => Promise<void>
    reference: (name: string) => Promise<void>
  }
}

declare const __APP_VERSION__: string
