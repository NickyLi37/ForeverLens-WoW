// The window of the addon and the parts only the addon has. The game client draws one typeface in
// one weight, no text under 11 and Chinese from 13, and no blur. So weight never carries a meaning
// here: size, colour and place do. Pictures, tags, bars and lines are square. Buttons and boxes have
// their corners from a texture.
import {
  C, CLASS, ELIDE, PAGE, rgba, outline, row, col, div, t, el, grow, icon, img, backdrop, bar, brandMark, pill,
  button as controlButton, iconButton as pictureButton, segment as wordSegment, table as figureTable,
} from './kit.mjs'

export const WINDOW = { w: 904, h: 568 }
/** From the rail and from the right edge to everything on a page. */
export const PAD = 16
const RAIL = 52
/** Room for the content of a page. */
export const INNER = WINDOW.w - RAIL - PAD * 2
/** The colour of a name. Two class colours of the game are too dark to read on the panels. */
export const ink = (cls) => ({ SHAMAN: '#4b9cf5', WARLOCK: '#8f90f0' })[cls] || CLASS[cls]

/** A picture of the game: square, with a line of one pixel inside its size. */
export const gameIcon = (key, size = 16, extra = {}) => img(key, size, size, {
  borderRadius: 0, outline: '1px solid ' + C.line, outlineOffset: -1, ...extra,
})

/**
 * A member in a ranking: rank, class icon, name, a bar in the class colour and the figures, each as
 * [text, width]. edge: where the figures begin. All bars of a list begin in one line, behind half of the
 * room before the figures, and nothing is written on them. pct: the bar's share of its track.
 */
export const memberRow = ({ rank = '', cls, name, mark, pct, cells, edge, gap = 6, h = 20 }) => {
  const room = edge - 56, names = Math.max(52, Math.floor(room * 0.52))
  return row({ height: h }, [
    t(rank, 11, 'faint', { width: 15, marginRight: 7, textAlign: 'right', flex: 'none' }),
    gameIcon('class/' + cls, 16, { marginRight: 6 }),
    row({ width: names, gap: 6, marginRight: 6, flex: 'none' }, [t(name, 13, 'text', ELIDE), mark]),
    bar(pct, CLASS[cls], 5, { width: room - names, borderRadius: 0, marginRight: 6, flex: 'none' }),
    cells.map(([text, width], i) => t(text, 13, i === cells.length - 1 ? 'text' : 'muted', {
      width, marginLeft: i > 0 && gap, textAlign: 'right', flex: 'none',
    })),
  ])
}

// ---- the shared parts, with the type of the game ----
const TYPE = { fontSize: 13, fontWeight: 400 }
export const button = (label, look, extra, lead) => controlButton(label, look, { ...TYPE, ...extra }, lead)
export const iconButton = (name, label, size = 24, tone = 'secondary', extra = {}) =>
  pictureButton(name, label, size, tone, { glyph: size - 8, ...extra })
