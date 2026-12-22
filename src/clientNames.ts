// Client names are search aliases. Stable encounter IDs and the catalog's
// canonical keys continue to drive grouping, artwork and stored reports.
import rows from './locales/encounters.json' with { type: 'json' }

type ClientNames = {
  bosses: Record<number, string>
  zones: Record<string, string>
  spire: string
}
export const clients: ClientNames[] = Object.values(rows.byClient)
export const taiwan: ClientNames = rows.byClient.zhTW
export const bossNames = (id: number) => clients.map((c) => c.bosses[id]).filter(Boolean)
export const zoneNames = (key: string) => clients.map((c) => c.zones[key]).filter(Boolean)
