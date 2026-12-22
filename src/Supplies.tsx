import { useLayoutEffect, useMemo, useState, useRef } from 'react'
import { memberMatches } from './playerNames.ts'
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  CircleHelp,
  Clock3,
  FlaskConical,
  Gem,
  Heart,
  Play,
  Search,
  Swords,
  UsersRound,
  X,
  Droplet,
  Download,
  ListFilter,
  Plus,
} from 'lucide-react'
import { caption, labels, suppliesTable, supplyName } from './supplyReport.ts'
import { downloadCsv } from './csv.ts'
import { AbilityIcon } from './Ability.tsx'
import { nameColor, type Roster, clock } from './analysis.ts'
import { language } from './locale.ts'
import { classIcon } from './art.ts'
import type { Fight, Actor } from './model.ts'
import type { Query } from './finder.ts'
import { supplyKinds, type SupplyKind } from './supplyCatalog.ts'
import {
  matchesSupply,
  buffEvidence,
  openingCount,
  openingRoster,
  teamSupplies,
  timeLabel,
  useGroup,
  useGroups,
  type SupplyBuff,
  type MemberSupplies,
  type ItemUse,
  type UseGroup,
} from './supplies.ts'

type Props = {
  f: Fight
  r: Roster
  initial?: string
  back?: () => void
  seek: (t: number, follow?: string) => void
  find: (q: Query) => void
  auras: (who: string) => void
}
const columns = ['flask', 'elixir', 'food', 'world', 'team'] as const
const groupIcon = {
  burst: Swords,
  health: Heart,
  mana: Droplet,
  rune: Gem,
  flask: FlaskConical,
  utility: Plus,
}
const groupList = Object.keys(useGroups) as UseGroup[]
const groupNames = {
  burst: ['爆发', 'Burst'],
  mana: ['蓝药', 'Mana'],
  health: ['血药 / 回春', 'Health / Rejuv.'],
  rune: ['符文', 'Runes'],
  flask: ['合剂施放', 'Flask casts'],
  utility: ['其他', 'Other'],
}
const filters = {
  any: ['全部成员', 'All members'],
  unready: ['部分准备未见记录', 'Some prep unobserved'],
  inferred: ['推定开场有合剂', 'Inferred flask at pull'],
  confirmed: ['快照确认有合剂', 'Flask in snapshot'],
  unknownFlask: ['开场合剂未知', 'Unknown flask status'],
  missing: ['缺少快照', 'No snapshot'],
  used: ['战中有使用记录', 'Combat use recorded'],
  unused: ['战中未见使用记录', 'No combat use recorded'],
}
const openBuff = (b: SupplyBuff) => b.status === 'opening'
const inferred = (b: SupplyBuff) => b.origin === 'aura' || b.origin === 'previous'
const openingFlask = (row: MemberSupplies) =>
  row.buffs.find((b) => b.kind === 'flask' && openBuff(b))
