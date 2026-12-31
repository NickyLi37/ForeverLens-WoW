import { abilityName } from './abilityNames.ts'
import { clock, kinds, describe, fightName, roster, fmt, shieldNote, summarize } from './analysis.ts'
import { raidName } from './art.ts'
import type { Fight, LogEvent } from './model.ts'
import { findEvents, type Query } from './finder.ts'
import { maskMentions } from './playerNames.ts'
import { language, t, spellAlias, englishTerm } from './locale.ts'
import { reviewFight, adviceText, tallyText } from './reviewRules.ts'
import { supplyAnswer } from './supplyReport.ts'
import { manaAnswer } from './manaAnswer.ts'
import { deathPacket } from './playerStats.ts'
import type { Roster } from './analysis.ts'

const spellName = (e: LogEvent) => abilityName(e.spell, e.spellId)
/** 「队员 10」 is not meant by a question about 「队员 100」. */
const says = (question: string, name: string) =>
  question.split(name).slice(1).some((rest) => !/^\d/.test(rest))
function wipeReport(f: Fight, r: Roster) {
  const en = language()
  if (f.result !== 'wipe')
    return en
      ? 'This pull was not logged as a wipe. Select a failed attempt first.'
      : '本场不是团灭记录，请先选择一次未击杀的尝试。'
  const { cause, lead } = reviewFight(f, r)
  if (!cause)
    return en
      ? 'No recorded deaths.'
      : '没有阵亡记录。'
  const { first, cluster, common, tally } = cause
  const lines = [
    clock(first.death.t, true) +
      ' · ' +
      (en ? 'First death was ' : '首次阵亡 · ') +
      r.name(first.death.dst),
  ]
  if (cluster.length) {
    lines.push(
      clock(cluster[0].death.t, true) +
        ' · ' +
        (en
          ? cluster.length + ' players died within 8 seconds.'
          : '8 秒内有 ' + cluster.length + ' 人阵亡。'),
    )
    if (common.length) {
      const skill = spellName(common[0])
      lines.push(
        en
          ? skill + ' was the last recorded hit on ' + common.length + ' players.'
          : common.length + ' 人阵亡前的最后一击来自「' + skill + '」。',
      )
    }
  } else lines.push(en ? 'There was no clear cluster of deaths.' : '未出现集中减员。')
  if (tally) {
    const skill = spellName(tally.hits[0])
    lines.push(tallyText(tally, en) + (en ? ' ' + skill + '.' : '「' + skill + '」。'))
  }
  if (lead && lead.kind !== 'death' && lead.deaths.length) {
    lines.push(
      clock(lead.event.t, true) +
        ' · ' +
        (en ? 'Check ' : '优先核对 ') +
        spellName(lead.event) +
        (lead.kind === 'interrupt'
          ? en
            ? ' completed without a matched interrupt.'
            : ' 漏断，未匹配到成功打断。'
          : ''),
    )
    lines.push(adviceText(lead, f, en))
  }
  return lines.filter(Boolean).join('\n')
}
const wipeQuestion = (q: string) =>
  /灭团|团灭|灭了|灭的|灭队|抓战犯|机制复盘|機制復盤|滅團|團滅|滅了|滅的|滅隊|抓戰犯|\bwip(?:e|ed|es|ing)\b/i.test(q)

