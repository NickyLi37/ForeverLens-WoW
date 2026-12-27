import { TriangleAlert } from 'lucide-react'
import { dayOf } from './analysis.ts'
import { catalog } from './catalog.ts'
import { t } from './locale.ts'
import type { Fight, RecordingGap } from './model.ts'
import type { Book } from './storage.ts'

// A gap belongs to one file. Other files in a combined report may cover the same hours.
function interval(gap: RecordingGap, en: boolean) {
  const { from, to, mapId } = gap
  const entry = catalog.find((x) => x.mapId === mapId)
  const zone =
    mapId === 229
      ? en
        ? 'Blackrock Spire'
        : '黑石塔'
      : entry
        ? en
          ? entry.zoneEn
          : t(entry.zone)
        : '#' + mapId
  const minutes = Math.floor((Date.parse(to + 'Z') - Date.parse(from + 'Z')) / 60000)
  const hours = Math.floor(minutes / 60)
  const span = (hours ? hours + (en ? 'h ' : ' 小时 ') : '') + (minutes % 60) + (en ? 'm' : ' 分钟')
  const stamp = (s: string) => dayOf(s, 5) + ' ' + s.slice(11, 19)
  return (
    zone +
    ' · ' +
    stamp(from) +
    ' → ' +
    (from.slice(0, 10) === to.slice(0, 10) ? to.slice(11, 19) : stamp(to)) +
    ' · ' +
    span
  )
}

export function RecordingNote({
  books,
  time,
  pull,
  en,
}: {
  books: Book[]
  /** Turns a time of any log into one by the clock the pulls are shown by. */
  time: (file: string, at: string) => string
  pull?: Fight
  en: boolean
}) {
  const gaps = books.flatMap((b, index) =>
    pull && b.file !== pull.file
      ? []
      : (b.gaps || [])
          .filter((g) => !pull || g.mapId === pull.mapId)
          .map((gap) => ({
            ...gap,
            from: time(b.file, gap.from),
            to: time(b.file, gap.to),
            index: index + 1,
          })),
  )
  const hits = pull?.meleeFallback
  if (!hits && !gaps.length) return null
  const primary = gaps[0]
  return (
    <details className="recording-note">
      <summary>
        <TriangleAlert size={15} />
        {hits
          ? en
            ? 'Partial melee data'
            : '近战记录不完整'
          : en
            ? 'Break in a log'
            : '日志有间隔'}
        <span>
          {hits
            ? en
              ? hits + (hits === 1 ? ' hit recovered' : ' hits recovered')
              : '本场补计 ' + hits + ' 次近战命中'
            : interval(primary, en)}
        </span>
        {gaps.length > (hits ? 0 : 1) && <small>+{gaps.length - (hits ? 0 : 1)}</small>}
      </summary>
      {hits && (
        <p>
          {en
            ? 'Some swings have no landed event. The recorded source damage is included.'
            : '这些近战命中没有落地记录，按出手记录补上了。'}
        </p>
      )}
      {!!gaps.length && (
        <>
          {gaps.map((g, i) => (
            <p key={i}>
              {books.length > 1 && (en ? 'Log ' + g.index + ' · ' : '第 ' + g.index + ' 份日志 · ')}
              {interval(g, en)}
            </p>
          ))}
          <p>
            {en
              ? 'Nothing was recorded in this time.'
              : '这段时间没有记录。'}
          </p>
        </>
      )}
    </details>
  )
}
