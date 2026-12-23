import { useMemo } from 'react'
import { ArrowRight, Check, ChevronDown, Crown, Package, Search, X } from 'lucide-react'
import { classes } from './analysis.ts'
import { classIcon, raidCover } from './art.ts'
import { best, bestClasses, bestItems, bestLabel, bestSearch, routeFor, slotLabel, sourceLabel, specLabel, type BestProfile, type Route } from './best.ts'
import { currentLocale, t } from './locale.ts'
import { nameRevision } from './lootCache.ts'
import { equipmentPreview } from './gearPreview.ts'
import { PreviewMeta } from './Loadout.tsx'
import { useLootTooltip } from './LootTooltip.tsx'
import { Reference } from './Reference.tsx'
import type { Actor } from './model.ts'

export type BestChoice = {
  profile: string
  prep?: boolean
  horde?: boolean
  search?: string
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
  const equipped = choice.actor?.spec === set.tree && choice.actor.gear
    ? new Set(choice.actor.gear.map((g) => g.id).filter(Boolean)) : undefined
  const ids = bestItems(set, horde, prep)
  const total = ids.filter(Boolean).length
  const count = ids.filter((id) => equipped?.has(id)).length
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
  const { tooltip, trigger } = useLootTooltip((preview) => <PreviewMeta preview={preview} en={en} />, rows)
  const art = raidCover(2981)
  const select = (profile: BestProfile, pre = false) => change({ ...choice, search: '', profile: profile.id, prep: pre })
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
            <button key={tree} aria-pressed={!query && set.tree === tree}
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
                {art && <img src={art} alt=""  />}
                <div>
                  <small>{className(set.tree)} · {role} · {prep ? (en ? 'Pre-raid' : '团本前') : 'PvE'}</small>
                  <h2 data-raw="1">{specLabel(set, locale)}</h2>
                  <p data-raw="1">{prep
                    ? t(set.id === 'priest/discipline' ? (en ? 'Preliminary pre-raid setup. Check the raid tab for upgrades.' : '团本前参考，原指南仍在更新。可切换到团本方案。')
                      : (en ? 'Pre-raid setup from the current Wowhead guide.' : 'Wowhead 当前列出的是团本前方案。'))
                    : bestLabel(set.note, locale)}</p>
                </div>
                {equipped && (
                  <aside>
                    <span data-raw="1">{choice.character}</span>
                    <b>{count}<small> / {total}</small></b>
                    <span>{en ? 'Equipped at pull' : '开战时已穿戴'}</span>
                  </aside>
                )}
              </header>
              <div className="best-switch">
                <div role="group" aria-label={en ? 'Specialization' : '专精'}>
                  {members.map((s) => (
                    <button key={s.id} data-profile={s.id} aria-pressed={s === set}
                      onClick={() => select(s)} data-raw="1">{specLabel(s, locale)}</button>
                  ))}
                </div>
                {set.prep && <div role="group" aria-label={en ? 'Gear stage' : '装备阶段'}>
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
          <div className="best-table">
            <div className="best-heading" aria-hidden>
              <span>{en ? 'Slot' : '部位'}</span>
              <span>{en ? 'Recommended gear' : '推荐装备'}</span>
              <span>{en ? 'How to obtain' : '掉落与获取'}</span>
              <span>{en ? 'Est. chance' : '估算掉率'}</span>
            </div>
            {rows.map(({ id, index, route, preview, matches }) => {
              const obtained = !query && equipped?.has(id)
              const via = <><span className="best-method" data-kind={route.kind}>{sourceLabel(route.kind, locale)}</span>
                <span data-raw="1">{route.title}{route.detail && <small>{route.detail}</small>}</span></>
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
                  {route.drop
                    ? <button type="button" className="best-from" data-drop={route.drop} onClick={() => journal(route)}>
                        {via}<ArrowRight aria-hidden />
                      </button>
                    : <div className="best-from">{via}</div>}
                  <span className="best-rate">{route.rate && route.kind === 'token' && <small>{en ? 'Token' : '凭证'}</small>}
                    {route.rate || '—'}</span>
                  {matches && <div className="best-matches">
                    {matches.map(({ profile, prep: pre }) => (
                      <button key={profile.id + pre} onClick={() => select(profile, pre)} data-raw="1">
                        {className(profile.tree)} · {specLabel(profile, locale)}{pre ? (en ? ' · Pre-raid' : t(' · 团本前')) : ''}
                      </button>
                    ))}
                  </div>}
                </div>
              )
            })}
            {!rows.length && <p className="best-empty">{en ? 'No match. Try an item ID or switch faction.' : '没有匹配项，试试物品 ID 或切换阵营。'}</p>}
          </div>
          <footer className="best-footer">
            <span>{en ? 'PvE reference · Estimates per kill. A dash means unknown or not applicable.' : 'PvE 参考配装 · 掉率按每次击杀估算，横线表示未知或不适用。'}</span>
            {!query && <Reference site={'bis:' + set.id} url={set.guide}>Wowhead · {set.revision}</Reference>}
            {!query && !prep && set.supplement && <Reference site={'raid:' + set.id} url={set.supplement}>
              {set.tree === 1485 ? 'BisBeard' : 'Method'}
            </Reference>}
          </footer>
          {tooltip}
        </section>
      </div>
    </div>
  )
}
