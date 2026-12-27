// Addon · the deaths: when in the fight, in which order, and the last seconds of the chosen member
// as the client's own recap tells them.
import {
  C, ELIDE, lines, rgba, outline, hairline, row, col, div, t, el, grow, icon, clock, full, short,
} from '../kit.mjs'
import {
  WINDOW, INNER, PAD, SPELL, addonWindow, deathLine, dot, fightHead, gameIcon, ink, link, me, send, table,
  tint, verdict,
} from '../addon-kit.mjs'
import { ADVICE, attempts, cluster, deaths, fights, pull, recap, size } from '../addon-data.mjs'

const chosen = deaths[0]
/** Text stands so far inside the strip, the list and the card. */
const INSET = 12
const LIST = 388, GAP = 12

// ---- the verdict, and beside it the fight as a line in the room that is left ----
const strip = row({
  margin: '10px ' + PAD + 'px 0', height: 42, borderRadius: 4, padding: '0 ' + INSET + 'px 0 14px', gap: 12,
  flex: 'none', ...tint('red'),
}, [
  row({ gap: 6, flex: 'none' }, [icon('skull', 18, 'red', 1.8, { marginRight: 2 }), verdict(cluster)]),
  div({ width: 1, height: 22, background: rgba(C.red, 0.3), flex: 'none' }),
  row({ gap: 4, flex: '1 1 0', minWidth: 0 }, [
    t('00:00', 11, 'muted', { width: 36, flex: 'none' }),
    deathLine(deaths, pull.length, { cluster, chosen, mark: 2 }),
    t(clock(pull.length), 11, 'muted', { width: 36, textAlign: 'right', flex: 'none' }),
  ]),
])

// ---- who, in order: the first cluster in its frame, then everyone after it ----
const ROW = 26
const VISIBLE = 12
// a time, the icon and the name of a spell, 100%, and a bar for the health before the hit
const WHEN = 37, HIT = 113, SHARE = 38, GAUGE = 40
/** The last column ends so far inside a row. */
const END = 6
const person = (d, margin) => {
  const on = d === chosen
  return el('button', {
    position: 'relative', display: 'flex', alignItems: 'center', height: ROW,
    padding: '0 ' + END + 'px 0 ' + (INSET - 2) + 'px', margin, boxSizing: 'border-box', flex: 'none',
    background: on && C.pick,
  }, [
    on && div({ position: 'absolute', left: 0, top: 0, width: 2, height: ROW, background: C.accent }),
    t(d.at, 13, d.tail ? 'muted' : 'red', { width: WHEN, flex: 'none' }),
    gameIcon('class/' + d.cls, 16, { margin: '0 6px' }),
    t(d.name, 13, ink(d.cls), ELIDE),
    d.mine && me(13, { marginLeft: 6 }),
    grow(),
    row({ gap: 4, width: HIT, flex: 'none' }, [
      gameIcon(SPELL[d.spell], 14), t(d.spell, 13, 'secondary', ELIDE),
    ]),
    t(d.before + '%', 13, 'text', { width: SHARE, textAlign: 'right', flex: 'none' }),
    div({ width: GAUGE, height: 4, background: 'rgba(255,255,255,.08)', flex: 'none', marginLeft: 6 }, div({
      width: d.before + '%', height: 4, background: C.red,
    })),
  ], 'type="button"' + (on ? ' aria-current="true"' : ''))
}
const first = deaths.filter((d) => !d.tail), later = deaths.slice(first.length, VISIBLE)
const VIEW = 4 + VISIBLE * ROW + 6
const thumb = div({ position: 'relative', width: 3, background: C.hair, flex: 'none' }, div({
  width: 3, height: Math.round((VIEW * VISIBLE) / deaths.length), background: C.line,
}))
/** What did the killing. Counts only: who it was stands in the list above. */
const causes = Object.entries(deaths.reduce((all, { spell }) => ({
  ...all, [spell]: (all[spell] || 0) + 1,
}), {}))
  .sort((a, b) => b[1] - a[1])
  .slice(0, 3)
