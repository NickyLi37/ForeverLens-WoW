// Desktop, the evening: where, when and its three figures, everything on one line of time, a row for
// every boss, and beside them what the kills came to and what people died to.
import {
  C, TRACK, rgba, outline, backdrop, row, col, div, span, t, el, grow, icon, iconButton, gameIcon,
  portrait, pill, segment, bar, full, clock, table, inCell,
} from '../kit.mjs'
import { attemptMark, b, card, field, keepNames, member, desktopWindow } from '../desk-kit.mjs'

// ---- the data ----
// An evening as long as real ones are, with a boss that took fourteen attempts. The kills in the last
// raid and the four last fights are those of the app's demo, all else is invented.
const sec = (time) => time.split(':').reduce((sum, part) => sum * 60 + +part, 0)
/** An attempt: when, how many seconds, what was left of the boss in percent. */
const attempt = (result) => (at, length, left) => ({ result, at: sec(at), length, left })
const [won, lost, broken] = ['kill', 'wipe', 'partial'].map(attempt)
const RAIDS = [
  {
    name: '奥妮克希亚的巢穴',
    bosses: 1,
    trash: [['16:43:00', 42], ['16:44:40', 36]],
    rows: [
      // recorded without positions, so nobody knows how far the first attempt got
      {
        boss: 'onyxia', name: '奥妮克希亚', low: '未知', first: ['melee', '近战攻击', '2/3'], deaths: 10,
        pulls: [lost('16:46:30', 68), won('16:50:20', 156)],
      },
    ],
  },
  {
    name: '海加尔峰',
    bosses: 13,
    trash: [['16:58:40', 70], ['17:04:20', 50], ['17:09:40', 80], ['17:20:30', 55], ['17:26:00', 48]],
    rows: [
      { boss: 'bandalar', name: '班达拉尔，巅峰守卫', deaths: 0, pulls: [won('17:01:00', 102)] },
      // the log has no end of this fight, only the death of the boss
      {
        boss: 'gloom', name: '老暮暗潜伏者', deaths: 1,
        pulls: [{ ...won('17:06:20', 104), inferred: true }],
      },
      // three bosses share a fight: what is left counts over all of them
      {
        boss: 'battalion', name: '迷时军团', low: '剩 1/3', first: '无共同技能', deaths: 19,
        pulls: [lost('17:12:10', 74, 83.3), lost('17:16:20', 151, 14.7)],
      },
      { boss: 'decay', name: '腐朽古树', deaths: 0, pulls: [won('17:22:30', 116)] },
      {
        boss: 'eclipse', name: '月蚀女祭司', low: '27.4%', first: ['starfall', '星辰坠落', '2/3'],
        deaths: 10, pulls: [lost('17:28:00', 98, 27.4), won('17:32:40', 110)],
      },
    ],
  },
  {
    name: '深穴',
    bosses: 9,
    trash: [
      ['17:42:50', 65], ['17:48:10', 52], ['17:53:10', 75], ['17:58:40', 45], ['18:04:00', 60],
      ['18:09:40', 58], ['18:14:40', 84],
    ],
    rows: [
      { boss: 'chillhowl', name: '寒嚎', deaths: 0, pulls: [won('17:45:00', 104)] },
      { boss: 'tangleclaw', name: '长者纠爪', deaths: 1, pulls: [won('17:50:10', 94)] },
      { boss: 'khalith', name: '恐网者卡利斯', deaths: 0, pulls: [won('17:55:30', 100)] },
      { boss: 'well', name: '悲伤之井', deaths: 1, pulls: [won('18:00:30', 122)] },
      { boss: 'amethrax', name: '阿梅斯拉克斯', deaths: 0, pulls: [won('18:06:10', 124)] },
      { boss: 'sayaad', name: '萨亚德的折磨', deaths: 1, pulls: [won('18:11:40', 92)] },
      {
        boss: 'sonya',
        name: '索尼娅·暗影之谷',
        low: '14.0%',
        first: ['melee', '近战攻击', '4/4'],
        deaths: 119,
        pulls: [
          lost('18:17:30', 62, 88),
          lost('18:21:20', 125, 71),
          lost('18:26:10', 108, 74),
          lost('18:30:50', 172, 55),
          lost('18:36:30', 160, 58),
          lost('18:42:00', 200, 41),
          // the game of the recorder closed during this one, and seven minutes are missing after it
          broken('18:48:10', 110, 52),
          lost('18:58:30', 185, 37),
          lost('19:04:30', 211, 29),
          lost('19:14:30', 192, 31),
          lost('19:21:00', 228, 22),
          lost('19:28:10', 232, 18.5),
          lost('19:37:26', 194, 14),
          won('19:41:40', 184),
        ],
      },
      {
        boss: 'dellynar', name: '德利纳尔·歌木', low: '50.0%', first: ['advance', '无情推进', '3/4'],
        deaths: 11, pulls: [lost('19:45:44', 50, 50), won('19:47:34', 96)],
      },
    ],
  },
]
const MISSING = [sec('18:50:00'), sec('18:57:00')]
const PAUSE = [sec('17:34:30'), sec('17:42:50')]
const PARTS = [
  ['首领战', '1 小时 9 分', 37],
  ['小怪', '13 分钟', 7],
  ['脱战', '1 小时 37 分', 52],
  ['无记录', '7 分钟', 4],
]
/** The last hits of all deaths: before half of the raid lay dead, and after. */
const CAUSES = [
  ['melee', '近战攻击', 21, 37],
  ['barrage', '暗影弹幕', 32, 14],
  ['orb', '暗影法球', 15, 12],
  ['advance', '无情推进', 4, 3],
  ['starfall', '星辰坠落', 3, 3],
  ['', '其他', 17, 12],
]
/**
 * Damage, of it to bosses, healing with shields, consumables used: over the eight kills of the last
 * raid.
 */
