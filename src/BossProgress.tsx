import { dayOf } from './analysis.ts'
import { Mark } from './NightMark.tsx'
import { healthChanges, type BossEvening } from './results.ts'

const count = new Intl.NumberFormat('zh-CN')
/** One column per evening on this boss, from logs that are open, saved or gone. */
export function BossProgress({ evenings, en }: { evenings: BossEvening[]; en: boolean }) {
  const council = evenings.some((e) => e.left && !e.bar)
  const changes = healthChanges(evenings)
  return (
    <section className="journal-evenings">
      <h3>
        {council ? (en ? 'Progress by evening' : '每晚进度') : en ? 'Lowest health by evening' : '每晚最低血量'}
      </h3>
      <ol>
        {evenings.map(({ date, pulls, won, done, left }) => (
          <li key={date}>
            <Mark result={won ? 'kill' : 'wipe'} guess={won === 'guess'} reach={done} check />
            <b data-won={won}>{won ? (en ? 'Kill' : '击杀') : (left ?? (en ? 'Unknown' : '未知'))}</b>
            <time>{dayOf(date, 5)}</time>
            <small>{en ? pulls + (pulls === 1 ? ' pull' : ' pulls') : pulls + ' 次'}</small>
          </li>
        ))}
      </ol>
      {changes.length > 0 && (
        <p>
          {en ? 'Boss health ' : '首领生命上限 '}
          {changes
            .map(({ date, health }, i) => {
              const day = dayOf(date, 5)
              return !i ? count.format(health!) : en
                ? count.format(health!) + ' from ' + day
                : day + ' 起 ' + count.format(health!)
            })
            .join(' · ')}
        </p>
      )}
    </section>
  )
}
