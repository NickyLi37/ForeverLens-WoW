import { TriangleAlert } from 'lucide-react'
import { dayOf } from './analysis.ts'
import { catalog } from './catalog.ts'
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
          : entry.zone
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

export function RecordingNote({ books, pull, en }: { books: Book[]; pull?: Fight; en: boolean }) {
  const gaps = books.flatMap((b, index) =>
    pull && b.file !== pull.file
      ? []
      : (b.gaps || [])
          .filter((g) => !pull || g.mapId === pull.mapId)
          .map((gap) => ({ ...gap, index: index + 1 })),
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
            ? 'Some swings have no matching landed event within 150 ms. The recorded source damage is included. Other hits may still be missing.'
            : '部分近战命中在前后 150 毫秒内没有匹配的落地记录，已按出手端记录补计。日志仍可能缺少其他伤害。'}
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
              ? 'A new recording started after a gap of at least 15 minutes in one file. This can be a break or missing data. Progress counts logged fights only. Import any additional logs to fill in pulls.'
              : '上一条记录来自副本。至少 15 分钟后，同一文件才出现新的日志头。期间可能在休息，也可能漏记了战斗。进度只统计日志里的场次，可导入其他文件补充。'}
          </p>
          <p>
            {en
              ? 'ForeverLens can start recording on entry to a dungeon or raid. Check with /fl status.'
              : '插件默认在五人本和团本内自动记录，进本后用 /fl status 查看状态。'}
          </p>
        </>
      )}
    </details>
  )
}
