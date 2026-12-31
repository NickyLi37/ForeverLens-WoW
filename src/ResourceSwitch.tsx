import { Droplet, FlaskConical } from 'lucide-react'
import { language } from './locale.ts'

type Page = 'supplies' | 'mana'
/** Both pages stand under one tab. The switch comes first on each, so it stays put when they change. */
export function ResourceSwitch({ page, open }: { page: Page; open: (page: Page) => void }) {
  const en = language()
  return (
    <div className="resource-switch fl-switch" role="group" aria-label={en ? 'Supplies and mana' : '补给与回蓝'}>
      <button className="supplies" aria-pressed={page === 'supplies'} onClick={() => open('supplies')}>
        <FlaskConical />
        {en ? 'Consumables' : '消耗品'}
      </button>
      <button className="mana" aria-pressed={page === 'mana'} onClick={() => open('mana')}>
        <Droplet />
        {en ? 'Mana' : '回蓝'}
      </button>
    </div>
  )
}