const MEMBERS = {
  '暗鸦-无声': [623765, 601353, 0, 0], '冬梨-不加冰': [564210, 549899, 0, 8],
  '风栖-长弓': [481144, 463361, 0, 0], '弥光-远行者': [432370, 418767, 0, 0],
  '浅海-盐汽水': [305793, 293688, 0, 0], '弦月-照山河': [276199, 276199, 0, 0],
  '北辰-铁砧': [195215, 188971, 508, 8], '星砂-猫薄荷': [158258, 149542, 0, 0],
  '祈风-铃兰': [0, 0, 349982, 8], '松果-橡木': [0, 0, 119915, 8],
}
const KILLS = 8
const isKill = ({ result }) => result === 'kill'
const bosses = RAIDS.flatMap((raid) => raid.rows)
const pulls = bosses.flatMap((boss) => boss.pulls)
const deaths = bosses.reduce((sum, boss) => sum + boss.deaths, 0)

// ---- the head ----
// The arrows are there when the log holds several evenings.
const figure = (caption, parts) => col({ gap: 2 }, [
  row({ gap: 4, alignItems: 'baseline' }, parts.map(([text, tone]) =>
    (typeof text === 'number'
      ? t(text, 26, tone, { fontWeight: 700, lineHeight: 1.1 })
      : t(text, 13, 'muted')))),
  t(caption, 12, 'muted'),
])
/** On this page the edge of a card takes no room. */
const sheet = (children, extra = {}) => card(children, { border: 0, boxShadow: outline(C.hair), ...extra })
const over = (alpha) => ({ background: rgba(C.ground, alpha), boxShadow: outline() })
const head = sheet([
  backdrop('scene/deeps', { left: 'auto', right: 0, width: '62%', opacity: 0.7 }),
  div({
    position: 'absolute',
    inset: 0,
    background: 'linear-gradient(90deg,#1b1b1f 38%,rgba(27,27,31,.82) 62%,rgba(27,27,31,.5))',
    boxShadow: outline(C.hair),
    borderRadius: 6,
  }),
  row({ position: 'relative', minHeight: 112, boxSizing: 'border-box', padding: '16px 24px', gap: 28 }, [
    col({ gap: 4, flex: '1 1 0' }, [
      b(RAIDS.map((raid) => raid.name).join(' · '), 12, 'secondary'),
      row({ gap: 12 }, [
        t('1 月 3 日 周六', 26, 'text', { fontWeight: 700, lineHeight: 1.15 }),
        row({ gap: 4 }, [
          iconButton('chevron-left', '上一次活动', 28, 'secondary', over(0.7)),
          iconButton('chevron-right', '下一次活动', 28, C.line, over(0.7)),
        ]),
      ]),
      row({ gap: 6 }, [icon('clock', 14, 'muted'), t('16:43–19:49', 13, 'secondary')]),
    ]),
    row({ gap: 36 }, [
      figure('击杀首领', [
        [bosses.filter((boss) => boss.pulls.some(isKill)).length, 'green'],
        ['/ ' + RAIDS.reduce((sum, raid) => sum + raid.bosses, 0)],
      ]),
      figure('有效开怪', [[pulls.length], ['次']]),
      figure('全程', [[3], ['小时'], [6], ['分']]),
    ]),
    el('button', {
      display: 'inline-flex', alignItems: 'center', gap: 8, height: 34, padding: '0 14px', borderRadius: 4,
      fontSize: 13, fontWeight: 650, ...over(0.7),
    }, [icon('clipboard-copy', 15, 'secondary'), '复制文字'], 'type="button"'),
  ]),
], { position: 'relative', overflow: 'hidden' })

