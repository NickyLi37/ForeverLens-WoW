import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Copy, Crosshair, Play, Search } from 'lucide-react'
import { clock, exportRoster, fmt, type Roster } from './analysis.ts'
import { readChoices } from './counted.ts'
import { attemptsTonight } from './night.ts'
import { KeepNames, useForgetName, useKeepNames } from './KeepNames.tsx'
import { Person } from './Person.tsx'
import { language, t as translate } from './locale.ts'
import { memberMatches } from './playerNames.ts'
import { spiritTransfer } from './addonTransfer.ts'
import { spiritReport, type Detonation, type SpiritReport } from './wildSpirits.ts'
import type { Fight } from './model.ts'
import type { Seek } from './watch.ts'

type Props = {
  f: Fight
  r: Roster
  all: Fight[]
  pick: (id: string) => void
  seek: Seek
  review?: boolean
  hold?: (active: boolean) => void
}
const t = (cn: string, en: string) => language() ? en : cn
const stamp = (s: number) => clock(Math.round(s * 10) / 10, true).slice(0, -2)
const followUp = new WeakSet<Fight>()

function Member({ r, id }: { r: Roster; id?: string }) {
  const actor = id && r.actors.get(id)
  return actor ? <Person actor={actor} r={r} /> : <span className="ws-unknown">{t('未确认', 'Unknown')}</span>
}

function CopySpirits({ f, r }: Pick<Props, 'f' | 'r'>) {
  const en = language()
  const names = useKeepNames(r.hidden)
  const [saved, set] = useState<{ value: string; manual: boolean }>()
  const value = useMemo(() => spiritTransfer(f, exportRoster(f, r, names.keep)), [f, r, names.keep])
  if (!value) return null
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      set({ value, manual: false })
    } catch {
      set({ value, manual: true })
    }
  }
  return (
    <div className="ws-copy">
      <KeepNames {...names} en={en} />
      <button type="button" onClick={copy} title={t('复制本场全部引爆记录', 'Copy all detonations for this pull')}>
        <Copy />{t('复制到插件', 'Copy to addon')}
      </button>
      {saved?.value === value && <>
        <span role="status">
          {saved.manual ? t('请复制下方文字。', 'Copy the text below. ')
            : names.keep ? t('已复制，含姓名。', 'Copied with names. ') : t('已复制，不含姓名。', 'Copied without names. ')}
          {t('脱战后输入 ', 'After combat, open ')}<b>/fl spirits</b>{t('，粘贴后按回车。', ', paste and press Enter.')}
        </span>
        {saved.manual && <textarea readOnly aria-label={en ? 'Wild Spirit import' : translate('荒野之灵导入数据')}
          value={value} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()} />}
      </>}
    </div>
  )
}

function Explosion({ b, r, seek, open, toggle }: Pick<Props, 'r' | 'seek'> & {
  b: Detonation; open: boolean; toggle: () => void
}) {
  const camera = b.target?.who
  const watch = (time: number, who?: string) =>
    seek(Math.max(0, time), who && r.actors.get(who)?.samples.length ? who : undefined, true)
  return (
    <div className="ws-result">
      <div className="ws-row">
        <button type="button" className="ws-expand" aria-expanded={open} onClick={toggle}>
          {open ? <ChevronUp /> : <ChevronDown />}
          <span>{stamp(b.t)}</span>
          <small>#{b.number}</small>
          <span className="ws-member">
            <Member r={r} id={camera} />
            {b.target && !b.target.applied && <small title={t('日志仅记录到凝视施法，未记录到减益生效', 'Only the fixate cast was logged without the debuff application')}>{t('仅施法', 'Cast only')}</small>}
          </span>
          <span className={b.hits.length > 1 ? 'ws-warn' : ''}>{b.hits.length}{t(' 人受伤', ' hit')}</span>
          <span className="ws-damage">{fmt(b.damage)}</span>
        </button>
        <button type="button" className="ws-watch" title={t('回到引爆前 5 秒', 'Watch from 5s before detonation')}
          onClick={() => watch(b.t - 5, camera)}>
          <Play />{t('回放', 'Replay')}
        </button>
      </div>
      {open && <div className="ws-detail">
        <div className="ws-track">
          {b.start != null && <span>{stamp(b.start)} {t('召唤', 'Summon')}</span>}
          {b.history.map((gaze, i) => (
            <button key={i} type="button" onClick={() => watch(gaze.t - 1, gaze.who)}>
              {stamp(gaze.t)} {i ? t('改追', 'Switched to') : t('凝视', 'Fixated')}
              <Member r={r} id={gaze.who} />
              {gaze.removed != null && gaze.removed < b.t - .25 && <small>
                {stamp(gaze.removed)} {t('解除', 'ended')}
              </small>}
            </button>
          ))}
          {!b.target && <span>{t('引爆时没有可确认的凝视目标', 'No confirmed fixate at detonation')}</span>}
        </div>
        {b.hits.length > 0 ? <div className="ws-people">
          {b.hits.map((h) => <span key={h.who}>
            <Member r={r} id={h.who} /> <b>{fmt(h.amount)}</b>
            {h.lethal && <strong className="ws-warn">{t('致命', 'Fatal')}</strong>}
          </span>)}
        </div> : <span>{t('未记录到玩家实际掉血', 'No logged player damage')}</span>}
        {b.misses.length > 0 && <div className="ws-people">
          {b.misses.map((miss, i) => <span key={i}>
            <Member r={r} id={miss.dst} /> {translate(miss.extra || '未命中')}
          </span>)}
        </div>}
      </div>}
    </div>
  )
}