const essential = columns.slice(0, 3)
function Member({ actor, r }: { actor: Actor; r: Roster }) {
  const src = classIcon(actor.spec)
  return (
    <span className="su-name" style={{ color: nameColor(actor) }}>
      {src ? <img src={src} alt="" /> : <UsersRound />}
      <b data-raw="1">{r.name(actor.id)}</b>
    </span>
  )
}
function BuffCell({ row, kind }: { row: MemberSupplies; kind: SupplyKind }) {
  const lang = language(),
    list = row.buffs.filter((b) => b.kind === kind)
  const snap = list.filter(openBuff)
  const key = supplyKinds[kind][+lang]
  if (!list.length)
    return (
      <span
        className="su-cell su-empty"
        title={
          key +
          ' · ' +
          (row.actor.opening
            ? lang
              ? 'Not observed'
              : '未见记录'
            : lang
              ? 'No snapshot'
              : '缺少快照')
        }
      >
        {row.actor.opening ? '—' : '?'}
      </span>
    )
  const badge = (b: SupplyBuff) => supplyName(b.id, lang) + ' · ' + buffEvidence(b, lang)
  return (
    <span
      className={'su-cell' + (!snap.length ? ' su-late' : '')}
      title={list.map(badge).join('\n')}
      aria-label={list.map(badge).join(', ')}
    >
      {list.slice(0, 2).map((b) => (
        <AbilityIcon id={b.id} key={b.id} size={23} name={supplyName(b.id, lang)} kind="buff" />
      ))}
      {list.length > 2 && <em>+{list.length - 2}</em>}
      {snap.some(inferred) && (
        <em className="su-inferred" aria-hidden="true">
          ≈
        </em>
      )}
      {!snap.length && <Clock3 />}
    </span>
  )
}
function BuffList({ row, auras }: { row: MemberSupplies; auras: Props['auras'] }) {
  const en = language()
  const byCategory = (b: SupplyBuff) => b.kind === 'passive' || b.kind === 'xp' || b.kind === 'meal'
  const visible = row.buffs
    .filter((b) => !byCategory(b))
    .sort((a, b) => Number(b.kind === 'flask') - Number(a.kind === 'flask'))
  const other = row.buffs.filter(byCategory)
  function buff(b: SupplyBuff) {
    const kind = supplyKinds[b.kind][+en]
    const state = buffEvidence(b, en)
    const segments = b.ranges.map((s) => clock(s.first) + ' – ' + clock(s.last)).join(' / ')
    return (
      <li key={b.id} data-origin={b.origin} title={'#' + b.id + (segments ? ' · ' + segments : '')}>
        <AbilityIcon id={b.id} size={26} name={supplyName(b.id, en)} kind="buff" />
        <div>
          <b data-raw="1">
            {supplyName(b.id, en)}
            {b.stacks && b.stacks > 1 ? ' ×' + b.stacks : ''}
          </b>
          <small>
            {kind} · {state}
            {b.removed != null ? ' · ' + (en ? 'Removed ' : '移除 ') + clock(b.removed) : ''}
          </small>
        </div>
        {b.duration > 0 && !byCategory(b) && (
          <time title={(en ? 'Tracked window · ' : '追踪区间 · ') + segments}>
            {inferred(b) || !b.ranges.at(-1)?.stop ? '≈' : ''}
            {clock(b.duration)}
          </time>
        )}
      </li>
    )
  }
  return (
    <div className="su-buffs">
      <div className="su-title">
        <b>{en ? 'Buffs' : '增益明细'}</b>
        <button onClick={() => auras(row.actor.id)}>
          {en ? 'All auras' : '全部增减益'}
          <ArrowUpRight />
        </button>
      </div>
      {!row.actor.opening && (
        <small>
          {en
            ? 'No snapshot at pull. Buffs already active may be missing.'
            : '缺少开战快照，可能看不到开打前已有的增益。'}
        </small>
      )}
      <ul>{visible.map(buff)}</ul>
      {!visible.length && (
        <small>{en ? 'No matching buffs recorded.' : '没有识别到相关增益。'}</small>
      )}
      {!!other.length && (
        <details>
          <summary>
            {en ? 'Other opening effects' : '其余快照效果'} · {other.length}
          </summary>
          <ul>{other.map(buff)}</ul>
        </details>
      )}
    </div>
  )
}
function Track({
  list,
  f,
  locate,
  active,
}: {
  list: ItemUse[]
  f: Fight
  locate: (u: ItemUse) => void
  active?: ItemUse
}) {
  const en = language()
  const hint = (u: ItemUse) =>
    [timeLabel(u.t, true), supplyName(u.id, en), labels[u.evidence][+en]].join(' · ')
  const title = list.map(hint).join('\n')
  return (
    <span className="su-track" title={title} aria-label={title}>
      {list.map((u, i) => (
        <button
          key={i}
          type="button"
          title={hint(u)}
          aria-label={(en ? 'Show use ' : '查看使用记录 ') + hint(u)}
          aria-pressed={active === u}
          onClick={(e) => {
            e.stopPropagation()
            locate(u)
          }}
          className={'su-' + useGroup(u.kind) + (u.evidence === 'prep' ? ' su-pre' : '')}
          style={{
            left: u.evidence === 'prep' ? '0%' : (u.t / Math.max(0.001, f.duration)) * 100 + '%',
            top: [0, 2, 0, 1, 2, 1][groupList.indexOf(useGroup(u.kind))] * 6 + 1,
          }}
        >
          <i />
        </button>
      ))}
    </span>
  )
}
export function Supplies({ f, r, initial, back, find, seek, auras }: Props) {
  const en = language()
  const data = useMemo(() => teamSupplies(f), [f])
  const [who, choose] = useState(initial || '')
  const [text, input] = useState('')
  const [filter, filterBy] = useState<keyof typeof filters>('any')
  const [group, setGroup] = useState<UseGroup>()
  const [only, gap] = useState<SupplyKind>()
  const [includePre, toggle] = useState(true)
  const [targetUse, showUse] = useState<ItemUse>()
  const targeted = useRef<HTMLLIElement>(null)
  const detail = useRef<HTMLElement>(null)
  const section = useRef<HTMLDivElement>(null)
  const selected = data.find((row) => row.actor.id === who)
  const snapshots = data.filter((row) => row.actor.opening)
  const flaskRoster = openingRoster(data, 'flask')
  const flasks = flaskRoster.filter(openingFlask)
  const estimates = flasks.filter((m) => inferred(openingFlask(m)!)).length
  const q = text.trim().toLowerCase()
  const nameMatches = (row: MemberSupplies) => memberMatches(r.name(row.actor.id), q)
  const uses = (row: MemberSupplies, category?: UseGroup) =>
    row.uses.filter(
      (u) =>
        (includePre || u.evidence !== 'prep') &&
        (!category || category === useGroup(u.kind)) &&
        (!q || nameMatches(row) || matchesSupply(u.id, q)),
    )
  const members = data.filter((row) => {
    const used = row.uses.some((u) => u.evidence !== 'prep')
    if (filter === 'missing' && row.actor.opening) return false
    if (filter === 'unknownFlask' && (row.actor.opening || openingFlask(row))) return false
    if (filter === 'inferred' || filter === 'confirmed') {
      const b = openingFlask(row)
      if (!b || inferred(b) !== (filter === 'inferred')) return false
    }
    if (
      filter === 'unready' &&
      (!row.actor.opening ||
        essential.every((k) => row.buffs.some((b) => openBuff(b) && b.kind === k)))
    )
      return false
    if ((filter === 'used' && !used) || (filter === 'unused' && used)) return false
    if (
      only === 'team'
        ? !row.buffs.some((b) => b.kind === only)
        : only && (!row.actor.opening || row.buffs.some((b) => openBuff(b) && b.kind === only))
    )
      return false
    return (
      !q ||
      row === selected ||
      nameMatches(row) ||
      row.buffs.some((b) => matchesSupply(b.id, q)) ||
      uses(row).length
    )
  })
  // Hiding a pre-pull cast must not also hide this member's opening buff
  // or silently switch a personal export back to a team export.
  const visible = selected && members.includes(selected) ? selected : undefined
  const rows = group ? members.filter((m) => m === visible || uses(m, group).length) : members
  const evidence = (visible ? [visible] : members).flatMap((row) => uses(row))
  const allUses = evidence
    .filter((u) => !group || useGroup(u.kind) === group)
    .sort((a, b) => a.t - b.t)
  const atPull = visible && openingFlask(visible)
  const change = (id: string) => {
    showUse(undefined)
    choose(id)
    const target = id ? detail.current : section.current
    if (id && detail.current) detail.current.scrollTop = 0
    if (
      target &&
      ((detail.current && getComputedStyle(detail.current).position === 'static') ||
        target.getBoundingClientRect().top < 0)
    )
      target.scrollIntoView({ block: 'start' })
  }
  useLayoutEffect(() => {
    if (!targetUse || !targeted.current) return
    const block = targeted.current
    block.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [targetUse])
  const clearFilters = () => {
    showUse(undefined)
    input('')
    filterBy('any')
    setGroup(undefined)
    gap(undefined)
    choose('')
  }
  const reset = () => {
    clearFilters()
    toggle(true)
  }
  const toggleGap = (kind: SupplyKind) => {
    clearFilters()
    gap(only === kind ? undefined : kind)
  }
  return (
    <div className="su" ref={section}>
      <div className="su-head">
        {back && (
          <button onClick={back} className="su-back">
            <ArrowLeft />
            {en ? 'Member' : '个人明细'}
          </button>
        )}
        <h3>
          <FlaskConical />
          {en ? 'Pull preparation' : '开战准备'}
        </h3>
        <small>
          {en ? 'Snapshots' : '开战快照'} {snapshots.length} / {data.length}
        </small>
        <button
          className="su-export"
          disabled={!rows.length}
          title={
            en
              ? 'Export visible members and uses with names as displayed'
              : '导出当前名单和筛选后的使用记录，姓名与界面一致'
          }
          onClick={() =>
            downloadCsv(
              'ForeverLens-Supplies.csv',
              suppliesTable(visible ? [visible] : rows, allUses, r.name, en),
            )
          }
        >
          <Download />
          {visible ? (en ? 'Member CSV' : '个人 CSV') : en ? 'Export CSV' : '导出 CSV'}
        </button>
        <details className="su-method">
          <summary>
            <CircleHelp />
            {en ? 'How to read this' : '数据说明'}
          </summary>
          <p>
            {en
              ? 'Each count uses members with a snapshot or evidence for that buff. A dash means unobserved, ? means unknown, and a clock means the effect only appeared during combat. Raid buffs cover the whole fight. XP food is separate.'
              : '各项分母只计有快照或有该项开场依据的成员。横线表示未见记录，问号表示未知，时钟表示仅在战中见到变化。团辅按全场统计，经验食物单列。'}
          </p>
          <p>
            {en
              ? 'A flask can be active across several pulls. ≈ marks an estimate from an earlier aura or snapshot in the same recording, or an incomplete time range. Each pre-pull cast is counted once. The usual lookback is 30 seconds, extended to two hours for flasks.'
              : '一瓶合剂可持续多场。≈ 表示按同一段日志里的战前光环或此前快照推定，或时长缺少完整起止记录。战前成功施放只记一次，常规回看 30 秒，合剂最多回看 2 小时。'}
          </p>
          <p>
            {en
              ? 'An empty cell does not prove an item was unused. Reimport older raw logs to populate snapshots and resource gains. “Other” covers healthstones, mana gems, protection potions, and recognized on-use gear.'
              : '日志可能缺少部分使用记录。若使用旧版存档，请重新导入原始日志，补全开场增益和法力恢复数据。「其他」包含治疗石、法力宝石、防护药水及已识别的装备主动效果。'}
          </p>
        </details>
      </div>
      <div className="su-overview">
        {columns.map((k) => {
          const observed = k === 'team'
          const eligible = observed ? data : openingRoster(data, k)
          const n = observed
            ? data.filter((row) => row.buffs.some((b) => b.kind === k)).length
            : openingCount(eligible, k)
          const total = eligible.length
          const label = observed ? (en ? 'Raid buffs seen' : '团辅记录') : supplyKinds[k][+en]
          return (
            <button
              key={k}
              onClick={() => toggleGap(k)}
              aria-pressed={only === k}
              title={
                observed
                  ? en
                    ? 'Show members with raid buff events'
                    : '仅看有团辅记录的成员'
                  : (en
                      ? 'Show members without opening evidence for '
                      : '筛选开场未见此增益的成员 · ') + label
              }
              disabled={!total}
            >
              <span>{label}</span>
              <b>
                {total ? n : '—'} <small>/ {total}</small>
              </b>
              <i>
                <i style={{ width: total ? (n / total) * 100 + '%' : '0%' }} />
              </i>
            </button>
          )
        })}
      </div>
      {flaskRoster.length ? (
        <div className="su-evidence" role="group" aria-label={en ? 'Flask evidence' : '合剂依据'}>
          <b>
            <FlaskConical />
            {en ? 'Flask at pull' : '开场合剂'}
          </b>
          {(['confirmed', 'inferred'] as const).map((k) => {
            const count = k === 'confirmed' ? flasks.length - estimates : estimates
            return (
              <button
                key={k}
                disabled={!count}
                onClick={() => {
                  clearFilters()
                  filterBy(filter === k ? 'any' : k)
                }}
                aria-pressed={filter === k}
              >
                {k === 'confirmed' ? (en ? 'Snapshot' : '快照确认') : en ? '≈ Inferred' : '≈ 推定'}
                <strong>{count}</strong>
              </button>
            )
          })}
          <button
            disabled={flaskRoster.length === flasks.length}
            onClick={() => toggleGap('flask')}
            aria-pressed={only === 'flask'}
            title={en ? 'Snapshot present, flask unobserved' : '有开战快照，未见合剂依据'}
          >
            {en ? 'Unobserved' : '未见记录'}
            <strong>{flaskRoster.length - flasks.length}</strong>
          </button>
          {data.length > flaskRoster.length && (
            <button
              onClick={() => {
                clearFilters()
                filterBy(filter === 'unknownFlask' ? 'any' : 'unknownFlask')
              }}
              aria-pressed={filter === 'unknownFlask'}
              title={en ? 'No snapshot or prior flask evidence' : '缺少开战快照和此前合剂依据'}
            >
              {en ? 'Unknown' : '未知'}
              <strong>{data.length - flaskRoster.length}</strong>
            </button>
          )}
          <small>
            {en
              ? 'Counts show active buffs. Casts are listed separately below.'
              : '上方按生效人数统计，下方按使用记录计次。'}
          </small>
        </div>
      ) : (
        <p className="su-help">
          {en
            ? 'No pull snapshots found. Trash pulls and older saved reports may lack this data—reimport the raw log to check.'
            : '本场缺少开战快照（小怪战或旧版存档常见此情况），可重新导入原始日志核对。'}
        </p>
      )}
      <div className="su-tools">
        <label className="su-search">
          <Search />
          <input
            type="search"
            value={text}
            onChange={(e) => {
              input(e.target.value)
              choose('')
              showUse(undefined)
            }}
            placeholder={en ? 'Member, item, buff or #ID' : '搜成员、物品、增益或 #技能ID'}
            aria-label={en ? 'Search supplies' : '搜索消耗品'}
          />
        </label>
        <label className="su-filter">
          <ListFilter />
          <select
            value={filter}
            onChange={(e) => {
              filterBy(e.target.value as keyof typeof filters)
              choose('')
              showUse(undefined)
              gap(undefined)
            }}
            aria-label={en ? 'Filter members' : '成员筛选'}
          >
            {(Object.keys(filters) as (keyof typeof filters)[]).map((k) => (
              <option key={k} value={k}>
                {filters[k][+en]}
              </option>
            ))}
          </select>
        </label>
        <label className="su-check">
          <input
            type="checkbox"
            checked={includePre}
            onChange={(e) => {
              toggle(e.target.checked)
              showUse(undefined)
            }}
          />
          {en ? 'Include pre-pull casts' : '含战前施放'}
        </label>
        {(only || filter !== 'any' || q || group || !includePre) && (
          <button onClick={reset} className="su-reset">
            <X />
            {only === 'team'
              ? en
                ? 'Raid buffs seen'
                : '团辅记录'
              : only
                ? (en ? 'Unobserved · ' : '未见') + supplyKinds[only][+en]
                : en
                  ? 'Reset'
                  : '重置'}
          </button>
        )}
      </div>
      <div className="su-chips" role="group" aria-label={en ? 'Item type' : '按用途筛选'}>
        <button
          aria-pressed={!group}
          onClick={() => {
            setGroup(undefined)
            showUse(undefined)
          }}
        >
          {en ? 'All records' : '全部记录'} <b>{evidence.length}</b>
        </button>
        {groupList.map((k) => {
          const Icon = groupIcon[k],
            n = evidence.filter((u) => useGroup(u.kind) === k).length
          return (
            <button
              key={k}
              className={'su-' + k}
              aria-pressed={group === k}
              disabled={!n && group !== k}
              onClick={() => {
                setGroup(group === k ? undefined : k)
                showUse(undefined)
              }}
            >
              <Icon />
              {groupNames[k][+en]} <b>{n}</b>
            </button>
          )
        })}
      </div>
      <div className="su-grid">
        <section className="su-list">
          <div className="su-row su-header">
            <b>
              {en ? 'Members' : '成员'} · {rows.length}
            </b>
            {columns.map((k) => (
              <span key={k}>
                {k === 'food'
                  ? en
                    ? 'Food'
                    : '食物'
                  : k === 'world'
                    ? en
                      ? 'World'
                      : '世界'
                    : k === 'team'
                      ? en
                        ? 'Raid'
                        : '团队'
                      : supplyKinds[k][+en]}
              </span>
            ))}
            <span>
              <time>00:00</time>
              {en ? 'Item use' : '使用时间'}
              <time>{clock(f.duration)}</time>
            </span>
            <span />
          </div>
          {rows.map((row) => {
            const log = uses(row, group)
            return (
              <div
                key={row.actor.id}
                data-selected={visible === row}
                className="su-row su-person"
                onClick={() => change(visible === row ? '' : row.actor.id)}
              >
                <button className="su-choose" aria-pressed={visible === row}>
                  <Member actor={row.actor} r={r} />
                </button>
                {columns.map((k) => (
                  <BuffCell key={k} row={row} kind={k} />
                ))}
                <Track
                  f={f}
                  list={log}
                  active={visible === row ? targetUse : undefined}
                  locate={(u) => {
                    choose(row.actor.id)
                    if (u === targetUse) targeted.current?.scrollIntoView({ block: 'center' })
                    showUse(u)
                  }}
                />
                <span>
                  {log.length || '—'} <ChevronRight />
                </span>
              </div>
            )
          })}
          {!rows.length && (
            <div className="su-none">
              {en ? 'No matching members' : '没有符合条件的成员'}{' '}
              <button onClick={reset}>{en ? 'Reset' : '重置筛选'}</button>
            </div>
          )}
        </section>
        <aside ref={detail} className="su-detail">
          <div className="su-title">
            {visible ? (
              <Member actor={visible.actor} r={r} />
            ) : (
              <b>
                <UsersRound />
                {en ? 'Team timeline' : '全团使用记录'}
              </b>
            )}
            {visible ? (
              <button onClick={() => change('')}>
                <ArrowLeft />
                {en ? 'Team' : '回到全团'}
              </button>
            ) : (
              <small>{en ? 'Select a row for details' : '点成员看明细'}</small>
            )}
          </div>
          {visible && !(targetUse || group) && <BuffList row={visible} auras={auras} />}
          <div className="su-title su-log-title">
            <b>
              <Clock3 />
              {en ? 'Use timeline' : '使用时间线'} · {allUses.length}
            </b>
            {group && (
              <button
                onClick={() => {
                  setGroup(undefined)
                  showUse(undefined)
                }}
              >
                {groupNames[group][+en]}
                <X />
              </button>
            )}
          </div>
          {!allUses.length && (
            <div className="su-none">
              {atPull
                ? en
                  ? 'There is evidence of a flask at pull. No matching use is shown in this time range.'
                  : '开场有合剂依据。当前范围内未见匹配的使用记录。'
                : en
                  ? 'No matching use recorded. An active buff may have started earlier.'
                  : '未见匹配的使用记录，增益可能在更早时已生效。'}
            </div>
          )}
          <ol>
            {allUses.map((u, index) => {
              const actor = r.actors.get(u.who)!
              const impact = caption(u, en)
              const tag = supplyKinds[u.kind][+en]
              const name = supplyName(u.id, en)
              const canSeek = u.evidence !== 'prep'
              return (
                <li
                  key={index}
                  ref={u === targetUse ? targeted : null}
                  data-active={u === targetUse}
                  className={'su-' + useGroup(u.kind)}
                >
                  <time title={timeLabel(u.t, true)}>
                    {timeLabel(u.t)}
                    <small>{timeLabel(u.t, true).slice(-4)}</small>
                  </time>
                  <AbilityIcon id={u.id} name={name} kind="cast" size={30} />
                  <div>
                    <b title={tag + ' · #' + u.id} data-raw="1">
                      {name}
                    </b>
                    <small>
                      {!visible && (
                        <button
                          style={{ color: nameColor(actor) }}
                          onClick={() => change(u.who)}
                          data-raw="1"
                        >
                          {r.name(u.who)}
                        </button>
                      )}
                      {tag} · {labels[u.evidence][+en]}
                    </small>
                    {!!impact && <span>{impact}</span>}
                  </div>
                  <div className="su-actions">
                    {canSeek && (
                      <button
                        onClick={() =>
                          seek(Math.max(0, u.t - 2), actor.samples.length ? actor.id : undefined)
                        }
                        title={en ? 'Replay 2s before' : '从使用前 2 秒回放'}
                        aria-label={(en ? 'Replay ' : '回放 ') + name + ' ' + timeLabel(u.t)}
                      >
                        <Play />
                      </button>
                    )}
                    {u.evidence === 'cast' && (
                      <button
                        onClick={() =>
                          find({
                            who: u.who,
                            spell: '#' + u.id,
                            from: Math.max(0, u.t - 1),
                            to: u.t + 1,
                          })
                        }
                        title={en ? 'Inspect events' : '核对事件'}
                        aria-label={(en ? 'Inspect ' : '查事件 ') + name}
                      >
                        <Search />
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
          {visible && !!(targetUse || group) && <BuffList row={visible} auras={auras} />}
        </aside>
      </div>
    </div>
  )
}
