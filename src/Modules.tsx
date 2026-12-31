import { createContext, useContext, useEffect, useState } from 'react'
import { BookOpenText, Box, Crown, Network, PanelsTopLeft, Sparkles } from 'lucide-react'

const options = [
  ['guide', '首领攻略', 'Boss guides', BookOpenText],
  ['loot', '掉落图鉴', 'Loot journal', Box],
  ['best', 'BiS 配装与 3D 试穿', 'BiS & 3D dressing room', Crown],
  ['talents', '推荐天赋', 'Talent builds', Network],
  ['assistant', '复盘助手', 'Review assistant', Sparkles],
] as const
const defaults = { guide: true, loot: true, best: true, talents: true, assistant: true }
const none = { guide: false, loot: false, best: false, talents: false, assistant: false }
export type Modules = typeof defaults
const key = 'foreverlens.visibleModules'
function read(): Modules {
  const result = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}')
    for (const [id] of options) if (saved?.[id] === false) result[id] = false
  } catch { /* A read-only offline report still has working switches. */ }
  return result
}

export const VisibleModules = createContext(defaults)
export const useModules = () => useContext(VisibleModules)
export function useModulePreferences() {
  const [modules, change] = useState(read)
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === key || e.key == null) change(read())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const save = (values: Modules) => {
    change(values)
    try { localStorage.setItem(key, JSON.stringify(values)) } catch { /* Session only. */ }
  }
  return { modules, save }
}

export function ModuleControls({ en, save }: { en: boolean; save: (values: Modules) => void }) {
  const modules = useModules()
  const allShown = options.every(([id]) => modules[id])
  const allHidden = options.every(([id]) => !modules[id])
  return <section className="module-options" id="module-options" tabIndex={-1} aria-labelledby="module-heading">
    <div className="ctrl-heading" id="module-heading">
      <PanelsTopLeft />{en ? 'Visible modules' : '显示模块'}
    </div>
    <p>{en ? 'Hide tools on this device. Logs and saved reports stay intact. In WoW, you can also untick the sub-addons in the AddOns list or use /fl settings.'
      : '只调整本机界面，保留日志和复盘数据。游戏内可在插件列表取消勾选子插件，或用 /fl settings 单独设置。'}</p>
    <div className="module-list">
      {options.map(([id, zh, us, Icon]) => <label key={id}>
        <Icon aria-hidden /><span>{en ? us : zh}</span>
        <input data-module={id} type="checkbox" role="switch" checked={modules[id]}
          onChange={(e) => save({ ...modules, [id]: e.currentTarget.checked })} />
      </label>)}
    </div>
    <div className="module-presets fl-switch" role="group">
      <button aria-pressed={allHidden} onClick={() => save(none)}>
        {en ? 'Reports & replay only' : '仅留战报与回放'}
      </button>
      <button aria-pressed={allShown} onClick={() => save(defaults)}>
        {en ? 'Show all' : '全部显示'}
      </button>
    </div>
  </section>
}
