import { Strategy } from './Strategy.tsx'
import { JournalPanels, type JournalTab } from './JournalLoot.tsx'
import { bossLoot, lootCount, lootTerms } from './loot.ts'
import { nameRevision } from './lootCache.ts'
import { useNavStrip } from './NavStrip.tsx'
import { currentLocale, t } from './locale.ts'
import { traditional } from './traditional.ts'
import { guideTerms, type Role } from './guidebook.ts'
import { mapForEncounter } from './maps.ts'
import { Modal } from './Details.tsx'
import { useMemo, useRef, useState } from 'react'
import {
  LibraryBig,
  Castle,
  ChevronRight,
  UsersRound,
  FileUp,
  Search,
  Skull,
  Swords,
  Check,
  BookOpen,
  ShieldAlert,
  ScanLine,
  X,
} from 'lucide-react'
import { bossNames, zoneNames } from './clientNames.ts'
import { catalog, hiddenJournalName, identifyBoss, zoneArtKey } from './catalog.ts'
import { encounterIcon, zoneFocus, zoneIcon } from './art.ts'
import { InstanceArt } from './InstanceBook.tsx'
import { clock, dayOf, fightLength, results } from './analysis.ts'
import { chooseDefault } from './summary.ts'
import type { Fight } from './model.ts'

type Entry = (typeof catalog)[number]
type Props = {
  initialZone?: string
  initialEncounter?: number
  /** A mechanic card of `initialEncounter` to bring into view, by its index in the guide. */
  initialCard?: number
  all: Fight[]
  demo: boolean
  current?: Fight
  en: boolean
  pick: (key: string, p?: 'summary' | 'review' | 'battle') => void
  inspect: (key: string, spell: number | number[]) => void
  importLog: () => void
}
const zones = [...new Set(catalog.map((b) => b.zone))]
  .map((zone) => {
    const bosses = catalog.filter((b) => b.zone === zone)
    return { ...bosses[0], bosses }
  })
  .sort((a, b) => Number(b.raid) - Number(a.raid))
const clean = (q: string) =>
  q
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s·‧',’]/g, '')
const aliases: Record<string, string> = {
  黑石塔上层: '黑上 UBRS',
  黑石塔下层: '黑下 LBRS',
  黑石深渊: '黑深 BRD',
  斯坦索姆: '斯坦 STSM Strat',
  通灵学院: '通灵 Scholo',
  奥妮克希亚的巢穴: '黑龙 黑龙公主 Onyxia Ony',
  海加尔峰: '海加尔山 海山 HYJAL',
  深穴: 'BD Barrow Deeps',
}
// Build each static index only when a search needs it. Entries contain every
// client language, so switching languages never invalidates the search.
function index(read: (b: Entry) => string) {
  const terms = new Map<number, string>()
  return (b: Entry) => {
    let text = terms.get(b.encounter)
    if (text === undefined) {
      text = clean(read(b))
      terms.set(b.encounter, text)
    }
    return text
  }
}
const titles = index((b) => {
  const names = [aliases[b.zone], ...(b.aliases || [])].join(' ')
  return [
    b.zone,
    b.zoneEn,
    b.name,
    b.nameEn,
    b.encounter,
    names,
    traditional(names),
    ...bossNames(b.encounter),
    ...zoneNames(zoneArtKey(b.zone)!),
  ].join(' ')
})
let loot = index((b) => lootTerms(b.encounter))
let indexedNames = nameRevision()
const guides = index((b) => {
  const words = guideTerms(b.encounter)
  return words + ' ' + traditional(words)
})

