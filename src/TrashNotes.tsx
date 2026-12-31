import { Skull } from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { References } from './Strategy.tsx'
import type { TrashPage } from './trash.ts'

export const trashTitle = ['危险小怪', 'Dangerous trash']
/** The creatures between the bosses that kill people: what each does and how to answer it. */
export function TrashNotes({ page, en, titled }: { page: TrashPage; en: boolean; titled?: boolean }) {
  return (
    <section className="strat" aria-label={trashTitle[+en]}>
      {titled && (
        <div className="st-top">
          <b>
            <Skull />
            {trashTitle[+en]}
          </b>
        </div>
      )}
      {page.rows.map(({ npc, name, ids, what, how }) => (
        <article className="st-mech" key={npc}>
          <header>
            <AbilityIcon id={ids[0]} name={name[0]} size={30} />
            <b data-raw="guide">{name[+en]}</b>
          </header>
          <dl>
            <dt>{en ? 'What' : '机制'}</dt>
            <dd data-raw="guide">{what[+en]}</dd>
            <dt>{en ? 'Do' : '应对'}</dt>
            <dd data-raw="guide">{how[+en]}</dd>
          </dl>
        </article>
      ))}
      <References
        en={en}
        sources={[...new Set(page.rows.flatMap((row) => row.sources))]}
        evidence={page.evidence}
        checked={page.checked}
      />
    </section>
  )
}