function Details({ f, r, all, pick, seek, report }: Props & { report: SpiritReport }) {
  const [search, query] = useState('')
  useForgetName(r, search, () => query(''))
  const [filter, show] = useState<'all' | 'multi' | 'unknown'>('all')
  const [selected, choose] = useState<string>()
  // By the numbers of the daily summary, without a pull that was reset at once.
  const attempts = useMemo(() => attemptsTonight(f, all, readChoices()), [all, f])
  const options = [
    ['all', t('全部引爆', 'All'), report.blasts.length],
    ['multi', t('多人受伤', 'Multiple hit'), report.multi],
    ['unknown', t('目标未确认', 'Unknown target'), report.unknown],
  ] as const
  const found = report.blasts.filter((b) => {
    if (filter === 'multi' && b.hits.length < 2) return false
    if (filter === 'unknown' && b.target) return false
    const matches = (id: string) => memberMatches(r.name(id), search)
    return !search.trim() || b.history.some((g) => matches(g.who)) ||
      b.hits.some((h) => matches(h.who)) || b.misses.some((m) => matches(m.dst))
  })
  const highlight = found.reduce<Detonation | undefined>(
    (top, b) => !top || top.hits.length < b.hits.length ? b : top, undefined)
  const active = selected ?? highlight?.id
  return (
    <div className="ws-body">
      {attempts.length > 1 && <div className="ws-attempts fl-filter">
        <span>{t('本次团本', 'Raid night')}</span>
        {attempts.map(({ fight: pull, number }) => <button type="button" key={pull.id}
          aria-pressed={pull.id === f.id} disabled={pull.id === f.id}
          onClick={() => { followUp.add(pull); pick(pull.id) }}>
          #{number} · {clock(pull.duration)} · {spiritReport(pull)?.multi ?? 0}{t(' 次多人受伤', ' multi-hit')}
        </button>)}
      </div>}
      <p>{t('按每只荒野之灵的最后凝视列出。受伤人数只算实际掉血的玩家，单凭凝视无法判定团灭责任。',
        'The last fixate is shown for each spirit. Only actual health loss counts. A fixate alone does not establish fault.')}</p>
      {report.blasts.length > 0 ? <>
        <div className="ws-tools">
          <div className="fl-filter" role="group">
            {options.map(([key, label, n]) => <button key={key} type="button" aria-pressed={filter === key}
              onClick={() => { show(key); choose(undefined) }}>{label} <b>{n}</b></button>)}
          </div>
          <label>
            <Search />
            <input type="search" value={search} maxLength={80}
              placeholder={t('搜索凝视或受伤成员', 'Find a target or player hit')}
              aria-label={t('搜索荒野之灵相关成员', 'Search Wild Spirit players')}
              onChange={(e) => { query(e.target.value); choose(undefined) }} />
          </label>
        </div>
        {found.length > 0 ? <div className="ws-list">
          <div className="ws-head">
            <span>{t('引爆时间', 'Time')}</span><span>{t('编号', 'No.')}</span>
            <span>{t('最后凝视', 'Last fixate')}</span>
            <span>{t('实际受伤', 'Players hit')}</span><span>{t('引爆伤害', 'Damage')}</span>
          </div>
          {found.map((b) => <Explosion key={b.id} b={b} r={r} seek={seek} open={active === b.id}
            toggle={() => choose(active === b.id ? '' : b.id)} />)}
        </div> : <div className="ws-none">
          {t('没有符合条件的引爆记录', 'No matching detonations')}
          <button type="button" onClick={() => { show('all'); query(''); choose(undefined) }}>
            {t('重置筛选', 'Clear filters')}
          </button>
        </div>}
        <CopySpirits f={f} r={r} />
      </> : <div className="ws-none">{report.observed
        ? t('本场有荒野之灵，日志中没有引爆记录。', 'Spirits appeared without a logged detonation.')
        : t('这一场没有记录到荒野之灵。', 'No Wild Spirits recorded on this pull.')}</div>}
    </div>
  )
}

export function WildSpirits(props: Props) {
  const { f, hold, review } = props
  const report = spiritReport(f)
  const [open, expand] = useState(() => followUp.has(f) || !!(review && report?.blasts.length))
  useEffect(() => { followUp.delete(f) }, [f])
  useEffect(() => {
    hold?.(open)
    return () => hold?.(false)
  }, [open, hold])
  if (!report) return null
  return (
    <section className={'ws-desk' + (review ? ' ws-review' : '')} aria-label={t('荒野之灵复盘', 'Wild Spirit review')}>
      <button type="button" className="ws-summary" aria-expanded={open} onClick={() => expand(!open)}>
        <strong><Crosshair />{t('荒野之灵', 'Wild Spirits')}</strong>
        <span>{t('出现', 'Seen')} <b>{report.observed}</b></span>
        <span>{t('引爆', 'Detonated')} <b>{report.blasts.length}</b></span>
        <span className={report.multi ? 'ws-warn' : ''}>{t('多人受伤', 'Multiple hit')} <b>{report.multi}</b></span>
        <span>{open ? t('收起明细', 'Hide details') : t('查看凝视目标', 'Show fixates')}
          {open ? <ChevronUp /> : <ChevronDown />}</span>
      </button>
      {open && <Details {...props} report={report} />}
    </section>
  )
}
