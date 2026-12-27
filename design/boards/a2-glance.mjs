// Addon · the card that comes after a boss. What it shows depends on the outcome: after a wipe when
// the raid began to fall, to what, and what to do about it; after a kill the ranking.
import {
  C, ELIDE, lines, hairline, row, col, div, span, t, el, grow, icon, clock, full, short,
} from '../kit.mjs'
import {
  button, dot, gameIcon, iconButton, ink, me, memberRow, ring, segment, sheet, tag, tint,
} from '../addon-kit.mjs'
import { SOURCE } from '../mana-kit.mjs'
import {
  ADVICE, BOSS, attempts, avoidable, before, cluster, damage, deaths, dispels, grown, interrupts, pull,
  sum, uses, victory,
} from '../addon-data.mjs'

const W = 300
/** Every row, box and button of the card begins and ends here. */
const EDGE = 12
const card = (children) => sheet({ width: W, background: C.panel, borderRadius: 6, overflow: 'hidden' }, [
  children, ring(C.line),
])
/**
 * Portrait, name and outcome, then how long it took and which attempt it was. corner: what stands at the
 * right of the name.
 */
export const head = (killed, facts, action, corner) => row({
  position: 'relative', height: 56, padding: '0 ' + EDGE + 'px', gap: 10, flex: 'none',
}, [
  gameIcon('boss/eclipse', 36),
  col({ minWidth: 0, flex: '1 1 0' }, [
    row({ gap: 8, height: 20, paddingRight: 22 }, [
      t(BOSS, 16, 'text', { lineHeight: '20px', ...ELIDE }),
      killed ? tag('击杀', 'green', { height: 18 }) : tag('未击杀', 'red', { height: 18 }),
    ]),
    row({ height: 16 }, [
      t(facts, 13, 'secondary', { whiteSpace: 'pre' }), grow(), action,
    ]),
  ]),
  corner,
])
const facts = (fight, attempt) => clock(fight.length) + '  ·  第 ' + attempt + ' 次'
const close = iconButton('x', '关闭', 22, 'faint', { position: 'absolute', right: 5, top: 5 })
/** A line that opens a page of the report. */
const door = (children) => el('button', {
  display: 'flex', alignItems: 'center', gap: 6, height: 28, padding: '0 9px 0 ' + EDGE + 'px',
  width: '100%', boxSizing: 'border-box', flex: 'none',
}, [children, icon('chevron-right', 12, 'faint')], 'type="button"')
const foot = (buttons) => row({
  padding: '10px ' + EDGE + 'px ' + EDGE + 'px', gap: 8, flex: 'none',
}, buttons)
const WIDE = { flex: '1 1 0' }

// ---- after a wipe: the card stays until it is closed or the next pull begins ----
/**
 * The client breaks a Chinese sentence anywhere. One that is too long for a line breaks after its
 * comma.
 */
const clauses = ADVICE.split(/(?<=，)/).map((part) => span({ display: 'inline-block' }, part))
/** When and how many, to what, and the sentence the addon has for that ability, in even lines. */
export const verdictBox = (margin) => col({
  margin, padding: 10, borderRadius: 4, flex: 'none', ...tint('red'),
}, [
  row({ gap: 8, height: 18 }, [
    icon('skull', 16, 'red', 1.8),
    row({ gap: 6 }, [t(cluster.from + '–' + cluster.to, 14), dot(), t(cluster.count + ' 人阵亡', 14)]),
  ]),
  row({ gap: 8, marginTop: 6, alignItems: 'flex-start' }, [
    gameIcon('spell/starfall', 16, { marginTop: 1 }),
    col({ gap: 2, minWidth: 0, flex: '1 1 0' }, [
      row({ gap: 6, height: 18 }, [
        t(cluster.commonCount + ' 人死于', 14, 'secondary', { flex: 'none' }),
        t(cluster.common, 14, 'text', ELIDE),
      ]),
      span({ ...lines(3), lineHeight: '16px', marginBottom: 2 }, clauses),
    ]),
  ]),
])
/** The first three in the order in which they fell. */
export const firstDeaths = () => row({ flex: '1 1 0', minWidth: 0 }, deaths.slice(0, 3).map((d, i) => [
  i > 0 && icon('arrow-right', 12, 'faint', 2, { margin: '0 5px 0 7px' }),
  t(d.name, 13, ink(d.cls)), d.mine && me(11, { marginLeft: 3 }),
]))
const wipe = card([
  head(false, facts(pull, attempts.length), '', close),
  row({ height: 16, padding: '0 ' + EDGE + 'px', gap: 6, flex: 'none' }, [
    t('集中减员', 13, 'muted'), t(clock(pull.fell), 13), dot(), t('上一次', 13, 'muted'),
    t(clock(before.fell), 13, 'secondary'),
  ]),
  verdictBox('12px ' + EDGE + 'px 8px'),
  door([
    t('最先阵亡', 13, 'muted', { flex: 'none' }),
    firstDeaths(),
    t('共 ' + deaths.length + ' 人', 13, 'secondary', { flex: 'none' }),
  ]),
  hairline(),
  // only what was used and how often: that is known with a hidden mana bar as well
  door([
    icon('droplet', 13, 'power'),
    t('我的回蓝', 13, 'power'),
    grow(),
    row({ gap: 8, marginRight: -2 }, uses
      .filter((use) => !use.held)
      .map((use) => row({ gap: 3 }, [
        gameIcon(SOURCE[use.id].key, 14),
        t(use.inferred ? '≈' + use.count : use.count, 13, use.inferred ? 'gold' : 'secondary'),
      ]))),
  ]),
  hairline(),
  foot(button('查看战报', 'primary', WIDE)),
])

