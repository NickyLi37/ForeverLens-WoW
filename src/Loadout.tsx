// Gear and talents from the opening COMBATANT_INFO snapshot. Team overview on the left,
// one member's character pane and talent trees on the right.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  Copy,
  Hourglass,
  Network,
  Shirt,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import type { Actor, Fight } from './model.ts'
import { classes, exportRoster, fightName, nameColor, type Roster } from './analysis.ts'
import { classIcon, gameIcon } from './art.ts'
import { KeepNames, useKeepNames } from './KeepNames.tsx'
import { Named } from './Person.tsx'
import { currentLocale, language, t } from './locale.ts'
import { bestFor } from './best.ts'
import { equipmentPreview, talentPreview } from './gearPreview.ts'
import { useLootTooltip, type PreviewItem, type PreviewTrigger } from './LootTooltip.tsx'
import {
  enchantName,
  expectsEnchant,
  hasLoadout,
  item,
  loadoutLevel,
  memberLoadout,
  paperDoll,
  slots,
  teamText,
  type MemberLoadout,
  type TalentBuild,
  type TalentNode,
} from './loadout.ts'

export const OpenBest = createContext<((actor: Actor, profile: string) => void) | undefined>(undefined)

export const qualities = [
  ['粗糙', 'Poor'],
  ['普通', 'Common'],
  ['优秀', 'Uncommon'],
  ['精良', 'Rare'],
  ['史诗', 'Epic'],
  ['传说', 'Legendary'],
  ['神器', 'Artifact'],
]
const klass = (spec: number | undefined, en: boolean) => {
  const name = classes[spec || 0]?.[0]
  return name ? t(name) : en ? 'Member' : t('成员')
}
const buildName = (build: TalentBuild, en: boolean) =>
  en ? build.tabs[build.main].en : t(build.tabs[build.main].zh)
// An average over slots is fractional when the client wrote no item level.
const level = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
const levelText = (m: MemberLoadout) => {
  const value = loadoutLevel(m)
  return value ? level(value) : '—'
}

function ItemIcon({ name, quality, size }: { name: string; quality: number; size?: number }) {
  const src = gameIcon(name)
  return (
    <i
      className={'lo-icon q' + quality}
      style={size ? ({ '--lo-icon': size + 'px' } as CSSProperties) : undefined}
    >
      {src ? <img src={src} alt="" decoding="async" /> : <Shirt />}
    </i>
  )
}

function Slot({ actor, index, en, trigger }: {
  actor: Actor; index: number; en: boolean; trigger: PreviewTrigger
}) {
  const locale = currentLocale()
  const preview = useMemo(() => {
    const id = actor.gear?.[index]?.id
    return id ? equipmentPreview(id, locale, actor, index) : undefined
  }, [actor, index, locale])
  const gear = actor.gear?.[index]
  const label = en ? slots[index].en : slots[index].zh
  if (!gear?.id || !preview)
    return (
      <div className="lo-slot lo-vacant">
        <i className="lo-icon" />
        <span className="lo-text">
          <b>{en ? 'Empty' : '空'}</b>
          <small>{label}</small>
        </span>
      </div>
    )
  const it = item(gear.id)
  const quality = it?.quality ?? 1
  const missing = !gear.enchant && expectsEnchant(index, gear.id)
  const name = preview.name
  const enchant = gear.enchant ? t(enchantName(gear.enchant, en)) : ''
  const temporary = gear.temp ? t(enchantName(gear.temp, en)) : ''
  const hint = [
    name,
    name === '#' + gear.id ? '' : '#' + gear.id,
    it && t(qualities[quality]?.[+en] ?? ''),
    t(label),
    gear.ilvl > 0 && (en ? 'Item level ' : t('物品等级 ')) + gear.ilvl,
    enchant || (missing && (en ? 'No enchant' : t('未附魔'))),
    temporary && (en ? 'Temporary enchant · ' : t('临时附魔 · ')) + temporary,
    window.lens && (en ? 'Open on Wowhead' : t('点击查看 Wowhead 资料')),
  ].filter(Boolean).join(' · ')
  const body = (
    <>
      <ItemIcon name={it?.icon || ''} quality={quality} />
      <span className="lo-text">
        <b className={'lo-q' + quality} data-raw="1">
          {name}
        </b>
        <small>
          <span>{label}</span>
          {gear.enchant ? (
            <em className="lo-enchant" data-raw="1">
              <Sparkles />
              {enchant}
            </em>
          ) : missing ? (
            <em className="lo-gap">
              <TriangleAlert />
              {en ? 'No enchant' : '未附魔'}
            </em>
          ) : null}
          {gear.temp ? (
            <em
              className="lo-temp"
              data-raw="1"
            >
              <Hourglass />
              {temporary}
            </em>
          ) : null}
        </small>
      </span>
      <span className="lo-level">{gear.ilvl > 0 ? gear.ilvl : '—'}</span>
    </>
  )
  const events = trigger(preview)
  return (
    <button
      type="button"
      className={'lo-slot' + (missing ? ' lo-flag' : '')}
      data-item={gear.id}
      data-raw="1"
      aria-label={hint}
      {...events}
      onClick={window.lens ? () => window.lens?.reference('item=' + gear.id) : events.onClick}
    >
      {body}
    </button>
  )
}

