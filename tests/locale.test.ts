import { tips, evidence } from '../src/evidence.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  setFightLocale, language, theme, t, hostError, preferences, spellAlias,
} from '../src/locale.ts'
import { createParser, parseLog } from '../src/parser.ts'
import { fightName, roster, describe } from '../src/analysis.ts'
import { findEvents } from '../src/finder.ts'
import { abilityName, abilityQuery } from '../src/abilityNames.ts'
import { skillName } from '../src/reviewRules.ts'
import { briefData } from '../src/brief.ts'
import { taiwan } from '../src/clientNames.ts'
import { importProblem, logProblems, withLine } from '../src/logProblems.ts'
import type { LogEvent } from '../src/model.ts'
import { hazardLog, raidLog } from './fixture.ts'

test('切换英语与亮色相互独立，角色与原始事件名称保留', () => {
  const f = parseLog(raidLog(), 'locale.txt').fights[0]
  const a = f.actors.find((x) => x.kind === 'player')!
  a.name = '暗影箭-试验'
  const e = { ...f.events[0], spellId: 172, spell: '腐蚀术' }
  f.events = [e]
  setFightLocale(f)
  try {
    preferences(true, false)
    assert.equal(language(), true)
    assert.equal(theme(), false)
    assert.equal(t('机制复盘'), 'Review')
    assert.equal(t('暗影箭'), '暗影箭')
    assert.equal(t(a.name), a.name)
    assert.equal(t(e.spell), 'Corruption')
    const r = roster(f, false)
    for (const query of [
      { free: 'corruption' },
      { spell: 'Corruption' },
      { spell: '腐蚀术' },
      { spell: '172' },
    ])
      assert.deepEqual(findEvents(f, r, query), [e])
    preferences(false, true)
    assert.equal(theme(), true)
    assert.equal(t(e.spell), '腐蚀术')
    assert.equal(t('抓战犯'), '抓战犯')
    assert.equal(e.spell, '腐蚀术')
  } finally {
    setFightLocale()
    preferences(false, false)
  }
})

test('日志读不了的每种原因都有英文', () => {
  preferences(true, false)
  try {
    for (const text of Object.values(logProblems)) assert.match(t(text), /^[ -~’]+\.$/)
  } finally {
    preferences(false, false)
  }
})

test('英文只有一个时用单数，21、1.1 和 1,001 这类数仍用复数', () => {
  try {
    preferences(true, false)
    assert.equal(t('1 次 · 1 人'), '1 × · 1 player')
    assert.equal(t('技能 · 1 项'), 'Spell · 1 item')
    assert.equal(t('1 个来源'), '1 source')
    for (const n of ['0', '2', '21', '1.1', '1,001']) assert.equal(t(n + ' 人'), n + ' players')
    // In a page the number and its unit are two texts.
    assert.deepEqual([t(' 场', 1), t(' 条', '1'), t(' 项', 1)], [' fight', ' entry', ' item'])
    assert.deepEqual([t(' 场', 21), t(' 条'), t('阵亡记录', 1)], [' fights', ' entries', t('阵亡记录')])
    for (const what of ['阵亡', '打断', '驱散']) assert.doesNotMatch(t(what + '记录'), /[\u3400-\u9fff]/)
  } finally {
    preferences(false, false)
  }
})

test('日志是空的、缺了开头或版本不对时，说出的是各自的原因', () => {
  const problem = (text: string, file = 'locale.txt') => {
    const parser = createParser(file)
    for (const line of text.split('\r\n')) parser.push(line)
    return importProblem(file, parser.finish(), parser.progress().last > 0)
  }
  const log = raidLog()
  assert.equal(problem(log), undefined)
  assert.equal(problem(''), logProblems.blank)
  assert.equal(problem('\r\n'), logProblems.blank)
  assert.equal(problem('synthetic'), logProblems.text)
  // Whoever has the right name already is not helped by it.
  assert.equal(problem('synthetic', 'WoWCombatLog-notes.txt'), logProblems.content)
  assert.equal(problem(log.slice(log.indexOf('\n') + 1)), logProblems.headless)
  assert.equal(problem(log.replace(',22,', ',21,')), logProblems.older)
  assert.equal(problem(log.replace(',22,', ',23,')), logProblems.newer)
  assert.equal(problem(log.split('\r\n').slice(0, 2).join('\r\n')), logProblems.empty)
})

test('主进程的报错只用当前语言显示，没有英文的照原文查词典', () => {
  const both = Error('这里没有无限服 / Forever is not here.')
  const single = Error('请先配置自己的模型服务。')
  try {
    assert.equal(hostError(both), '这里没有无限服')
    preferences(true, false)
    assert.equal(hostError(both), 'Forever is not here.')
    assert.equal(hostError(single), single.message)
  } finally {
    preferences(false, false)
  }
})