const list = col({ width: LIST, flex: 'none' }, [
  // over the columns of the rows; the thumb and the frame take the last pixels
  row({ height: 22, padding: '0 ' + (9 + 2 + END) + 'px 0 ' + INSET + 'px', flex: 'none' }, [
    t('时间', 13, 'faint', { width: WHEN + 6, flex: 'none' }),
    t('成员', 13, 'faint'),
    grow(),
    t('最后一击', 13, 'faint', { width: HIT, flex: 'none' }),
    t('受击前生命', 13, 'faint', { width: SHARE + 6 + GAUGE, flex: 'none', textAlign: 'right' }),
  ]),
  row({ gap: 6, alignItems: 'stretch', flex: 'none' }, [
    col({ flex: '1 1 0', minWidth: 0, height: VIEW }, [
      col({
        padding: 2, borderRadius: 4, flex: 'none', ...tint('red', 0.08, 0.28),
      }, first.map((d) => person(d))),
      div({ height: 6, flex: 'none' }),
      later.map((d) => person(d, '0 2px')),
    ]),
    thumb,
  ]),
  grow(),
  hairline(),
  row({ height: 30, padding: '0 ' + INSET + 'px', gap: 5, flex: 'none' }, [
    t('死因', 13, 'faint', { marginRight: 7 }),
    causes.map(([spell, count], i) => [
      i > 0 && dot(),
      row({ gap: 6 }, [gameIcon(SPELL[spell], 16), t(spell), t(count, 13, 'red')]),
    ]),
  ]),
])