const CELL = 46,
  ICON = 36
function arrowPath(p: TalentNode, c: TalentNode) {
  const half = ICON / 2
  const px = p.col * CELL + half,
    py = p.row * CELL + half,
    cx = c.col * CELL + half,
    cy = c.row * CELL + half
  if (p.col === c.col) return 'M' + px + ' ' + (py + half) + 'V' + (cy - half)
  const side = c.col > p.col ? half : -half
  if (p.row === c.row) return 'M' + (px + side) + ' ' + py + 'H' + (cx - side)
  return 'M' + (px + side) + ' ' + py + 'H' + cx + 'V' + (cy - half)
}
function Tree({
  tab,
  arrows,
  en,
  main,
  trigger,
}: {
  trigger: PreviewTrigger
  tab: TalentBuild['tabs'][number]
  arrows: TalentBuild['arrows']
  en: boolean
  main: boolean
}) {
  const locale = currentLocale()
  const previews = useMemo(() => tab.nodes.map((n) => talentPreview(n, locale)), [tab.nodes, locale])
  const byNode = new Map(tab.nodes.map((n) => [n.node, n]))
  const links = arrows.flatMap(([from, to]) => {
    const p = byNode.get(from),
      c = byNode.get(to)
    return p && c ? [{ key: from + '-' + to, d: arrowPath(p, c), lit: c.rank > 0 }] : []
  })
  const width = 4 * CELL - (CELL - ICON),
    height = tab.rows * CELL - (CELL - ICON)
  return (
    <section className={'lo-tree' + (main ? ' lo-main' : '') + (tab.points ? '' : ' lo-unused')}>
      <header>
        <b>{en ? tab.en : tab.zh}</b>
        <span>{tab.points}</span>
      </header>
      <div className="lo-nodes" style={{ width, height }}>
        <svg width={width} height={height} viewBox={'0 0 ' + width + ' ' + height} aria-hidden>
          {links.map((l) => (
            <path key={l.key} d={l.d} className={l.lit ? 'lit' : ''} />
          ))}
        </svg>
        {tab.nodes.map((n, i) => {
          const preview = previews[i]
          const { name, icon: src } = preview
          const events = trigger(preview)
          const state = n.rank >= n.max ? ' full' : n.rank ? ' some' : ' none'
          const label = name + ' ' + n.rank + '/' + n.max
          return (
            <button
              key={n.node}
              type="button"
              className={'lo-node' + state}
              style={{ left: n.col * CELL, top: n.row * CELL }}
              data-raw="1"
              aria-label={label}
              data-spell={n.spell}
              tabIndex={n.rank ? 0 : -1}
              {...events}
              onClick={window.lens ? () => window.lens?.reference('spell=' + n.spell) : events.onClick}
            >
              {src ? <img src={src} alt="" decoding="async" /> : <Network />}
              <b>{n.rank ? n.rank + (n.max > 1 ? '/' + n.max : '') : ''}</b>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function SplitBar({ build }: { build: TalentBuild }) {
  const total = Math.max(1, build.total)
  return (
    <span className="lo-split" aria-hidden>
      {build.tabs.map((tab, i) => (
        <i
          key={i}
          className={i === build.main ? 'main' : ''}
          style={{ flexGrow: tab.points / total, flexBasis: tab.points ? 3 : 0 }}
        />
      ))}
    </span>
  )
}

export function PreviewMeta({ preview, en, reference }: { preview: PreviewItem; en: boolean; reference?: boolean }) {
  return (
    <small className="loot-meta">
      {!preview.spell && qualities[preview.quality] && <span>{qualities[preview.quality][+en]}</span>}
      {preview.slot && <span data-raw="1">{preview.slot}</span>}
      {preview.level > 0 && <span>{en ? 'Item level ' : '物品等级 '}{preview.level}</span>}
      {reference && window.lens && <span>{en ? 'Click for Wowhead' : '点击查看 Wowhead 资料'}</span>}
    </small>
  )
}

/** One member's worn gear and talents. Shared by the raid page and the replay drawer. */
export function MemberLoadoutView({
  m,
  en,
  compact = false,
}: {
  m: MemberLoadout
  en: boolean
  compact?: boolean
}) {
  const { actor, gear, build } = m
  const openBest = useContext(OpenBest)
  const suggested = useMemo(() => bestFor(actor), [actor])
  const { trigger, tooltip } = useLootTooltip((preview) => <PreviewMeta preview={preview} en={en} reference />, actor)
  const a = actor.attributes
  const attrs: [string, string, number][] = a
    ? [
        ['力量', 'Strength', a.strength],
        ['敏捷', 'Agility', a.agility],
        ['耐力', 'Stamina', a.stamina],
        ['智力', 'Intellect', a.intellect],
        ['精神', 'Spirit', a.spirit],
        ['护甲', 'Armor', a.armor],
      ]
    : []
  const shown = (list: number[]) => list.filter((i) => (i !== 3 && i !== 18) || actor.gear?.[i]?.id)
  return (
    <div className={'lo-member' + (compact ? ' lo-compact' : '')}>
      {!!attrs.length && (
        <div className="lo-attrs">
          {attrs.map(([zh, english, value]) => (
            <span key={zh}>
              {en ? english : zh}
              <b>{value.toLocaleString('en-US')}</b>
            </span>
          ))}
        </div>
      )}
      {gear ? (
        <section className="lo-block">
          <h4>
            <Shirt />
            {en ? 'Gear' : '装备'}
            <small>
              {en ? 'Item level ' : '装等 '}
              <b>{levelText(m)}</b>
              {gear.expected ? (
                <>
                  {' · '}
                  {en ? 'Enchants ' : '附魔 '}
                  <b className={gear.missing.length ? 'lo-warn' : 'lo-ok'}>
                    {gear.enchanted}/{gear.expected}
                  </b>
                </>
              ) : null}
            </small>
            {openBest && suggested && (
              <button className="lo-best" onClick={() => openBest(actor, suggested.id)}>
                {en ? 'Compare BiS' : '对照 BiS'} <ChevronRight />
              </button>
            )}
            {gear.sets.map((s) => (
              <em key={s.id} title={en ? 'Set pieces worn' : '已穿戴的套装件数'}>
                {(en ? s.en : s.zh || s.en) + ' ' + s.count + (s.size ? '/' + s.size : '')}
              </em>
            ))}
          </h4>
          <div className="lo-doll">
            <div>
              {shown(paperDoll.left).map((i) => (
                <Slot key={i} actor={actor} index={i} en={en} trigger={trigger} />
              ))}
            </div>
            <div>
              {shown(paperDoll.right).map((i) => (
                <Slot key={i} actor={actor} index={i} en={en} trigger={trigger} />
              ))}
            </div>
          </div>
          <div className="lo-weapons">
            {paperDoll.weapons.map((i) => (
              <Slot key={i} actor={actor} index={i} en={en} trigger={trigger} />
            ))}
          </div>
        </section>
      ) : (
        <p className="lo-none">
          {en ? 'No gear in the opening snapshot.' : '开战快照里没有这位成员的装备。'}
        </p>
      )}
      {build && build.total > 0 ? (
        <section className="lo-block">
          <h4>
            <Network />
            {en ? 'Talents' : '天赋'}
            <small>
              <b>{build.split}</b>
              {' · '}
              {build.total}
              {en ? ' points' : ' 点'}
            </small>
            {build.unknown > 0 && (
              <em className="lo-warn">
                {en
                  ? build.unknown + ' points not in the offline table'
                  : build.unknown + ' 点不在离线天赋表内'}
              </em>
            )}
          </h4>
          <div className="lo-trees">
            {build.tabs.map((tab, i) => (
              <Tree key={i} trigger={trigger} tab={tab} arrows={build.arrows} en={en} main={i === build.main} />
            ))}
          </div>
        </section>
      ) : (
        <p className="lo-none">
          {en ? 'No talents in the opening snapshot.' : '开战快照里没有这位成员的天赋。'}
        </p>
      )}
      {tooltip}
    </div>
  )
}

/** One line under a member report. Opens the full view. */
export function LoadoutStrip({ actor, open }: { actor: Actor; open?: () => void }) {
  const en = language()
  const m = useMemo(() => memberLoadout(actor), [actor])
  if (!hasLoadout(actor)) return null
  const { gear, build } = m
  const body = (
    <>
      <Shirt />
      <span>
        {en ? 'Item level ' : '装等 '}
        <b>{levelText(m)}</b>
      </span>
      {build && build.total > 0 && (
        <span data-raw="1">
          {buildName(build, en) + ' '}
          <b>{build.split}</b>
          <SplitBar build={build} />
        </span>
      )}
      {gear && gear.expected > 0 && (
        <span className={gear.missing.length ? 'lo-warn' : ''}>
          {gear.missing.length ? <TriangleAlert /> : null}
          {en ? 'Enchants ' : '附魔 '}
          <b>
            {gear.enchanted}/{gear.expected}
          </b>
        </span>
      )}
      {gear?.sets.slice(0, 2).map((s) => (
        <span key={s.id}>
          {(en ? s.en : s.zh || s.en) + ' '}
          <b>{s.count + (s.size ? '/' + s.size : '')}</b>
        </span>
      ))}
      {open && (
        <em>
          {en ? 'Gear and talents' : '查看装备与天赋'}
          <ChevronRight />
        </em>
      )}
    </>
  )
  return open ? (
    <button className="lo-strip" onClick={open}>
      {body}
    </button>
  ) : (
    <div className="lo-strip">{body}</div>
  )
}

/** Collapsible gear and talents for narrow places such as the replay drawer. */
export function LoadoutFold({ actor }: { actor: Actor }) {
  const en = language()
  const [open, toggle] = useState(false)
  const m = useMemo(() => memberLoadout(actor), [actor])
  if (!hasLoadout(actor)) return null
  return (
    <div className="lo lo-fold">
      <LoadoutStrip actor={actor} />
      <button className="lo-toggle" aria-expanded={open} onClick={() => toggle(!open)}>
        <ChevronsUpDown />
        {open ? (en ? 'Hide' : '收起') : en ? 'Show gear and talents' : '展开装备与天赋'}
      </button>
      {open && <MemberLoadoutView m={m} en={en} compact />}
    </div>
  )
}

type Sort = 'level' | 'gap' | 'class'
const sorts: [Sort, string, string][] = [
  ['level', '装等', 'Item level'],
  ['gap', '附魔缺口', 'Gaps'],
  ['class', '职业', 'Class'],
]
export function LoadoutPanel({
  f,
  r,
  initial,
  hidden = false,
  back,
}: {
  f: Fight
  r: Roster
  initial?: string
  hidden?: boolean
  back?: () => void
}) {
  const en = language()
  const names = useKeepNames(hidden)
  const all = useMemo(() => r.team.map(memberLoadout), [r])
  const [sort, sortBy] = useState<Sort>('level')
  const rows = useMemo(() => {
    const list = [...all]
    if (sort === 'level') list.sort((a, b) => loadoutLevel(b) - loadoutLevel(a))
    else if (sort === 'gap')
      list.sort(
        (a, b) =>
          (b.gear?.missing.length || 0) - (a.gear?.missing.length || 0) ||
          loadoutLevel(a) - loadoutLevel(b),
      )
    else
      list.sort(
        (a, b) =>
          (a.actor.spec || 0) - (b.actor.spec || 0) ||
          r.name(a.actor.id).localeCompare(r.name(b.actor.id)),
      )
    return list
  }, [all, sort, r])
  const [who, choose] = useState(initial || '')
  const [copyState, mark] = useState<'ready' | 'copied' | 'manual'>('ready')
  const copyButton = useRef<HTMLButtonElement>(null)
  const copied = copyState === 'copied'
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => mark('ready'), 1600)
    return () => clearTimeout(timer)
  }, [copied])
  const current = rows.find((m) => m.actor.id === who) || rows[0]
  const withGear = all.filter((m) => m.gear)
  const levels = withGear.map(loadoutLevel).filter(Boolean)
  const mean = levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : 0
  const gaps = withGear.filter((m) => m.gear!.missing.length)
  const missingSlots = gaps.reduce((n, m) => n + m.gear!.missing.length, 0)
  const temp = withGear.filter((m) => m.gear!.temp.length).length
  const top = Math.max(1, ...levels),
    low = levels.length ? Math.min(...levels) : 0
  const at = rows.indexOf(current)
  const step = (d: number) => choose(rows[(at + d + rows.length) % rows.length].actor.id)
  function summaryText() {
    const team = teamText(rows, exportRoster(f, r, names.keep).name, (spec) => klass(spec, en), en)
    return t(fightName(f)) + '\n' + (en ? team : t(team))
  }
  function closeSummary() {
    mark('ready')
    copyButton.current?.focus()
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(summaryText())
      mark('copied')
    } catch {
      mark('manual')
    }
  }
  if (!all.some((m) => hasLoadout(m.actor)))
    return (
      <div className="lo">
        <div className="lo-head">
          {back && (
            <button onClick={back} className="lo-back">
              <ArrowLeft />
              {en ? 'Member' : '个人明细'}
            </button>
          )}
          <h3>
            <Shirt />
            {en ? 'Gear and talents' : '装备与天赋'}
          </h3>
        </div>
        <p className="lo-none lo-wide">
          {en
            ? 'This pull has no gear or talents on record. Turn on Advanced Combat Logging in the game settings.'
            : '这场没有装备与天赋记录。请在游戏的系统设置里打开「高级战斗日志」。'}
        </p>
      </div>
    )
  return (
    <div className="lo">
      <div className="lo-head">
        {back && (
          <button onClick={back} className="lo-back">
            <ArrowLeft />
            {en ? 'Member' : '个人明细'}
          </button>
        )}
        <h3>
          <Shirt />
          {en ? 'Gear and talents' : '装备与天赋'}
        </h3>
        <small>
          {en ? 'Opening snapshot' : '开战快照'} {withGear.length} / {all.length}
        </small>
        <KeepNames {...names} en={en} />
        <button
          className="lo-copy"
          ref={copyButton}
          onClick={copy}
          title={en ? 'Copy one line per member' : '复制成每人一行的文字'}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? (en ? 'Copied' : '已复制') : en ? 'Copy summary' : '复制团队配置'}
        </button>
        <details className="lo-method">
          <summary>
            <CircleHelp />
            {en ? 'How to read this' : '数据说明'}
          </summary>
          <p>
            {en
              ? 'Missing enchants are checked on chest, legs, feet, wrists, hands, and both hands’ weapons or shields.'
              : '「未附魔」只看胸甲、腿甲、靴子、护腕、手套、主手和副手。'}
          </p>
        </details>
      </div>
      {copyState === 'manual' && (
        <div className="lo-manual">
          <label>
            {en
              ? 'Clipboard access is unavailable. Copy the selected text manually.'
              : '无法访问剪贴板，请手动复制下方选中的文字。'}
            <textarea
              readOnly
              autoFocus
              rows={4}
              value={summaryText()}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key !== 'Escape') return
                e.preventDefault()
                closeSummary()
              }}
            />
          </label>
          <button className="lo-back" onClick={closeSummary}>
            {en ? 'Close' : '关闭'}
          </button>
        </div>
      )}
      <div className="lo-overview">
        <div>
          <small>{en ? 'Average item level' : '团队平均装等'}</small>
          <b>{mean ? mean.toFixed(1) : '—'}</b>
          <span>
            {levels.length ? (en ? 'Range ' : '区间 ') + level(low) + ' – ' + level(top) : ''}
          </span>
        </div>
        <div className={gaps.length ? 'lo-alert' : ''}>
          <small>{en ? 'Members missing enchants' : '有附魔缺口的成员'}</small>
          <b>
            {gaps.length}
            <small> / {withGear.length}</small>
          </b>
          <span>
            {missingSlots
              ? en
                ? missingSlots + ' slots in total'
                : '共 ' + missingSlots + ' 个部位'
              : en
                ? 'All checked slots enchanted'
                : '检查部位全部已附魔'}
          </span>
        </div>
        <div>
          <small>{en ? 'Temporary weapon enchant' : '武器临时附魔'}</small>
          <b>
            {temp}
            <small> / {withGear.length}</small>
          </b>
        </div>
      </div>
      <div className="lo-grid">
        <section className="lo-list">
          <div className="lo-sort">
            <b>
              {en ? 'Members' : '成员'} · {rows.length}
            </b>
            <div className="fl-switch" role="group" aria-label={en ? 'Sort members' : '成员排序'}>
              {sorts.map(([key, zh, english]) => (
                <button key={key} aria-pressed={sort === key} onClick={() => sortBy(key)}>
                  {en ? english : zh}
                </button>
              ))}
            </div>
          </div>
          {rows.map((m) => {
            const { actor, gear, build } = m
            const icon = classIcon(actor.spec || 0)
            const level = loadoutLevel(m)
            return (
              <button
                key={actor.id}
                className="lo-row fl-row"
                aria-pressed={m === current}
                onClick={() => choose(actor.id)}
              >
                <span className="lo-who" style={{ color: nameColor(actor) }}>
                  {icon ? <img src={icon} alt="" /> : <i />}
                  <Named r={r} id={actor.id}>
                    <b data-raw="1">{r.name(actor.id)}</b>
                  </Named>
                </span>
                <span className="lo-build" data-raw="1">
                  {build && build.total > 0 ? (
                    <>
                      {buildName(build, en) + ' ' + build.split}
                      <SplitBar build={build} />
                    </>
                  ) : (
                    <i>{klass(actor.spec, en)}</i>
                  )}
                </span>
                <span className="lo-ilvl">
                  <b>{levelText(m)}</b>
                  <i
                    title={
                      en
                        ? 'Relative to the lowest and highest item level in this raid'
                        : '相对本团最低与最高装等'
                    }
                  >
                    <i
                      style={{
                        // The lowest member keeps a visible third, so the bar ranks without
                        // making a two-level gap look like an empty slot.
                        width:
                          level && top > low
                            ? 34 + ((level - low) / (top - low)) * 66 + '%'
                            : level
                              ? '100%'
                              : 0,
                      }}
                    />
                  </i>
                </span>
                <span
                  className={'lo-state' + (gear?.missing.length ? ' lo-warn' : '')}
                  title={
                    gear?.missing.length
                      ? (en ? 'No enchant: ' : '未附魔：') +
                        gear.missing
                          .map((i) => (en ? slots[i].en : slots[i].zh))
                          .join(en ? ', ' : '、')
                      : undefined
                  }
                >
                  {!gear ? (
                    '—'
                  ) : gear.missing.length ? (
                    <>
                      <TriangleAlert />
                      {en
                        ? gear.missing.length + (gear.missing.length > 1 ? ' gaps' : ' gap')
                        : '缺 ' + gear.missing.length}
                    </>
                  ) : gear.expected ? (
                    <>
                      <Check />
                      {gear.enchanted}/{gear.expected}
                    </>
                  ) : (
                    '—'
                  )}
                </span>
              </button>
            )
          })}
        </section>
        {current && (
          <aside className="lo-detail" key={current.actor.id}>
            <div className="lo-title">
              <span className="lo-who" style={{ color: nameColor(current.actor) }}>
                {classIcon(current.actor.spec || 0) ? (
                  <img src={classIcon(current.actor.spec || 0)} alt="" />
                ) : (
                  <i />
                )}
                <b data-raw="1">{r.name(current.actor.id)}</b>
              </span>
              <small data-raw="1">
                {klass(current.actor.spec, en)}
                {current.build && current.build.total > 0
                  ? ' · ' +
                    buildName(current.build, en) +
                    ' ' +
                    current.build.split
                  : ''}
              </small>
              <span className="lo-step">
                <button aria-label={en ? 'Previous member' : '上一位成员'} onClick={() => step(-1)}>
                  <ChevronLeft />
                </button>
                <span>
                  {at + 1} / {rows.length}
                </span>
                <button aria-label={en ? 'Next member' : '下一位成员'} onClick={() => step(1)}>
                  <ChevronRight />
                </button>
              </span>
            </div>
            <MemberLoadoutView m={current} en={en} />
          </aside>
        )}
      </div>
    </div>
  )
}
