import type { Fight, Metric } from './model.ts'
import { clock, color, fightName, roster, summarize } from './analysis.ts'
import { raidName, classIcon, spellIcon, bossIcon, gameIcon } from './art.ts'
import { reviewFight, adviceText, skillName } from './reviewRules.ts'
import { englishTerm } from './locale.ts'
import { zoneArtKey } from './catalog.ts'
import { progressOf, progressText } from './progress.ts'
import { contribution, groupsFor, teamProfile } from './summary.ts'
import { manaGearName, manaIcon, manaName, manaReport } from './mana.ts'

export function briefData(
  f: Fight,
  all: Fight[],
  en: boolean,
  light: boolean,
  hidden: boolean,
  example: boolean,
) {
  const t = (cn: string, us: string) => (en ? us : cn)
  const r = roster(f, hidden)
  const report = reviewFight(f, r)
  const { cause, lead } = report
  const group = cause?.cluster || [],
    last = cause?.common || []
  const { rows, total } = summarize(f)
  // With their shields, so that the healers come in the order of the overview.
  const healed = new Map(
    teamProfile(f, r, 'heal').rows.map((row) => [row.actor.id, contribution(row, 'heal')]),
  )
  const rate = (value: number) => value / Math.max(0.001, f.duration)
  const team = r.team.map((a, member) => {
    const row = rows.get(a.id)
    const values: Record<Metric, number> = {
      damage: rate(row?.damage || 0),
      heal: rate(healed.get(a.id) || 0),
      taken: row?.taken || 0,
    }
    return { member, name: r.name(a.id), color: color(a), spec: a.spec || 0, values }
  })
  const classes: Record<number, string> = {}
  for (const a of team) if (a.spec) classes[a.spec] = classIcon(a.spec)
  // The small window gets only member indices and source aggregates.
  // Never substitute the top healer for an unidentified recorder.
  const gains = manaReport(f)
  // Send each local picture once. Negative keys refer to equipment.
  const icons: Record<number, string> = {}
  let bytes = 0
  const picture = (id: number, url: string) => {
    if (!url || icons[id] || bytes + url.length > 400000) return
    icons[id] = url
    bytes += url.length
  }
  for (const s of gains.sources) picture(s.id, manaIcon(s.id, s.name))
  for (const row of gains.members) {
    for (const s of row.buffs) picture(s.id, manaIcon(s.id, s.name))
    for (const g of row.gear) picture(-g.id, gameIcon(g.icon))
  }
  const mana = {
    icons,
    tracked: gains.tracked, amount: gains.amount, waste: gains.waste,
    recorder: r.team.findIndex((a) => a.id === f.recorder),
    rows: gains.members.map((row) => ({
      member: r.team.indexOf(row.actor),
      amount: row.amount, waste: row.waste, observed: row.observed,
      gear: row.gear.map((g) => ({ id: g.id, name: manaGearName(g, en), mp5: g.mp5, slot: g.slot })),
      sources: row.sources.map((s) => ({
        id: s.id, name: manaName(s, row.actor), count: s.events.length,
        amount: s.amount, waste: s.waste, at: s.events[0].t,
      })),
      buffs: row.buffs.map((b) => ({
        id: b.id, name: manaName(b), seconds: b.seconds, incomplete: b.incomplete, observed: b.observed,
      })),
    })),
  }
  const wipe = f.result === 'wipe'
  const label = last.length
    ? t(
        last.length + ' 人阵亡前的最后一击来自「' + skillName(last[0], false) + '」',
        skillName(last[0], true) + ' was the last hit on ' + last.length + ' players',
      )
    : group.length
      ? t('多人接连阵亡，未找到共同致死技能', 'Death cluster without one shared last hit')
      : wipe
        ? cause
          ? t('建议回看首次阵亡', 'Start with the first death')
          : t('没有阵亡记录', 'No recorded deaths')
        : t(
            report.packets.length +
              ' 次阵亡 · ' +
              report.issues.filter((i) => i.kind !== 'death').length +
              ' 条机制线索',
            report.packets.length +
              ' deaths · ' +
              report.issues.filter((i) => i.kind !== 'death').length +
              ' mechanic signals',
          )
  const hint = group.length
    ? t(
        clock(group[0].death.t) + ' 起，8 秒内有 ' + group.length + ' 人阵亡。',
        group.length + ' deaths within 8s from ' + clock(group[0].death.t) + '.',
      )
    : ''
  const event =
    lead?.kind === 'death'
      ? lead.evidence.filter((x) => x.kind === 'damage').at(-1) || lead.event
      : lead?.event
  const subject =
    lead?.kind === 'death' ? r.name(lead.event.dst) : lead?.focus ? r.name(lead.focus) : ''
  const actor = lead?.kind === 'death' ? lead.event.dst : lead?.focus
  const spot =
    event && lead
      ? {
          time: lead.event.t,
          member: r.team.findIndex((x) => x.id === actor),
          spell: skillName(event, en),
          icon: spellIcon(event.spellId, event.spell),
          subject,
          status:
            lead.kind === 'interrupt'
              ? t('施法完成 · 未记录到打断', 'Missed cast · no interrupt matched')
              : lead.kind === 'spread'
                ? t('波及队友', 'Splash')
                : lead.kind === 'dispel'
                  ? t('核对驱散', 'Check dispels')
                  : lead.kind === 'position'
                    ? t('核对走位', 'Check positioning')
                    : lead.kind === 'raid'
                      ? t('团队协作', 'Coordination')
                      : t('阵亡回顾', 'Death review'),
          advice: adviceText(lead, f, en),
        }
      : undefined
  const deaths = report.packets.slice(0, 40).map((d) => ({
    at: d.death.t,
    member: r.team.findIndex((a) => a.id === d.death.dst),
    name: r.name(d.death.dst),
    spec: r.actors.get(d.death.dst)?.spec || 0,
  }))
  const attempts = groupsFor(f, all).find((group) => group.includes(f)) || [f]
  const index = attempts.indexOf(f)
  const reached = progressOf(attempts).get(f.id)
  const { who, value } = reached ? progressText(reached, en) : {}
  const pull = {
    at: index + 1,
    total: attempts.length,
    prev: attempts[index - 1]?.id,
    next: attempts[index + 1]?.id,
  }
  const recent = all
    .filter((x) => x.result === 'kill' || x.result === 'wipe' || x === f)
    .slice(0, 45)
  for (const alt of [attempts[index - 1], f, attempts[index + 1]])
    if (alt && !recent.includes(alt)) recent.push(alt)
  recent.sort((a, b) => b.started.localeCompare(a.started))
  const fights = recent.map((x) => ({
    name: fightName(x, en),
    id: x.id,
    attempt: x.started.slice(5, 10) + ' ' + x.started.slice(11, 19),
    result: x.result,
    inferred: x.inferred,
  }))
  return {
    id: f.id,
    example,
    light,
    en,
    pull,
    zone: en ? englishTerm(raidName(f)) : raidName(f),
    sceneKey: zoneArtKey(raidName(f)),
    name: fightName(f, en),
    portrait: bossIcon(f),
    duration: f.duration,
    result: f.result,
    inferred: f.inferred,
    /** The boss's health after a wipe, for example 「3.2%」. */
    reach: [who, value].filter(Boolean).join(' '),
    fights,
    team,
    mana,
    classes,
    deaths,
    deathCount: report.packets.length,
    spot,
    label,
    hint,
    totals: {
      damage: rate(total.damage),
      heal: rate([...healed.values()].reduce((sum, value) => sum + value, 0)),
      taken: total.taken,
    },
    tools: {
      interrupt: r.tools.filter(
        (x) =>
          x.kind === 'interrupt' &&
          r.team.some((a) => a.id === x.src || r.actors.get(x.src)?.owner === a.id),
      ).length,
      dispel: r.tools.filter(
        (x) =>
          x.kind === 'dispel' &&
          r.team.some((a) => a.id === x.src || r.actors.get(x.src)?.owner === a.id),
      ).length,
    },
  }
}
export type QuickData = ReturnType<typeof briefData>
