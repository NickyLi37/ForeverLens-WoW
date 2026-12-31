import { useModules } from './Modules.tsx'
import { EnemyPortrait } from './EnemyPortrait.tsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Castle,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FlaskConical,
  Clock3,
  Play,
  Filter,
  History,
  Search,
  Swords,
  UsersRound,
  X,
} from 'lucide-react'
import { clock, dayOf, fightLength, fightName } from './analysis.ts'
import { raidCover, zoneIcon, zoneFocus, raidName } from './art.ts'
import { englishTerm, t } from './locale.ts'
import type { CatalogEntry } from './catalog.ts'
import { isReset } from './counted.ts'
import { guideDataLabel } from './guideData.ts'
import { homeData, homeSearch, type HomeZone, type HomeHit } from './homeData.ts'
import type { Fight } from './model.ts'
import { progressLine, progressNote, progressOf, progressText } from './progress.ts'
import { Modal } from './Details.tsx'
import { InstanceArt } from './InstanceBook.tsx'
import { ProjectLinks } from './Reference.tsx'

type Directory = ReturnType<typeof homeData>
type Open = (fight: Fight) => void
type Browse = (zone: string, encounter?: number) => void
type HomeProps = {
  /** Shown in place of the current fight while there is none of one's own. */
  start?: React.ReactNode
  notice?: React.ReactNode
  logs?: React.ReactNode
  data: Directory
  en: boolean
  current?: Fight
  demo: boolean
  files: number
  expanded: boolean
  expand: (value: boolean) => void
  filtered: boolean
  filter: (value: boolean) => void
  pick: Open
  journal: Browse
  library: () => void
  resume: () => void
  showRecent: boolean
  replay: () => void
  supplies: () => void
  saved: boolean
}
const count = (n: number, label: string) => n + ' ' + label + (n === 1 ? '' : 's')
const day = (f: Fight) => dayOf(f.started, 5).replace('-', '/')
const when = (f: Fight) => day(f) + '  ' + f.started.slice(11, 16)
// The Taiwanese client has names of its own. A name goes into a longer line only after it has been
// looked up by itself.
const zoneName = (z: HomeZone, en: boolean) => (en ? z.zoneEn : t(z.zone))
const bossName = (b: CatalogEntry, en: boolean) => (en ? b.nameEn : t(b.name))
const result = (f: Fight, en: boolean) =>
  isReset(f)
    ? en
      ? 'Suspected reset'
      : '疑似重置'
    : {
        kill: f.inferred ? (en ? 'Kill (inferred)' : '击杀（推定）') : en ? 'Kill' : '击杀',
        wipe: en ? 'Wipe' : '未击杀',
        partial: en ? 'Incomplete' : '未结束',
        pack: en ? 'Trash' : '小怪',
      }[f.result]
/** Red is for a pull that was lost, not for one that never began. */
const tone = (f: Fight) => (isReset(f) ? 'reset' : f.result)
/** The list in the side bar has no room for two English words. */
const brief = (f: Fight, en: boolean) => (en && isReset(f) ? 'Reset' : result(f, en))
function summary(z: HomeZone, en: boolean) {
  if (!z.chosen) return en ? 'No log' : '暂无记录'
  if (!z.pulls) return en ? count(z.packs, 'trash pack') : z.packs + ' 波小怪'
  return en ? count(z.pulls, 'pull') : z.pulls + ' 次尝试'
}
function progress(z: HomeZone, en: boolean) {
  if (!z.raid) return en ? z.wins + ' defeated' : '已击杀 ' + z.wins + ' 个首领'
  return z.wins + ' / ' + z.total + (en ? ' defeated' : ' 已击杀')
}
const action = (z: HomeZone, en: boolean) =>
  z.chosen
    ? (en ? 'Open report · ' : '进入战报 · ') + t(fightName(z.chosen, en)) + ' · ' + when(z.chosen)
    : en
      ? 'Open journal'
      : '查看首领图鉴'
type TileProps = { z: HomeZone; en: boolean; pick: Open; journal: Browse }

