type Provider = { base: string; model: string; hasKey: boolean; stored: boolean }
interface Window {
  lens?: {
    systemLanguages?: readonly string[]
    desktop: () => Promise<import('./feed.ts').DesktopState>
    desktopSettings: (
      settings: Partial<import('./feed.ts').DesktopOptions>,
    ) => Promise<import('./feed.ts').DesktopState>
    addonAction: (
      action: 'install' | 'update' | 'check' | 'source' | 'target',
    ) => Promise<import('./feed.ts').DesktopState>
    rescan: () => Promise<import('./feed.ts').DesktopState>
    directory: (auto?: boolean) => Promise<import('./feed.ts').DesktopState>
    quick: () => Promise<void>
    brief: (packet: {
      data: import('./brief.ts').QuickData | null
      notify: boolean
    }) => Promise<void>
    updates: (receive: (v: import('./feed.ts').HostMessage) => void) => () => void
    onLink: (receive: (v: import('./feed.ts').BriefLink) => void) => () => void
    onSettings: (receive: () => void) => () => void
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
