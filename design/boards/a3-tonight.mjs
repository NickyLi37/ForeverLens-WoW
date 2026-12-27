// Addon · the fights of the evening as a page: at the left every boss with a block for each attempt,
// at the right the attempts at the chosen boss side by side and what the chosen one came to. It uses
// only what is kept without names: outcome, length, time, and the first death as time and ability.
import {
  C, ELIDE, lines, rgba, outline, hairline, row, col, div, t, el, grow, icon, inCell, clock,
} from '../kit.mjs'
import {
  WINDOW, PAD, SPELL, addonWindow, attemptBlock, button, dot, gameIcon, iconButton, link, pageHead, segment,
  table, tint, verdict,
} from '../addon-kit.mjs'
import { ADVICE, bosses, cluster, deaths, fights, others, pull, size } from '../addon-data.mjs'

const chosen = bosses[0]
const open = chosen.attempts.indexOf(pull)
const killOf = (boss) => boss.attempts.find((attempt) => attempt.killed)

// ---- the evening in three figures ----
const all = bosses.flatMap((boss) => boss.attempts)
const killed = bosses.filter(killOf).length
const minutes = Math.round(all.reduce((sum, attempt) => sum + attempt.length, 0) / 60)
const figure = (label, value, tone, unit) => row({ gap: 5, alignItems: 'baseline' }, [
  t(label, 13, 'muted'), t(value, 19, tone), unit && t(unit, 13, 'muted'),
])
const summary = row({ height: 22, flex: 'none', margin: '12px ' + PAD + 'px 14px', gap: 24 }, [
  row({ gap: 8, alignItems: 'baseline' }, [
    t('首领', 13, 'muted'),
    figure('已击杀', killed, 'green'),
    dot(),
    figure('未击杀', bosses.length - killed, 'red'),
  ]),
  figure('开怪', all.length, 'text', '次'),
  figure('首领战', minutes, 'text', '分钟'),
  grow(),
  row({ gap: 8, flex: 'none' }, [
    iconButton('refresh-cw', '刷新统计', 22),
    segment([['全部', true], ['只看首领'], ['只看未击杀']], { height: 22 }),
  ]),
])

// ---- the bosses, newest first ----
// One block for each attempt, the oldest at the left. Beyond twelve the older ones are counted. A
// block opens its own attempt.
const BLOCKS = 12
const block = (attempt, number) => el('button', {
  position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18,
  height: 22, flex: 'none',
}, [
  attemptBlock(attempt.killed),
  // the attempt that is open at the right
  attempt === pull && div({
    position: 'absolute', left: 2, top: 20, width: 14, height: 2, background: C.text,
  }),
], 'type="button" aria-label="第 ' + number + ' 次 · ' + (attempt.killed ? '击杀' : '未击杀') + ' · ' +
  clock(attempt.length) + '"')
const blocks = (list) => {
  const hidden = Math.max(0, list.length - BLOCKS)
  return row({ marginLeft: -2, flex: 'none' }, [
    hidden > 0 && t('+' + hidden, 11, 'muted', { width: 24, boxSizing: 'border-box', paddingLeft: 2 }),
    list.slice(hidden).map((attempt, i) => block(attempt, hidden + i + 1)),
  ])
}
const outcome = (kill) =>
  kill
    ? row({ gap: 5, flex: 'none' }, [
      icon('check', 12, 'green', 2.4, { marginRight: -1 }), t('击杀', 13, 'green'),
      t(clock(kill.length), 13, 'secondary'),
    ])
    : t('未击杀', 13, 'red', { flex: 'none' })