test('读不了的日志各占一行，再读一次只换掉自己那行，一行不剩就收起', () => {
  const imported = { logs: 1, pulls: 2, lines: [{ file: 'a', text: logProblems.clock }] }
  const first = withLine(imported, 'b', logProblems.other)
  assert.deepEqual(first, { ...imported, lines: [...imported.lines, { file: 'b', text: logProblems.other }] })
  assert.deepEqual(withLine(first, 'b'), imported)
  assert.equal(withLine(first, 'b', logProblems.older)!.lines[1].text, logProblems.older)
  assert.equal(withLine(imported, 'a'), undefined)
  assert.deepEqual(withLine(undefined, 'b', logProblems.other)!.logs, 0)
  assert.equal(withLine(undefined, 'b'), undefined)
})

test('同名不同技能在同一次战斗出现时，避免将两者混译，切换尝试时清除映射', () => {
  const f = parseLog(raidLog(), 'locale.txt').fights[0]
  const e = { ...f.events[0], spellId: 1943, spell: '割裂' }
  f.events = [e]
  setFightLocale(f)
  try {
    assert.equal(spellAlias('割裂'), 'Rupture')
    f.events.push({ ...e, spellId: 1289141 })
    setFightLocale(f)
    assert.equal(spellAlias('割裂'), '')
    f.events.shift()
    setFightLocale(f)
    assert.equal(spellAlias('割裂'), 'Rip')
  } finally {
    setFightLocale()
  }
})

test('团灭问答仅适用于未击杀的尝试，区分提前重置与阵亡并保留匿名预览', () => {
  const [wipe, kill] = parseLog(raidLog(), 'locale.txt').fights
  assert.equal(wipe.result, 'wipe')
  assert.equal(kill.result, 'kill')
  assert.match(tips(wipe, {}, '抓战犯'), /首次阵亡/)
  assert.match(tips(wipe, {}, '这把为什么灭了？'), /首次阵亡/)
  assert.match(tips(kill, {}, '为什么灭团'), /先选择/)
  try {
    preferences(true, true)
    const name = wipe.actors.find((x) => x.kind === 'player')!
    name.name = 'LocalHero-Realm'
    const { preview, report } = evidence(wipe, {}, 'Why did we wipe? Localhero-Realm')
    assert.match(report, /First death was Player/)
    assert.ok(preview.includes(report))
    assert.ok(!/localhero/i.test(preview))
    assert.match(tips(wipe, {}, 'Who died?'), /Previous 8 seconds/)
    assert.match(tips(wipe, {}, 'Healing'), /Top 12 matching/)
    assert.match(tips({ ...wipe, events: [] }, {}, 'Why did we wipe?'), /No recorded deaths/)
    assert.match(tips(kill, {}, 'Why did we wipe?'), /not logged as a wipe/)
  } finally {
    preferences(false, false)
  }
})

test('没有来源的伤害标明环境，坠落等环境伤害按界面语言显示', () => {
  const f = parseLog(raidLog(), 'synthetic.txt').fights[0]
  const r = roster(f, true)
  const fall: LogEvent = {
    t: 1,
    kind: 'damage',
    src: '',
    dst: r.team[0].id,
    spell: 'Falling',
    amount: 5,
  }
  try {
    for (const [locale, origin, name] of [
      ['zh-CN', '环境 / 无来源', '坠落'],
      ['zh-TW', '環境 / 無來源', '墜落'],
      ['en', 'Environment / no source', 'Falling'],
    ] as const) {
      preferences(locale, false)
      assert.equal(r.origin(fall), origin)
      assert.equal(abilityName('Falling'), name)
      assert.equal(skillName(fall, locale === 'en'), name)
      assert.ok(describe(fall, r).startsWith(origin))
      // A search finds the name the lists show.
      assert.ok(abilityQuery(fall).includes(name.toLowerCase()))
    }
  } finally {
    preferences(false, false)
  }
  // Only hits have an environment behind them, and a real spell keeps its own name.
  assert.equal(r.origin({ ...fall, kind: 'heal' }), '—')
  assert.equal(r.origin({ ...fall, src: r.team[1].id }), '队员 02')
  assert.equal(abilityName('Falling', 5), 'Falling')
  assert.match(abilityQuery(fall), /falling.*坠落/)
})

test('战后速览和本地问答里的坠落按界面语言显示', () => {
  const wipe = parseLog(hazardLog(), 'synthetic.txt').fights[0]
  try {
    for (const [locale, name, why, taken] of [
      ['zh-CN', '坠落', '为什么灭团', '承伤'],
      ['zh-TW', '墜落', '为什么灭团', '承伤'],
      ['en', 'Falling', 'Why did we wipe?', 'Damage taken'],
    ] as const) {
      preferences(locale, false)
      const en = locale === 'en'
      const { verdict, deaths } = briefData(wipe, [wipe], en, false, true, false)
      assert.deepEqual([verdict?.killer?.spell, verdict?.killer?.count], [name, 3])
      assert.equal(deaths[0].hit?.spell, name)
      assert.ok(tips(wipe, {}, why).includes(en ? 'Falling was the last' : '来自「' + name + '」'))
      assert.ok(tips(wipe, {}, taken).includes(name))
      const { preview, taken: rows } = evidence(wipe, {}, taken)
      assert.equal(rows[0].name.trim(), name)
      assert.equal(preview.includes('Falling'), en)
    }
  } finally {
    preferences(false, false)
  }
})