/** The style of a button inside a row or a strip. */
export const SMALL = { height: 22, padding: '0 8px' }
export const segment = (items, extra, cell) => wordSegment(items, {
  height: 26, boxSizing: 'border-box', padding: 1, gap: 0, alignItems: 'stretch', ...extra,
}, { ...TYPE, height: false, padding: '0 8px', borderRadius: 4, ...cell }, { background: rgba(C.text, 0.07) })
export const table = (columns, rows, options) => figureTable(columns, rows, { heads: 13, ...options })
export const tag = (text, tone, extra) => pill(text, tone, {
  ...TYPE, height: 20, borderRadius: 0, ...extra,
})
/** The word behind the player's own name. */
export const me = (size = 13, extra = {}) => t('我', size, 'gold', { flex: 'none', ...extra })
/** A quiet way to another place: words in the accent and a chevron. */
export const link = (text, extra = {}) => el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 5, height: 22, paddingRight: 1, fontSize: 13,
  color: C.accent, whiteSpace: 'nowrap', flex: 'none', ...extra,
}, [text, icon('chevron-right', 10, 'accent')], 'type="button"')
export const stateDot = (tone) => div({
  width: 6, height: 6, borderRadius: 3, background: C[tone], flex: 'none',
})
export const iconBlock = (name, size = 28, tone = 'accent') => div({
  width: size, height: size, borderRadius: 4, background: C.surface, display: 'flex', alignItems: 'center',
  justifyContent: 'center', flex: 'none',
}, icon(name, Math.round(size / 2) + 1, tone, 1.8))
/** A switch. Off is a solid track as well, so that both states read as a control. */
export const toggle = (on) => div({
  position: 'relative', width: 30, height: 16, borderRadius: 4, flex: 'none',
  background: on ? C.accent : C.line,
}, div({
  position: 'absolute', top: 2, left: on ? 16 : 2, width: 12, height: 12, borderRadius: 2,
  background: on ? C.onAccent : C.muted,
}))
/** The ground and the outline of a box that states a finding. */
export const tint = (tone, fill = 0.13, edge = 0.32) => ({
  background: rgba(C[tone], fill), boxShadow: outline(rgba(C[tone], edge)),
})
/** An outline over the content, so that a picture or a line that runs to the edge never breaks it. */
export const ring = (tone = C.hair) => div({
  position: 'absolute', inset: 0, borderRadius: 6, boxShadow: outline(tone), pointerEvents: 'none',
})
/** What lies over a page: a pop-over or the glance card. */
export const POPOVER = {
  borderRadius: 6, background: C.panel, boxShadow: outline(C.edge) + ', 0 18px 44px rgba(0,0,0,.55)',
  overflow: 'hidden',
}
/** A piece of the addon that stands on its own. */
export const sheet = (style, children, attributes) => col({
  position: 'relative', boxSizing: 'border-box', ...PAGE, ...style,
}, children, attributes)

// ---- the window ----
const ENTRIES = [
  ['list', '列表'],
  ['swords', '战报'],
  null,
  ['library', '攻略'],
  ['package', '掉落'],
  null,
  ['crown', '配装'],
  ['network', '天赋'],
]
/**
 * The rail: the current page has a filled ground and a line at the edge of the window, an open
 * pop-over an outline. Only one entry looks current. recent leads back to the fight of the report
 * from the pages that show something else, with its outcome as a dot.
 */
function rail(active, open, recent) {
  const entry = ([name, label]) => {
    const on = label === active, up = label === open
    return el('button', {
      position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 3, width: 44, height: 44, borderRadius: 4,
      background: on ? C.pick : up && C.surface, boxShadow: up && outline(),
      color: on || up ? C.text : C.muted,
    }, [
      on && div({
        position: 'absolute', left: -4, top: 9, bottom: 9, width: 2, background: C.accent,
      }),
      icon(name, 18, on ? 'accent' : up ? 'text' : 'muted', 1.8),
      t(label, 13, on || up ? 'text' : 'muted', { lineHeight: 1 }),
    ], 'type="button"' + (on ? ' aria-current="page"' : '') + (up ? ' aria-expanded="true"' : ''))
  }
  return col({
    width: RAIL, flex: 'none', alignItems: 'center', background: C.rail,
    boxShadow: 'inset -1px 0 0 ' + C.hair, padding: '12px 0 8px', gap: 2,
  }, [
    div({ height: 30, display: 'flex', alignItems: 'center' }, brandMark(30)),
    div({ height: 6 }),
    ENTRIES.map((item) =>
      item ? entry(item) : div({ width: 24, height: 1, background: C.line, margin: '4px 0' })),
    grow(),
    recent && el('button', { position: 'relative', width: 32, height: 32, marginBottom: 6 }, [
      gameIcon(recent.boss, 32),
      div({
        position: 'absolute', right: -3, bottom: -3, width: 9, height: 9, borderRadius: 5,
        background: C[recent.tone], boxShadow: '0 0 0 2px ' + C.rail,
      }),
    ], 'type="button" aria-label="回到这场战报"'),
    entry(['file-text', '日志']),
    entry(['sliders-horizontal', '设置']),
  ])
}
/** The window with a page to the right of the rail. open: the entry whose pop-over lies over it. */
export const addonWindow = (active, page, { open, recent } = {}) => sheet({
  width: WINDOW.w, height: WINDOW.h, flexDirection: 'row', background: C.ground, boxShadow: outline(),
  borderRadius: 6, overflow: 'hidden',
}, [rail(active, open, recent), col({ flex: '1 1 0', minWidth: 0, position: 'relative' }, page)])