// ---- the line of time ----
const START = sec('16:43:00')
const END = sec('19:49:10')
const WIDTH = 1115
const share = (seconds) => ((seconds / (END - START)) * 100).toFixed(3) + '%'
const wide = (seconds) => (seconds / (END - START)) * WIDTH
/** From one moment to another, on the line. */
const place = (from, to, extra, children) => div({
  position: 'absolute', left: share(from - START), width: share(to - from), ...extra,
}, children)
const end = (pull) => pull.at + pull.length
const TRASH = rgba(C.muted, 0.5)
const HATCH = {
  borderRadius: 2,
  background: 'repeating-linear-gradient(-50deg,' + rgba(C.muted, 0.55) + ' 0 1px,transparent 1px 5px)',
  boxShadow: outline(rgba(C.muted, 0.3)),
}
/**
 * A name stands over its fights where there is room for it. A Chinese character is as wide as it is
 * high.
 */
const fits = (name, from, to, beside) => wide(to - from) >= name.length * 11 + beside
const raidName = (raid) => {
  const [from, to] = [sec(raid.trash[0][0]), end(raid.rows.at(-1).pulls.at(-1))]
  return fits(raid.name, from, to, 28) && place(from, to, {
    top: 8, height: 7, boxSizing: 'border-box', border: '1px solid ' + C.line, borderBottom: 0,
    borderRadius: '2px 2px 0 0',
  }, t(raid.name, 11, 'muted', {
    position: 'absolute', left: 8, top: -9, padding: '0 6px', background: C.panel, lineHeight: '16px',
    whiteSpace: 'nowrap',
  }))
}
/** A line holds the attempts at one boss together. */
const run = ({ boss, name, pulls: own }) => {
  const [from, to] = [own[0].at, end(own.at(-1))]
  return place(from, to, { top: 0, bottom: 0 }, [
    wide(to - from) >= 28 && row({ gap: 8 }, [
      portrait('boss/' + boss, 22),
      fits(name, from, to, 46) && t(name, 11, 'secondary', { whiteSpace: 'nowrap' }),
    ]),
    own.length > 1 && div({
      position: 'absolute', left: 0, right: 0, bottom: 4, height: 2, background: C.line,
    }),
  ])
}
const pointed = pulls.find((pull) => pull.left === 14)
const tick = (time, i, all) => {
  const edge = i === 0
    ? { left: 0 }
    : i === all.length - 1 ? { right: 0 } : { left: share(time - START), transform: 'translateX(-50%)' }
  return [
    div({ position: 'absolute', top: 3, width: 1, height: 4, background: C.line, ...edge }),
    t(clock(time / 60), 11, 'faint', { position: 'absolute', top: 9, lineHeight: '14px', ...edge }),
  ]
}
const lane = div({ position: 'relative', margin: '12px 20px 16px' }, [
  div({ position: 'relative', height: 22 }, RAIDS.map(raidName)),
  div({ position: 'relative', height: 31 }, bosses.map(run)),
  div({ position: 'relative', height: 35 }, [
    div({ position: 'absolute', inset: '3px 0 0', borderRadius: 4, background: 'rgba(255,255,255,.035)' }),
    place(...MISSING, { top: 3, bottom: 0, ...HATCH }),
    RAIDS
      .flatMap((raid) => raid.trash)
      .map(([at, length]) => place(sec(at), sec(at) + length, {
        minWidth: 3, bottom: 0, height: 8, borderRadius: 2, background: TRASH,
      })),
    // the longest time without a fight, measured where it lies
    place(...PAUSE, {
      top: 15,
      height: 9,
      boxSizing: 'border-box',
      border: '0 solid ' + C.faint,
      borderWidth: '0 1px',
      background: 'linear-gradient(' + C.faint + ',' + C.faint + ') center / 100% 1px no-repeat',
    }),
    pulls.map((pull) => place(pull.at, end(pull), {
      minWidth: 4,
      bottom: 0,
      borderRadius: 2,
      boxShadow: pull === pointed && '0 0 0 2px ' + C.panel + ',0 0 0 3.5px ' + C.accent,
    }, attemptMark(pull, { w: '100%', h: 32 }))),
  ]),
  div({ position: 'relative', height: 23 }, [
    START,
    ...[17, 17.5, 18, 18.5, 19, 19.5].map((hour) => hour * 3600),
    END,
  ].map(tick)),
  // the attempt under the pointer
  row({
    position: 'absolute', right: 0, bottom: 68, height: 24, padding: '0 10px', borderRadius: 4,
    background: C.raised, boxShadow: '0 0 0 1px ' + C.edge + ',0 6px 16px rgba(0,0,0,.6)',
  }, t('索尼娅·暗影之谷 · 第 13 次 · 未击杀 · 03:14 · 首领最低 14.0%（03:10）', 12)),
  div({
    position: 'absolute', left: share(pointed.at + pointed.length / 2 - START), bottom: 64, width: 7,
    height: 7, background: C.raised, boxShadow: '1px 1px 0 ' + C.edge,
    transform: 'translateX(-50%) rotate(45deg)',
  }),
])
const key = (shape, label) => row({ gap: 6 }, [
  row({ height: 15, alignItems: 'flex-end' }, shape),
  t(label, 12, 'muted'),
])
const sample = (result, label, inferred) => key(attemptMark({ result, inferred, left: 40 }, {
  w: 8, h: 12,
}), label)
/** A closed list behind a line of text. */
const fold = (label, height) => row({ height, gap: 4, marginLeft: -4, fontSize: 12, color: C.secondary }, [
  icon('chevron-right', 14, 'faint'), label,
])
const time = sheet([
  row({ padding: '16px 20px 0', gap: 24 }, [
    b('时间线', 16),
    grow(),
    PARTS.map(([label, long, percent]) => row({ gap: 6 }, [
      t(label, 12, 'muted'), b(long, 13), t(percent + '%', 12, 'muted'),
    ])),
  ]),
  row({ minHeight: 20, padding: '8px 20px 0', gap: 16 }, [
    sample('kill', '击杀'),
    sample('wipe', '未击杀'),
    sample('partial', '未结束'),
    sample('kill', '推定', true),
    key(div({ width: 8, height: 4, borderRadius: 2, background: TRASH }), '小怪'),
    key(div({ width: 12, height: 12, ...HATCH }), '无记录'),
    grow(),
    row({ gap: 6 }, [
      t('最长脱战', 12, 'muted'), b('8 分 20 秒', 13), t('· 17:34–17:42', 12, 'muted'),
      pill('换副本', 'muted'),
    ]),
  ]),
  lane,
  // pulls that were reset at once are not counted. Each can be counted again from here.
  div({ padding: '0 20px', boxShadow: 'inset 0 1px 0 ' + C.hair }, fold('疑似重置 · 已排除 2 次', 40)),
])