const bossRow = (boss) => row({
  height: 56, marginBottom: 2, flex: 'none', padding: '0 10px', gap: 10, borderRadius: 4,
  background: boss === chosen && C.pick, boxShadow: boss === chosen && outline(rgba(C.accent, 0.45)),
}, [
  gameIcon(boss.key, 38),
  col({ flex: '1 1 0', minWidth: 0 }, [
    el('button', { display: 'flex', alignItems: 'center', gap: 10, height: 22, width: '100%' }, [
      t(boss.name, 14, 'text', ELIDE), grow(), outcome(killOf(boss)),
    ], 'type="button"' + (boss === chosen ? ' aria-current="true"' : '')),
    row({ height: 22, gap: 10 }, [
      blocks(boss.attempts),
      grow(),
      t('开怪 ' + boss.attempts.length + ' 次', 13, 'muted', { flex: 'none' }),
    ]),
  ]),
  icon('chevron-right', 14, boss === chosen ? 'accent' : 'faint'),
])
/** Whatever is not about a boss is folded into one row at the end. */
const rest = el('button', {
  display: 'flex', alignItems: 'center', gap: 10, height: 40, flex: 'none', padding: '0 10px',
  width: '100%', boxSizing: 'border-box',
}, [
  div({ width: 38, display: 'flex', justifyContent: 'center', flex: 'none' }, icon('swords', 16, 'faint')),
  t('小怪与其他战斗 · ' + others + ' 场', 13, 'secondary'),
  grow(),
  icon('chevron-right', 14, 'faint'),
], 'type="button" aria-expanded="false"')
const list = col({ width: 412, flex: 'none' }, [
  col({ flex: '1 1 0', minHeight: 0, overflow: 'hidden' }, [bosses.map(bossRow), rest]),
  hairline({ margin: '0 10px 4px' }),
  row({ height: 28, flex: 'none', padding: '0 10px' }, [
    t('共 ' + fights + ' 场', 13, 'muted'), grow(), link('看示例战报'),
  ]),
])

// ---- the chosen boss: every attempt, the newest on top, then what the open one came to ----
// each as wide as its widest word
const COLUMNS = [
  ['次', '34px'], ['时间', '47px'], ['结果', '55px'], ['用时', '49px'], ['集中减员', '60px'], ['最先阵亡', 'auto'],
]
const attemptRow = (attempt, i) => [
  el('button', {
    display: 'inline-flex', alignItems: 'center', height: 22, minWidth: 14, fontSize: 13,
    color: i !== open && C.muted,
  }, i + 1, 'type="button" aria-label="第 ' + (i + 1) + ' 次" aria-pressed="' + (i === open) + '"'),
  t(attempt.at, 13, 'muted'),
  t('未击杀', 13, 'red'),
  t(clock(attempt.length), 13, 'secondary'),
  t(clock(attempt.fell), 13),
  inCell([
    t(attempt.first[0], 13, 'secondary'), dot(), gameIcon(SPELL[attempt.first[1]], 14, { marginLeft: -1 }),
    t(attempt.first[1], 13, 'secondary', { marginLeft: -1 }),
  ]),
]
// the text of the box begins and ends where the text of the table above it does
const answer = col({ padding: '9px 20px 12px', borderRadius: 4, flex: 'none', ...tint('red') }, [
  row({ height: 18 }, [
    t('第 ' + (open + 1) + ' 次  ·  ' + pull.at, 13, 'muted', { whiteSpace: 'pre' }),
    grow(),
    t('共阵亡 ' + deaths.length + ' 次', 13, 'muted'),
  ]),
  row({ gap: 6, height: 20, margin: '3px 0 2px' }, verdict(cluster)),
  t(ADVICE, 13, 'secondary', { ...lines(2), lineHeight: '16px' }),
])
const detail = col({ flex: '1 1 0', minWidth: 0, gap: 10 }, [
  col({
    flex: '1 1 0', minHeight: 0, background: C.panel, borderRadius: 6, boxShadow: outline(C.hair),
    padding: 12, overflow: 'hidden',
  }, [
    row({ height: 24, flex: 'none', padding: '0 8px', marginBottom: 6 }, t(chosen.name, 16)),
    table(COLUMNS, chosen.attempts.map(attemptRow).reverse(), {
      rowH: 35, headH: 27, tone: 'muted', selected: chosen.attempts.length - 1 - open,
    }),
  ]),
  answer,
  row({ gap: 8, flex: 'none' }, [
    button('查看第 ' + (open + 1) + ' 次的战报', 'primary', { flex: '1 1 0' }),
    button('看阵亡经过'),
  ]),
])

const body = () => addonWindow('列表', [
  pageHead('战斗列表', '12 月 26 日 周六 · 海加尔峰 · ' + size + ' 人'),
  summary,
  row({
    flex: '1 1 0', minHeight: 0, alignItems: 'stretch', padding: '0 ' + PAD + 'px 14px 6px', gap: 14,
  }, [list, detail]),
], { recent: { boss: chosen.key, tone: 'red' } })
export default [{ id: 'a3-tonight', title: '插件 · 战斗列表（今晚战况）', ...WINDOW, body }]