/** Whether a log is written, in one word. It opens the pop-over about the log. */
export const logState = ([word, tone]) => el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 6, height: 22, padding: '0 8px', borderRadius: 11,
  background: C.ground, boxShadow: outline(tone === 'muted' ? C.line : rgba(C[tone], 0.45)), color: C[tone],
  fontSize: 13,
}, [stateDot(tone), word], 'type="button"')
/** At the top right of every page: the log, the theme, the way out. */
const controls = (log) => row({ gap: 4, flex: 'none' }, [
  logState(log), iconButton('sun', '浅色'), iconButton('x', '关闭'),
])
export const RECORDING = ['记录中', 'green'], WAITING = ['等待进本', 'muted']
/** The head of a page that is not about one fight. */
export const pageHead = (title, sub, log = RECORDING) => row({
  height: 56, flex: 'none', padding: '0 ' + PAD + 'px', gap: 10, boxShadow: 'inset 0 -1px 0 ' + C.hair,
}, [
  col({ gap: 1 }, [t(title, 16, 'text', { lineHeight: 1.2 }), t(sub, 13, 'muted')]),
  grow(),
  div({ alignSelf: 'flex-start', marginTop: 8 }, controls(log)),
])

const TABS = ['概览', '伤害', '治疗', '承伤', '怪物承伤', '打断与驱散', '阵亡', '回蓝']
/**
 * The tabs of a report. deaths is the figure behind 阵亡. 回蓝 has a drop: it is about the player
 * alone.
 */
export const tabs = (active, deaths, list = TABS, extra = {}) => row({
  padding: '0 ' + (PAD - 10) + 'px', height: 30, gap: 2, flex: 'none',
  boxShadow: 'inset 0 -1px 0 ' + C.hair, ...extra,
}, list.map((label) => {
  const on = label === active
  return el('button', {
    position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 5, height: 30,
    padding: '0 12px 0 10px', color: on ? C.text : C.muted,
  }, [
    label === '回蓝' && icon('droplet', 14, on ? 'power' : 'faint', 2, { marginRight: -1 }),
    label,
    label === '阵亡' && deaths > 0 && t(deaths, 13, 'red'),
    on && div({
      position: 'absolute', left: 10, right: 10, bottom: 0, height: 2, background: C.accent,
    }),
  ], 'type="button"' + (on ? ' aria-current="page"' : ''))
}))
/**
 * The head of a report: who was fought, how it ended, the facts, and the way to the other fights.
 * The picture of the zone is a band between the title and the controls, so that both stand on plain
 * ground. The pager counts every fight of the evening; which attempt at this boss it was is a fact.
 */
export function fightHead({
  boss = 'boss/eclipse', name = '月蚀女祭司', killed = false, facts, place: [at, of], tab, deaths,
}) {
  const shade = (alpha) => rgba(C.ground, alpha)
  const step = (name, label, more) => iconButton(name, label, 22, 'secondary', { opacity: !more && 0.45 })
  return [
    div({ position: 'relative', height: 74, flex: 'none', overflow: 'hidden' }, [
      img('scene/hyjal', 460, 74, {
        position: 'absolute', right: 168, top: 0, objectPosition: '50% 38%', opacity: 0.85, borderRadius: 0,
      }),
      div({
        position: 'absolute',
        inset: 0,
        background: 'linear-gradient(90deg, ' +
          [
            C.ground + ' 28%', shade(0.74) + ' 42%', shade(0.25) + ' 57%', shade(0.62) + ' 68%',
            C.ground + ' 78%',
          ].join(', ') +
          ')',
      }),
      div({
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 24,
        background: 'linear-gradient(180deg, ' + shade(0) + ', ' + C.ground + ')',
      }),
      row({ position: 'absolute', left: PAD, right: PAD, top: 8, gap: 12, alignItems: 'flex-start' }, [
        gameIcon(boss, 46, { marginTop: 4 }),
        col({ gap: 1, minWidth: 0, marginTop: 2 }, [
          row({ gap: 10, height: 26 }, [
            t(name, 19), killed ? tag('击杀', 'green') : tag('未击杀', 'red'),
          ]),
          t(facts.join('  ·  '), 13, 'secondary', { lineHeight: '18px', whiteSpace: 'pre' }),
        ]),
        grow(),
        col({ gap: 8, alignItems: 'flex-end' }, [
          controls(RECORDING),
          row({ gap: 4 }, [
            iconButton('refresh-cw', '刷新统计', 22, 'secondary', { marginRight: 2 }),
            step('chevron-left', '上一场', at > 1),
            t('第 ' + at + ' / ' + of + ' 场', 13, 'secondary'),
            step('chevron-right', '下一场', at < of),
            // opens the page of the evening
            button(['全部场次', icon('chevron-right', 10, 'muted')], 'soft', {
              ...SMALL, gap: 3, padding: '0 7px 0 8px',
            }),
          ]),
        ]),
      ]),
    ]),
    tabs(tab, deaths),
  ]
}