// ---- a table of bosses for each raid ----
const RESULT = { kill: ['check', 'green', '击杀'], wipe: ['x', 'red', '未击杀'] }
/** Twelve attempts to a line. Each opens its fight. */
const attempts = (own) => row({
  width: 180, flexWrap: 'wrap', gap: '4px 0', padding: '8px 0',
}, own.map((pull) => row({
  width: 15, height: 24, justifyContent: 'center', alignItems: 'flex-end',
}, attemptMark(pull, { w: 11, h: 21, check: true }))))
const none = () => t('—', 13, 'faint')
const bossRow = ({ boss, name, low, first, deaths: fallen, pulls: own }) => {
  const [glyph, tone, word] = RESULT[own.some(isKill) ? 'kill' : 'wipe']
  return [
    inCell([portrait('boss/' + boss, 28), b(name, 14)], { gap: 10 }),
    inCell([icon(glyph, 14, tone, 2.4), b(word + (own[0].inferred ? '（推定）' : ''), 12, tone)], {
      gap: 4,
    }),
    inCell([t(own.length + ' 次', 12, 'muted', { width: 34, textAlign: 'right' }), attempts(own)], {
      gap: 10,
    }),
    !low ? none() : low === '未知' ? t(low, 13, 'muted') : b(low, 13),
    !first
      ? none()
      : typeof first === 'string'
        ? t(first, 13, 'muted')
        : inCell([
          gameIcon('spell/' + first[0], 18), t(first[1], 13, 'secondary'), t(first[2], 12, 'muted'),
        ]),
    t(fallen, 13, fallen ? 'text' : 'faint'),
    b(clock(own.reduce((sum, pull) => sum + pull.length, 0)), 13),
  ]
}
const tables = col({ flex: '1 1 0', minWidth: 0, gap: 12 }, RAIDS.map((raid) => sheet([
  row({ padding: '12px 16px 0', gap: 8 }, [
    b(raid.name, 16),
    t(raid.rows.filter((boss) => boss.pulls.some(isKill)).length + ' / ' + raid.bosses, 13, 'muted'),
  ]),
  div({ padding: '0 8px 4px' }, table([
    ['首领', 22], ['结果', 12.5], ['开怪', 30], ['最低', 8.5], ['主要死因', 15], ['阵亡', 5, 'right'],
    ['用时', 7, 'right'],
  ], raid.rows.map(bossRow), { rowH: 40, headH: 28 })),
])))

