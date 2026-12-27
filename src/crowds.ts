import { clock, type Roster } from './analysis.ts'
import { language } from './locale.ts'
import type { LogEvent } from './model.ts'

const reach = 36
/**
 * Deaths less than `gap` pixels after the one before share a marker, which stands at the first of
 * them and covers at most 36 pixels. Without a width each stands alone.
 */
export function crowds(deaths: LogEvent[], duration: number, width: number, gap = 12) {
  const groups: LogEvent[][] = []
  const x = (e: LogEvent) => (e.t / Math.max(0.001, duration)) * width
  for (const e of deaths) {
    const group = groups.at(-1)
    if (group && width && x(e) - x(group.at(-1)!) < gap && x(e) - x(group[0]) < reach) group.push(e)
    else groups.push([e])
  }
  return groups
}
export const crowdLabel = (list: LogEvent[]) => {
  const from = clock(list[0].t),
    to = clock(list.at(-1)!.t)
  const span = from === to ? from : from + '–' + to
  return language() ? list.length + ' deaths, ' + span : list.length + ' 人阵亡，' + span
}
export const crowdNames = (list: LogEvent[], r: Roster) =>
  list.map((e) => clock(e.t, true) + '　' + r.name(e.dst)).join('\n')