function RaidTrack({ z, en, pick, journal }: TileProps) {
  const { guide, loot } = useModules()
  const showJournal = guide || loot
  const [cursor, setCursor] = useState(0)
  const [preview, inspect] = useState<number>()
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const slots = (z.slots || []).filter((s) => showJournal || s.chosen)
  const active = preview == null ? undefined : slots[preview]
  const text = (slot: (typeof slots)[number]) =>
    slot.chosen
      ? result(slot.chosen, en) + ' · ' + (en ? count(slot.pulls, 'pull') : slot.pulls + ' 次尝试')
      : en
        ? 'No log · Journal'
        : '暂无记录 · 查看图鉴'
  return (
    <div
      className="home-boss-track"
      role="toolbar"
      aria-label={zoneName(z, en) + (en ? ' · Bosses' : ' · 首领进度')}
      onMouseLeave={() => inspect(undefined)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) inspect(undefined)
      }}
    >
      {slots.map((slot, i) => {
        const { boss, chosen } = slot
        return (
          <button
            type="button"
            key={boss.encounter}
            data-encounter={boss.encounter}
            data-state={chosen?.result ?? 'untried'}
            ref={(button) => {
              buttons.current[i] = button
            }}
            tabIndex={i === cursor ? 0 : -1}
            aria-label={bossName(boss, en) + ' · ' + text(slot)}
            onMouseEnter={() => inspect(i)}
            onFocus={() => {
              setCursor(i)
              inspect(i)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                inspect(undefined)
                return
              }
              const target =
                e.key === 'ArrowRight'
                  ? (i + 1) % slots.length
                  : e.key === 'ArrowLeft'
                    ? (i + slots.length - 1) % slots.length
                    : e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? slots.length - 1
                        : -1
              if (target >= 0) {
                e.preventDefault()
                buttons.current[target]?.focus()
              }
            }}
            onClick={() => (chosen ? pick(chosen) : journal(z.zone, boss.encounter))}
          >
            <i />
          </button>
        )
      })}
      {active && (
        <span className="home-boss-hint" aria-hidden="true">
          {active && <EnemyPortrait encounter={active.boss.encounter} />}
          <span>
            <strong>{bossName(active.boss, en)}</strong>
            <small>
              {zoneName(z, en)} · {text(active)}
            </small>
          </span>
          {active.chosen ? <ArrowRight /> : <BookOpen />}
        </span>
      )}
    </div>
  )
}
function ZoneTile({ z, en, pick, journal }: TileProps) {
  const name = zoneName(z, en)
  const played = !!z.chosen
  const art = z.raid ? raidCover(z.map) : zoneIcon(z.zone)
  const detail = action(z, en)
  const status = summary(z, en)
  const label = [name, z.raid || z.pulls ? progress(z, en) : '', status, detail]
    .filter(Boolean)
    .join(' · ')
  const tile = (
    <button
      type="button"
      className={
        'home-tile ' +
        (z.raid ? 'home-raid' : 'home-dungeon') +
        (played ? ' has-record' : ' no-record')
      }
      data-zone={z.zone}
      data-map={z.map}
      data-pulls={z.pulls}
      data-recorded={played}
      aria-label={label}
      title={detail}
      onClick={() => (z.chosen ? pick(z.chosen) : journal(z.zone))}
    >
      {art && (
        <img
          className="home-landscape"
          draggable={false}
          alt=""
          src={art}
          style={z.raid ? undefined : { objectPosition: '50% ' + zoneFocus(z.zone) + '%' }}
        />
      )}
      {z.raid && (
        <span className="home-size">
          <UsersRound />
          {z.size}
          {en ? ' players' : ' 人'}
        </span>
      )}
      <span className="home-tile-body">
        <span className="home-title">{name}</span>
        <span className="home-info">
          {z.raid ? (
            <>
              {played ? (
                <>
                  <span>{progress(z, en)}</span>
                  <i />
                  {status}
                </>
              ) : (
                <>
                  {status}
                  <i />
                  {en ? 'View journal' : '查看图鉴'}
                </>
              )}
            </>
          ) : played ? (
            <>
              {z.pulls ? <span>{progress(z, en)}</span> : status}
              <i />
              {day(z.chosen!)}
            </>
          ) : (
            <>
              {z.level && (
                <>
                  {en ? 'Lv. ' : ''}
                  {z.level}
                  {en ? '' : ' 级'}
                  <i />
                </>
              )}
              {en ? 'Journal' : '首领图鉴'}
            </>
          )}
        </span>
        {z.raid && <span className="home-track" aria-hidden="true" />}
      </span>
      <span className="home-tile-action">{played ? <ArrowRight /> : <BookOpen />}</span>
    </button>
  )
  return z.raid ? (
    <div className="home-poster">
      {tile}
      <RaidTrack z={z} en={en} pick={pick} journal={journal} />
    </div>
  ) : (
    tile
  )
}
export function Recent({
  fights,
  current,
  en,
  pick,
  library,
}: {
  fights: Fight[]
  current?: Fight
  en: boolean
  pick: Open
  library: () => void
}) {
  const reached = useMemo(() => progressOf(fights), [fights])
  return (
    <section className="home-recent" aria-labelledby="recent-head">
      <div className="home-heading">
        <h2 id="recent-head">
          <History />
          {en ? 'Recent fights' : '最近战斗'}
        </h2>
        {fights.length > 0 && (
          <button className="home-link home-all-fights" onClick={library}>
            {en ? 'View all' : '查看全部'}
            <ChevronRight />
          </button>
        )}
      </div>
      <div className="home-history">
        {fights.length === 0 && <p>{en ? 'No fights yet' : '暂无战斗'}</p>}
        {fights.slice(0, 5).map((f) => {
          const name = t(fightName(f, en))
          const zone = en ? englishTerm(raidName(f)) : t(raidName(f))
          const reach = reached.get(f.id)
          const far = reach && progressText(reach, en)
          const full = [
            name,
            zone,
            dayOf(f.started) + ' ' + f.started.slice(11, 19),
            result(f, en),
            clock(f.duration, f.duration < 1),
            ...(reach?.closest ? [far!.label] : []),
            ...(reach ? [progressNote(reach, en)] : []),
          ].join(' · ')
          return (
            <button
              className="home-recent-row fl-row"
              aria-current={f.id === current?.id ? 'true' : undefined}
              key={f.id}
              onClick={() => pick(f)}
              title={full}
              aria-label={full}
            >
              <EnemyPortrait fight={f} />
              <span className="home-recent-name">
                <strong>{name}</strong>
                <small>
                  <span>{zone}</span>
                  <i />
                  <time dateTime={f.started}>{when(f)}</time>
                </small>
              </span>
              <span className={'home-outcome is-' + (reach?.closest ? 'closest' : tone(f))}>
                <b>{reach?.closest ? far!.label : brief(f, en)}</b>
                <span>
                  {far && !far.who && <em>{far.value}</em>}
                  <time>{fightLength(f.duration, en)}</time>
                </span>
              </span>
              <ChevronRight className="home-chevron" />
            </button>
          )
        })}
      </div>
    </section>
  )
}
function CurrentFight({ data, current: f, en, saved, resume, replay, supplies }: HomeProps) {
  const reached = useMemo(() => progressOf(data.recent), [data.recent])
  if (!f) return null
  const reach = reached.get(f.id)
  const zone = raidName(f)
  const label = saved
    ? en
      ? 'Saved fight'
      : '存档战斗'
    : en
      ? 'Current fight'
      : '当前战斗'
  return (
    <section className="home-current" aria-label={label}>
      <InstanceArt zone={zone} wide />
      <EnemyPortrait className="current-portrait" fight={f} />
      <div className="current-title">
        <div>
          <b>{label}</b>
          <span>{en ? englishTerm(zone) : zone}</span>
        </div>
        <h1>{fightName(f, en)}</h1>
        <div>
          <span className={'current-result is-' + tone(f)}>{result(f, en)}</span>
          {reach && (
            <span className="current-reach" title={progressNote(reach, en)}>
              {progressLine(reach, en)}
            </span>
          )}
          <time dateTime={f.started}>{when(f)}</time>
          <Clock3 />
          <span>{fightLength(f.duration, en)}</span>
        </div>
      </div>
      <div className="current-actions">
        <button className="home-resume" onClick={resume}>
          {en ? 'Resume' : '继续复盘'}
          <span className="sr-only">{fightName(f, en)}</span>
          <ArrowRight />
        </button>
        <button className="home-replay" onClick={replay}>
          <Play /> {en ? 'Replay' : '站位回放'}
        </button>
        <button className="home-supplies" onClick={supplies}>
          <FlaskConical /> {en ? 'Supplies' : '消耗品'}
        </button>
      </div>
    </section>
  )
}