// ---- what the kills came to ----
const sum = (i) => Object.values(MEMBERS).reduce((all, figures) => all + figures[i], 0)
const FIGURES = [
  ['swords', 'red', '击杀战总伤害'],
  ['target', 'gold', '其中对首领本体'],
  ['heart-pulse', 'green', '有效治疗（含盾）', '含护盾 37,210'],
  ['flask-conical', 'power', '消耗品使用次数', '战前覆盖 · 合剂 61% · 药剂 50% · 食物 80%'],
]
/** Each figure sorts the table of the members. */
const total = ([glyph, tone, label, note], i) => col({
  minHeight: note ? 56 : 40,
  boxSizing: 'border-box',
  padding: '4px 8px',
  gap: 2,
  justifyContent: 'center',
  borderRadius: 4,
  ...(i === 0 && { background: C.accentSoft, boxShadow: outline(C.accent) }),
}, [
  row({ gap: 8 }, [
    icon(glyph, 15, tone),
    t(label, 13, 'secondary'),
    grow(),
    t(full(sum(i)), 19, 'text', { fontWeight: 700, lineHeight: 1.2 }),
  ]),
  note && t(note, 11, 'muted', { paddingLeft: 23, whiteSpace: 'nowrap' }),
])
const inRaid = RAIDS.at(-1).rows.flatMap((boss) => boss.pulls)
const totals = sheet([
  row({ padding: '10px 8px 0 16px', gap: 8 }, [
    b('击杀统计', 16),
    t(KILLS + ' 场', 13, 'muted'),
    grow(),
    row({
      height: 28, gap: 4, padding: '0 8px', borderRadius: 4, fontSize: 13, color: C.accent,
      background: C.accentSoft,
    }, ['收起明细', icon('chevron-up', 14, 'accent')]),
  ]),
  // damage of ten and of forty members is not one figure: every raid and group has its own
  row({
    height: 28, margin: '8px 16px 0', padding: '0 8px 0 10px', borderRadius: 4, background: C.surface,
    boxShadow: outline(),
  }, [t('深穴 · 10 人', 12), grow(), icon('chevron-down', 14, 'muted')]),
  segment([['仅击杀 (' + KILLS + ')', true], ['全部场次 (' + inRaid.length + ')']], {
    alignSelf: 'flex-start', margin: '8px 16px 0',
  }),
  col({ gap: 4, padding: '10px 8px 8px' }, FIGURES.map(total)),
  row({
    height: 40, padding: '0 16px', gap: 4, justifyContent: 'flex-end', boxShadow: 'inset 0 1px 0 ' + C.hair,
  }, [icon('info', 14, 'faint'), t('统计口径', 12, 'muted')]),
])