function searchJournal(query: string, recorded?: Map<number, Fight[]>) {
  if (indexedNames !== nameRevision()) {
    indexedNames = nameRevision()
    loot = index((b) => lootTerms(b.encounter))
  }
  const raw = query.normalize('NFKC').trim()
  const itemPrefix = /^(item|物品)\s*:\s*/i
  const itemOnly = itemPrefix.test(raw)
  const phrase = raw.replace(itemPrefix, '').replace(/^#\s*(?=\d)/, '')
  const tokens = phrase.split(/\s+/).map(clean).filter(Boolean)
  const number = /^\d+$/.test(phrase) ? Number(phrase) : undefined
  const candidates = recorded ? catalog.filter((b) => recorded.has(b.encounter)) : catalog
  let results = candidates
  const matched = new Map<number, number[]>()
  let suggest: JournalTab | undefined
  if (tokens.length) {
    const matches = (text: string) => tokens.every((token) => text.includes(token))
    results = itemOnly
      ? []
      : candidates.filter((b) =>
          number !== undefined ? b.encounter === number : matches(titles(b)),
        )
    // Preserve explicit encounter and instance searches even when their names
    // occur in item names. An "item:" query can always override the title match.
    if (!results.length) {
      for (const b of candidates) {
        if (!matches(loot(b))) continue
        // All words must match the same item, not unrelated rows of a loot table.
        const ids = bossLoot(b.encounter)
          .filter((row) => (number !== undefined ? row.id === number : matches(clean(row.terms))))
          .map((row) => row.id)
        if (ids.length) matched.set(b.encounter, ids)
      }
      if (matched.size) {
        results = candidates.filter((b) => matched.has(b.encounter))
        suggest = 'loot'
      } else if (!itemOnly && number === undefined && !hiddenJournalName(phrase)) {
        // 法力怨靈 is also part of another boss's spell 召喚法力怨靈.
        results = candidates.filter((b) =>
          tokens.every((token) => titles(b).includes(token) || guides(b).includes(token)),
        )
        suggest = 'guide'
      }
    }
  }
  const found = new Set(results)
  const shown = zones
    .map((z) => ({ ...z, filtered: z.bosses.filter((b) => found.has(b)) }))
    .filter((z) => z.filtered.length)
  return { shown, matched, suggest, count: results.length }
}
const realm = (b: Entry) =>
  b.mapId === 2981 ? 'hyjal' : b.mapId === 3052 ? 'deep' : b.mapId === 249 ? 'onyxia' : 'neutral'

function bossSummary(attempts: number, drops: number, en: boolean) {
  const history = en
    ? attempts
      ? attempts + (attempts === 1 ? ' pull' : ' pulls')
      : 'No log'
    : attempts
      ? attempts + ' 次尝试'
      : '暂无记录'
  const loot = en
    ? drops
      ? drops + (drops === 1 ? ' drop' : ' drops')
      : 'Loot unverified'
    : drops
      ? drops + ' 件掉落'
      : '掉落待核实'
  return history + ' · ' + loot
}

export function Journal({
  all,
  demo,
  current,
  en,
  pick,
  inspect,
  importLog,
  initialZone,
  initialEncounter,
  initialCard,
}: Props) {
  const [role, selectRole] = useState<Role>()
  const first = current && identifyBoss(current)
  const [zone, select] = useState(initialZone || first?.zone || zones[0]?.zone)
  const [filter, search] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const [preferred, prefer] = useState<JournalTab>('guide')
  const [manual, override] = useState<JournalTab>()
  const locale = currentLocale()
  const [names, refreshNames] = useState(nameRevision)
  const [mine, only] = useState(false)
  const [open, show] = useState(false)
  const [zoom, scale] = useState(1)
  const [active, setActive] = useState(initialEncounter ?? first?.encounter)
  const [pull, choose] = useState(current?.id)
  const fights = useMemo(() => {
    const map = new Map<number, Fight[]>()
    for (const f of all) {
      if (f.result === 'pack') continue
      const b = identifyBoss(f)
      if (!b) continue
      const entries = map.get(b.encounter) || []
      entries.push(f)
      map.set(b.encounter, entries)
    }
    return map
  }, [all])
  const { shown, matched, suggest, count } = useMemo(
    () => searchJournal(filter, mine ? fights : undefined),
    [filter, mine, fights, names],
  )
  const here = shown.find((z) => z.zone === zone) || shown[0]
  const detail = here?.filtered.find((b) => b.encounter === active) || here?.filtered[0]
  const otherNames = detail?.aliases?.filter((name) => en === /^[a-z]/i.test(name))
  const items = useMemo(() => (detail ? bossLoot(detail.encounter) : []), [detail, locale, names])
  const tab = manual ?? suggest ?? preferred
  const navigation = [filter, mine, locale, here?.zone].join('/')
  const zoneNav = useNavStrip<HTMLElement>(navigation, true)
  const bossNav = useNavStrip<HTMLDivElement>(navigation + '/' + detail?.encounter, true)
  const changeFilter = (value: string) => {
    override(undefined)
    search(value)
  }
  const clear = () => {
    changeFilter('')
    field.current?.focus()
  }
  const map = detail ? mapForEncounter(detail.encounter) : undefined
  const mapTitle = map && (en ? map.en : map.name)
  const attribution =
    map &&
    {
      minimap: en ? 'In-game minimap' : '游戏小地图',
      terrain: en ? 'Client terrain render' : '客户端模型俯视图',
      atlas: en ? 'In-game dungeon map' : '游戏副本地图',
    }[map.kind]
  const log = detail ? fights.get(detail.encounter) || [] : []
  const selected = log.find((f) => f.id === pull) || chooseDefault(log)
  const pickZone = (z: string) => {
    select(z)
    setActive(undefined)
    choose(undefined)
  }
  const wins = (b: Entry) => fights.get(b.encounter)?.some((x) => x.result === 'kill')
  const zoneLabel = (z: Entry) => (en ? z.zoneEn : z.zone)
  const title = (b: Entry) => (en ? b.nameEn : b.name)
  return (
    <div className="journal">
      <div className="journal-top">
        <div>
          <h1>
            <LibraryBig /> {en ? 'Encounter journal' : '首领图鉴'}
          </h1>
          <p>
            {en
              ? `${zones.filter((z) => z.raid).length} raids · ${zones.filter((z) => !z.raid).length} dungeon sections · ${catalog.length} encounters`
              : `${zones.filter((z) => z.raid).length} 个团本　·　${zones.filter((z) => !z.raid).length} 个地下城分区　·　${catalog.length} 条遭遇`}
          </p>
        </div>
        <label className="journal-check">
          <input type="checkbox" checked={mine} onChange={(e) => only(e.target.checked)} />
          {en ? 'In current logs' : '仅看有记录的首领'}
        </label>
        <div className="journal-search">
          <Search />
          <input
            ref={field}
            aria-label={
              en ? 'Find instances, bosses, mechanics or loot' : '查找副本、首领、机制或掉落'
            }
            aria-keyshortcuts="Control+k Meta+k"
            placeholder={
              en ? 'Instance, boss, mechanic, item or ID' : '副本、首领、机制、物品或编号'
            }
            title={en ? 'Use item: to search only loot' : '在物品名前加「物品：」可只查掉落'}
            value={filter}
            onChange={(e) => changeFilter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && filter && !e.nativeEvent.isComposing) {
                e.preventDefault()
                clear()
              }
            }}
          />
          {filter && (
            <button title={en ? 'Clear search' : '清空搜索'} onClick={clear}>
              <X />
            </button>
          )}
          <span className="sr-only" role="status">
            {en
              ? count + (count === 1 ? ' encounter' : ' encounters')
              : '匹配 ' + count + ' 条遭遇'}
          </span>
        </div>
      </div>
      <div className="journal-grid">
        <aside {...zoneNav} className="journal-list" aria-label={en ? 'Instances' : '副本列表'}>
          {[true, false].map((raid) => {
            const group = shown.filter((z) => z.raid === raid)
            return group.length ? (
              <section key={String(raid)}>
                <h2>
                  {raid ? <Castle /> : <UsersRound />}
                  {raid ? (en ? 'Raids' : '团队副本') : en ? 'Dungeons' : '地下城'}
                  <small>{group.length}</small>
                </h2>
                {group.map((z) => (
                  <button
                    key={z.zone}
                    className="journal-zone"
                    aria-pressed={here?.zone === z.zone}
                    onClick={() => pickZone(z.zone)}
                  >
                    {zoneIcon(z.zone) ? (
                      <img
                        src={zoneIcon(z.zone)}
                        alt=""
                        decoding="async"
                        loading="lazy"
                        style={{ objectPosition: 'center ' + zoneFocus(z.zone) + '%' }}
                      />
                    ) : (
                      <Swords />
                    )}
                    <span>{zoneLabel(z)}</span>
                    {z.bosses.some((b) => fights.has(b.encounter)) && (
                      <i title={en ? 'Found in logs' : '有战斗记录'} />
                    )}
                    <small>{z.filtered.length}</small>
                  </button>
                ))}
              </section>
            ) : null
          })}
        </aside>
        {here && detail ? (
          <section className={'journal-main realm-' + realm(here)}>
            <div className="journal-cover">
              <InstanceArt zone={here.zone} wide />
              <div>
                <h2>{zoneLabel(here)}</h2>
                <p>
                  {here.raid ? (en ? 'Raid' : '团队副本') : en ? 'Dungeon' : '地下城'}
                  {here.level ? '　·　' + here.level : ''}　·　{here.bosses.length}{' '}
                  {en ? (here.bosses.length === 1 ? 'encounter' : 'encounters') : '条遭遇'}
                </p>
              </div>
              <span className="grow" />
              <div className="journal-clears">
                <strong>
                  {here.bosses.filter(wins).length} / {here.bosses.length}
                </strong>
                <span>
                  {demo ? (en ? 'Demo kills' : '演示击杀') : en ? 'Logged kills' : '日志内已击杀'}
                </span>
              </div>
            </div>
            <div className="journal-columns">
              <div
                {...bossNav}
                className="journal-picks"
                role="group"
                aria-label={en ? 'Encounters' : '首领列表'}
              >
                {here.filtered.map((b) => {
                  const src = encounterIcon(b.encounter)
                  const count = fights.get(b.encounter)?.length || 0
                  const summary = bossSummary(count, lootCount(b.encounter), en)
                  return (
                    <button
                      className={'journal-boss' + (!count && b.raid ? ' untried' : '')}
                      title={t(title(b)) + ' #' + b.encounter + ' · ' + summary}
                      key={b.encounter}
                      aria-pressed={b.encounter === detail.encounter}
                      onClick={() => {
                        setActive(b.encounter)
                        choose(undefined)
                      }}
                    >
                      {src ? <img src={src} alt="" decoding="async" /> : <Skull />}
                      <span>
                        <strong>{title(b)}</strong>
                        <small>{summary}</small>
                      </span>
                      {wins(b) && <Check className="journal-done" />}
                      <ChevronRight />
                    </button>
                  )
                })}
              </div>
              <div className="journal-info" key={detail.encounter}>
                <div className="journal-id">
                  {encounterIcon(detail.encounter) ? (
                    <img src={encounterIcon(detail.encounter)} alt="" />
                  ) : (
                    <Skull />
                  )}
                  <div>
                    <h2>{title(detail)}</h2>
                    <small>
                      <span>
                        {en ? 'Encounter' : '遭遇'} #{detail.encounter}
                      </span>
                      {detail.npc ? <span>·  {en ? 'NPC' : '单位'} #{detail.npc}</span> : null}
                    </small>
                  </div>
                </div>
                <JournalPanels
                  en={en}
                  refresh={() => refreshNames(nameRevision())}
                  encounter={detail.encounter}
                  tab={tab}
                  items={items}
                  matched={matched.get(detail.encounter)}
                  bosses={matched.size}
                  showAll={() => {
                    select(here.zone)
                    setActive(detail.encounter)
                    prefer('loot')
                    changeFilter('')
                  }}
                  change={(next) => {
                    prefer(next)
                    override(next)
                  }}
                >
                  {selected && (
                    <div className="journal-pulls">
                      <h3>
                        {demo
                          ? en
                            ? 'Demo attempts'
                            : '演示尝试'
                          : en
                            ? 'Recorded pulls'
                            : '战斗记录'}{' '}
                        <small>{log.length}</small>
                      </h3>
                      <div className="journal-history">
                        {log.map((f) => (
                          <button
                            key={f.id}
                            aria-pressed={f === selected}
                            onClick={() => choose(f.id)}
                          >
                            <span>
                              {dayOf(f.started, 5)}　{f.started.slice(11, 19)}
                            </span>
                            <span className={f.result}>{results[f.result]}</span>
                            <time title={clock(f.duration, true)}>{fightLength(f.duration)}</time>
                          </button>
                        ))}
                      </div>
                      <div className="journal-actions">
                        <button className="gold" onClick={() => pick(selected.id, 'summary')}>
                          <BookOpen />
                          {en ? 'Overview' : '战斗总览'}
                        </button>
                        <button onClick={() => pick(selected.id, 'battle')}>
                          <ScanLine />
                          {en ? 'Replay' : '站位回放'}
                        </button>
                        <button onClick={() => pick(selected.id, 'review')}>
                          <ShieldAlert />
                          {en ? 'Wipe Review' : '机制复盘'}
                        </button>
                      </div>
                    </div>
                  )}
                  <Strategy
                    id={detail.encounter}
                    boss={title(detail)}
                    selected={selected}
                    role={role}
                    select={selectRole}
                    en={en}
                    inspect={inspect}
                    focus={detail.encounter === initialEncounter ? initialCard : undefined}
                  />
                  {map?.src && (
                    <button
                      className="journal-map"
                      title={en ? 'View full map' : '展开地图'}
                      onClick={() => {
                        show(true)
                        scale(1)
                      }}
                    >
                      <img src={map.src} alt={mapTitle} decoding="async" loading="lazy" />
                      <span>
                        <strong>{mapTitle}</strong>
                        <small>{attribution}</small>
                      </span>
                      <Search />
                    </button>
                  )}
                  {map && open && (
                    <Modal wide title={mapTitle} close={() => show(false)}>
                      <div className="journal-controls">
                        <span>{attribution}</span>
                        <button
                          aria-label="缩小"
                          onClick={() => scale(Math.max(1, zoom - 0.5))}
                          disabled={zoom <= 1}
                        >
                          −
                        </button>
                        <button title={en ? 'Reset zoom' : '重置缩放'} onClick={() => scale(1)}>
                          {Math.round(100 * zoom)}%
                        </button>
                        <button
                          aria-label="放大"
                          onClick={() => scale(Math.min(4, zoom + 0.5))}
                          disabled={zoom >= 4}
                        >
                          +
                        </button>
                      </div>
                      <div
                        className="journal-sheet"
                        tabIndex={0}
                        role="region"
                        aria-label={mapTitle}
                      >
                        <img
                          alt={mapTitle}
                          src={map.src}
                          style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}
                        />
                      </div>
                    </Modal>
                  )}
                  {!!otherNames?.length && (
                    <p>
                      {en ? 'Also known as ' : '别名 · '}
                      {otherNames.join(' · ')}
                    </p>
                  )}
                  {!selected && (
                    <div className="journal-missing">
                      <FileUp />
                      <h3>{en ? 'No log' : '暂无记录'}</h3>
                      <p>
                        {en
                          ? 'Import a WoW Forever combat log with this boss to see member stats, mechanics, and replay.'
                          : '导入包含该首领的无限服战斗日志，即可查看成员统计、机制复盘与站位回放。'}
                      </p>
                      <button className="gold" onClick={importLog}>
                        {en ? 'Import logs' : '导入日志'}
                      </button>
                    </div>
                  )}
                </JournalPanels>
              </div>
            </div>
          </section>
        ) : (
          <div className="empty">
            <p>{en ? 'No encounters match your filters.' : '没有找到匹配的首领'}</p>
            <button
              className="more"
              onClick={() => {
                only(false)
                clear()
              }}
            >
              清空筛选
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
