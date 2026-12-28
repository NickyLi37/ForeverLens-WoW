import { useState, type ReactNode } from 'react'
import { ChevronRight, Info, Play } from 'lucide-react'
import { clock, fmt, type Roster } from './analysis.ts'
import { gameIcon } from './art.ts'
import { language } from './locale.ts'
import { manaGearName, manaName, spiritBaseline, type ManaMember, type ManaSource, type RegenWindow } from './mana.ts'
import { manaKind } from './manaCatalog.ts'
import { evidenceDetail, evidenceName, evidenceStatus, kindLabel, manaOrigin, type ManaEvidence } from './manaEvidence.ts'
import { gearEffectText, setBonusText } from './lootDetails.ts'
import { talentPreview } from './gearPreview.ts'
import { ManaCurve, ManaIcon } from './ManaCurve.tsx'
import { manaShare } from './manaCurve.ts'
import { manaTerms, type ManaTerm } from './manaTerms.ts'
import type { Actor, Fight } from './model.ts'
import { Person } from './Person.tsx'
import type { Seek } from './watch.ts'

type Shared = { r: Roster; actor: Actor; seek: Seek }

/** Samples too far apart leave a figure open. */
const known = (n?: number) => (n === undefined ? '—' : fmt(n))
function Figure({ value, more, children }: { value: string; more?: string; children: string }) {
  return (
    <div>
      <dt>{children}</dt>
      <dd>
        <b>{value}</b>
        {more && ' ' + more}
      </dd>
    </div>
  )
}
function Moment({ time, actor, seek }: { time: number; actor: Actor; seek: Seek }) {
  return (
    <button
      className="mana-time"
      title={language() ? 'Replay from two seconds earlier' : '从此前两秒开始回放'}
      onClick={() => seek(Math.max(0, time - 2), actor.samples.length ? actor.id : undefined, true)}
    >
      <Play />
      {clock(time)}
    </button>
  )
}
/** A row that opens. What it hides is drawn only then: a long fight has hundreds of gains. */
function Opening({ label, title, figures, on, children }: {
  label: ReactNode
  title: string
  figures: ReactNode[]
  on?: boolean
  children: () => ReactNode
}) {
  const [open, toggle] = useState(false)
  return (
    <tbody data-on={on || undefined}>
      <tr onClick={() => toggle(!open)}>
        <th scope="row">
          <button aria-expanded={open} title={title}>
            <ChevronRight />
            {label}
          </button>
        </th>
        {figures.map((figure, i) => (
          <td key={i}>{figure}</td>
        ))}
      </tr>
      {open && (
        <tr className="mana-inside">
          <td colSpan={figures.length + 1}>
            <div>{children()}</div>
          </td>
        </tr>
      )}
    </tbody>
  )
}

function Origin({ source, actor }: { source: ManaSource | RegenWindow; actor: Actor }) {
  const en = language()
  const { id, talent } = source
  const { ids, gear, set, inventory } = manaOrigin(id, actor, talent)
  const links = [...ids].filter((n) => n !== inventory)
  const detail = talent ? talentPreview(talent).lines?.[0]?.text : set ? setBonusText(set.id, set.pieces)
    : gear ? gearEffectText(gear) : evidenceDetail({ id, kind: manaKind(id), state: 'aura' })
  const ticks = 'events' in source ? source.events.filter((e) => e.periodic).length : 0
  const lost = 'events' in source ? source.events.filter((e) => !e.amount && e.waste).length : 0
  return <div className="mana-origin">
    <strong>{kindLabel(manaKind(id))} {talent && talent.rank + '/' + talent.max}</strong>
    <span>{(en ? 'Log #' : '日志 #') + id}</span>
    {inventory && <span>{(en ? 'Item #' : '物品 #') + inventory}</span>}
    {'events' in source && source.uses && <span>{en ? 'Matched uses ' + source.uses : '匹配到 ' + source.uses + ' 次使用'}</span>}
    {!!ticks && <span>{en ? 'Mana ticks ' + ticks : '共 ' + ticks + ' 跳周期回蓝'}</span>}
    {!!lost && <span>{en ? 'Fully wasted ' + lost : '完全溢出 ' + lost + ' 次'}</span>}
    {!!links.length && <span>{(en ? 'Related IDs ' : '关联编号 ') + links.join(' / ')}</span>}
    {detail && <div>{detail}</div>}
    {id === 1317007 && !talent && <div>{en
      ? 'Changing healing spells returns 5% or 10% of the new spell’s base mana cost. The rank is unknown here.'
      : '交替施放不同治疗法术时，按天赋等级返还本次基础耗蓝的 5% 或 10%（本场缺天赋快照，无法确认等级）。'}</div>}
    {(id === 450554 || id === 27782) && !set && <div>{en
      ? 'Several sets share this effect. The opening gear does not identify a unique set.'
      : '多个套装共用该触发效果，开战装备快照不足以确认具体套装。'}</div>}
  </div>
}

