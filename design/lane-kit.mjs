// Time from left to right, for both views of the cast page: a column of names, and beside it tracks on
// which every mark stands at its second. One kind of mark has one meaning on both.
import { C, rgba, outline, row, div, t, el, grow, icon, gameIcon, segment, clock } from './kit.mjs'
import { TEAM, b } from './desk-kit.mjs'

export const SPELL = {
  快速治疗: 'spell/flashheal', 次级治疗术: 'spell/lesserheal', 治疗之触: 'spell/touch',
  回春术: 'spell/rejuvenation', 刹那洞见: 'spell/insight', 特效法力药水: 'spell/potion',
  无情推进: 'spell/advance', '演示·回响': 'spell/echo', '演示·裂地': 'spell/quake', 强力踢击: 'spell/kick',
  暗影打击: 'spell/strike',
}
/** A time of the log. The second is what is read, the fraction only orders two events within it. */
export const stamp = (s, places = 3, tone = 'faint') => row({ flex: 'none' }, [
  t(clock(s)),
  t('.' + (s % 1).toFixed(places).slice(2), 11, 'faint'),
])
export const upright = (extra = {}) => div({
  width: 1, alignSelf: 'stretch', background: C.hair, flex: 'none', ...extra,
})
/** The line both views begin with: which view, then what to choose in it. */
export const toolbar = (view, controls, right) => row({ gap: 10, height: 28 }, [
  segment(['个人 / 首领施法', '断疗排查'].map((label) => [label, label === view]), { height: 24 }),
  div({ width: 1, height: 16, background: C.line, margin: '0 2px' }),
  controls,
  grow(),
  right,
])
/** Over the time in which somebody is dead. */
const DEAD = 'repeating-linear-gradient(135deg,' + rgba(C.red, 0.09) + ' 0 6px,transparent 6px 12px)'

/**
 * The lanes of a stretch of the fight. from, to: its seconds. step: seconds between two lines.
 * names: the width of the column on the left.
 */
export function lanes({ from, to, step, names }) {
  const x = (s) => (((s - from) / (to - from)) * 100).toFixed(2) + '%'
  const w = (seconds) => ((seconds / (to - from)) * 100).toFixed(2) + '%'
  const beside = (s, px) => 'calc(' + x(s) + ' ' + (px < 0 ? '- ' + -px : '+ ' + px) + 'px)'
  const at = (left, extra, children) => div({ position: 'absolute', left, ...extra }, children)
  const ticks = Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)
  return {
    x,
    w,
    beside,
    has: (s) => s >= from && s <= to,
    axis: () => div({ position: 'relative', height: 20, marginLeft: names }, ticks.map((s, i) =>
      t(clock(s), 11, 'faint', {
        position: 'absolute',
        top: 2,
        ...(i === ticks.length - 1 ? { right: 0 } : { left: x(s), transform: i > 0 && 'translateX(-50%)' }),
      }))),
    /** The word over a group of lanes. */
    heading: (text) => row({ height: 22 }, b(text, 11, 'faint')),
    lane: (label, marks, height = 26) => row({ height }, [
      row({ width: names, boxSizing: 'border-box', flex: 'none', gap: 8, paddingRight: 12 }, label),
      div({ position: 'relative', flex: '1 1 0', height, boxShadow: 'inset 0 -1px 0 ' + C.hair }, marks),
    ]),
    /**
     * Something that happened in one moment. hollow: it did nothing here, or not for the one who is looked
     * at.
     */
    mark: (s, tone, { hollow, w: width = 3, top = 6, h = 14, ring } = {}) => at(beside(s, -width / 2), {
      top,
      width,
      height: h,
      boxSizing: 'border-box',
      borderRadius: 1,
      background: !hollow && tone,
      border: hollow && '1px solid ' + tone,
      boxShadow: ring && '0 0 0 2px ' + C.panel + ',0 0 0 3px ' + C.accent,
    }),
    /** A cast of the boss, as long as it took. */
    cast: (start, end, tone = C.gold) => at(x(start), {
      top: 6, width: 'max(' + w(end - start) + ',5px)', height: 14, borderRadius: 2, background: tone,
    }),
    /** An ability of the boss without a cast. */
    strike: (s, tone = C.gold) => at(beside(s, -5), {
      top: 8, width: 9, height: 9, borderRadius: 1, background: tone, transform: 'rotate(45deg)',
    }),
    /** For whom a cast was: the class says enough beside a mark. */
    target: (s, name) => at(beside(s, 5), { top: 6, opacity: 0.9 }, gameIcon('class/' + TEAM[name], 14)),
    dead: (s) => at(x(s), { right: 0, top: 0, bottom: 0, background: DEAD }),
    /** Over all lanes: a line at every step and a dashed one at a death. */
    over: (death, flag) => at(names, { right: 0, top: 0, bottom: 0, pointerEvents: 'none' }, [
      ticks.slice(1, -1).map((s) => at(x(s), {
        top: 0, bottom: 0, width: 1, background: rgba(C.text, 0.05),
      })),
      at(x(death), { top: 0, bottom: 0, borderLeft: '1px dashed ' + rgba(C.red, 0.75) }),
      flag,
    ]),
  }
}

// ---- the legend: each mark as it is drawn on a track ----
export const key = (mark, text) => row({ gap: 6, flex: 'none' }, [mark, t(text, 12, 'muted')])
export const KEY = {
  mark: (tone, hollow, width = 3) => div({
    width, height: 12, boxSizing: 'border-box', borderRadius: 1, background: !hollow && tone,
    border: hollow && '1px solid ' + tone,
  }),
  cast: div({ width: 10, height: 12, borderRadius: 2, background: C.gold }),
  strike: (tone) => div({
    width: 8, height: 8, margin: '0 2px', borderRadius: 1, background: tone, transform: 'rotate(45deg)',
  }),
  death: div({ width: 14, borderTop: '1px dashed ' + rgba(C.red, 0.75) }),
  dead: div({ width: 14, height: 12, borderRadius: 2, background: DEAD, boxShadow: outline(C.hair) }),
}
/** The name of a spell on its lane and how often it was seen in the stretch. */
export const spellName = (name, count, tone = 'text') => [
  gameIcon(SPELL[name], 18), t(name, 13, tone), grow(), t(count, 12, 'faint'),
]
export const link = (text) => el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 12, color: C.accent, flex: 'none',
}, [text, icon('chevron-right', 12, 'accent')], 'type="button"')