export function evidence(f: Fight, q: Query, question: string, hidden = false) {
  const en = language()
  const r = roster(f, true),
    plain = roster(f, false)
  const filter = findEvents(f, hidden ? r : plain, q)
  const deaths = r.deaths.map((d) => {
    const packet = deathPacket(f, d)
    return {
      time: clock(d.t, true),
      who: r.name(d.dst),
      taken: packet.damage,
      healing: packet.heal,
      absorb: packet.absorb,
      last: packet.entries
        .filter((e) => e.kind === 'damage' || e.kind === 'heal')
        .slice(-6)
        .map(row),
    }
  })
  function row(e: LogEvent) {
    if (!en) return clock(e.t, true) + ' ' + describe(e, r)
    if (e.kind === 'death') return clock(e.t, true) + ' ' + r.name(e.dst) + ' died'
    return [
      clock(e.t, true),
      r.origin(e),
      englishTerm(kinds[e.kind]),
      englishTerm(e.spell),
      e.extra && englishTerm(e.extra),
      e.dst && r.name(e.dst) !== '—' ? '→ ' + r.name(e.dst) : '',
      e.amount != null ? fmt(e.amount) : '',
    ]
      .filter(Boolean)
      .join(' ')
  }
  const bySpell = new Map<
    string,
    { spell: string; amount: number; hits: number; max: number; time: string; players: Set<string> }
  >()
  for (const e of filter)
    if (e.taken) {
      const item = bySpell.get(e.spell) ?? {
        spell: spellName(e),
        amount: 0,
        hits: 0,
        max: 0,
        time: '',
        players: new Set<string>(),
      }
      item.amount += e.amount || 0
      item.hits++
      item.players.add(e.dst)
      if ((e.amount || 0) > item.max) {
        item.max = e.amount!
        item.time = clock(e.t, true)
      }
      bySpell.set(e.spell, item)
    }
  const hits = [...bySpell.values()]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 20)
    .map((x) => ({ ...x, players: x.players.size }))
  const { safe, mentioned } = maskMentions(question, f.actors, plain.name, r.name, en)
  const selected = f.actors.filter(
    (a) =>
      a.kind === 'player' &&
      ((!hidden && mentioned.has(a.id)) ||
        says(question, r.name(a.id)) ||
        a.id === q.credit ||
        a.id === q.who ||
        a.id === q.src ||
        a.id === q.dst),
  )
  const focus = selected.length
    ? filter.filter((e) =>
        selected.some((a) => [e.src, e.dst, e.damage, e.heal, e.taken].includes(a.id)),
      )
    : filter
  const group = (key: 'damage' | 'heal' | 'taken') => {
    const by = new Map<
      string,
      { name: string; sum: number; count: number; at: number; peak: number; shield: number }
    >()
    for (const e of focus)
      if (e[key] && (!selected.length || selected.some((a) => a.id === e[key]))) {
        const id = ' ' + (e.spellId ? '#' + e.spellId : '')
        const value = by.get(e.spell + id) ?? {
          name: spellName(e) + id,
          sum: 0,
          count: 0,
          at: e.t,
          peak: 0,
          shield: 0,
        }
        value.sum += e.amount || 0
        if (key === 'damage') value.shield += e.shield || 0
        value.count++
        if ((e.amount || 0) > value.peak) {
          value.peak = e.amount || 0
          value.at = e.t
        }
        by.set(e.spell + id, value)
      }
    return [...by.values()]
      .sort((a, b) => b.sum - a.sum)
      .slice(0, 12)
      .map((x) => ({
        name: x.name,
        sum: x.sum,
        count: x.count,
        peak: x.peak,
        ...(x.shield ? { shield: x.shield } : {}),
        time: clock(x.at, true),
      }))
  }
  const output = group('damage'),
    healing = group('heal'),
    taken = group('taken')
  const overall = summarize(f)
  const result = f.inferred ? 'kill (inferred)' : f.result
  const context = {
    副本: raidName(f),
    首领: fightName(f, false),
    时长秒: f.duration,
    结果: result,
    整场合计: overall.total,
    涉及成员整场: selected.map((a) => ({ 成员: r.name(a.id), ...overall.rows.get(a.id) })),
    筛选时间秒: [q.from || 0, q.to ?? f.duration],
    已筛选条数: filter.length,
    涉及成员匹配条数: focus.length,
    筛选内输出前12项: output,
    筛选内有效治疗前12项: healing,
    筛选内承伤前12项: taken,
    匹配承伤按技能降序: hits,
    整场阵亡前8秒: deaths.slice(0, 10),
    整场首领技能前50条: r.spells.slice(0, 50).map(row),
    打断驱散复活前30条: r.tools.slice(0, 30).map(row),
    筛选样本前35条: focus.slice(0, 35).map(row),
  }
  const report = wipeQuestion(question)
    ? wipeReport(f, r)
    : manaAnswer(f, r, q, question, selected, filter, en) || supplyAnswer(
        f,
        r,
        question,
        selected.map((a) => a.id),
        q,
        en,
      )
  const summary = en
    ? {
        instance: englishTerm(raidName(f)),
        boss: fightName(f, true),
        seconds: f.duration,
        result,
        total: overall.total,
        selectedPlayers: selected.map((a) => ({ player: r.name(a.id), ...overall.rows.get(a.id) })),
        rangeSeconds: [q.from || 0, q.to ?? f.duration],
        filtered: filter.length,
        selectedEvents: focus.length,
        topDamage: output,
        topEffectiveHealing: healing,
        topDamageTaken: taken,
        incomingBySpell: hits,
        first10DeathsWithPrior8s: deaths.slice(0, 10),
        first50BossCasts: context.整场首领技能前50条,
        first30InterruptsDispelsAndResurrections: context.打断驱散复活前30条,
        first35Matches: context.筛选样本前35条,
      }
    : context
  const preview =
    (en ? 'Question\n' : '问题：') +
    safe +
    (en
      ? '\nSelected log evidence. Long lists are truncated.\n'
      : '\n以下为本场数据，技能与事件列表按注明的条数截取。\n') +
    (report ? report + '\n' : '') +
    JSON.stringify(summary, null, 2).slice(0, 35000)
  return { preview, deaths, hits, r, output, healing, taken, selected, focus, report, row }
}
export function tips(f: Fight, q: Query, s: string, hidden = false) {
  const en = language()
  const { r, deaths, hits, output, healing, taken, selected, focus, report, row } = evidence(
    f,
    q,
    s,
    hidden,
  )
  if (report) return report
  const members = selected.map((a) => r.name(a.id)).join(en ? ', ' : '、')
  const stats = (rows: typeof output, label: string) =>
    en
      ? (members || 'Team') +
        ' · ' +
        englishTerm(label) +
        ' · Top 12 matching abilities\n' +
        (rows
          .map(
            (x) =>
              x.time +
              '  ' +
              x.name +
              '  ' +
              fmt(x.sum) +
              ' total, ' +
              x.count +
              ' events, ' +
              fmt(x.peak) +
              ' peak' +
              (x.shield ? ', ' + shieldNote(x.shield) : ''),
          )
          .join('\n') || 'No results.')
      : (members || '团队') +
        ' · 当前筛选内' +
        label +
        '（前 12 项）\n' +
        (rows
          .map(
            (x) =>
              x.time +
              '　' +
              x.name +
              '　合计 ' +
              fmt(x.sum) +
              '，' +
              x.count +
              ' 次，峰值 ' +
              fmt(x.peak) +
              (x.shield ? '，' + shieldNote(x.shield) : ''),
          )
          .join('\n') || '无匹配记录。')
  if (/死|阵亡|倒地|倒了|died|death|dead/i.test(s))
    return deaths.length
      ? deaths
          .map((d) =>
            en
              ? d.time +
                '  ' +
                d.who +
                ' died. Previous 8 seconds included ' +
                fmt(d.taken) +
                ' damage taken, ' +
                fmt(d.healing) +
                ' healing and ' +
                fmt(d.absorb) +
                ' absorbed.\n' +
                d.last.join('\n')
              : d.time +
                '　' +
                d.who +
                ' 阵亡。前 8 秒受伤 ' +
                fmt(d.taken) +
                '，获得治疗 ' +
                fmt(d.healing) +
                '，吸收 ' +
                fmt(d.absorb) +
                '。\n' +
                d.last.join('\n'),
          )
          .join('\n\n')
      : t('整场没有记录到成员阵亡。')
  if (/打断|驱散|复活|interrupt|dispel|resurrect/i.test(s))
    return (
      r.tools.map(row).join('\n') ||
      (en ? 'No interrupts, dispels or resurrections recorded.' : '没有打断、驱散或复活记录。')
    )
  if (/治疗|加血|奶量|hps|healing/i.test(s)) return stats(healing, '有效治疗')
  if (/输出|打了多少|dps|damage done/i.test(s) || (/伤害/.test(s) && !/承伤|受到|受伤/.test(s)))
    return stats(output, '伤害输出')
  if (members && /承伤|受伤|受到|damage taken/i.test(s)) return stats(taken, '承伤')
  if (/伤害|承伤|受伤|damage/i.test(s))
    return (
      hits
        .slice(0, 8)
        .map((h) =>
          en
            ? h.time +
              '  ' +
              h.spell +
              '  ' +
              fmt(h.amount) +
              ' total, ' +
              h.hits +
              ' hits on ' +
              h.players +
              ' players, ' +
              fmt(h.max) +
              ' peak.'
            : h.time +
              '　' +
              h.spell +
              ' 合计 ' +
              fmt(h.amount) +
              '，' +
              h.hits +
              ' 次命中 ' +
              h.players +
              ' 人，单次峰值 ' +
              fmt(h.max) +
              '。',
        )
        .join('\n') || t('当前筛选下没有成员承伤。')
    )
  if (!/首领|boss/i.test(s)) {
    const question = s.toLowerCase()
    const lines = focus.filter((e) =>
      [e.spell, e.extra].some(
        (name) =>
          name &&
          [name, spellAlias(name)].some((term) => term && question.includes(term.toLowerCase())),
      ),
    )
    if (lines.length)
      return (
        (en
          ? lines.length + ' matches. Showing up to 40 events.\n'
          : '在筛选范围内找到 ' + lines.length + ' 条记录，最多列出 40 条。\n') +
        lines.slice(0, 40).map(row).join('\n')
      )
    return t(
      '本地速查支持合剂、药水、符文、技能全名、阵亡、承伤、输出、治疗、首领施法和打断驱散。复杂问题可以发送给自己配置的模型。',
    )
  }
  return r.spells.slice(0, 40).map(row).join('\n') || t('没有首领施法记录。')
}
