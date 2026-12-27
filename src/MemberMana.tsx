import { useState, type ReactNode } from 'react'
import { ChevronRight, Info, Play } from 'lucide-react'
import { clock, fmt, type Roster } from './analysis.ts'
import { gameIcon } from './art.ts'
import { language } from './locale.ts'
import { manaGearName, manaName, type ManaMember, type ManaSource, type RegenWindow } from './mana.ts'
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

function SourceRow({ source, r, actor, seek, on }: Shared & { source: ManaSource; on: boolean }) {
  const name = manaName(source, actor)
  return (
    <Opening
      on={on}
      title={name + ' · #' + source.id}
      label={
        <>
          <ManaIcon id={source.id} name={source.name} />
          <span>{name}</span>
        </>
      }
      figures={[fmt(source.events.length), <b>{fmt(source.amount)}</b>, <small>{fmt(source.waste)}</small>]}
    >
      {() =>
        source.events.map((e, i) => (
          <p key={i}>
            <Moment time={e.t} actor={actor} seek={seek} />
            <span data-raw="name">{r.name(e.src)}</span>
            <span>{fmt(e.amount)}</span>
            <small>{fmt(e.waste)}</small>
          </p>
        ))
      }
    </Opening>
  )
}
function BuffRow({ buff, r, actor, seek }: Shared & { buff: RegenWindow }) {
  const en = language()
  const name = manaName(buff)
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
          {spans.map((span, i) => (
            <p key={i}>
              <Moment time={span.first} actor={actor} seek={seek} />
              <span>– {clock(span.last)}</span>
              <span data-raw="name">{r.name(span.begin.src)}</span>
              {span.cut && <small>{en ? 'Partial' : '起止不全'}</small>}
            </p>
          ))}
          {estimate && (
            <p title={en ? 'Worked out from Spirit at the pull and time spent casting, overflow not deducted' : '按开战精神和施法状态推算，未扣溢出'}>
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

/** What one member gained from what, and what his mana bar did meanwhile. */
export function MemberMana({ f, r, row, spell, seek }: {
  f: Fight
  r: Roster
  row: ManaMember
  spell: number
  seek: Seek
}) {
  const en = language()
  const { actor, sources, buffs, gear, observed, last } = row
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
                <th scope="row" title={'#' + g.id}>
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
      {(!!buffs.length || both) && (
        <p className="mana-note">
          <Info />
          <span>
            {!!buffs.length &&
              (en
                ? 'Rises include other gains in the same time, and spending hides part of them. '
                : '期间回升含同期的其他回复，耗蓝会抵消部分回升。')}
            {both && term('apart') + (en ? '.' : '。')}
          </span>
        </p>
      )}
    </section>
  )
}
