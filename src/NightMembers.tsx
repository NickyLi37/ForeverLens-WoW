import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Download, PawPrint, Search, X } from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { fmt, nameColor, playerNames } from './analysis.ts'
import { classIcon } from './art.ts'
import { downloadCsv } from './csv.ts'
import { KeepNames, useKeepNames } from './KeepNames.tsx'
import { currentLocale } from './locale.ts'
import { strays } from './model.ts'
import {
  figureNames,
  figureOf,
  figureText,
  groupLabel,
  isMember,
  memberFile,
  memberTable,
  plural,
  prepKinds,
  prepNames,
  straysName,
  wordsIn,
  type Figure,
  type KillRow,
  type Night,
  type NightGroup,
  type Scope,
} from './night.ts'
import { Named } from './Person.tsx'
import { memberMatches } from './playerNames.ts'
import { supplyName } from './supplyReport.ts'

/** Items by how often they were used, the first few as pictures or all of them by name. */
function Items({ items, en, few }: { items: Map<number, number>; en: boolean; few?: number }) {
  const sorted = [...items].sort((a, b) => b[1] - a[1] || a[0] - b[0])
  const text = ([id, n]: [number, number]) => supplyName(id, en) + ' ×' + n
  const more = few ? sorted.slice(few) : []
  return (
    <ul className="nt-items">
      {(few ? sorted.slice(0, few) : sorted).map((item) => (
        <li key={item[0]} title={text(item)}>
          <AbilityIcon id={item[0]} name={supplyName(item[0], en)} size={18} />
          {!few && <span>{supplyName(item[0], en)}</span>}
          <b>×{item[1]}</b>
        </li>
      ))}
      {more.length > 0 && <li title={more.map(text).join(en ? ', ' : '、')}>+{more.length}</li>}
    </ul>
  )
}

export const guessNote = (en: boolean) =>
  en
    ? 'Some encounters have no unit of their name. The enemies with the most health count as the bosses there'
    : '部分战斗缺少与首领同名的单位，按血量上限最高的敌方目标计算'

type Order = { by: 'name' | 'fights' | 'total' | 'average'; up: boolean }
const ranking: Order = { by: 'total', up: false }
const figures: Figure[] = ['damage', 'boss', 'heal', 'uses']

