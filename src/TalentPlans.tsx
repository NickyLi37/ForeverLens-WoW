import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Network } from 'lucide-react'
import { classes } from './analysis.ts'
import { classIcon } from './art.ts'
import { best, bestClasses, specLabel, type BestProfile } from './best.ts'
import type { BestChoice } from './Best.tsx'
import { currentLocale, t } from './locale.ts'
import { talentPreview } from './gearPreview.ts'
import { planNote, talentPlan } from './plans.ts'
import { useLootTooltip } from './LootTooltip.tsx'
import { PreviewMeta } from './Loadout.tsx'
import { Reference } from './Reference.tsx'
import { stepTo } from './stepTo.ts'

export function TalentPlans({ en, choice, change }: { en: boolean; choice: BestChoice; change: (next: BestChoice) => void }) {
  const locale = currentLocale()
  const profile = best.sets.find((p) => p.id === choice.profile) ?? best.sets[0]
  const mode = choice.pvp ? 'pvp' : 'pve'
  const select = (p: BestProfile) => change({ ...choice, profile: p.id, search: '', slot: undefined, prep: false })
  return (
    <div className="best-page plan-page">
      <div className="best-title">
        <h1><Network aria-hidden />{en ? 'Talent builds' : '推荐天赋'}</h1>
        <span>WoW Forever · {en ? 'Level 60' : '60 级'}</span>
      </div>
      <div className="best-layout">
        <nav className="best-classes" aria-label={en ? 'Class' : '职业'}>
          {bestClasses.map((tree) => (
            <button key={tree} className="fl-row" data-class={tree} aria-pressed={profile.tree === tree}
              onClick={() => select(best.sets.find((s) => s.tree === tree)!)}>
              {classIcon(tree) && <img src={classIcon(tree)} alt="" />}
              <span>{t(classes[tree][0])}</span>
            </button>
          ))}
        </nav>
        <section className="best-content">
          <div className="best-switch">
            <div role="group" className="fl-switch" aria-label={en ? 'Specialization' : '专精'}>
              {best.sets.filter((s) => s.tree === profile.tree).map((p) => (
                <button key={p.id} data-profile={p.id} aria-pressed={p === profile} onClick={() => select(p)} data-raw="1">
                  {specLabel(p, locale)}
                </button>
              ))}
            </div>
            <div role="group" className="fl-switch" aria-label={en ? 'Play style' : '玩法'}>
              {['PvE', 'PvP'].map((label, i) => (
                <button key={label} aria-pressed={mode === label.toLowerCase()} onClick={() => change({ ...choice, pvp: !!i })}>{label}</button>
              ))}
            </div>
          </div>
          <Plan key={profile.id + mode + locale} profile={profile} mode={mode} en={en} />
        </section>
      </div>
    </div>
  )
}

function Plan({ profile, mode, en }: { profile: BestProfile; mode: 'pvp' | 'pve'; en: boolean }) {
  const locale = currentLocale()
  const plan = useMemo(() => talentPlan(profile, mode), [profile, mode])
  const previews = useMemo(() => new Map(plan.tabs.flatMap((tab) =>
    tab.nodes.map((n) => [n.node, talentPreview(n, locale, plan)] as const))), [plan, locale])
  const { tooltip, trigger } = useLootTooltip((preview) => <PreviewMeta preview={preview} en={en} />, plan)
  const [index, go] = useState(0)
  const step = plan.steps[index]
  const note = planNote(profile.id, mode, locale)
  const labels = plan.tabs.map((tab) => en ? tab.en : t(tab.zh))
  const points = (n: number) => {
    const { first, last } = plan.steps[n]
    const range = first === last ? String(first) : first + '–' + last
    return en ? (first === last ? 'Point ' : 'Points ') + range : t('第 ' + range + ' 点')
  }
  return <>
    <div className="plan-summary">
      <b>{plan.split}</b>
      <strong>{plan.total} / 51</strong>
      <span data-raw="1">{note || (en ? 'Click any highlighted talent to see where it fits in the order.' : t('点亮着的天赋，可以直接看它在第几步点。'))}</span>
    </div>
    <div className="plan-trees">
      {plan.tabs.map((tab, i) => {
        const nodes = new Map(tab.nodes.map((n) => [n.node, n]))
        return (
          <section className="plan-tree" key={i}>
            <h2 data-raw="1">{labels[i]}<b>{tab.points}</b></h2>
            <div className="plan-grid">
              <svg viewBox="0 0 4 7" preserveAspectRatio="none" aria-hidden>
                {plan.arrows.map(([from, to]) => {
                  const p = nodes.get(from), c = nodes.get(to)
                  if (!p || !c) return null
                  return <path key={from + '-' + to} className={c.rank ? 'lit' : ''} vectorEffect="non-scaling-stroke"
                    d={'M' + (p.col + .5) + ' ' + (p.row + .5) + 'H' + (c.col + .5) + 'V' + (c.row + .5)} />
                })}
              </svg>
              {tab.nodes.map((n) => {
                const preview = previews.get(n.node)!
                const events = trigger(preview)
                const ratio = n.rank + '/' + n.max
                return (
                  <button type="button" key={n.node} data-spell={n.spell} data-raw="1" aria-label={preview.name + ' ' + ratio}
                    aria-current={step.talent === n ? 'step' : undefined}
                    className={'lo-node ' + (n.rank === n.max ? 'full' : n.rank ? 'some' : 'none')}
                    style={{ gridRow: n.row + 1, gridColumn: n.col + 1 }}
                    {...events} onClick={(e) => {
                      if (n.rank) go(plan.steps.indexOf(plan.path.get(n.node)!))
                      events.onClick?.(e)
                    }}>
                    {preview.icon ? <img src={preview.icon} alt="" /> : <Network />}
                    <b>{ratio}</b>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
    <div className="plan-order">
      <div>
        <strong>{en ? 'Point order' : '加点顺序'}</strong>
        <small>{index + 1} / {plan.steps.length}</small>
        <button aria-label={en ? 'Previous step' : '上一步'} {...stepTo(index > 0 && (() => go(index - 1)))}><ChevronLeft /></button>
        <output aria-live="polite">
          <span data-raw="1">{points(index)}</span>
          <b data-raw="1">{labels[step.tree]} · {previews.get(step.talent.node)!.name} +{step.talent.rank}</b>
        </output>
        <button aria-label={en ? 'Next step' : '下一步'} {...stepTo(index < plan.steps.length - 1 && (() => go(index + 1)))}><ChevronRight /></button>
      </div>
      <ol>
        {plan.steps.map(({ talent: n }, j) => {
          const preview = previews.get(n.node)!
          return (
            <li key={n.node}>
              <button type="button" data-raw="1" aria-label={points(j) + ' · ' + preview.name} aria-current={j === index ? 'step' : undefined}
                {...trigger(preview)} onClick={() => go(j)}>
                {preview.icon ? <img alt="" src={preview.icon} /> : <Network aria-hidden />}
                <b>+{n.rank}</b>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
    <footer className="best-footer">
      <span>{en ? 'Follow this order so every tier and prerequisite unlocks cleanly.' : '按这套顺序点，各层前置都会顺着解锁。'}</span>
      <Reference site={'talents:' + profile.id} url={plan.guide}>{en ? 'Wowhead guide' : 'Wowhead 天赋攻略'}</Reference>
    </footer>
    {tooltip}
  </>
}
