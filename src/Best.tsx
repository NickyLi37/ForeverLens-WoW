import { useModules } from './Modules.tsx'
import { useMemo } from 'react'
import { ArrowRight, Check, ChevronDown, Crown, List, Package, Search, ShieldOff, UserRound, X } from 'lucide-react'
import { classes } from './analysis.ts'
import { classIcon, picture } from './art.ts'
import { specArt } from './specArt.ts'
import { best, bestClasses, bestItems, bestLabel, bestSearch, routeFor, slotLabel, sourceLabel, specLabel, type BestProfile, type Route } from './best.ts'
import { currentLocale, t } from './locale.ts'
import { nameRevision } from './lootCache.ts'
import { equipmentPreview } from './gearPreview.ts'
import { PreviewMeta } from './Loadout.tsx'
import { useLootTooltip, type PreviewTrigger } from './LootTooltip.tsx'
import { FittingRoom } from './FittingRoom.tsx'
import { outfitKey } from './fitting.ts'
import { Reference } from './Reference.tsx'
import type { Actor } from './model.ts'

export type BestChoice = {
  profile: string
  pvp?: boolean
  prep?: boolean
  horde?: boolean
  search?: string
  list?: boolean
  slot?: number
  actor?: Actor
  character?: string
}

type Row = {
  id: number
  index: number
  route: Route
  matches?: { profile: BestProfile; prep: boolean }[]
}