test('总览和对比里的两种首领伤害在英文里各有名称', () => {
  try {
    preferences('en', false)
    // The overview counts what enemy shields took, the comparison leaves it out.
    const names = ['首领伤害', '首领本体伤害', '首领净伤害'].map(t)
    assert.equal(new Set(names).size, 3)
    assert.match(names[1], /health/)
  } finally {
    preferences(false, false)
  }
})

test('事件上下文逐项翻译含标点的技能名，保持原始记录不变', () => {
  const f = parseLog(raidLog(), 'synthetic.txt').fights[0]
  const cast = { ...f.events.find((x) => x.kind === 'interrupt')!, extra: '演示·回响' }
  const raw = JSON.stringify(cast)
  try {
    preferences(true, false)
    setFightLocale(f)
    assert.match(describe(cast, roster(f, true)), /Demo · Echo/)
    assert.doesNotMatch(describe(cast, roster(f, true)), /演示·回响/)
    assert.match(describe(f.events.find((x) => x.kind === 'death')!, roster(f, true)), /died$/)
  } finally {
    preferences(false, false)
    setFightLocale()
  }
  assert.equal(JSON.stringify(cast), raw)
})

test('日志来自别的语言的客户端时，复盘和各处的技能名、首领名都按界面语言写', () => {
  const [f] = parseLog(raidLog(20), 'client.txt').fights
  const cast = { ...f.events[0], kind: 'damage' as const, spellId: 1296945 }
  const names = { 'zh-CN': '无情推进', 'zh-TW': '無情進擊', en: 'Inexorable Advance' }
  const sonya = { ...f, encounter: 3490 }
  try {
    for (const locale of ['zh-CN', 'zh-TW', 'en'] as const) {
      preferences(locale, false)
      for (const spell of Object.values(names)) {
        const e = { ...cast, spell }
        assert.equal(skillName(e, locale === 'en'), names[locale])
        assert.equal(skillName(e, locale === 'en'), abilityName(e.spell, e.spellId))
        // The quick window asks for both languages at once.
        if (locale === 'en') assert.equal(skillName(e, false), names['zh-CN'])
      }
      for (const name of ['索尼娅·暗影之谷', 'Sonya Darkhallow'])
        assert.equal(
          fightName({ ...sonya, name }),
          locale === 'en' ? 'Sonya Darkhallow' : '索尼娅·暗影之谷',
        )
    }
  } finally {
    preferences(false, false)
  }
  // The game's own Taiwanese name comes from the whole Simplified one, not from its characters.
  try {
    preferences('zh-TW', false)
    for (const name of ['阿梅斯拉克斯', 'Amethrax', t('阿梅斯拉克斯')])
      assert.equal(t(fightName({ ...f, encounter: 3484, name })), taiwan.bosses[3484])
    // A sentence is translated as a whole, with the name already in it.
    for (const name of [...Object.values(taiwan.bosses), ...Object.values(taiwan.zones)])
      assert.equal(t('「' + name + '」'), '「' + name + '」')
  } finally {
    preferences(false, false)
  }
  // Trash and unknown bosses keep the name of the log.
  assert.equal(fightName({ ...sonya, result: 'pack', name: '一群小怪' }), '一群小怪')
  assert.equal(fightName({ ...f, encounter: 999999, name: '某首领' }), '某首领')
})

test('拼接的提示按整句翻译，句子之间留空格', () => {
  try {
    preferences(true, false)
    assert.equal(t(' · 包含召唤物 12K'), ' · Includes pets 12K')
    assert.equal(t('来源名称'), 'Source name')
    // The number of targets includes the one that is named.
    assert.equal(t('模拟小怪 等 3 个目标'), '模拟小怪 · 3 targets')
    const { fights } = parseLog(raidLog(), 'locale.txt')
    fights[0].name = '模拟小怪 等 3 个目标'
    const { preview } = evidence(fights[0], {}, 'What happened?')
    assert.match(preview, /模拟小怪 · 3 targets/)
    assert.doesNotMatch(preview, /等 3 个目标/)
    // Nothing translates the words of the quick window afterwards.
    const pack = { ...fights[0], result: 'pack' as const }
    const quick = briefData(pack, [pack], true, false, true, false)
    assert.deepEqual([quick.name, quick.fights[0].name], Array(2).fill('模拟小怪 · 3 targets'))
    // The assistant gets the name that the page shows.
    const boss = { ...fights[0], encounter: 3484, mapId: 3052, zone: '地深獸穴', name: '阿梅斯拉克斯' }
    const sent = (f: typeof boss) => evidence(f, {}, '?').preview
    assert.match(sent(boss), /"instance": "Barrow Deeps",\s+"boss": "Amethrax"/)
    preferences(false, false)
    const english = { ...boss, zone: 'The Barrow Deeps', name: 'Amethrax' }
    assert.match(sent(english), /"副本": "深穴",\s+"首领": "阿梅斯拉克斯"/)
  } finally {
    preferences(false, false)
  }
})