/** Everyone of one group, by the figure that is pressed. The other figures stay in sight. */
export function NightMembers({
  night,
  group,
  scope,
  figure,
  press,
  hidden,
  en,
  choose,
  close,
}: {
  night: Night
  group: NightGroup
  scope: Scope
  figure: Figure
  /** Another press on a figure of the totals leads here again. None: the table was open before. */
  press: number
  hidden: boolean
  en: boolean
  choose: (figure: Figure) => void
  close: () => void
}) {
  const stats = group[scope]
  const exported = useKeepNames(hidden)
  const box = useRef<HTMLElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const [query, search] = useState('')
  // The field only finds names. What is typed in it goes when they are hidden, and the number
  // that stood for one when they are back.
  const [covered, cover] = useState(hidden)
  if (covered !== hidden) {
    cover(hidden)
    search('')
  }
  // Another press on a figure asks for its ranking again, whatever the heads were set to.
  const [turned, sort] = useState<Order & { press: number }>()
  const order: Order = turned?.press === press ? turned : ranking
  const [open, unfold] = useState<string>()
  useEffect(() => {
    if (!press) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    box.current!.focus({ preventScroll: true })
    box.current!.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
  }, [press])

  const locale = currentLocale()
  const say = wordsIn(locale)
  const labels = figureNames(scope, stats)
  const everyone = useMemo(() => [...stats.members, ...(stats.strays ? [stats.strays] : [])], [stats])
  // A real name stays as it is written. A number is a word of the page.
  const namesOf = (hide: boolean) => {
    const names = playerNames(stats.members.map((m) => m.actor), hide)
    if (hide) for (const [id, name] of names) names.set(id, say(name, name))
    return names.set(strays, say(...straysName))
  }
  const names = useMemo(() => namesOf(hidden), [stats, hidden, locale])
  const nameOf = (m: KillRow) => names.get(m.actor.id) || ''
  // An evening can lie in several logs, each written by somebody else.
  const recorders = useMemo(
    () => new Set(hidden ? [] : group.pulls.flatMap((f) => f.recorder ?? [])),
    [group, hidden],
  )
  const rows = useMemo(() => {
    const value = {
      name: () => 0,
      fights: (m: KillRow) => (isMember(m) ? m.fights : 0),
      total: (m: KillRow) => figureOf(m, figure),
      average: (m: KillRow) => (isMember(m) ? figureOf(m, figure) / m.fights : 0),
    }[order.by]
    const way = order.up ? 1 : -1
    return everyone
      .filter((m) => !query.trim() || memberMatches(nameOf(m), query.trim()))
      .sort(
        (a, b) =>
          way * (value(a) - value(b)) ||
          (order.by === 'name' ? way * nameOf(a).localeCompare(nameOf(b)) : figureOf(b, figure) - figureOf(a, figure)),
      )
  }, [everyone, names, query, figure, order])
  const top = Math.max(1, ...everyone.map((m) => figureOf(m, figure)))
  const average = (m: KillRow) => {
    if (!isMember(m) || (figure === 'boss' && stats.bossless)) return '—'
    const value = figureOf(m, figure) / m.fights
    return figure === 'uses' ? value.toFixed(1) : fmt(Math.round(value))
  }

  const head = (by: Order['by'], label: string, column?: Figure) => {
    const on = order.by === by && (!column || column === figure)
    const turn = () => {
      if (column) choose(column)
      sort({ by, up: on ? !order.up : by === 'name', press })
    }
    return (
      <th key={column ?? by} scope="col" data-figure={column} data-ranked={column === figure ? '' : undefined}
        aria-sort={on ? (order.up ? 'ascending' : 'descending') : undefined}>
        <button type="button" onClick={turn}>
          {label}
          {on && (order.up ? <ArrowUp /> : <ArrowDown />)}
        </button>
      </th>
    )
  }
  const save = () => {
    const written = exported.keep ? names : namesOf(true)
    downloadCsv(
      memberFile(night, group, scope, locale, exported.keep),
      memberTable(stats, rows, (id) => written.get(id) || '', scope, locale),
    )
  }
  const { items, prep } = stats
  const title = scope === 'kills' ? (en ? 'Kill totals' : '击杀统计') : en ? 'All boss pulls' : '全部首领战统计'
  return (
    <section className="nt-card nt-members" id="nt-members" ref={box} tabIndex={-1} aria-labelledby="nt-members-title">
      <header>
        <div>
          <h2 id="nt-members-title">{title + (en ? ' · members' : ' · 成员')}</h2>
          <span>
            {[
              night.groups.length > 1 && groupLabel(group, night.groups, locale),
              en ? plural(stats.count, scope === 'kills' ? 'kill' : 'pull') : stats.count + ' 场',
              en ? plural(stats.members.length, 'player') : stats.members.length + ' 人',
            ].flatMap((part) => (part ? part.replaceAll(' ', '\u00a0') : [])).join(' · ')}
          </span>
        </div>
        <label className="nt-find">
          <Search />
          <input
            ref={field}
            type="search"
            value={query}
            placeholder={en ? 'Find a member…' : '搜索成员…'}
            aria-label={en ? 'Find a member' : '搜索成员'}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <KeepNames {...exported} en={en} />
        <button type="button" className="nt-csv" disabled={!rows.length} onClick={save}>
          <Download />
          {en ? 'Export CSV' : '导出 CSV'}
        </button>
        <button type="button" className="nt-close" title={en ? 'Hide members' : '收起明细'}
          aria-label={en ? 'Hide members' : '收起明细'} onClick={close}>
          <X />
        </button>
      </header>
      {(items.size > 0 || prep.items.size > 0) && (
        <details className="nt-fold" key={figure === 'uses' ? 'open' : 'closed'} open={figure === 'uses'}>
          <summary>
            <ChevronRight />
            {en
              ? `Items · ${items.size} in combat · ${prep.items.size} before the pull`
              : `消耗品与战前汇总 · 战中 ${items.size} 种 · 战前合剂/药剂/食物 ${prep.items.size} 种`}
          </summary>
          {items.size > 0 && (
            <div>
              <h3>{en ? 'Used in combat' : '战斗中使用'}</h3>
              <Items items={items} en={en} />
            </div>
          )}
          {prep.items.size > 0 && (
            <div>
              <h3>{en ? 'Active at the pull, players × pulls' : '开战时已生效（按人次）'}</h3>
              <Items items={prep.items} en={en} />
            </div>
          )}
        </details>
      )}
      <table data-figure={figure}>
        <thead>
          <tr>
            {head('name', en ? 'Member' : '成员')}
            {head('fights', en ? 'Pulls' : '场次')}
            {figures.flatMap((key) => [
              head('total', labels[key][+en], key),
              ...(key === figure ? [head('average', en ? 'Per pull' : '场均')] : []),
            ])}
          </tr>
        </thead>
        <tbody>
          {rows.flatMap((m) => {
            const { id, spec } = m.actor
            const member = isMember(m)
            const icon = classIcon(spec)
            const shown = open === id
            const shield = m.shield > 0
              ? en
                ? `Healing ${fmt(m.heal)} + shields ${fmt(m.shield)}`
                : `治疗 ${fmt(m.heal)} + 护盾 ${fmt(m.shield)}`
              : undefined
            return [
              <tr key={id}>
                <th scope="row">
                  <span
                    className="nt-person"
                    style={member ? { color: nameColor(m.actor) } : undefined}
                    title={member
                      ? nameOf(m)
                      : en ? 'The log does not name the owners of these pets' : '日志未记录这些宠物的主人'}
                  >
                    {member ? icon && <img src={icon} alt="" /> : <PawPrint />}
                    <Named r={{ recorder: recorders.has(id) ? id : undefined }} id={id}>
                      <span data-raw="name">{nameOf(m)}</span>
                    </Named>
                  </span>
                  {figure === 'uses' && member && (
                    <span className="nt-prep">
                      {prepKinds.map((kind) => {
                        const known = m.prep.known[kind]
                        return (
                          <span key={kind}>
                            {prepNames[kind][+en]} {known ? m.prep[kind] + '/' + known : '—'}
                          </span>
                        )
                      })}
                    </span>
                  )}
                </th>
                <td data-none={member ? undefined : ''}>
                  {member ? <>{m.fights} <small>/ {stats.count}</small></> : '—'}
                </td>
                {figures.flatMap((key) => {
                  const value = figureOf(m, key)
                  const text = key === 'uses' && !member ? '—' : figureText(stats, m, key)
                  const number =
                    key === 'uses' && value > 0 ? (
                      <button type="button" className="nt-used" aria-expanded={shown}
                        onClick={() => unfold(shown ? undefined : id)}>
                        {text}
                      </button>
                    ) : (
                      text
                    )
                  const none = value ? undefined : ''
                  if (key !== figure)
                    return [
                      <td key={key} data-figure={key} data-none={none} title={key === 'heal' ? shield : undefined}>
                        {number}
                      </td>,
                    ]
                  return [
                    <td key={key} data-figure={key} data-ranked data-none={none} title={key === 'heal' ? shield : undefined}>
                      <div>
                        {key === 'uses' && <Items items={m.items} en={en} few={3} />}
                        <i aria-hidden="true">
                          <i style={{ width: (100 * value) / top + '%' }} />
                        </i>
                        <b>{number}</b>
                      </div>
                    </td>,
                    <td key="average" data-none={none}>{average(m)}</td>,
                  ]
                })}
              </tr>,
              shown && (
                <tr key={id + ' items'} className="nt-unfolded">
                  <td colSpan={figures.length + 3}>
                    <Items items={m.items} en={en} />
                  </td>
                </tr>
              ),
            ]
          })}
        </tbody>
      </table>
      {!rows.length && (
        <p className="nt-nobody">
          {en ? 'No matching members' : '没有匹配的成员'}
          <button
            type="button"
            onClick={() => {
              search('')
              field.current?.focus()
            }}
          >
            {en ? 'Clear search' : '清除搜索'}
          </button>
        </p>
      )}
    </section>
  )
}