export function Best({ en, choice, change, journal }: {
  en: boolean
  choice: BestChoice
  change: (next: BestChoice) => void
  journal: (route: Route) => void
}) {
  const locale = currentLocale()
  const set = best.sets.find((s) => s.id === choice.profile) ?? best.sets[0]
  const prep = !!(set.prep && choice.prep)
  const horde = !!choice.horde
  const members = best.sets.filter((s) => s.tree === set.tree)
  const revision = nameRevision()
  const query = choice.search?.normalize('NFKC').trim().toLowerCase() ?? ''
  const ids = bestItems(set, horde, prep)
  const total = ids.filter(Boolean).length
  // Rings and trinkets can swap places, but one copy never fills two slots.
  const gear = choice.actor?.spec === set.tree && choice.actor.gear
  const worn = gear ? gear.map((g) => g.id) : []
  const equipped = new Set<number>()
  for (const [i, id] of ids.entries()) {
    const index = id ? worn.indexOf(id) : -1
    if (index < 0) continue
    equipped.add(i)
    worn.splice(index, 1)
  }
  const list = !!(choice.list || query)
  const rows = useMemo(() => {
    const output = new Map<number, Row>()
    const words = query.split(/\s+/)
    const add = (profile: BestProfile, pre: boolean) => bestItems(profile, horde, pre).forEach((id, index) => {
      if (!id) return
      const prior = output.get(id)
      if (query && prior) {
        prior.matches?.push({ profile, prep: pre })
        return
      }
      const route = routeFor(id, locale)
      if (!route) return
      const search = query && bestSearch(id, route, locale)
      if (query && !words.every((w) => search.includes(w))) return
      output.set(query ? id : index, { id, index, route, matches: query ? [{ profile, prep: pre }] : undefined })
    })
    if (!query) add(set, prep)
    else for (const profile of best.sets) {
      add(profile, false)
      if (profile.prep) add(profile, true)
    }
    return [...output.values()].map((row) => ({ ...row, preview: equipmentPreview(row.id, locale) }))
  }, [set, horde, prep, locale, query, revision])
  const { tooltip, trigger, dismiss } = useLootTooltip((preview) => <PreviewMeta preview={preview} en={en} />, rows)
  const banner = specArt(set.id)
  const art = picture(banner.key)
  const hero = picture('heroes/' + set.id.split('/')[0])
  function select(profile: BestProfile, pre = false, match?: number) {
    // An item can occupy different ring, trinket or weapon slots across builds.
    const slot = match === undefined ? undefined : bestItems(profile, horde, pre).indexOf(match)
    change({ ...choice, search: '', slot, list: match ? false : choice.list, profile: profile.id, prep: pre })
  }
  const className = (tree: number) => t(classes[tree][0])
  const role = set.role === 'tank' ? (en ? 'Tank' : '坦克') : set.role === 'heal' ? (en ? 'Healing' : '治疗') : en ? 'Damage' : '输出'
  return (
    <div className="best-page">
      <div className="best-title">
        <h1><Crown aria-hidden />{en ? 'Best in Slot' : 'BiS 配装'}</h1>
        <span>WoW Forever · P{best.phase}</span>
        <label className="best-search">
          <Search aria-hidden />
          <input type="search" value={choice.search || ''} aria-keyshortcuts="Control+k Meta+k"
            placeholder={en ? 'Find an item, boss or ID across specs' : '搜索全部专精的装备、首领或 ID'}
            aria-label={en ? 'Search all specs' : '搜索全部专精'}
            onChange={(e) => change({ ...choice, search: e.target.value })}
          />
          {query && <button aria-label={en ? 'Clear' : '清空'} onClick={() => change({ ...choice, search: '' })}><X /></button>}
        </label>
        <label className="best-side">
          <select aria-label={en ? 'Faction' : '阵营'} value={horde ? 'horde' : 'alliance'}
            onChange={(e) => change({ ...choice, horde: e.target.value === 'horde' })}>
            <option value="alliance">{en ? 'Alliance' : '联盟'}</option>
            <option value="horde">{en ? 'Horde' : '部落'}</option>
          </select><ChevronDown aria-hidden />
        </label>
      </div>
      <div className="best-layout">
        <nav className="best-classes" aria-label={en ? 'Class' : '职业'}>
          {bestClasses.map((tree) => (
            <button key={tree} className="fl-row" aria-pressed={!query && set.tree === tree}
              onClick={() => select(best.sets.find((s) => s.tree === tree)!)} data-class={tree}>
              {classIcon(tree) && <img src={classIcon(tree)} alt="" />}
              <span>{className(tree)}</span>
            </button>
          ))}
        </nav>
        <section className="best-content">
          {!query ? (
            <>
              <header className="best-hero">
                {art && <img src={art} alt="" data-art={banner.key}
                  style={{ top: 'clamp(100% - var(--picture-h), 50% - var(--picture-h) * ' + banner.height / 100 + ', 0px)' }} />}
                <div>
                  <small>{className(set.tree)} · {role} · {prep ? (en ? 'Pre-raid' : '团本前') : 'PvE'}</small>
                  <h2 data-raw="1">{specLabel(set, locale)}</h2>
                  <p data-raw="1">{prep
                    ? t(set.id === 'priest/discipline' ? (en ? 'Pre-raid placeholder while the guide is still being updated. Switch to Raid for Phase 1 upgrades.' : '团本前参考方案，原攻略仍在更新，可直接切去团本页看毕业装。')
                      : (en ? 'Pre-raid setup from the current Wowhead guide.' : 'Wowhead 目前给出的是团本前方案。'))
                    : bestLabel(set.note, locale)}</p>
                </div>
                {gear && (
                  <aside>
                    <span data-raw="1">{choice.character}</span>
                    <b>{equipped.size}<small> / {total}</small></b>
                    <span>{en ? 'Equipped at pull' : '开战时已穿戴'}</span>
                  </aside>
                )}
              </header>
              <div className="best-switch">
                <div role="group" className="fl-switch" aria-label={en ? 'Specialization' : '专精'}>
                  {members.map((s) => (
                    <button key={s.id} data-profile={s.id} aria-pressed={s === set}
                      onClick={() => select(s)} data-raw="1">{specLabel(s, locale)}</button>
                  ))}
                </div>
                <div role="group" className="best-view fl-switch" aria-label={en ? 'View' : '视图'}>
                  <button type="button" aria-pressed={!list} onClick={() => change({ ...choice, list: false })}>
                    <UserRound aria-hidden />{en ? 'Character' : '角色面板'}
                  </button>
                  <button type="button" aria-pressed={list} onClick={() => change({ ...choice, list: true })}>
                    <List aria-hidden />{en ? 'List' : '列表'}
                  </button>
                </div>
                {set.prep && <div role="group" className="fl-switch" aria-label={en ? 'Gear stage' : '装备阶段'}>
                  <button aria-pressed={!prep} onClick={() => select(set)}>{en ? 'Raid' : '团本'}</button>
                  <button aria-pressed={prep} onClick={() => select(set, true)}>{en ? 'Pre-raid' : '团本前'}</button>
                </div>}
              </div>
            </>
          ) : (
            <h2 className="best-results" role="status">
              {en ? 'All specs' : '全部专精'} · {rows.length} {en ? 'items' : '件装备'}
            </h2>
          )}
          {!list && rows.length ? <CharacterPanel
            en={en} art={art} hero={hero} profile={set.id} horde={horde} outfit={outfitKey(ids)} rows={rows} selected={choice.slot} equipped={equipped}
            choose={(slot) => change({ ...choice, slot })} journal={journal}
            trigger={trigger} dismiss={dismiss}
          /> : <div className="best-table">
            <div className="best-heading" aria-hidden>
              <span>{en ? 'Slot' : '部位'}</span>
              <span>{en ? 'Recommended gear' : '推荐装备'}</span>
              <span>{en ? 'How to obtain' : '掉落与获取'}</span>
              <span>{en ? 'Est. chance' : '估算掉率'}</span>
            </div>
            {rows.map(({ id, index, route, preview, matches }) => {
              const obtained = !query && equipped.has(index)
              return (
                <div className="best-row" key={index + '/' + id} data-best={id}>
                  <span className="best-slot" data-raw="1">{slotLabel(index, locale)}</span>
                  <button type="button" className="best-gear" {...trigger(preview)}>
                    <i className={'lo-icon q' + preview.quality}>
                      {preview.icon ? <img src={preview.icon} loading="lazy" alt="" /> : <Package />}
                    </i>
                    <span><b data-raw="1" className={'lo-q' + preview.quality}>{preview.name}</b>
                      <small><span data-raw="1">{preview.slot}</span> · {preview.level}
                        {obtained && <em><Check />{en ? 'Equipped' : '已穿戴'}</em>}</small>
                    </span>
                  </button>
                  <Source route={route} en={en} journal={journal} />
                  {matches && <div className="best-matches">
                    {matches.map(({ profile, prep: pre }) => (
                      <button key={profile.id + pre} onClick={() => select(profile, pre, id)} data-raw="1">
                        {className(profile.tree)} · {specLabel(profile, locale)}{pre ? (en ? ' · Pre-raid' : t(' · 团本前')) : ''}
                      </button>
                    ))}
                  </div>}
                </div>
              )
            })}
            {!rows.length && <p className="best-empty">{en ? 'No match. Try an item ID or switch faction.' : '没有匹配项，试试物品 ID 或切换阵营。'}</p>}
          </div>}
          <footer className="best-footer">
            <span>{en ? 'PvE reference · Per-kill drop estimates; “—” means unknown or N/A.' : 'PvE 配装参考 · 掉率为每次击杀估算，“—” 表示暂无可靠数据或不适用。'}</span>
            {!query && <Reference site={'bis:' + set.id} url={set.guide}>Wowhead · {set.revision}</Reference>}
            {!query && !prep && set.supplement && <Reference site={'raid:' + set.id} url={set.supplement}>
              {[set.supplement.includes('//forever.bisbeard.com/') ? 'BisBeard' : 'Method', set.supplementRevision].filter(Boolean).join(' · ')}
            </Reference>}
          </footer>
          {tooltip}
        </section>
      </div>
    </div>
  )
}

