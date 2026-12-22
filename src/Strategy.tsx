import { useNavStrip } from './NavStrip.tsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpRight,
  BookOpenText,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardCopy,
  Cross,
  FileSearch,
  Flag,
  Milestone,
  Search,
  Shield,
  Swords,
  TriangleAlert,
  Zap,
} from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { clock } from './analysis.ts'
import { identifyBoss } from './catalog.ts'
import { currentLocale, language, t } from './locale.ts'
import {
  concerns,
  guideDate,
  guideFor,
  links,
  matchingEvents,
  mechanicUses,
  roles,
  type Audience,
  type MechanicTag,
  type Role,
} from './guidebook.ts'
import type { Fight } from './model.ts'
import { fightPhases } from './phases.ts'

const RoleIcon = { tank: Shield, heal: Cross, dps: Swords }
const roleNames = {
  'zh-CN': { tank: '坦克', dps: '输出', heal: '治疗' },
  'zh-TW': { tank: '坦克', dps: '傷害輸出', heal: '治療' },
  en: { tank: 'Tank', dps: 'Damage', heal: 'Healer' },
}
const tagNames: Record<MechanicTag, [string, string]> = {
  interrupt: ['打断', 'Interrupt'],
  dispel: ['驱散', 'Dispel'],
  move: ['跑位', 'Move'],
  spread: ['分散', 'Spread'],
  stack: ['集合', 'Stack'],
  soak: ['分摊', 'Soak'],
  swap: ['换坦', 'Tank swap'],
  adds: ['小怪', 'Adds'],
  heal: ['治疗压力', 'Healing'],
  kite: ['风筝', 'Kite'],
  burst: ['爆发', 'Burst'],
  control: ['控制', 'Control'],
  defensive: ['减伤', 'Defensive'],
  los: ['卡视野', 'Line of sight'],
  positioning: ['站位', 'Positioning'],
}
const audienceNames: Record<Exclude<Audience, Role>, [string, string]> = {
  all: ['全员', 'Everyone'],
  melee: ['近战', 'Melee'],
  ranged: ['远程', 'Ranged'],
}
const statuses = {
  legacy: [
    '召唤战 · 机制参考经典旧世，请结合实战微调。',
    'Quest summon · based on Classic tactics, verify on your pull.',
  ],
  unverified: [
    '机制待实测 · 以下为开荒记录建议。',
    'Unverified mechanics · scouting and logging notes.',
  ],
  route: ['可选稀有 · 技能资料尚不完整。', 'Optional rare · ability details are still incomplete.'],
  summon: ['任务召唤', 'Quest summon'],
}
const brands: Record<string, string> = {
  'www.method.gg': 'Method',
  'www.warcrafttavern.com': 'Warcraft Tavern',
  'wow.blizzard.cn': 'Blizzard',
  'azeroth.wiki': 'Azeroth Wiki',
  'foreverchanges.pro': 'Forever Changes',
  'mobalytics.gg': 'Mobalytics',
  'www.icy-veins.com': 'Icy Veins',
  'www.wowhead.com': 'Wowhead',
  'warcraft.wiki.gg': 'Warcraft Wiki',
  'umbralmarket.com': 'Umbral Market',
  'infinitysims.org': 'Infinity Sims',
  'wowhandbook.com': 'WoW Handbook',
  'lvren.fun': 'Lvren',
  'forg.gg': 'Forg',
  'www.x1x.tw': 'X1X',
  'wowforever.go-huu.com': 'Go-Huu',
}
/**
 * The boss's alerts on the overview page, one line until opened. Reviewing a pull and
 * reading what the fight asks for should not need a trip to the journal.
 */