function SourceRow({ source, r, actor, seek, on }: Shared & { source: ManaSource; on: boolean }) {
  const name = manaName(source, actor)
  const en = language()
  return (
    <Opening
      on={on}
      title={name + ' · #' + source.id}
      label={
        <>
          <ManaIcon id={source.id} name={source.name} />
          <span>{name}</span>
          <small className="mana-kind">{kindLabel(manaKind(source.id))}</small>
        </>
      }
      figures={[fmt(source.events.length), <b>{fmt(source.amount)}</b>, <small>{fmt(source.waste)}</small>]}
    >
      {() => <>
        <Origin source={source} actor={actor} />
        {source.events.map((e, i) => (
          <p key={i}>
            <Moment time={e.t} actor={actor} seek={seek} />
            <span data-raw="name">{r.name(e.src)}{e.periodic && (en ? ' · Tick' : ' · 周期')}</span>
            <span>{fmt(e.amount)}</span>
            <small>{fmt(e.waste)}</small>
          </p>
        ))}
      </>}
    </Opening>
  )
}
function BuffRow({ buff, r, actor, seek }: Shared & { buff: RegenWindow }) {
  const en = language()
  const name = manaName(buff, actor)
  const { observed, estimate, spans } = buff
  const givers = new Set(spans.map((s) => s.begin.src))
  const giver = givers.size === 1 ? r.actors.get(spans[0].begin.src) : undefined
  return (
    <Opening
      title={name + ' · #' + buff.id}
      label={
        <>
          <ManaIcon id={buff.id} name={buff.name} />
          <span>{name}</span>
          {giver && giver !== actor && <Person r={r} actor={giver} />}
        </>
      }
      figures={[
        buff.triggers || '—',
        (buff.incomplete ? '≈' : '') + Math.round(buff.seconds) + (en ? ' s' : ' 秒'),
        <b>{known(observed?.total)}</b>,
        <small>{known(observed?.rest)}</small>,
      ]}
    >
      {() => (
        <>
          <Origin source={buff} actor={actor} />
          {spans.map((span, i) => (
            <p key={i}>
              <Moment time={span.first} actor={actor} seek={seek} />
              <span>– {clock(span.last)}</span>
              <span data-raw="name">{r.name(span.begin.src)}</span>
              {span.cut && <small>{en ? 'Partial' : '起止不全'}</small>}
            </p>
          ))}
          {estimate && (
            <p title={en ? 'From opening Spirit and casting vs idle bounds. Complete windows only, before caps.' : '按开战精神分别估算施法与非施法区间；仅统计完整时段，未扣除溢出。'}>
              <span>{manaTerms.potential[+en]}</span>
              <span>≈{[...new Set(estimate)].map(fmt).join('–')}</span>
            </p>
          )}
        </>
      )}
    </Opening>
  )
}
const heads = (...labels: string[]) => (
  <thead>
    <tr>
      {labels.map((label) => (
        <th scope="col" key={label}>
          {label}
        </th>
      ))}
    </tr>
  </thead>
)

function Mechanism({ entry: e, actor, seek }: { entry: ManaEvidence; actor: Actor; seek: Seek }) {
  const en = language()
  const detail = e.talent ? talentPreview(e.talent).lines?.[0]?.text : evidenceDetail(e)
  const id = e.talent?.spell ?? e.gear ?? e.set?.id ?? e.enchant
  const ids = [...new Set([id, e.id].filter(Boolean))].map((n) => '#' + n).join(' · ')
  return <li>
    <div>
      <strong>{evidenceName(e)}</strong>
      <small>{kindLabel(e.kind)}{ids && ' · ' + ids}</small>
      {detail && <p>{detail}</p>}
    </div>
    <div>
      <span>{evidenceStatus(e)}</span>
      {!!e.times?.length && <div>
        {e.times.length > 1 && <small>{e.times.length + (en ? ' · First' : ' 次 · 首次')}</small>}
        <Moment time={e.times[0]} actor={actor} seek={seek} />
      </div>}
    </div>
  </li>
}