// ---- what people died to: once half of the raid lies dead, a death says little about its cause ----
const LATE = rgba(C.red, 0.42)
const most = Math.max(...CAUSES.map(([, , early, late]) => early + late))
const part = (count, tone) => div({ width: (count / most) * 100 + '%', background: tone, flex: 'none' })
const cause = ([spell, name, early, late]) => row({ gap: 12 }, [
  spell
    ? gameIcon('spell/' + spell, 26)
    : div({
      width: 26, height: 26, borderRadius: 2, display: 'grid', placeItems: 'center', background: C.surface,
      boxShadow: outline(C.hair),
    }, icon('ellipsis', 14, 'faint')),
  col({ gap: 4, flex: '1 1 0' }, [
    row({ justifyContent: 'space-between' }, [name, early + late].map((text) =>
      (spell ? b(text, 13) : t(text, 13, 'secondary')))),
    row({
      alignItems: 'stretch', gap: 1, height: 6, borderRadius: 2, overflow: 'hidden', background: TRACK,
    }, [part(early, C.red), part(late, LATE)]),
  ]),
])
const early = CAUSES.reduce((all, [, , count]) => all + count, 0)
const causes = sheet([
  row({ padding: '12px 16px 0', gap: 8, alignItems: 'baseline' }, [
    b('死因', 16), t('全部场次', 12, 'muted'), grow(), t('阵亡 ' + deaths + ' 次', 12, 'muted'),
  ]),
  row({ padding: '4px 16px 0', gap: 16 }, [
    ['收尾前', early, C.red],
    ['收尾阶段', deaths - early, LATE],
  ].map(([label, count, tone]) => row({ gap: 6 }, [
    div({ width: 10, height: 6, borderRadius: 2, background: tone }),
    t(label, 12, 'muted'),
    b(count, 12, 'secondary'),
  ]))),
  col({ flex: '1 1 auto', justifyContent: 'space-between', padding: '12px 16px 16px' }, CAUSES.map(cause)),
], { flex: '1 1 auto' })

// ---- the members, sorted by the figure that is chosen ----
const sort = (label, on) => span({
  display: 'inline-flex', alignItems: 'center', gap: 2, color: on && C.accent, fontWeight: on && 650,
}, [label, on && icon('arrow-down', 11, 'accent', 2.4)])
const quiet = (value) => t(full(value), 13, value ? 'secondary' : 'faint')
const best = Math.max(...Object.values(MEMBERS).map(([damage]) => damage))
const members = sheet([
  row({ minHeight: 48, padding: '8px 10px 0 16px', boxSizing: 'border-box', gap: 12 }, [
    row({ gap: 8 }, [
      b('击杀统计 · 成员', 16),
      t('深穴 · ' + KILLS + ' 场 · ' + Object.keys(MEMBERS).length + ' 人', 13, 'muted'),
    ]),
    field('搜索成员…', '', { width: 192, gap: 6 }),
    grow(),
    keepNames(),
    row({
      height: 28, padding: '0 12px', gap: 6, borderRadius: 4, fontSize: 12, background: C.surface,
      boxShadow: outline(),
    }, [icon('download', 14, 'secondary'), '导出 CSV']),
    iconButton('x', '收起明细', 28, 'muted'),
  ]),
  div({ padding: '0 16px' }, fold('消耗品与战前汇总 · 战中 4 种 · 战前合剂/药剂/食物 5 种', 32)),
  div({ padding: '0 8px 8px' }, table([
    ['成员', 20],
    ['场次', 8, 'right'],
    [sort('击杀战总伤害', true), 32, 'right'],
    ['场均', 10, 'right'],
    ['其中对首领本体', 10, 'right'],
    ['有效治疗（含盾）', 10, 'right'],
    ['消耗品使用次数', 10, 'right'],
  ], Object.entries(MEMBERS).map(([name, [damage, boss, healing, used]]) => [
    member(name, { face: 20, gap: 8 }),
    t(KILLS + ' / ' + KILLS, 13, 'secondary'),
    inCell([
      bar((damage / best) * 100, C.accent, 4, { width: 220 }),
      b(full(damage), 13, 'text', { width: 76, textAlign: 'right' }),
    ], { gap: 12 }),
    quiet(damage / KILLS),
    quiet(boss),
    quiet(healing),
    // opens what it was
    used
      ? span({
        color: C.secondary, textDecoration: 'underline dotted ' + C.faint, textUnderlineOffset: 4,
      }, used)
      : quiet(0),
  ]), { rowH: 34, headH: 28 })),
])

export default [
  {
    id: 'd1-night',
    title: '桌面端 · 今日总结',
    w: 1440,
    body: () => desktopWindow('今日总结', [
      head,
      time,
      row({ gap: 16, alignItems: 'stretch' }, [
        tables,
        col({ flex: '0 0 300px', gap: 12 }, [totals, causes]),
      ]),
      members,
    ], { recent: 0 }),
  },
]