// ---- the last seconds of the chosen member ----
// The health falls in steps, which the addon can build from blocks.
const events = recap.events.map((e, i) => {
  const last = recap.events[i - 1]
  return { ...e, back: last ? e.hp - (last.hp - last.hit) : 0 }
})
const after = (e) => e.fatal ? 0 : e.hp - e.hit
const share = (health) => Math.round((100 * health) / recap.pool)
const SECONDS = 6
const PLOT = INNER - LIST - GAP - INSET * 2
/** The scale has a column of its own, and behind the fall is room for the name of the last hit. */
const SCALE = 38, DEAD = 140
const LIVE = PLOT - SCALE - DEAD
/** Above the plot stands the name of the largest hit before the last. */
const LANE = 20, HIGH = 84
const FALL = SCALE + LIVE
const across = (ago) => SCALE + Math.round((1 - ago / SECONDS) * LIVE)
const level = (health) => LANE + Math.round((1 - health / recap.pool) * HIGH)
const block = (left, top, width, height, background) => div({
  position: 'absolute', left, top, width, height, background,
})
const steps = events.map((e, i) => {
  const last = events[i - 1], x = across(e.ago), top = Math.max(LANE, level(e.hp) - 1)
  const stood = last && level(after(last)), from = last && across(last.ago)
  return [
    // the level since the hit before, what was left below it, and what had come back by now
    last && [
      block(from - 1, stood + 1, x - from, LANE + HIGH - stood - 1, rgba(C.muted, 0.09)),
      block(from + 2, stood - 1, x - (e.back ? 4 : 1) - from - 2, 2, C.muted),
      e.back > 0 && block(x - 4, top, 3, stood + 1 - top, C.green),
    ],
    block(x - 1, top, 3, (e.fatal ? LANE + HIGH : level(after(e)) + 1) - top, C.red),
  ]
})
const fatal = events.find((e) => e.fatal)
const largest = events.filter((e) => !e.fatal).sort((a, b) => b.hit - a.hit)[0]
const named = (e, at) => row({ position: 'absolute', height: 18, gap: 4, ...at }, [
  gameIcon(SPELL[e.name], 14),
  t(e.name, 13, 'secondary', ELIDE),
  t(short(e.hit), 13, 'text', { flex: 'none' }),
])
const TICKS = [[6, '阵亡前 6 秒'], [4, '4 秒'], [2, '2 秒'], [0, '阵亡']]
const track = div({ position: 'relative', width: PLOT, height: LANE + HIGH + 24, flex: 'none' }, [
  block(FALL + 2, LANE, DEAD - 2, HIGH, rgba(C.red, 0.06)),
  [0, 0.5, 1].map((part) => block(
    SCALE,
    LANE + HIGH * part,
    PLOT - SCALE,
    1,
    part === 1 ? C.line : C.hair,
  )),
  [100, 50].map((part) => t(part + '%', 11, 'faint', {
    position: 'absolute', left: 0, width: SCALE - 6, textAlign: 'right',
    top: LANE + HIGH * (1 - part / 100) - 7, lineHeight: '14px',
  })),
  steps,
  // two names only: the largest hit beside its drop, and the last one where nothing is drawn any more
  block(across(largest.ago), LANE - 5, 1, level(largest.hp) - LANE + 4, rgba(C.red, 0.55)),
  named(largest, { left: across(largest.ago) + 5, top: 0 }),
  named(fatal, { left: FALL + 8, top: LANE + HIGH - 23, maxWidth: DEAD - 8 }),
  // a time is told as seconds before the fall, here as in the table
  TICKS.map(([ago, words]) => [
    block(across(ago), LANE + HIGH, 1, 4, C.line),
    t(words, 13, ago ? 'faint' : 'red', {
      position: 'absolute', left: ago === SECONDS ? 0 : across(ago), top: LANE + HIGH + 6,
      lineHeight: '18px', transform: ago !== SECONDS && 'translateX(-50%)',
    }),
  ]),
])
const COLUMNS = [
  ['阵亡前', '46px'], ['承受', 'auto'], ['数值', '52px', 'right'], ['期间治疗', '64px', 'right'],
  ['受击前生命', '73px', 'right'],
]
const card = col({
  flex: '1 1 0', minWidth: 0, background: C.panel, borderRadius: 6, boxShadow: outline(C.hair),
  padding: '12px ' + INSET + 'px',
}, [
  row({ gap: 6, height: 24, flex: 'none' }, [
    gameIcon('class/' + chosen.cls, 22, { marginRight: 2 }), t(chosen.name, 16, ink(chosen.cls)),
    chosen.mine && me(), t(chosen.at + ' 阵亡', 13, 'red', { marginLeft: 2 }), grow(),
    t('生命上限', 13, 'faint'), t(full(recap.pool), 13, 'secondary'),
  ]),
  div({ height: 8, flex: 'none' }),
  track,
  div({ height: 4, flex: 'none' }),
  table(COLUMNS, events.toReversed().map((e) => [
    t(e.ago.toFixed(1) + ' 秒', 13, e.fatal ? 'red' : 'secondary'),
    row({ gap: 6 }, [
      gameIcon(SPELL[e.name], 16),
      t(e.name, 13, 'text', ELIDE),
      e.over && t('过量 ' + e.over, 13, 'faint', { flex: 'none', marginLeft: 2 }),
    ]),
    t(full(e.hit)),
    e.back > 0 && t('+' + full(e.back), 13, 'green'),
    t(share(e.hp) + '%'),
  ]), { rowH: 27, headH: 25, pad: 0, tone: 'muted' }),
  grow(),
  // the answer to what killed most of the first cluster, and the way to the guide
  col({ gap: 4, padding: 8, borderRadius: 4, background: C.surface, flex: 'none' }, [
    row({ gap: 8, alignItems: 'flex-start' }, [
      icon('lightbulb', 15, 'gold', 2, { marginTop: 2 }),
      t(ADVICE, 13, 'text', { ...lines(2), lineHeight: '18px', flex: '1 1 0', minWidth: 0 }),
    ]),
    row({ gap: 12, justifyContent: 'flex-end' }, [send(), link('看攻略')]),
  ]),
])

const body = () => addonWindow('战报', [
  fightHead({
    facts: [
      '海加尔峰', size + ' 人', '用时 ' + clock(pull.length), pull.at, '第 ' + attempts.length + ' 次',
    ],
    place: [pull.no, fights],
    tab: '阵亡',
    deaths: deaths.length,
  }),
  strip,
  row({
    flex: '1 1 0', minHeight: 0, alignItems: 'stretch', padding: '14px ' + PAD + 'px 12px', gap: GAP,
  }, [list, card]),
])
export default [{ id: 'a6-deaths', title: '插件 · 阵亡经过', ...WINDOW, body }]
