import { useModules } from './Modules.tsx'
import { Fragment, useId, useRef, useState, type ReactNode } from 'react'
import { BookOpenText, ChevronRight, Crown, Package, PackageOpen } from 'lucide-react'
import { groupItems, isShared, rateNote, recipeRate, type LootGroup, type LootItem } from './loot.ts'
import { currentLocale } from './locale.ts'
import { loadClientNames } from './lootCache.ts'
import { lootData, lootRow, zoneKinds } from './lootData.ts'
import { qualities } from './Loadout.tsx'
import { useLootTooltip } from './LootTooltip.tsx'

export type JournalTab = 'guide' | 'loot'
const sources = {
  chest: ['宝箱', 'Chest reward'],
  token: ['套装兑换凭证', 'Set token'],
  tribute: ['贡品', 'Tribute'],
  event: ['事件奖励', 'Event reward'],
  companion: ['随从', 'Companion'],
  quest: ['任务物品', 'Quest item'],
  alliance: ['联盟任务', 'Alliance quest'],
  horde: ['部落任务', 'Horde quest'],
  hunter: ['猎人任务', 'Hunter quest'],
  hordeOnly: ['仅限部落', 'Horde only'],
  hunterBook: ['猎人技能书', 'Hunter skill book'],
  shard: ['开门碎片', 'Key shard'],
  mount: ['坐骑', 'Mount'],
  blueprint: ['图纸', 'Blueprint'],
  recipe: ['配方', 'Recipe'],
  book: ['技能书', 'Skill book'],
  key: ['钥匙', 'Key'],
  other: ['其他物品', 'Other item'],
}
const kinds = {
  rare: ['稀有', 'Rares'],
  elite: ['精英', 'Elites'],
  chest: ['宝箱', 'Chests'],
  trash: ['小怪', 'Trash'],
  unconfirmed: ['首领待确认', 'Boss not confirmed'],
}
type Props = {
  en: boolean
  encounter: number
  refresh: () => void
  tab: JournalTab
  change: (tab: JournalTab) => void
  items: LootItem[]
  matched?: (item: LootItem) => boolean
  places: number
  showAll: () => void
  /** The drops that the recorder's own gear list waits for. */
  wanted?: Set<number>
  children: ReactNode
}

function LootMeta({ en, item }: { en: boolean; item: LootItem }) {
  const { quality, slot, level, source, shared } = item
  return (
    <small className="loot-meta">
      {qualities[quality] && <span>{qualities[quality][+en]}</span>}
      {slot && <span data-raw="1">{slot}</span>}
      {level > 0 && (
        <span>
          {en ? 'iLvl ' : '物品等级 '}
          {level}
        </span>
      )}
      {source && (
        <span className="loot-source" data-source={source}>
          {sources[source][+en]}
        </span>
      )}
      {item.rate && <span className="loot-tip-rate">{en ? 'Estimated ' : '估算掉率 '}{item.rate}</span>}
      {shared && source !== 'recipe' && (
        <span className="loot-shared">{en ? 'Several bosses' : '多首领掉落'}</span>
      )}
    </small>
  )
}