function Source({ route, en, journal }: { route: Route; en: boolean; journal: (route: Route) => void }) {
  const { loot } = useModules()
  const via = <><span className="best-method" data-kind={route.kind}>{sourceLabel(route.kind, currentLocale())}</span>
    <span data-raw="1">{route.title}{route.detail && <small>{route.detail}</small>}</span></>
  return <>
    {loot && route.drop
      ? <button type="button" className="best-from" data-drop={route.drop} onClick={() => journal(route)}>
          {via}<ArrowRight aria-hidden />
        </button>
      : <div className="best-from">{via}</div>}
    <span className="best-rate">{route.rate && route.kind === 'token' && <small>{en ? 'Token' : '凭证'}</small>}
      {route.rate && route.kind === 'quest' && <small>{en ? 'Quest item' : '任务物品'}</small>}
      {route.rate || '—'}</span>
  </>
}

type GearRow = Row & { preview: ReturnType<typeof equipmentPreview> }
function CharacterPanel({ en, art, hero, profile, horde, outfit, rows, selected, equipped, choose, journal, trigger, dismiss }: {
  en: boolean
  art: string
  hero: string
  profile: string
  horde: boolean
  outfit: string
  rows: GearRow[]
  selected?: number
  equipped: Set<number>
  choose: (slot: number) => void
  journal: (route: Route) => void
  trigger: PreviewTrigger
  dismiss: (button: HTMLButtonElement) => void
}) {
  const locale = currentLocale()
  const current = rows.find((row) => row.index === selected) ?? rows[0]
  function column(side: string, start: number, length: number) {
    return <div className={'best-bank ' + side}>
      {Array.from({ length }, (_, offset) => {
        const index = start + offset
        const row = rows.find((r) => r.index === index)
        const slot = slotLabel(index, locale)
        if (!row) return (
          <div key={index} className="best-blocked">
            <i><ShieldOff aria-hidden /></i>
            <span>{en ? 'Two-handed weapon' : '双手武器占用'}<small data-raw="1">{slot}</small></span>
          </div>
        )
        const { id, preview, route } = row
        const handlers = trigger(preview)
        return (
          <div key={index} data-best={id} data-slot={index}>
            <button type="button" className="best-gear fl-pick" {...handlers}
              aria-pressed={row === current} onClick={(event) => {
                // Touch has no hover. Keep the tooltip open until a second tap.
                const pointer = (event.nativeEvent as PointerEvent).pointerType
                if (pointer === 'touch' || pointer === 'pen' || (!pointer && event.detail && matchMedia('(hover: none)').matches))
                  handlers.onClick?.(event)
                else dismiss(event.currentTarget)
                choose(index)
              }}>
              <i className={'lo-icon q' + preview.quality}>
                {preview.icon ? <img src={preview.icon} alt="" /> : <Package />}
              </i>
              <span className="best-label">
                <b data-raw="1" className={'lo-q' + preview.quality}>{preview.name}</b>
                <small>
                  {equipped.has(index) && <em><Check aria-label={en ? 'Equipped' : '已穿戴'} /></em>}
                  <span data-raw="1">{slot}</span> · {preview.level}
                </small>
              </span>
              <span className="best-origin" data-raw="1">
                {sourceLabel(route.kind, locale)}{route.rate && <strong>{route.rate}</strong>}
              </span>
            </button>
          </div>
        )
      })}
    </div>
  }
  return (
    <div className="best-doll">
      {column('best-left', 0, 7)}
      <div className="best-stage">
        <div className="best-portrait">
          <FittingRoom en={en} art={art} hero={hero} profile={profile} outfit={outfit} horde={horde}
            selected={selected} choose={choose} />
        </div>
        <div className="best-detail" aria-live="polite" aria-atomic="true" data-selected={current.id}>
          <b data-raw="1" className={'lo-q' + current.preview.quality}>{current.preview.name}</b>
          <Source route={current.route} en={en} journal={journal} />
        </div>
      </div>
      {column('best-right', 7, 7)}
      {column('best-weapons', 14, 3)}
    </div>
  )
}