// ---- after a kill: the card leaves by itself after fifteen seconds ----
const TOP = 5
const done = grown(damage)
/**
 * The player's own row takes the last place, with its real rank, when it is not among the first five.
 */
const place = (r, i) => el('button', { display: 'block', width: '100%' }, memberRow({
  rank: i + 1, cls: r.cls, name: r.name, mark: r.mine && me(), pct: (r.amount / done[0].amount) * 100,
  h: 22, edge: 182, gap: 2, cells: [[short(r.amount), 54], [full(r.amount / victory.length), 42]],
}), 'type="button"')
/** The last one has the longest number and word. */
const tile = (value, text, tone, width = 66) => el('button', {
  display: 'flex', flexDirection: 'column', alignItems: 'center', width, flex: 'none',
}, [
  t(value, 16, tone, { lineHeight: '20px' }), t(text, 13, 'muted', { lineHeight: '16px' }),
], 'type="button"')
const mana = el('button', {
  display: 'inline-flex', alignItems: 'center', gap: 4, height: 22, margin: '-3px 0', paddingRight: 2,
  fontSize: 13, color: C.power, flex: 'none',
}, [icon('droplet', 13, 'power'), '我的回蓝'], 'type="button"')
const [lost] = victory.deaths
const kill = card([
  head(true, facts(victory, victory.attempt), mana, close),
  row({ padding: '0 ' + EDGE + 'px 8px', gap: 6, flex: 'none' }, [
    segment([['伤害', true], ['治疗']], {}, { padding: '0 10px' }), grow(), t('团队秒伤', 13, 'muted'),
    t(full(sum(done) / victory.length), 13),
  ]),
  // a figure ends and a rank of two digits begins at the edge of the card's content
  col({ padding: '0 ' + (EDGE - 6) + 'px 0 ' + (EDGE - 4) + 'px', flex: 'none' },
    done.slice(0, TOP).map(place)),
  row({ height: 50, margin: '8px 0 0', padding: '0 ' + EDGE + 'px', background: C.surface, flex: 'none' }, [
    tile(sum(grown(interrupts)), '打断'), tile(sum(grown(dispels)), '驱散'),
    tile(victory.deaths.length, '阵亡', 'red'), tile(short(sum(grown(avoidable))), '可躲避', 'text', 78),
  ]),
  row({ height: 28, padding: '0 ' + EDGE + 'px', gap: 6, flex: 'none' }, [
    icon('skull', 13, 'red'), t(lost.at, 13, 'red', { flex: 'none' }), gameIcon('class/' + lost.cls, 14),
    t(lost.name, 13, ink(lost.cls), ELIDE), grow(), gameIcon('spell/starfall', 14),
    t(lost.spell, 13, 'secondary', ELIDE),
  ]),
  hairline(),
  // without the loot journal the report takes the whole foot
  foot([button('查看战报', 'primary', WIDE), button('看掉落', 'soft', WIDE)]),
  // what is left of the time; it stands still while the pointer is on the card
  div({ height: 2, margin: '0 5px 1px', background: C.surface, flex: 'none' }, div({
    width: '80%', height: 2, background: C.accent,
  }), 'role="timer" aria-label="12 秒后收起"'),
])

export default [
  {
    id: 'a2-glance-wipe', title: '插件 · 战后速览卡（未击杀，不自动收起）', w: W, h: 298, body: () => wipe,
  },
  { id: 'a2-glance-kill', title: '插件 · 战后速览卡（击杀，15 秒后收起）', w: W, h: 340, body: () => kill },
]