// ---- parts of a report ----
export const seconds = (clock) => clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
export const dot = () => t('·', 13, 'faint')
/** The icons of what killed people in the sample fight. */
export const SPELL = { 星辰坠落: 'spell/starfall', 近战攻击: 'spell/melee', 月光印记: 'spell/moon' }
/**
 * The fight as a line with a mark for every death. The first cluster has a band from its first
 * death to its last, the chosen death a taller mark in the colour of text.
 */
export function deathLine(deaths, length, { cluster, chosen, mark = 1 } = {}) {
  // a mark of width w at second s; the last one still ends inside the line
  const place = (s, w, shift = 0) =>
    'calc(' + ((s / length) * 100).toFixed(2) + '% - ' + ((w * s) / length - shift).toFixed(2) + 'px)'
  const from = cluster && seconds(cluster.from), span = cluster && seconds(cluster.to) - from
  return div({ position: 'relative', flex: '1 1 0', minWidth: 0, height: 22 }, [
    div({
      position: 'absolute', left: 0, right: 0, top: 10, height: 2, background: rgba(C.text, 0.14),
    }),
    cluster && div({
      position: 'absolute',
      left: place(from, mark, -3),
      top: 2,
      height: 18,
      background: rgba(C.red, 0.22),
      width: 'calc(' + ((span / length) * 100).toFixed(2) + '% + ' +
        (mark + 6 - (mark * span) / length).toFixed(2) + 'px)',
    }),
    deaths.map((d) => {
      const on = d === chosen, w = on ? mark + 1 : mark
      return div({
        position: 'absolute', left: place(seconds(d.at), w), top: on ? 1 : 4, width: w,
        height: on ? 20 : 14, background: on ? C.text : C.red,
      })
    }),
  ])
}
/**
 * One attempt at a boss. All blocks have the same size: a kill is bright with a check, a wipe dull
 * and empty, so the two differ without their hues.
 */
export const attemptBlock = (killed) => div({
  width: 14, height: 14, borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'center',
  flex: 'none', background: killed ? C.green : rgba(C.red, 0.7),
}, killed && icon('check', 10, C.ground, 3.4))
/** How the first cluster is told: when, how many, and what most of them fell to. */
export const verdict = (cluster) => [
  t(cluster.from + '–' + cluster.to, 14),
  dot(),
  t(cluster.count + ' 人阵亡', 14),
  dot(),
  t(cluster.commonCount + ' 人死于', 13, 'secondary'),
  gameIcon(SPELL[cluster.common], 14),
  t(cluster.common),
]
/** Sends the sentence beside it and nothing else: no name and no finding. */
export const send = (extra) => button('发到团队', 'soft', {
  ...SMALL, gap: 5, padding: '0 10px 0 9px', ...extra,
}, icon('megaphone', 12, 'red'))
/**
 * The part of a picture that lies behind text: clear at the right, closed at the left and at the
 * bottom.
 */
export const scene = ({ w, h, position, shade, veil }) => div({
  position: 'absolute', right: 1, top: 1, width: w, height: h, borderRadius: '0 5px 0 0',
  overflow: 'hidden',
}, [
  backdrop('scene/hyjal', { objectPosition: position, opacity: 0.9 }),
  div({
    position: 'absolute',
    inset: 0,
    background: 'linear-gradient(90deg, ' +
      shade.map(([alpha, at]) => rgba(C.panel, alpha) + ' ' + at + '%').join(', ') + ')',
  }),
  div({
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: veil,
    background: 'linear-gradient(180deg, ' + rgba(C.panel, 0) + ', ' + C.panel + ')',
  }),
])