export function GuideStrip({ f, journal }: { f: Fight; journal: (zone?: string) => void }) {
  const en = language()
  const [open, show] = useState(false)
  const entry = f.result === 'pack' ? undefined : identifyBoss(f)
  const a = f.result === 'pack' ? undefined : guideFor(entry?.encounter ?? f.encounter)
  if (!a) return null
  const alerts = a.alerts || []
  const opening = alerts[0]?.[+en] || a.dps[+en]
  return (
    <section className={'gs' + (open ? ' gs-open' : '')}>
      <button className="gs-head" aria-expanded={open} onClick={() => show(!open)}>
        {alerts.length ? <TriangleAlert /> : <BookOpenText />}
        <b>
          {alerts.length ? (en ? 'Watch out' : '特别注意') : en ? 'Quick strategy' : '简明攻略'}
        </b>
        <span data-raw="guide">{open ? (en ? 'Before the pull' : '开怪前速览') : opening}</span>
        {alerts.length > 1 && !open && (
          <small>{en ? alerts.length + ' notes' : '共 ' + alerts.length + ' 条'}</small>
        )}
        <ChevronDown />
      </button>
      {open && (
        <div className="gs-body">
          {alerts.length ? (
            <ol>
              {alerts.map((x) => (
                <li key={x[0]} data-raw="guide">
                  {x[+en]}
                </li>
              ))}
            </ol>
          ) : (
            <ul>
              {roles.map((k) => (
                <li key={k} data-raw="guide">
                  {roleNames[currentLocale()][k]} · {a[k][+en]}
                </li>
              ))}
            </ul>
          )}
          <button className="gs-more" onClick={() => journal(entry?.zone)}>
            {a.mechanics?.length
              ? en
                ? 'View roles, abilities and phases'
                : '查看职责、技能与阶段打法'
              : en
                ? 'View role tips in the journal'
                : '前往图鉴查看职责分工'}
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  )
}
export function Strategy({
  id,
  boss,
  selected,
  en,
  inspect,
  role,
  select,
  focus,
}: {
  id: number
  boss: string
  selected?: Fight
  en: boolean
  inspect: (key: string, spell: number | number[]) => void
  role?: Role
  select: (role?: Role) => void
  /** Index of a mechanic card to mark and scroll to: the one a review tip quoted. */
  focus?: number
}) {
  const a = guideFor(id)
  const matches = useMemo(() => matchingEvents(id, selected), [id, selected])
  const flow = useMemo(() => selected && fightPhases(selected), [selected])
  const uses = useMemo(() => mechanicUses(id, selected), [id, selected])
  const roleNav = useNavStrip<HTMLDivElement>(role ?? '')
  const [copied, setCopy] = useState<'ready' | 'done' | 'manual'>('ready')
  const [more, show] = useState(false)
  const target = useRef<HTMLElement>(null)
  // Arriving from a review tip: bring the quoted card into view, once.
  useEffect(() => target.current?.scrollIntoView({ block: 'center' }), [])
  if (!a) return null
  const limit = Math.min(4, new Set(matches.map((e) => e.zh)).size)
  const locale = currentLocale()
  const label = (k: Role) => roleNames[locale][k]
  const content = role ? [role] : roles
  const cards = (a.mechanics || [])
    .map((m, index) => ({ m, index, use: uses[index] }))
    .filter(({ m }) => !role || concerns(m, role))
  // Clipboard writes bypass the JSX localizer. Translate the boss name by itself so
  // the Taiwanese client's exact name wins over character-by-character conversion.
  const text = [
    t(boss),
    ...(a.alerts?.length
      ? [t(en ? 'Watch out' : '特别注意'), ...a.alerts.map((x, i) => i + 1 + '. ' + t(x[+en]))]
      : []),
    ...content.map((k) => label(k) + ' · ' + t(a[k][+en])),
  ].join('\n')
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopy('done')
      setTimeout(() => setCopy('ready'), 2100)
    } catch {
      setCopy('manual')
    }
  }
  const tip = a.status && statuses[a.status][+en]
  return (
    <section className="strat" aria-label={en ? 'Quick strategy' : '简明攻略'}>
      <div className="st-top">
        <b>
          <BookOpenText />
          {en ? 'Quick strategy' : '简明攻略'}
        </b>
        <button onClick={copy} className="st-copy">
          {copied === 'done' ? <Check /> : <ClipboardCopy />}
          {copied === 'done' ? (en ? 'Copied' : '已复制') : en ? 'Copy tips' : '复制打法'}
        </button>
      </div>
      {copied === 'manual' && (
        <textarea
          readOnly
          value={text}
          aria-label={en ? 'Copy tips' : t('复制打法')}
          onFocus={(e) => e.target.select()}
          autoFocus
        />
      )}
      {!!tip && <small className="st-note">{tip}</small>}
      {!!a.alerts?.length && (
        <div className="st-alerts" role="note" aria-label={en ? 'Watch out' : '特别注意'}>
          <b>
            <TriangleAlert />
            {en ? 'Watch out' : '特别注意'}
          </b>
          <ol>
            {a.alerts.map((x, i) => (
              <li key={i} data-raw="guide">
                {x[+en]}
              </li>
            ))}
          </ol>
        </div>
      )}
      <div {...roleNav} role="group" className="st-tabs" aria-label={en ? 'Your role' : '按职责查看'}>
        {roles.map((k) => {
          const Icon = RoleIcon[k]
          return (
            <button
              data-role={k}
              title={
                role === k
                  ? en
                    ? 'Show all three roles'
                    : '再点一次查看三种职责'
                  : en
                    ? 'Show tips and abilities for ' + label(k)
                    : '仅看' + label(k) + '的打法与技能'
              }
              aria-pressed={role === k}
              key={k}
              onClick={() => {
                select(role === k ? undefined : k)
                setCopy('ready')
              }}
            >
              <Icon />
              {label(k)}
            </button>
          )
        })}
      </div>
      <div className="st-tips">
        {content.map((k) => {
          const Icon = RoleIcon[k]
          return (
            <div className="st-row" key={k} data-role={k}>
              <b>
                <Icon />
                {label(k)}
              </b>
              <p data-raw="guide">{a[k][+en]}</p>
            </div>
          )
        })}
      </div>
      {a.prep && (
        <div className="st-prep">
          <b>
            <Flag />
            {en ? 'Setup' : '开打前'}
          </b>
          <p data-raw="guide">{a.prep[+en]}</p>
        </div>
      )}
      {!!a.mechanics?.length && (
        <div className="st-mechs">
          <h4>
            <Zap />
            {en ? 'Key abilities' : '关键技能'}
            <small>
              {role
                ? cards.length +
                  ' / ' +
                  a.mechanics.length +
                  (en ? ' for ' + label(role) : ' · 与' + label(role) + '相关')
                : a.mechanics.length}
            </small>
          </h4>
          {cards.map(({ m, index, use }) => {
            const name = m.name[+en] || m.name[0]
            const quoted = index === focus
            return (
              <article
                className={'st-mech' + (quoted ? ' st-focus' : '')}
                ref={quoted ? target : undefined}
                key={m.name[1] || m.name[0]}
              >
                <header>
                  <AbilityIcon id={m.ids?.[0]} name={m.name[0]} size={30} />
                  <b data-raw="guide">{name}</b>
                  {m.who && m.who !== 'all' && (
                    <span className="st-who">
                      {m.who === 'melee' || m.who === 'ranged'
                        ? audienceNames[m.who][+en]
                        : label(m.who)}
                    </span>
                  )}
                  {m.tags?.map((tag) => (
                    <span key={tag} className={'st-tag st-' + tag}>
                      {tagNames[tag][+en]}
                    </span>
                  ))}
                  {selected && use && (
                    <button
                      className="st-seen"
                      title={
                        (en ? 'Show in the selected pull · #' : '在所选尝试中查看 · #') +
                        use.spells.join(' #')
                      }
                      onClick={() => inspect(selected.id, use.spells)}
                    >
                      <FileSearch />
                      {en ? use.count + ' events from ' : '本场 ' + use.count + ' 条 · 首次 '}
                      <time>{clock(use.t)}</time>
                    </button>
                  )}
                </header>
                <dl>
                  <dt>{en ? 'What' : '机制'}</dt>
                  <dd data-raw="guide">{m.what[+en]}</dd>
                  <dt>{en ? 'Do' : '应对'}</dt>
                  <dd data-raw="guide">{m.how[+en]}</dd>
                </dl>
              </article>
            )
          })}
          {!cards.length && (
            <p className="st-quiet">
              {en ? 'No ability cards specific to this role.' : '本场暂无仅针对该职责的技能卡。'}
            </p>
          )}
        </div>
      )}
      {!!a.phases?.length && (
        <div className="st-phases">
          <h4>
            <Milestone />
            {en ? 'Phases' : '阶段流程'}
          </h4>
          <ol>
            {a.phases.map((x, i) => {
              // When this phase began in the selected pull, if that pull is of this boss.
              const starts =
                flow && flow.phases === a.phases ? flow.spans.filter((s) => s.index === i) : []
              return (
                <li key={i}>
                  <b data-raw="guide">{x.name[+en]}</b>
                  {starts.length > 0 && (
                    <small className="st-when">
                      {en ? 'This pull' : '本场'}
                      {starts.slice(0, 6).map((s) => (
                        <time key={s.start}>{(s.approx ? '≈' : '') + clock(s.start)}</time>
                      ))}
                      {starts.length > 6 && <span>+{starts.length - 6}</span>}
                    </small>
                  )}
                  <p data-raw="guide">{x.text[+en]}</p>
                </li>
              )
            })}
          </ol>
        </div>
      )}
      {selected && matches.length > 0 && !a.mechanics?.some((m) => m.ids?.length) && (
        <div className="st-events">
          <b>{en ? 'Find in selected pull' : '在所选尝试中查找'}</b>
          {(more ? matches : matches.slice(0, limit)).map((item) => {
            const name = en ? item.en : item.zh
            return (
              <button
                key={item.id}
                title={
                  '#' + item.id + ' · ' + (en ? 'Enemy events ' : '敌方相关记录 ') + item.count
                }
                onClick={() => inspect(selected.id, item.id)}
              >
                <AbilityIcon id={item.id} name={name} size={19} />
                <span data-raw="guide">
                  {name}
                  {more ? ' #' + item.id : ''}
                </span>
                <time>{clock(item.t)}</time>
                <Search />
              </button>
            )
          })}
          {matches.length > limit && (
            <button onClick={() => show(!more)}>
              {more ? (en ? 'Less' : '收起') : '+' + (matches.length - limit)}
            </button>
          )}
        </div>
      )}
      <details className="st-refs">
        <summary>
          <ChevronDown />
          {en ? 'Sources' : '资料依据'} · {a.sources.length}
          {a.evidence === 'log' && (
            <em
              title={
                en
                  ? 'Timings and spell IDs were checked against recorded pulls'
                  : '技能编号与时间轴已用实战日志核对'
              }
            >
              <ClipboardCheck />
              {en ? 'Checked against logs' : '已用实战日志核对'}
            </em>
          )}
          <time>
            {en ? 'Reviewed ' : '核对于 '}
            {a.checked || guideDate}
          </time>
        </summary>
        <div>
          {a.sources.map((k) => {
            const url = links[k],
              host = new URL(url).hostname
            const caption =
              k === 'hotfix'
                ? en
                  ? 'Blizzard CN · hotfixes'
                  : '国服在线修正'
                : k === 'set2'
                  ? en
                    ? 'Dungeon Set 2'
                    : 'T0.5 任务'
                  : brands[host] || host
            return window.lens ? (
              <button key={k} title={url} onClick={() => window.lens?.reference('guide:' + k)}>
                {caption}
                <ArrowUpRight />
              </button>
            ) : (
              <a
                key={k}
                href={url}
                title={url}
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="no-referrer"
              >
                {caption}
                <ArrowUpRight />
              </a>
            )
          })}
        </div>
      </details>
    </section>
  )
}
