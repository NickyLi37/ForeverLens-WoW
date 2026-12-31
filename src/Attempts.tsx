import { useForgetName } from './KeepNames.tsx'
import { Strip } from './NavStrip.tsx'
import { useMemo, useState } from 'react'
import {
  ArrowRight,
  ChartNoAxesCombined,
  Clock3,
  GitCompareArrows,
  Search,
  Skull,
  TriangleAlert,
} from 'lucide-react'
import type { Fight } from './model.ts'
import { clock, dayOf, fightName, fmt, resultName } from './analysis.ts'
import { language, t } from './locale.ts'
import { abilityName } from './abilityNames.ts'
import { BossHealth, type SeekAttempt } from './BossHealth.tsx'
import { otherHealth } from './progress.ts'
import {
  candidates,
  compareAttempts,
  difference,
  hotfixBetween,
  isAttempt,
  type AttemptTab,
  type PullSnapshot,
  type SpellEvidence,
} from './attempts.ts'

export type AttemptProps = {
  f: Fight
  all: Fight[]
  /** The attempt to compare with at first, otherwise the nearest one. */
  against?: string
  hidden: boolean
  pick: (id: string) => void
  seek: SeekAttempt
}
type Pair = { first: PullSnapshot; second: PullSnapshot }
const label: Record<keyof PullSnapshot['stats'], string> = {
  damage: '团队伤害',
  shield: '其中打盾',
  bossDamage: '首领本体伤害',
  bossHealing: '首领回血',
  bossNet: '首领净伤害',
  taken: '成员承伤',
  heal: '有效治疗',
  absorbs: '护盾吸收',
  deaths: '成员阵亡',
  mechanics: '机制记录',
  bossCasts: '首领施法',
  interrupts: '成功打断',
  dispels: '成功驱散',
}
const stamp = (f: Fight) => dayOf(f.started) + ' ' + f.started.slice(11, 19)
const shortTime = (seconds: number) => clock(seconds, true).replace(/0+$/, '').replace(/\.$/, '')
const change = (value: number) => (value > 0 ? '+' : '') + fmt(value)
const title: Record<AttemptTab | 'deaths', string> = {
  taken: '承伤技能',
  targets: '目标伤害',
  mechanics: '机制记录',
  casts: '首领施法',
  deaths: '阵亡过程',
}
const hints: Partial<Record<AttemptTab, string>> = {
  targets: '百分比按所选时段的团队总伤害计算。',
  mechanics:
    '首领技能和环境造成的非近战伤害，以及敌方减益。持续伤害每跳计一次，躲不开的也算。',
}
function Flag({ letter }: { letter: 'A' | 'B' }) {
  return <span className={'at-flag at-' + letter}>{letter}</span>
}
function Intro({ s, letter }: { s: PullSnapshot; letter: 'A' | 'B' }) {
  return (
    <div className="at-intro">
      <Flag letter={letter} />
      <strong>
        {letter === 'A' ? '当前' : '参照'} · {resultName(s.f)}
      </strong>
      <time>{stamp(s.f)}</time>
      <span>{s.players.length + ' 人'}</span>
      <span title="统计时长 / 本次日志时长">
        <Clock3 />
        {s.to < s.f.duration ? '取前 ' + shortTime(s.to) + ' / ' : ''}
        {shortTime(s.f.duration)}
      </span>
    </div>
  )
}
function Stats({ first, second, seek }: Pair & { seek: SeekAttempt }) {
  const [mode, setMode] = useState('总量')
  const perSecond = mode === '每秒'
  // Without a known boss there is nothing to say about it. A guessed one is marked.
  const known = [first, second].every((s) => s.f.actors.some((a) => a.kind === 'boss'))
  const guessed = first.f.guessed || second.f.guessed
  return (
    <div className="at-block">
      <div className="at-subhead">
        <h2>
          <ChartNoAxesCombined />
          团队对照
        </h2>
        <Strip active={mode} className="at-switch fl-switch">
          {['总量', '每秒', '首领血量'].map((x) => (
            <button key={x} aria-pressed={mode === x} onClick={() => setMode(x)}>
              {x}
            </button>
          ))}
        </Strip>
      </div>
      {mode === '首领血量' ? (
        <BossHealth key={second.f.id} first={first} second={second} seek={seek} />
      ) : (
        <>
          <div className="at-metric at-legend">
            <span>统计项</span>
            <span>当前 A</span>
            <span>参照 B</span>
            <span>A − B</span>
          </div>
          {(Object.keys(label) as (keyof typeof label)[]).map((key) => {
            if (key === 'shield' && !first.stats.shield && !second.stats.shield) return null
            const ofBoss = key.startsWith('boss')
            if (ofBoss && !known) return null
            const normalize =
              perSecond &&
              [
                'damage',
                'shield',
                'bossDamage',
                'bossHealing',
                'bossNet',
                'taken',
                'heal',
                'absorbs',
              ].includes(key)
            const value = (s: PullSnapshot) =>
              normalize ? Math.round(s.stats[key] / s.to) : s.stats[key]
            const a = value(first),
              b = value(second),
              max = Math.max(1, Math.abs(a), Math.abs(b))
            return (
              <div className="at-metric" data-stat={key} key={key}>
                <span>
                  {ofBoss && guessed && '≈ '}
                  {label[key]}
                  {normalize ? ' / 秒' : ''}
                </span>
                <span className="at-aNum">
                  {fmt(a)}
                  <i style={{ width: (Math.abs(a) / max) * 100 + '%' }} />
                </span>
                <span className="at-bNum">
                  {fmt(b)}
                  <i style={{ width: (Math.abs(b) / max) * 100 + '%' }} />
                </span>
                <b>{change(a - b)}</b>
              </div>
            )
          })}
          {known && (
            <small>
              {language()
                ? 'Net boss damage = damage to the boss − healing it received'
                : '首领净伤害 = 对首领的伤害 − 首领收到的治疗'}
            </small>
          )}
        </>
      )}
    </div>
  )
}
function Cell({ row, tab, damage }: { row?: SpellEvidence; tab: AttemptTab; damage: number }) {
  if (!row) return <span className="at-none">—</span>
  return (
    <span>
      <strong>{fmt(row.value)}</strong>
      <small>
        {tab === 'targets'
          ? ((row.value * 100) / Math.max(1, damage)).toFixed(1) + '% · ×' + row.targets.size
          : tab === 'casts'
            ? '首次 ' + shortTime(row.first)
            : (tab === 'taken' ? fmt(row.count) + ' 次 · ' : '') + row.targets.size + ' 人'}
      </small>
    </span>
  )
}
function Deaths({ s, letter }: { s: PullSnapshot; letter: 'A' | 'B' }) {
  return (
    <div>
      <div className="at-death-head">
        <Flag letter={letter} />{' '}
        {language()
          ? s.deaths.length + (s.deaths.length === 1 ? ' death' : ' deaths')
          : s.deaths.length + ' 人次'}
      </div>
      {s.deaths.map((d, i) => (
        <div className="at-death" key={i}>
          <div>
            <Skull />
            <time>{clock(d.t, true)}</time>
            <strong>{d.name}</strong>
          </div>
          <small>
            受伤 {fmt(d.damage)} · 治疗 {fmt(d.healing)} · 吸收 {fmt(d.shield)}
          </small>
        </div>
      ))}
      {!s.deaths.length && <small>未记录到成员阵亡</small>}
    </div>
  )
}
function Mechanics({ first, second }: Pair) {
  const [tab, set] = useState<AttemptTab | 'deaths'>('taken')
  const [query, search] = useState('')
  useForgetName(first.r, query, () => search(''))
  const rows = useMemo(
    () => (tab === 'deaths' ? [] : difference(first, second, tab)),
    [first, second, tab],
  )
  const targets = tab === 'targets'
  const id = (key: string) => (targets ? key.match(/^(?:boss|add):(\d+)$/)?.[1] || '' : key)
  const spell = (row: (typeof rows)[number]) => abilityName(row.name, (row.x || row.y)?.id)
  const found = rows.filter((row) =>
    [row.name, targets ? '' : spell(row), id(row.key)]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  return (
    <div className="at-block">
      <div className="at-subhead">
        <Strip active={tab} className="at-switch fl-switch">
          {(Object.keys(title) as (keyof typeof title)[]).map((key) => (
            <button
              key={key}
              aria-pressed={tab === key}
              onClick={() => {
                set(key)
                search('')
              }}
            >
              {title[key]}
            </button>
          ))}
        </Strip>
        {tab !== 'deaths' && (
          <label className="at-search">
            <Search />
            <input
              type="search"
              aria-label={targets ? '搜索目标' : '对比技能搜索'}
              placeholder={targets ? '目标或单位编号' : '技能或编号'}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
      </div>
      {tab === 'deaths' ? (
        <>
          <div className="at-deaths">
            <Deaths s={first} letter="A" />
            <Deaths s={second} letter="B" />
          </div>
          <small>数字为阵亡前 8 秒内的合计。</small>
        </>
      ) : (
        <>
          <div className="at-skill at-legend">
            <span>
              {(targets ? '目标 · ' : '技能 · ') + found.length + ' 项'}
            </span>
            <span>当前 A</span>
            <span>参照 B</span>
            <span>A − B</span>
          </div>
          <div className="at-grid" key={tab + query}>
            {found.map((row) => (
              <div key={row.key} className="at-skill">
                <span>
                  {targets ? <span data-raw>{row.name}</span> : spell(row)}
                  {targets && id(row.key) && <small>NPC {id(row.key)}</small>}
                  {row.key.startsWith('#') && <small>{row.key}</small>}
                </span>
                <Cell row={row.x} tab={tab} damage={first.stats.damage} />
                <Cell row={row.y} tab={tab} damage={second.stats.damage} />
                <b>{change(row.delta)}</b>
              </div>
            ))}
            {!found.length && (
              <p className="at-quiet">
                {query ? (targets ? '没有匹配的目标' : '没有匹配的技能') : '选定时段内没有这类记录'}
              </p>
            )}
          </div>
          <small>
            {hints[tab]}
            {language() ? ' ' : ''}「—」表示未记录，计算差值时按 0 计。
          </small>
        </>
      )}
    </div>
  )
}

function RecoveryDifference({ first, second }: Pair) {
  // Only surface a reversal in equal windows. Different pull lengths
  // make absolute damage differences much harder to interpret.
  if (first.to !== second.to || first.f.difficulty !== second.f.difficulty) return null
  const a = first.stats,
    b = second.stats
  const flip = a.bossDamage < b.bossDamage
  const [high, low] = flip ? [b, a] : [a, b]
  if (high.bossDamage === low.bossDamage || high.bossNet >= low.bossNet) return null
  const hit = fmt(high.bossDamage - low.bossDamage)
  const heal = fmt(high.bossHealing - low.bossHealing)
  const net = fmt(low.bossNet - high.bossNet)
  return (
    <div className="at-recovery">
      <Flag letter={flip ? 'B' : 'A'} />
      <span>
        {language() ? (
          <>
            In the first {shortTime(first.to)}, this pull dealt <b>{hit}</b> more damage to boss
            health. The boss received <b>{heal}</b> more healing, leaving net damage{' '}
            <strong>{net}</strong> lower.
          </>
        ) : (
          <>
            开战后 {shortTime(first.to)} 内，本场首领本体伤害增加了 <b>{hit}</b> 点，首领受到的治疗增加了{' '}
            <b>{heal}</b> 点，净伤害减少了 <strong>{net}</strong>。
          </>
        )}
      </span>
    </div>
  )
}

export function Attempts({ f, all, against = '', hidden, pick, seek }: AttemptProps) {
  const { list, duplicates, skipped, reference } = useMemo(() => candidates(f, all), [f, all])
  const [choice, choose] = useState(against)
  const [common, align] = useState(true)
  const b = list.find((g) => g.id === choice) || reference
  const pair = useMemo(
    () => (b && isAttempt(f) ? compareAttempts(f, b, common, hidden) : undefined),
    [f, b, common, hidden],
  )
  const notes: string[] = []
  if (duplicates) notes.push('已合并 ' + duplicates + ' 条疑似重复记录')
  if (skipped) notes.push('已跳过 ' + skipped + ' 条无有效时段的记录')
  if (b && pair) {
    const { first, second, shared } = pair
    if (b.result === 'partial' || f.result === 'partial')
      notes.push('包含未结束的战斗，仅对比已记录部分')
    if (b.meleeFallback || f.meleeFallback) notes.push('近战记录不完整')
    if (f.difficulty !== b.difficulty) notes.push('难度不同')
    const hotfix = hotfixBetween(f, b)
    if (hotfix) notes.push(hotfix[+language()])
    const health = otherHealth(f, b)?.map((n) => fmt(n))
    if (health)
      notes.push(
        language()
          ? 'Boss health A ' + health[0] + ' · B ' + health[1]
          : '首领生命上限 A ' + health[0] + ' · B ' + health[1],
      )
    if (first.players.length !== second.players.length || shared < first.players.length)
      notes.push('两场阵容不同，重合 ' + shared + ' 人')
  }
  return (
    <section className="panel at-panel">
      <div className="at-head">
        <h2>
          <GitCompareArrows />
          同首领对比
        </h2>
        {pair && (
          <>
            <span>{list.length + 1} 场</span>
            <Strip active={String(common)} className="at-switch fl-switch">
              <button aria-pressed={common} onClick={() => align(true)}>
                相同时长
              </button>
              <button aria-pressed={!common} onClick={() => align(false)}>
                各自整场
              </button>
            </Strip>
            <select aria-label="选择参照战斗" value={b.id} onChange={(e) => choose(e.target.value)}>
              {list.map((g) => (
                <option value={g.id} key={g.id}>
                  {stamp(g)} · {resultName(g)} · {shortTime(g.duration)} · {g.size} 人
                </option>
              ))}
            </select>
            <button className="fl-link" onClick={() => pick(b.id)}>
              打开参照场
              <ArrowRight />
            </button>
          </>
        )}
      </div>
      {pair ? (
        <>
          <div className="at-match">
            <Intro s={pair.first} letter="A" />
            <Intro s={pair.second} letter="B" />
          </div>
          <RecoveryDifference {...pair} />
          <div className="at-content">
            <Stats {...pair} seek={seek} />
            <Mechanics key={f.id + '-' + b.id} {...pair} />
          </div>
        </>
      ) : (
        <div className="at-quiet">
          {f.result === 'pack'
            ? '小怪战斗按交战间隔自动切分，请在战斗列表中选择首领战进行对比。'
            : !isAttempt(f)
              ? '本场缺少完整战斗片段，请切换到其他包含有效事件的尝试。'
              : language()
                ? 'Only one valid pull of ' + fightName(f) + ' so far. Import another pull on this boss to compare.'
                : '目前只找到一次「' + t(fightName(f)) + '」的有效尝试，再导入一次同首领的战斗即可对比。'}
        </div>
      )}
      {pair && !!notes.length && (
        <div className="at-foot">
          <span>
            <TriangleAlert />
            {notes.join(' · ')}
          </span>
        </div>
      )}
    </section>
  )
}