function LootList({
  en,
  rows,
  trigger,
  wanted,
  highlight,
  label = highlight ? (en ? 'Matching loot' : '匹配的掉落') : en ? 'Boss loot' : '首领掉落',
}: {
  en: boolean
  rows: LootItem[]
  trigger: ReturnType<typeof useLootTooltip>['trigger']
  wanted?: Set<number>
  highlight?: boolean
  label?: string
}) {
  return (
    <ul className={highlight ? 'loot-list loot-match' : 'loot-list'} aria-label={label}>
      {rows.map((item) => (
        <li key={item.id} data-item={item.id} data-quality={item.quality}>
          <button type="button" className="loot-trigger" {...trigger(item)}>
            <i className={'lo-icon q' + item.quality} aria-hidden>
              {item.icon ? (
                <img src={item.icon} alt="" decoding="async" loading="lazy" />
              ) : (
                <Package />
              )}
            </i>
            {wanted?.has(item.id) && (
              <Crown className="loot-crown" role="img" aria-label={en ? 'In your BiS set' : '你的毕业装'} />
            )}
            <span className="loot-item">
              <b data-raw="1" className={'lo-q' + item.quality}>
                {item.name}
              </b>
              <LootMeta en={en} item={item} />
            </span>
            {item.rate && <span className="loot-rate">{item.rate}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}

function NativeNames({ refresh }: Pick<Props, 'refresh'>) {
  const locale = currentLocale()
  const picker = useRef<HTMLInputElement>(null)
  const [state, setState] = useState('')
  const [reading, busy] = useState(false)
  const folder = locale === 'zh-TW' ? 'zhTW' : 'zhCN'
  async function select(file?: File) {
    if (!file || reading) return
    busy(true)
    try {
      const n = await loadClientNames(file, locale)
      setState(n ? '本次已补全 ' + n + ' 个物品名。' : '文件中没有可补全的物品名。')
      if (n) refresh()
    } catch (error) {
      setState(error instanceof Error && error.message === 'conflict'
        ? '物品名与本次导入的记录不一致，已保留原记录。'
        : '未能读取。请核对客户端版本、语言和文件名。')
    } finally {
      busy(false)
    }
  }
  return (
    <details className="loot-native">
      <summary>从本机客户端补全物品名</summary>
      <p>
        选择同版本、同语言的物品缓存。仅在本次打开时生效，文件留在本机。
      </p>
      <code data-raw="1">
        {lootData.build} · Cache/ADB/{folder}/DBCache.bin
      </code>
      <input
        ref={picker}
        type="file"
        hidden
        accept=".bin,.lua"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          void select(file)
        }}
      />
      <button type="button" onClick={() => picker.current?.click()} disabled={reading}>
        {reading ? '正在读取…' : '选择文件'}
      </button>
      <span role="status">{state}</span>
    </details>
  )
}
const unnamed = (items: LootItem[]) =>
  items.some((item) => !lootRow(item.id)?.[currentLocale() === 'zh-TW' ? 3 : 1])

function MatchCount({
  en,
  places,
  here,
  showAll,
}: Pick<Props, 'en' | 'places' | 'showAll'> & { here: number }) {
  return (
    <div className="loot-count">
      <span role="status">
        {en
          ? `${places} ${places === 1 ? 'place' : 'places'} · ${here} ${here === 1 ? 'match' : 'matches'} here`
          : `匹配 ${places} 处 · 这里 ${here} 件`}
      </span>
      <button
        onClick={(e) => {
          e.currentTarget.closest<HTMLElement>('.journal-pane')?.focus({ preventScroll: true })
          showAll()
        }}
      >
        {en ? 'Clear search' : '清除搜索'}
      </button>
    </div>
  )
}
// Many bosses share the same long list of recipes. One line stands for it.
const folds = (recipes: LootItem[]) => recipes.length >= 6
function SharedRecipes({
  en,
  rows,
  rate,
  trigger,
}: Pick<Parameters<typeof LootList>[0], 'en' | 'rows' | 'trigger'> & { rate?: string }) {
  return (
    <details className="loot-related">
      <summary>
        <ChevronRight />
        {en ? `${rows.length} shared recipes` : `共享配方 ${rows.length} 种`}
        {rate && <span className="loot-rate">{rate}</span>}
      </summary>
      <LootList en={en} rows={rows} trigger={trigger} />
    </details>
  )
}
function Drops({
  en,
  encounter,
  items,
  matched,
  places,
  showAll,
  refresh,
  wanted,
}: Pick<Props, 'en' | 'encounter' | 'items' | 'matched' | 'places' | 'showAll' | 'refresh' | 'wanted'>) {
  const [filter, choose] = useState<LootItem['group'] | 'all'>('all')
  const { trigger, tooltip } = useLootTooltip((item) => <LootMeta en={en} item={item} />)
  const groups = [
    ['all', en ? 'All' : '全部'],
    ['gear', en ? 'Gear' : '装备'],
    ['recipe', en ? 'Recipes' : '配方与图纸'],
    ['other', en ? 'Other' : '其他'],
  ] as const
  const canFilter = !matched && items.length > 7 && items.some((item) => item.group === 'recipe')
  const rows = matched
    ? items.filter(matched)
    : canFilter && filter !== 'all'
      ? items.filter((item) => item.group === filter)
      : items
  const others = matched ? items.filter((item) => !matched(item)) : []
  const recipes = !matched && filter === 'all' ? rows.filter(isShared) : []
  const folded = folds(recipes)
  const note = rateNote(items, en)
  return (
    <div className="journal-loot">
      {!items.length ? (
        <div className="loot-empty">
          <PackageOpen aria-hidden />
          <b>{en ? 'No loot listed for this boss yet.' : '还没有这个首领的掉落资料。'}</b>
        </div>
      ) : (
        <>
          {note && <p className="loot-estimate">{note}</p>}
          {canFilter && (
            <div className="loot-groups fl-filter" role="group" aria-label={en ? 'Filter drops' : '筛选掉落'}>
              {groups.map(([key, text]) => {
                const size =
                  key === 'all' ? items.length : items.filter((i) => i.group === key).length
                return size ? (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={filter === key}
                    onClick={() => choose(key)}
                  >
                    {text} <span>{size}</span>
                  </button>
                ) : null
              })}
            </div>
          )}
          {matched && <MatchCount en={en} places={places} here={rows.length} showAll={showAll} />}
          <LootList
            en={en}
            rows={folded ? rows.filter((item) => !isShared(item)) : rows}
            highlight={!!matched}
            trigger={trigger}
            wanted={wanted}
          />
          {folded && <SharedRecipes en={en} rows={recipes} rate={recipeRate(encounter)} trigger={trigger} />}
          {!en && unnamed(items) && <NativeNames refresh={refresh} />}
          {!!others.length && (
            <details className="loot-related" open>
              <summary>
                <ChevronRight />
                {en ? 'Other drops from this boss' : '该首领的其他掉落'}
                <small>{others.length}</small>
              </summary>
              <LootList en={en} rows={others} trigger={trigger} wanted={wanted} />
            </details>
          )}
        </>
      )}
      {tooltip}
    </div>
  )
}

export function JournalPanels({
  en,
  encounter,
  refresh,
  tab,
  change,
  items,
  matched,
  places,
  showAll,
  wanted,
  children,
}: Props) {
  const base = useId()
  const modules = useModules()
  const tabs = (['guide', 'loot'] as const).filter((key) => modules[key])
  return (
    <>
      {tabs.length > 1 && <div
        className="journal-tabs fl-switch"
        role="tablist"
        aria-label={en ? 'Encounter details' : '首领详情'}
        onKeyDown={(e) => {
          if (e.ctrlKey || e.altKey || e.metaKey || e.nativeEvent.isComposing) return
          const next =
            e.key === 'Home'
              ? 'guide'
              : e.key === 'End'
                ? 'loot'
                : e.key === 'ArrowRight' || e.key === 'ArrowLeft'
                  ? tab === 'guide'
                    ? 'loot'
                    : 'guide'
                  : undefined
          if (next && modules[next]) {
            e.preventDefault()
            change(next)
            document.getElementById(base + next)?.focus({ preventScroll: true })
          }
        }}
      >
        {tabs.map((key) => (
          <button
            key={key}
            data-view={key}
            role="tab"
            id={base + key}
            aria-controls={base + key + '-panel'}
            aria-selected={tab === key}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => change(key)}
          >
            {key === 'guide' ? (
              <>
                <BookOpenText />
                {en ? 'Guide' : '攻略'}
              </>
            ) : (
              <>
                <PackageOpen />
                {en ? 'Loot' : '掉落'}
                <small>
                  {matched ? items.filter(matched).length + ' / ' : ''}
                  {items.length || '—'}
                </small>
              </>
            )}
          </button>
        ))}
      </div>}
      {tabs.map((key) => (
        <div
          key={key}
          className="journal-pane"
          role={tabs.length > 1 ? 'tabpanel' : 'region'}
          id={base + key + '-panel'}
          aria-labelledby={tabs.length > 1 ? base + key : undefined}
          aria-label={tabs.length > 1 ? undefined : key === 'guide' ? (en ? 'Guide' : '攻略') : (en ? 'Loot' : '掉落')}
          hidden={tab !== key}
          tabIndex={0}
        >
          {tab === key &&
            (key === 'guide' ? (
              children
            ) : (
              <>
                <Drops
                  key={encounter + currentLocale()}
                  en={en}
                  encounter={encounter}
                  items={items}
                  matched={matched}
                  places={places}
                  showAll={showAll}
                  refresh={refresh}
                  wanted={wanted}
                />
                {!modules.guide && children}
              </>
            ))}
        </div>
      ))}
    </>
  )
}

const distinct = (groups: LootGroup[]) => new Set(groupItems(groups).map((item) => item.id)).size
/** Trash, rares and chests of an instance, by kind and by creature. */
export function ZonePanel({
  en,
  groups,
  matched,
  places,
  showAll,
  refresh,
  wanted,
  children,
}: Pick<Props, 'en' | 'matched' | 'places' | 'showAll' | 'refresh' | 'wanted'> & {
  groups: LootGroup[]
  children?: ReactNode
}) {
  const { trigger, tooltip } = useLootTooltip((item) => <LootMeta en={en} item={item} />)
  const keep = (test: (item: LootItem) => boolean) =>
    groups
      .map((group) => ({ ...group, items: group.items.filter(test), recipes: group.recipes.filter(test) }))
      .filter((group) => group.items.length + group.recipes.length)
  const list = (rows: LootGroup[], highlight = false) =>
    zoneKinds.map((kind) => {
      const own = rows.filter((group) => group.kind === kind)
      const label = kinds[kind][+en]
      return own.length ? (
        <section className="loot-kind" key={kind}>
          <h3>{label}</h3>
          {own.map(({ name, items, recipes }, i) => {
            const folded = folds(recipes)
            const rows = folded ? items : [...items, ...recipes]
            return (
              <Fragment key={i}>
                {name && <h4 data-raw="1">{name}</h4>}
                {!!rows.length && (
                  <LootList
                    en={en}
                    rows={rows}
                    trigger={trigger}
                    wanted={wanted}
                    highlight={highlight}
                    label={name ?? label}
                  />
                )}
                {folded && <SharedRecipes en={en} rows={recipes} trigger={trigger} />}
              </Fragment>
            )
          })}
        </section>
      ) : null
    })
  const found = matched ? keep(matched) : []
  const others = matched ? keep((item) => !matched(item)) : []
  return (
    <div
      className="journal-pane journal-loot"
      tabIndex={0}
      role="region"
      aria-label={en ? 'Loot' : '掉落'}
    >
      {children}
      {matched && <MatchCount en={en} places={places} here={distinct(found)} showAll={showAll} />}
      {matched ? list(found, true) : list(groups)}
      {!en && unnamed(groupItems(groups)) && <NativeNames refresh={refresh} />}
      {!!others.length && (
        <details className="loot-related" open>
          <summary>
            <ChevronRight />
            {en ? 'Other drops here' : '这里的其他掉落'}
            <small>{distinct(others)}</small>
          </summary>
          {list(others)}
        </details>
      )}
      {tooltip}
    </div>
  )
}
