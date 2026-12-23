import data from './gear/plans.json' with { type: 'json' }
import { bestLabel, type BestProfile } from './best.ts'
import { talentLayout, type TalentNode } from './loadout.ts'
import type { Locale } from './locale.ts'

type Mode = 'pve' | 'pvp'
type Source = { guide: string; pve: string; pvp: string }
const sources: Record<string, Source> = data

export type TalentStep = { talent: TalentNode; tree: number; first: number; last: number }

// Ranks follow the Forever calculator's row and column order. The path is ours.
// Allocate whole ranks, finishing the selected branch first and never skipping
// a tier or a parent. These checks run for every plan when compiling the addon.
export function talentPlan(profile: BestProfile, mode: Mode) {
  const source = sources[profile.id]
  const layout = talentLayout(profile.tree, [])
  if (!layout || !source) throw Error('Missing talents for ' + profile.id)
  const parts = source[mode].split('-')
  const error = (reason: string) => Error(profile.id + ' ' + mode + ' · ' + reason)
  if (parts.length > layout.tabs.length) throw error('unknown tab')
  const byId = new Map<number, TalentNode>()
  const parents = new Map<number, TalentNode[]>()
  for (const [i, tab] of layout.tabs.entries()) {
    const part = parts[i] ?? ''
    if (part.length > tab.nodes.length || /\D/.test(part)) throw error('invalid ranks')
    for (const [j, n] of tab.nodes.entries()) {
      n.rank = Number(part[j] || 0)
      if (n.rank > n.max) throw error(n.en + ' exceeds maximum rank')
      tab.points += n.rank
      byId.set(n.node, n)
    }
  }
  for (const [from, to] of layout.arrows) {
    const parent = byId.get(from)
    if (!parent || !byId.has(to)) throw error('unknown prerequisite')
    parents.set(to, [...(parents.get(to) ?? []), parent])
  }
  const steps: TalentStep[] = []
  const path = new Map<number, TalentStep>()
  let total = 0
  const order = [0, 1, 2].sort((a, b) => Number(b === profile.tab) - Number(a === profile.tab) || layout.tabs[b].points - layout.tabs[a].points)
  for (const tree of order) {
    const selected = layout.tabs[tree].nodes.filter((n) => n.rank)
    for (const n of selected) {
      const spent = selected.reduce((acc, t) => acc + (t.row < n.row ? t.rank : 0), 0)
      if (spent < n.row * 5) throw error(n.en + ' needs more points')
      for (const p of parents.get(n.node) ?? []) {
        if (p.max !== p.rank || !path.has(p.node)) throw error(n.en + ' requires ' + p.en)
      }
      const step = { talent: n, tree, first: total + 1, last: total + n.rank }
      path.set(n.node, step)
      steps.push(step)
      total += n.rank
    }
  }
  if (total !== 51) throw error('expected 51 points, got ' + total)
  return { tabs: layout.tabs, split: layout.tabs.map((t) => t.points).join('/'), total,
    arrows: layout.arrows, steps, path, parents, guide: source.guide }
}

export type TalentPlan = ReturnType<typeof talentPlan>

export function planNote(id: string, mode: Mode, locale: Locale) {
  const say = (cn: string, en: string) => bestLabel([cn, en], locale)
  if (mode === 'pve') {
    if (id === 'druid/balance') return say('采用攻略中的群体输出方案，兼顾仇恨控制。', 'Uses the area damage build with threat reduction.')
    if (id === 'hunter/survival') return say('这套生存天赋适合近战输出。', 'This build is for melee Survival.')
    if (id === 'shaman/restoration') return say('侧重治疗图腾，适合团队治疗。', 'A totem build for raid healing.')
  } else {
    if (id === 'warrior/protection') return say('钢铁意志最多 3 点，原攻略多出的 2 点改投强化血性狂暴。', 'Iron Will caps at 3. We moved the guide’s 2 extra points to Improved Bloodrage.')
    if (id === 'priest/holy') return say('这套治疗方案主点戒律，副点神圣。', 'For PvP healing, this build invests more in Discipline than Holy.')
    if (id === 'druid/feral-tank') return say('战场用三系混合点法，侧重控场和自保。', 'A three-tree build for battleground control and survival.')
    if (id === 'rogue/combat' || id === 'rogue/subtlety') return say('战斗和敏锐的指南都推荐这套混合点法。', 'Combat and Subtlety share this PvP build.')
  }
  return ''
}