export function HomePage(props: HomeProps) {
  const {
    data,
    en,
    current,
    files,
    demo,
    pick,
    journal,
    library,
    expand,
    expanded,
    filter,
    filtered,
  } = props
  const { guide, loot } = useModules()
  const played = data.dungeons.filter((z) => z.chosen)
  const list = filtered ? played : data.dungeons
  const display = expanded ? list : list.slice(0, 6)
  const dungeonHeader = useRef<HTMLHeadingElement>(null)
  const toggle = () => {
    if (expanded && dungeonHeader.current && dungeonHeader.current.getBoundingClientRect().top < 0)
      dungeonHeader.current.scrollIntoView({ block: 'start' })
    expand(!expanded)
  }
  const meta = demo
    ? en
      ? 'Demo data'
      : '演示数据'
    : !files
      ? ''
      : en
        ? count(files, 'log') + ' · ' + count(data.pulls, 'boss pull')
        : files + ' 份日志 · ' + data.pulls + ' 次首领战'
  return (
    <main className="wrap home-page" tabIndex={-1} aria-label={en ? 'Home' : '主页'}>
      {props.notice}
      {props.start || <CurrentFight {...props} />}
      {props.logs}
      {data.raids.length > 0 && <section className="home-raids" aria-labelledby="raids-head">
        <div className="home-heading">
          <h2 id="raids-head">
            <Swords />
            {en ? 'Raids' : '团队副本'}
          </h2>
          {meta && <span className={'home-meta' + (demo ? ' is-demo' : '')}>{meta}</span>}
          <span className="grow" />
        </div>
        <div className="home-raid-grid">
          {data.raids.map((z) => (
            <ZoneTile key={z.zone} z={z} en={en} pick={pick} journal={journal} />
          ))}
        </div>
      </section>}
      <div className={props.showRecent ? 'home-lower' : 'home-lower full'}>
        {data.dungeons.length > 0 && <section className="home-dungeons" aria-labelledby="dungeon-head">
          <div className="home-heading">
            <h2 id="dungeon-head" ref={dungeonHeader}>
              <Castle />
              {en ? 'Dungeons' : '五人地下城'}
            </h2>
            <span className="grow" />
            {(guide || loot) && (played.length > 0 || filtered) && (
              <button
                className="home-filter fl-filter"
                aria-pressed={filtered}
                onClick={() => filter(!filtered)}
              >
                {filtered ? <Check /> : <Filter />}
                {en ? 'With logs' : '仅看有记录'}
                <span>{played.length}</span>
              </button>
            )}
            {list.length > 6 && (
              <button
                className="home-link home-expand"
                aria-controls="dungeon-grid"
                aria-expanded={expanded}
                onClick={toggle}
              >
                {expanded
                  ? en
                    ? 'Show less'
                    : '收起'
                  : en
                    ? 'All ' + list.length
                    : '全部 ' + list.length}
                {expanded ? <ChevronUp /> : <ChevronDown />}
              </button>
            )}
          </div>
          <div id="dungeon-grid" className="home-dungeon-grid">
            {display.map((z) => (
              <ZoneTile key={z.zone} z={z} en={en} pick={pick} journal={journal} />
            ))}
          </div>
          {!list.length && (
            <button className="home-link" onClick={() => filter(false)}>
              {en ? 'No matches. View all dungeons' : '当前没有地下城战报，查看全部地下城'}
            </button>
          )}
          {expanded && list.length > 6 && (
            <button className="home-link home-collapse" onClick={toggle}>
              <ChevronUp />
              {en ? 'Show less' : '收起地下城'}
            </button>
          )}
        </section>}
        {props.showRecent && (
          <Recent fights={data.recent} current={current} en={en} pick={pick} library={library} />
        )}
      </div>
      <footer className="home-foot">
        <span>ForeverLens v{__APP_VERSION__}</span>
        <span>{guideDataLabel(en)}</span>
        <ProjectLinks en={en} />
      </footer>
    </main>
  )
}

