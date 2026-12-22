import { useId, useRef, useState, type ReactNode } from 'react'
import { BookOpenText, ChevronRight, PackageOpen } from 'lucide-react'
import { lootVersion, type LootItem } from './loot.ts'
import { currentLocale } from './locale.ts'
import { loadClientNames } from './lootCache.ts'
import { lootData, lootRow } from './lootData.ts'
import { probeFile } from './lootProbe.ts'
import { qualities } from './Loadout.tsx'
import { useLootTooltip } from './LootTooltip.tsx'

export type JournalTab = 'guide' | 'loot'
const sources = {
  chest: ['宝箱', 'Chest reward'],
  token: ['套装兑换凭证', 'Set token'],
  tribute: ['贡品', 'Tribute'],
  event: ['事件奖励', 'Event reward'],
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
type Props = {
  en: boolean
  encounter: number
  refresh: () => void
  tab: JournalTab
  change: (tab: JournalTab) => void
  items: LootItem[]
  matched?: number[]
  bosses: number
  showAll: () => void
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
      {shared && <span className="loot-shared">{en ? 'Shared' : '多首领掉落'}</span>}
    </small>
  )
}

function LootList({
  en,
  rows,
  trigger,
  highlight,
}: {
  en: boolean
  rows: LootItem[]
  trigger: ReturnType<typeof useLootTooltip>['trigger']
  highlight?: boolean
}) {
  return (
    <ul
      className={highlight ? 'loot-list loot-match' : 'loot-list'}
      aria-label={highlight ? (en ? 'Matching loot' : '匹配的掉落') : en ? 'Boss loot' : '首领掉落'}
    >
      {rows.map((item) => (
        <li key={item.id} data-item={item.id} data-quality={item.quality}>
          <button type="button" className="loot-trigger" {...trigger(item)}>
            <i className={'lo-icon q' + item.quality} aria-hidden>
              <img src={item.icon} alt="" decoding="async" loading="lazy" />
            </i>
            <span className="loot-item">
              <b data-raw="1" className={'lo-q' + item.quality}>
                {item.name}
              </b>
              <LootMeta en={en} item={item} />
            </span>
            <span className="loot-id">#{item.id}</span>
          </button>
          {item.original && (
            <details className="loot-original">
              <summary>查看英文原名</summary>
              <span data-raw="1" lang="en">
                {item.original}
              </span>
            </details>
          )}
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
        选择同版本、同语言的物品缓存或核对插件导出的文件。仅在本次打开时生效，文件留在本机。
      </p>
      <code data-raw="1">
        {lootData.build} · Cache/ADB/{folder}/DBCache.bin
      </code>
      <p>已安装物品核对插件时，可在游戏中输入 /flprobe，等待查询完成后输入 /reload。</p>
      <code data-raw="1">SavedVariables/{probeFile}</code>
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
function Drops({
  en,
  items,
  matched,
  bosses,
  showAll,
  refresh,
}: Pick<Props, 'en' | 'items' | 'matched' | 'bosses' | 'showAll' | 'refresh'>) {
  const [filter, choose] = useState<LootItem['group'] | 'all'>('all')
  const { trigger, tooltip } = useLootTooltip((item) => <LootMeta en={en} item={item} />)
  const groups = [
    ['all', en ? 'All' : '全部'],
    ['gear', en ? 'Gear' : '装备'],
    ['recipe', en ? 'Recipes' : '配方与图纸'],
    ['other', en ? 'Other' : '其他'],
  ] as const
  const canFilter = !matched && items.length > 7 && items.some((item) => item.group === 'recipe')
  const hits = matched && new Set(matched)
  const rows = hits
    ? items.filter((item) => hits.has(item.id))
    : canFilter && filter !== 'all'
      ? items.filter((item) => item.group === filter)
      : items
  const others = hits ? items.filter((item) => !hits.has(item.id)) : []
  return (
    <div className="journal-loot">
      <div className="loot-caption">
        <span>
          {en ? 'WoW Forever ' : '无限 '}
          {lootVersion}
        </span>
        {en
          ? 'Recorded drops only. Check in game for the current list.'
          : '仅列已收录的掉落，实际以游戏为准。'}
      </div>
      {!items.length ? (
        <div className="loot-empty">
          <PackageOpen aria-hidden />
          <b>{en ? 'No verified drops yet' : '暂未收录已核实的掉落'}</b>
          <p>{en ? 'This boss may still drop items in game.' : '这不代表该首领在游戏中没有掉落。'}</p>
        </div>
      ) : (
        <>
          {canFilter && (
            <div className="loot-groups" role="group" aria-label={en ? 'Filter drops' : '筛选掉落'}>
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
          {matched && (
            <div className="loot-count">
              <span role="status">
                {en
                  ? bosses +
                    (bosses === 1 ? ' boss' : ' bosses') +
                    ' · ' +
                    rows.length +
                    (rows.length === 1 ? ' match here' : ' matches here')
                  : '匹配 ' + bosses + ' 名首领 · 当前首领 ' + rows.length + ' 件'}
              </span>
              <button
                onClick={(e) => {
                  e.currentTarget
                    .closest<HTMLElement>('[role="tabpanel"]')
                    ?.focus({ preventScroll: true })
                  showAll()
                }}
              >
                {en ? 'Clear search' : '清除搜索'}
              </button>
            </div>
          )}
          <LootList en={en} rows={rows} highlight={!!matched} trigger={trigger} />
          {!en &&
            items.some((item) => !lootRow(item.id)?.[currentLocale() === 'zh-TW' ? 3 : 1]) && (
              <NativeNames refresh={refresh} />
            )}
          {!!others.length && (
            <details className="loot-related" open>
              <summary>
                <ChevronRight />
                {en ? 'Other drops from this boss' : '该首领的其他掉落'}
                <small>{others.length}</small>
              </summary>
              <LootList en={en} rows={others} trigger={trigger} />
            </details>
          )}
          {items.some((item) => item.shared) && (
            <p className="loot-foot">
              {en
                ? 'Shared items appear on more than one boss’s loot list.'
                : '多首领掉落表示该物品在多名首领的掉落表中有记录。'}
            </p>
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
  bosses,
  showAll,
  children,
}: Props) {
  const base = useId()
  const tabs = ['guide', 'loot'] as const
  return (
    <>
      <div
        className="journal-tabs"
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
          if (next) {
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
                  {matched ? matched.length + ' / ' : ''}
                  {items.length || '—'}
                </small>
              </>
            )}
          </button>
        ))}
      </div>
      {tabs.map((key) => (
        <div
          key={key}
          className="journal-pane"
          role="tabpanel"
          id={base + key + '-panel'}
          aria-labelledby={base + key}
          hidden={tab !== key}
          tabIndex={0}
        >
          {tab === key &&
            (key === 'guide' ? (
              children
            ) : (
              <Drops
                key={encounter + currentLocale()}
                en={en}
                items={items}
                matched={matched}
                bosses={bosses}
                showAll={showAll}
                refresh={refresh}
              />
            ))}
        </div>
      ))}
    </>
  )
}