/** What one member gained from what, and what his mana bar did meanwhile. */
export function MemberMana({ f, r, row, spell, seek }: {
  f: Fight
  r: Roster
  row: ManaMember
  spell: number
  seek: Seek
}) {
  const en = language()
  const { actor, sources, buffs, gear, mechanisms, observed, last } = row
  const spirit = spiritBaseline(actor)
  const supporting = mechanisms.filter((e) => e.state !== 'saving')
  const discounts = mechanisms.filter((e) => e.state === 'saving')
  const term = (key: ManaTerm) => manaTerms[key][+en]
  const shared = { r, actor, seek }
  const mp5 = gear.reduce((n, g) => n + g.mp5, 0)
  const both = !!sources.length && observed?.total !== undefined
  return (
    <section className="mana-card mana-member">
      <header>
        <h3>
          <Person r={r} actor={actor} />
        </h3>
        {actor.id === f.recorder && <em>{en ? 'Recorder' : '记录者'}</em>}
        <p>
          <span>
            {term('gained')} <b>{known(sources.length ? row.amount : undefined)}</b>
          </span>
          <span>
            {term('waste')} <b>{known(sources.length ? row.waste : undefined)}</b>
          </span>
        </p>
      </header>
      {observed && last && (
        <dl>
          <Figure value={known(observed.total)}>{term('total')}</Figure>
          <Figure value={known(observed.rest)}>{term('rest')}</Figure>
          <Figure value={manaShare(last)} more={clock(last.t)}>
            {term('last')}
          </Figure>
          <Figure value={clock(observed.seconds)} more={'/ ' + clock(row.alive)}>
            {term('sampled')}
          </Figure>
        </dl>
      )}
      <ManaCurve f={f} row={row} spell={spell} seek={seek} />
      {!sources.length && <p className="mana-note"><Info /><span>
        {en ? 'No explicit mana gains for this player. Buffs and equipment alone cannot establish a gain.'
          : '该成员本场没有明确的回蓝入账记录；仅靠增益或开战装备无法确认有效回蓝。'}
      </span></p>}
      {!!sources.length && (
        <table className="mana-sources">
          {heads(term('source'), term('count'), term('gained'), term('waste'))}
          {sources.map((s) => (
            <SourceRow key={s.id} source={s} on={s.id === spell} {...shared} />
          ))}
        </table>
      )}
      {!!buffs.length && (
        <table className="mana-buffs">
          {heads(
            en ? 'Buffs · not in effective mana' : '增益 · 不计入有效回蓝',
            term('count'),
            term('uptime'),
            term('during'),
            term('restShort'),
          )}
          {buffs.map((b) => (
            <BuffRow key={b.id} buff={b} {...shared} />
          ))}
        </table>
      )}
      {!!gear.length && (
        <table className="mana-gear">
          {heads((en ? 'Gear at the pull · +' : '开战装备 · 共 +') + mp5, en ? 'Mana per 5 s' : '每 5 秒回蓝')}
          <tbody>
            {gear.map((g) => (
              <tr key={g.slot}>
                <th scope="row" title={g.set ? setBonusText(g.set.id, g.set.pieces) : '#' + g.id}>
                  <span>
                    {gameIcon(g.icon) && <img src={gameIcon(g.icon)} alt="" />}
                    <span>{manaGearName(g, en)}</span>
                  </span>
                </th>
                <td>+{g.mp5}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(!!mechanisms.length || spirit) && (
        <section className="mana-evidence">
          <h4>{en ? 'Other evidence · excluded from gains' : '其他机制 · 不计入有效回蓝'}</h4>
          {spirit && <p>
            {en ? 'Opening Spirit ' : '开战精神 '}<b>{spirit.spirit}</b>
            {en ? ' · Estimated mana per 5 s from known effects, idle ' : ' · 理论 5 回：非施法 '}
            <b>{spirit.idle}</b>{en ? ', casting ' : ' / 施法中 '}
            <b>{spirit.casting}</b>{en ? ' (' + spirit.pct + '%)' : '（保留 ' + spirit.pct + '%）'}
          </p>}
          {!!supporting.length && <ul>
            {supporting.map((entry, i) => <Mechanism key={i} entry={entry} actor={actor} seek={seek} />)}
          </ul>}
          {!!discounts.length && <details>
            <summary>{(en ? 'Mana cost reductions' : '节省法力') + ' (' + discounts.length + ')'}</summary>
            <ul>{discounts.map((entry, i) => <Mechanism key={i} entry={entry} actor={actor} seek={seek} />)}</ul>
          </details>}
        </section>
      )}
      {(!!buffs.length || both || !actor.gear || !actor.talents) && (
        <p className="mana-note">
          <Info />
          <span>
            {!!buffs.length &&
              (en
                ? 'Rises include other gains in the same time, and spending hides part of them. '
                : '期间回升包含同期其他回蓝，施法耗蓝会抵消部分涨幅。')}
            {both && term('apart') + (en ? '. ' : '。')}
            {(!actor.gear || !actor.talents) && (en
              ? 'Opening gear or talents are missing. The log can still show gains without identifying the exact set or talent rank.'
              : '缺少开战装备或天赋快照时，无法确认具体套装或天赋等级，但日志里记录到的回蓝照常统计。')}
          </span>
        </p>
      )}
    </section>
  )
}