export function HomeSearch({
  data,
  en,
  close,
  pick,
  journal,
}: {
  data: Directory
  en: boolean
  close: () => void
  pick: Open
  journal: Browse
}) {
  const [text, update] = useState('')
  const [index, select] = useState(0)
  const field = useRef<HTMLInputElement>(null)
  const { guide, loot } = useModules()
  const hits = useMemo<HomeHit[]>(
    () =>
      text.trim()
        ? homeSearch(data, text).filter((hit) => guide || loot || hit.chosen)
        : [...data.raids, ...data.dungeons.slice(0, 3)]
            .filter((zone) => guide || loot || zone.chosen)
            .map((zone) => ({
              zone,
              chosen: zone.chosen,
            })),
    [text, data, guide, loot],
  )
  const at = Math.max(0, Math.min(hits.length - 1, index))
  function open(hit: HomeHit) {
    if (hit.chosen) pick(hit.chosen)
    else journal(hit.zone.zone, hit.boss?.encounter)
  }
  useEffect(() => {
    const frame = requestAnimationFrame(() => field.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [])
  useLayoutEffect(() => {
    document.getElementById('home-hit-' + at)?.scrollIntoView({ block: 'nearest' })
  }, [at, text])
  const name = en ? 'Find a dungeon, raid or boss' : '查找副本或首领'
  return (
    <Modal
      title={
        <>
          <Search />
          <span>{name}</span>
        </>
      }
      close={close}
    >
      <div className="home-finder">
        <div className="home-find-field">
          <Search />
          <input
            autoComplete="off"
            spellCheck={false}
            ref={field}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-label={name}
            aria-controls="home-results"
            aria-activedescendant={hits.length ? 'home-hit-' + at : undefined}
            placeholder={
              en ? 'Name, abbreviation or #encounter ID' : '名称、简称或 #遭遇编号，如 海山 月蚀'
            }
            value={text}
            onChange={(e) => {
              update(e.target.value)
              select(0)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || !hits.length) return
              if (e.key === 'Enter') {
                e.preventDefault()
                open(hits[at])
              }
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                select((at + hits.length + (e.key === 'ArrowDown' ? 1 : -1)) % hits.length)
              }
            }}
          />
          {text && (
            <button
              onClick={() => {
                update('')
                select(0)
                field.current?.focus()
              }}
              title={en ? 'Clear' : '清除输入'}
            >
              <X />
            </button>
          )}
        </div>
        <span className="home-find-summary" role="status">
          {text.trim()
            ? en
              ? hits.length + ' ' + (hits.length === 1 ? 'match' : 'matches')
              : hits.length + ' 项结果'
            : en
              ? 'Browse instances'
              : '常用副本'}
        </span>
        <div role="listbox" id="home-results" aria-label={name}>
          {hits.map((hit, i) => {
            const { zone: z, boss, chosen } = hit
            const img = zoneIcon(z.zone)
            const zone = zoneName(z, en)
            const label = boss ? bossName(boss, en) : zone
            return (
              <button
                className="home-hit fl-row"
                key={z.zone + '-' + (boss?.encounter || 'zone')}
                id={'home-hit-' + i}
                tabIndex={-1}
                role="option"
                aria-selected={i === at}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => open(hit)}
              >
                {boss ? <EnemyPortrait encounter={boss.encounter} className="home-face" /> : img ? (
                  <img src={img} className="home-view" alt="" />
                ) : (
                  <i><Castle /></i>
                )}
                <span>
                  <b>{label}</b>
                  <small>{boss ? zone + ' · #' + boss.encounter : summary(z, en)}</small>
                </span>
                {chosen ? (
                  <strong>
                    {en ? 'Report' : '查看战报'}
                    <ArrowRight />
                  </strong>
                ) : (
                  <small>
                    {en ? 'Journal' : '查看图鉴'}
                    <BookOpen />
                  </small>
                )}
              </button>
            )
          })}
        </div>
        {hits.length === 0 && (
          <p>
            {en
              ? 'Try another name, UBRS, or #3488.'
              : '未找到匹配项。试试「黑上」「海山」或「#3488」。'}
          </p>
        )}
        <div className="home-find-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> {en ? 'Select' : '选择'}
          </span>
          <span>
            <kbd>Enter</kbd> {en ? 'Open' : '打开'}
          </span>
          <span>
            <kbd>Esc</kbd> {en ? 'Close' : '关闭'}
          </span>
        </div>
      </div>
    </Modal>
  )
}
