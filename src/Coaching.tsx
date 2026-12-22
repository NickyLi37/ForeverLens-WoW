import { useNavStrip } from './NavStrip.tsx'
import { t as localize } from './locale.ts'
import { memberMatches } from './playerNames.ts'
import { useState } from 'react'
import {
  BookOpenText,
  Check,
  ChevronRight,
  ChevronDown,
  ClipboardCopy,
  CircleHelp,
  Clock3,
  Eye,
  Flag,
  ListChecks,
  Play,
  RotateCcw,
  ShieldCheck,
  UsersRound,
} from 'lucide-react'
import { clock, dayOf, fmt, nameColor, type Roster } from './analysis.ts'
import type { Fight } from './model.ts'
import { classIcon } from './art.ts'
import { AbilityIcon } from './Ability.tsx'
import { skillName, adviceFor, adviceCard, type Finding } from './reviewRules.ts'
import {
  byPriority,
  canAssign,
  canRule,
  frequency,
  priority,
  reminder,
  planLine,
  type Coaching,
  type Observation,
  type Ruling,
  type Recurrence,
  type Verdict,
} from './reviewMetrics.ts'

const when = (f: Fight) => dayOf(f.started, 5) + ' ' + f.started.slice(11, 16)
export type Mode = 'events' | 'people' | 'plan'
type Core = { f: Fight; r: Roster; en: boolean }
/** Opens a boss in the journal with one of its mechanic cards in view. */
export type OpenCard = (encounter: number, card: number) => void
type Props = Core & {
  model: Coaching
  mode: Mode
  change: (view: Mode) => void
  inspect: (observation: Observation) => void
  seek: (t: number, who?: string) => void
  journal?: OpenCard
}
export function CoachNav({
  model,
  mode,
  change,
  en,
  r,
}: Pick<Props, 'model' | 'mode' | 'change' | 'en' | 'r'>) {
  const strip = useNavStrip<HTMLDivElement>(mode + en)
  const t = (zh: string, eng: string) => (en ? eng : zh)
  // The counts for the open section sit beside its tab, so the evidence starts right below.
  const facts: [string, string | number][] =
    mode === 'people'
      ? [
          [t('本场涉及', 'Involved'), model.involved + ' / ' + r.team.length],
          [
            t('已确认 / 计入', 'Confirmed / tracked'),
            model.totals.confirmed + ' / ' + model.totals.count,
          ],
          [t('重复触发人数', 'Repeat cases'), model.repeat],
          [t('已排除', 'Excused'), model.excused],
        ]
      : mode === 'plan'
        ? [
            [t('机制条目', 'Mechanics'), model.plan.length],
            [t('涉及人数', 'Affected'), model.team.affected],
            [t('关联阵亡', 'Linked deaths'), model.team.losses],
            [t('待分配的打断与驱散', 'Unassigned kicks/dispels'), model.unassigned],
          ]
        : []
  return (
    <div
      {...strip}
      className="co-nav"
      role="group"
      aria-label={en ? 'Review sections' : '复盘方式'}
    >
      <button aria-pressed={mode === 'events'} onClick={() => change('events')}>
        <ListChecks />
        {en ? 'Evidence' : '事件证据'} <b>{model.raw.length}</b>
      </button>
      <button aria-pressed={mode === 'people'} onClick={() => change('people')}>
        <UsersRound />
        {en ? 'Members' : '成员复盘'} <b>{model.involved}</b>
      </button>
      <button aria-pressed={mode === 'plan'} onClick={() => change('plan')}>
        <Flag />
        {en ? 'Plan' : '团长计划'} <b>{model.plan.length}</b>
      </button>
      {facts.length ? (
        <span className="co-facts">
          {facts.map(([label, value]) => (
            <span key={label}>
              {label} <strong>{value}</strong>
            </span>
          ))}
        </span>
      ) : (
        <span>
          {en ? 'Repeat cases' : '同机制重复'} <strong>{model.repeat}</strong>{' '}
          {en ? (model.repeat === 1 ? 'member' : 'members') : '人'} · {en ? 'Confirmed' : '已确认'}{' '}
          <strong>{model.totals.confirmed}</strong>{' '}
          {en ? (model.totals.confirmed === 1 ? 'event' : 'events') : '次'}
        </span>
      )}
    </div>
  )
}
export function VerdictBar({
  obs,
  update,
  en,
  r,
}: {
  obs: Observation
  update: (rule: Ruling) => void
  en: boolean
  r: Roster
}) {
  const { issue, assigned, owner, contextual, late, verdict } = obs
  if (!canRule(issue)) return null
  const t = (zh: string, eng: string) => (en ? eng : zh)
  const assignable = canAssign(issue)
  const id = assignable ? assigned : issue.focus
  const buttons: [Verdict, string, typeof Check][] = [
    ['confirmed', t('确认失误', 'Confirm'), Check],
    ['excused', t('正常处理', 'Excuse'), ShieldCheck],
    ['check', t('撤销判定', 'Reset'), RotateCcw],
  ]
  return (
    <div className="co-ruling">
      {issue.kind === 'dispel' && (
        <label>
          {t('原定驱散', 'Assigned dispel')}
          <select
            value={assigned || ''}
            aria-label={t('原定驱散', 'Assigned dispel')}
            onChange={(e) => update({ assigned: e.target.value, verdict: 'check' })}
          >
            <option value="">{t('未指定', 'Unknown')}</option>
            {r.team.map((a) => (
              <option key={a.id} value={a.id}>
                {r.name(a.id)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div>
        <b>
          {verdict === 'confirmed'
            ? t('已确认', 'Confirmed')
            : verdict === 'excused'
              ? t('已排除', 'Excluded')
              : late
                ? t('收尾阶段，默认排除', 'Late wipe, excluded')
                : contextual
                  ? t('需核实分工', 'Check assignment')
                  : owner
                    ? t('待复核', 'For review')
                    : t('仅计团队', 'Team only')}
        </b>
        {id && <span data-raw="1">{r.name(id)}</span>}
        {buttons.map(([k, title, Icon]) => (
          <button
            key={k}
            aria-pressed={verdict === k}
            disabled={(k === 'confirmed' && !id) || (k === 'check' && verdict === 'check')}
            onClick={() => update({ assigned, verdict: k })}
          >
            <Icon />
            {title}
          </button>
        ))}
      </div>
      <small>
        {assignable
          ? t(
              '先选择负责打断或驱散的成员，再核对距离和控制效果。受到伤害的队员未必负责处理该机制。',
              'Pick the assigned player and verify range, crowd control, and assignments first—victims are never blamed automatically.',
            )
          : t(
              '请回看当时的站位。若成员被控或按分工分摊伤害，可选择「正常处理」。',
              'Check the replay and excuse unavoidable hits or planned soaks.',
            )}{' '}
        {window.lens
          ? t(
              '如需保留判定，打开「另存个人复盘」，保存或更新本机存档。',
              'Open Save report and save or update your local archive to keep these rulings.',
            )
          : t('手动判定仅在本次复盘中保留。', 'Rulings stay in this session only.')}
      </small>
    </div>
  )
}
/** Names the guide card a piece of advice quotes. A button when the journal can open it. */
export function CardSource({
  issue,
  f,
  en,
  journal,
}: {
  issue: Finding
  f: Fight
  en: boolean
  journal?: OpenCard
}) {
  const card = adviceCard(issue, f)
  if (!card) return null
  const label = (
    <>
      <BookOpenText />
      {en ? 'Guide card' : '技能卡'}
      <span data-raw="guide">{card.name[+en] || card.name[0]}</span>
    </>
  )
  return journal ? (
    <button
      className="co-card"
      title={en ? 'Open this card in the journal' : '在首领图鉴中查看技能'}
      onClick={() => journal(card.encounter, card.index)}
    >
      {label}
      <ChevronRight />
    </button>
  ) : (
    <span className="co-card">{label}</span>
  )
}
function Notes({ en, model }: { en: boolean; model: Coaching }) {
  return (
    <details className="co-info">
      <summary>
        <CircleHelp />
        {en ? 'How counts work' : '统计说明'}
      </summary>
      <p>
        {en
          ? 'Counts cover pending or confirmed avoidable hits and traced splash sources, grouping multi-tick ground damage into one incident. HP lost excludes overkill, and linked deaths check the last hit within 1s—timing alone does not prove fault.'
          : '统计包括待复核和已确认的可躲避伤害，以及能确认来源的波及伤害。连续多次命中合并为一次事件，伤害已扣除过量部分。关联阵亡只看阵亡前 1 秒内的最后一击，仍需结合分工判断。'}
      </p>
      <p>
        {en
          ? 'Missed kicks and dispels only count against a member after manual assignment and confirmation. Beams, tank-sensitive abilities, the first 3 seconds of Reeking Miasma, and hits after half the raid has died stay excluded until confirmed. Excused cases remain in team evidence.'
          : '漏断和漏驱需指定负责人并确认后才计入个人。追踪光线、坦克正常承伤的技能、恶臭瘴气上身头 3 秒的波及，以及全团减员过半后的记录也需手动确认。排除个人记录不会删除团队数据。'}
      </p>
      <p>
        {en
          ? 'History matches character ID across this and earlier completed pulls of the same boss and difficulty. Movement mechanics divide by pulls where the player was alive and the boss actually used the skill; other types show pull counts only. An empty row does not prove flawless play.'
          : '跨场对比按角色标识匹配同一首领、同一难度的历史尝试，只纳入完整记录。站位类机制只统计角色存活时出现过该技能的场次，其余机制仅显示涉及场次。空白表示没有可比记录。'}
      </p>
      {Number.isFinite(model.late) && (
        <p>
          {en ? 'Late-wipe cutoff' : '收尾阶段起点'} · {clock(model.late, true)}
        </p>
      )}
    </details>
  )
}
function Copy({ value, en, title }: { value: string; en: boolean; title: string }) {
  const [state, show] = useState<'ready' | 'copied' | 'manual'>('ready')
  const text = en ? value : localize(value)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      show('copied')
      setTimeout(() => show('ready'), 2100)
    } catch {
      show('manual')
    }
  }
  return (
    <div className="co-copy">
      <button onClick={copy}>
        {state === 'copied' ? <Check /> : <ClipboardCopy />}
        {state === 'copied' ? (en ? 'Copied' : '已复制') : title}
      </button>
      {state === 'manual' && (
        <textarea
          readOnly
          value={text}
          onFocus={(e) => e.target.select()}
          autoFocus
          aria-label={en ? 'Copy this text' : localize('复制以下内容')}
        />
      )}
    </div>
  )
}
function Skill({ issue, en }: { issue: Finding; en: boolean }) {
  const name = skillName(issue.event, en)
  return (
    <span className="co-spell">
      <AbilityIcon id={issue.event.spellId} name={name} kind="damage" size={26} />
      <b>{name}</b>
    </span>
  )
}
function Tag({ obs, en }: { obs: Observation; en: boolean }) {
  return (
    <span className="co-tag" data-state={obs.verdict}>
      {obs.verdict === 'confirmed'
        ? en
          ? 'Confirmed'
          : '已确认'
        : obs.verdict === 'excused'
          ? en
            ? 'Excused'
            : '已排除'
          : obs.late
            ? en
              ? 'Late wipe'
              : '收尾'
            : obs.owner
              ? en
                ? 'Review'
                : '待复核'
              : en
                ? 'Team'
                : '团队'}
    </span>
  )
}
function Person({ id, r }: { id: string; r: Roster }) {
  const a = r.actors.get(id)!
  const src = classIcon(a.spec)
  return (
    <span className="co-person" style={{ color: nameColor(a) }}>
      {!!src && <img src={src} alt="" />}
      <b data-raw="1">{r.name(id)}</b>
    </span>
  )
}
function Evidence({
  obs,
  f,
  inspect,
  seek,
  en,
}: Pick<Props, 'f' | 'inspect' | 'seek' | 'en'> & { obs: Observation }) {
  const { issue, pull } = obs
  const isHere = f === pull
  const amount = issue.hits.reduce((n, h) => n + (h.amount || 0), 0)
  return (
    <div className="co-event">
      <button onClick={() => inspect(obs)} className="co-event-main">
        <Clock3 />
        {!isHere && <small>{when(pull)}</small>}
        <time>{clock(issue.event.t, true)}</time>
        {!!issue.hits.length && (
          <span>
            {issue.hits.length}
            {en ? (issue.hits.length === 1 ? ' hit' : ' hits') : ' 跳'} · {fmt(amount)}
          </span>
        )}
        {!!issue.deaths.length && (
          <em>
            {en ? 'Last hit' : '末次伤害'} × {issue.deaths.length}
          </em>
        )}
        <Tag obs={obs} en={en} />
        <ChevronRight />
      </button>
      {isHere && (
        <button
          onClick={() => seek(Math.max(0, issue.event.t - 3), obs.owner)}
          title={en ? 'Replay' : '回放'}
          aria-label={(en ? 'Replay ' : '回放 ') + clock(issue.event.t)}
        >
          <Play />
        </button>
      )}
    </div>
  )
}
function History({
  f,
  skill,
  en,
  inspect,
}: Pick<Props, 'f' | 'en' | 'inspect'> & { skill: Recurrence }) {
  const all = skill.timeline
  if (!all || all.length < 2) return null
  const last = all.slice(-8)
  const label = en ? 'Recorded incidents · oldest first' : '计入次数 · 从早到晚'
  return (
    <div className="co-trend">
      <small>
        {all.length > 8 ? (en ? 'Last 8 · ' : '最近 8 场 · ') : ''}
        {label}
      </small>
      <div>
        {last.map(({ pull, rows }, n) => {
          const confirmed = rows.filter((row) => row.verdict === 'confirmed').length
          const time = when(pull)
          const title =
            time +
            ' · ' +
            (pull === f ? (en ? 'This pull' : '本场') : clock(pull.duration)) +
            ' · ' +
            (en ? 'Tracked ' : '计入 ') +
            rows.length +
            ' · ' +
            (en ? 'Confirmed ' : '确认 ') +
            confirmed
          return (
            <button
              key={n}
              title={title}
              aria-label={title}
              aria-current={pull === f ? 'true' : undefined}
              disabled={!rows.length}
              onClick={() => inspect(rows[0])}
            >
              <small>{pull === f ? (en ? 'Now' : '本场') : time.slice(-5)}</small>
              <b>{rows.length || '—'}</b>
            </button>
          )
        })}
      </div>
      <small>
        {en
          ? 'Only pulls where the mechanic was seen. A dash means no tracked incident.'
          : '仅列出有该机制记录的场次。横线表示未计入本场统计，点击数字可查看事件。'}
      </small>
    </div>
  )
}
function Pressure({ model, en, f, seek }: Pick<Props, 'model' | 'en' | 'f' | 'seek'>) {
  if (!model.windows.length) return null
  return (
    <section className="co-pressure">
      <div>
        <strong>{en ? 'Group pressure' : '集中承伤'}</strong>
        <small>
          {en
            ? '6s windows · tracked hits only. Replay starts 3s earlier.'
            : '每段 6 秒，仅统计与机制相关的伤害。点击时间可从该段开始前 3 秒回放。'}
        </small>
      </div>
      <div className="co-peaks">
        {model.windows.map((w) => {
          const names = w.spells.map((e) => skillName(e, en)).join(' / ')
          return (
            <button
              key={w.first}
              onClick={() => seek(Math.max(0, w.first - 3))}
              title={names}
              aria-label={(en ? 'Replay ' : '回放 ') + clock(w.first) + ' · ' + names}
            >
              <time>
                <Play />
                {clock(w.first)} – {clock(Math.min(f.duration, w.first + 6))}
              </time>
              <b>{names}</b>
              <span>
                {w.affected}
                {en ? ' hit' : ' 人受伤'} · {fmt(w.damage)}
                {en ? ' damage' : ' 伤害'}
                {!!w.losses && (
                  <em>
                    {' '}
                    · {w.losses}
                    {en ? (w.losses === 1 ? ' linked death' : ' linked deaths') : ' 次关联阵亡'}
                  </em>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
export function CoachingPanel(props: Props) {
  const { model, mode, en, f, r, inspect } = props
  const [filter, filterBy] = useState<'active' | 'repeat' | 'all' | 'confirmed'>('active')
  const [selected, choose] = useState('')
  const [spell, chooseSpell] = useState('')
  const [search, type] = useState('')
  const t = (zh: string, eng: string) => (en ? eng : zh)
  const visible = model.members
    .filter(
      (m) =>
        (filter === 'active'
          ? m.current.length
          : filter === 'repeat'
            ? m.repeated.length
            : filter === 'confirmed'
              ? m.totals.confirmed
              : true) && memberMatches(r.name(m.id), search),
    )
    .sort(byPriority)
  const member = visible.find((m) => m.id === selected) ?? visible[0]
  const plan = model.plan
  const active = plan.find((c) => c.key === spell) ?? plan[0]
  const actions = model.actions
  const msg = actions
    .slice(0, 3)
    .map((c) => planLine(c, f, en))
    .join('\n\n')
  return (
    <section className="co-wrap">
      <div className="co-sub">
        <span>
          {mode === 'people'
            ? t(
                '同首领同难度 · 含本场共 ' + model.pulls + ' 场。点击时间查看事件。',
                'Same boss and difficulty · ' +
                  model.pulls +
                  ' pulls including this one. Select a time for evidence.',
              )
            : t(
                '本场按关联阵亡、受影响人数排序。排除的记录保留供复查。',
                'Ordered by linked deaths and people affected this pull. Excused evidence stays visible.',
              )}
        </span>
        <Notes en={en} model={model} />
      </div>
      {mode === 'plan' && <Pressure {...props} />}
      {mode === 'people' ? (
        <div className="co-split">
          <div className="co-left">
            <div className="co-tools">
              <label>
                <input
                  type="search"
                  aria-label={t('查找成员', 'Find member')}
                  value={search}
                  placeholder={t('查找成员', 'Find member')}
                  onChange={(e) => type(e.target.value)}
                />
              </label>
              <label>
                <select
                  value={filter}
                  onChange={(e) => filterBy(e.target.value as typeof filter)}
                  aria-label={t('复盘范围', 'Review scope')}
                >
                  <option value="active">{t('本场涉及', 'Involved')}</option>
                  <option value="repeat">{t('同机制重复', 'Repeat cases')}</option>
                  <option value="confirmed">{t('已确认', 'Confirmed')}</option>
                  <option value="all">{t('全部成员', 'All members')}</option>
                </select>
                <ChevronDown />
              </label>
            </div>
            <div className="co-row co-head">
              <span>{t('成员', 'Member')}</span>
              <span>{t('本场次数', 'Cases')}</span>
              <span>{t('关联伤害', 'Damage')}</span>
              <span>{t('重复与影响', 'Follow-up')}</span>
            </div>
            {visible.map((m) => (
              <button
                key={m.id}
                className="co-row"
                aria-pressed={m === member}
                onClick={() => {
                  choose(m.id)
                  if (matchMedia('(max-width:941px)').matches)
                    requestAnimationFrame(() =>
                      document.querySelector('.co-right')?.scrollIntoView({ block: 'start' }),
                    )
                }}
              >
                <Person r={r} id={m.id} />
                <b>{m.current.length}</b>
                <span>{fmt(m.totals.damage)}</span>
                <span
                  className={
                    'co-priority ' + (m.totals.losses ? 'fatal' : m.repeated.length ? 'repeat' : '')
                  }
                >
                  {priority(m, en)}
                </span>
              </button>
            ))}
            {!visible.length && (
              <div className="co-none">
                <p>
                  {t(
                    '没有匹配的成员。未核实的漏断、驱散和分工请看团长计划。',
                    'No matching members. Check Plan for unresolved interrupts, dispels and assignments.',
                  )}
                </p>
                <button
                  onClick={() => {
                    filterBy('all')
                    type('')
                  }}
                >
                  {t('全部成员', 'All members')}
                </button>
              </div>
            )}
          </div>
          <div className="co-right" key={member?.id}>
            {member ? (
              <>
                <div className="co-title">
                  <Person id={member.id} r={r} />
                  <small>
                    {t('参战', 'Attended')} {member.attendance} / {model.pulls}
                  </small>
                  {!!member.current.length && (
                    <Copy
                      value={reminder(member, f, r, en)}
                      en={en}
                      title={t('复制重点提示', 'Copy top reminder')}
                    />
                  )}
                </div>
                <p className="co-stats">
                  {member.totals.hits}
                  {t(' 次命中', member.totals.hits === 1 ? ' hit' : ' hits')} ·{' '}
                  {member.totals.count}
                  {t(' 段记录', member.totals.count === 1 ? ' incident' : ' incidents')} ·{' '}
                  {member.totals.losses}
                  {t(
                    ' 次关联阵亡',
                    member.totals.losses === 1 ? ' linked death' : ' linked deaths',
                  )}{' '}
                  · {member.totals.confirmed}
                  {t(' 次已确认', ' confirmed')}
                  {member.personalDamage > 0 && member.damageTaken >= member.personalDamage && (
                    <span>
                      {' '}
                      · {t('关联伤害占个人承伤', 'Share of own damage taken')}{' '}
                      {((member.personalDamage / member.damageTaken) * 100).toFixed(1)}%
                    </span>
                  )}
                </p>
                {member.skills.map((s, k) => {
                  const first = s.rows[0]
                  const here = s.current.length
                  const old = s.rows.filter((row) => row.pull !== f)
                  return (
                    <div className="co-skill" key={s.key}>
                      <div className="co-title">
                        <Skill en={en} issue={first.issue} />
                        <strong>{frequency(s, en)}</strong>
                      </div>
                      {here ? (
                        <p>
                          {t('本场', 'This pull')} {here} {t('次', here === 1 ? 'case' : 'cases')} ·{' '}
                          {fmt(s.totals.damage)} {t('关联伤害', 'damage')} · {t('影响', 'Affected')}{' '}
                          {s.totals.affected}{' '}
                          {t('人', s.totals.affected === 1 ? 'player' : 'players')}
                        </p>
                      ) : (
                        <p>{t('本场未见同类记录', 'Not observed in this pull')}</p>
                      )}
                      <History skill={s} en={en} f={f} inspect={inspect} />
                      {!!here && (
                        <p className="co-tip">
                          {adviceFor(first.issue, first.pull, en)}
                          <CardSource
                            issue={first.issue}
                            f={first.pull}
                            en={en}
                            journal={props.journal}
                          />
                        </p>
                      )}
                      {s.current.map((obs) => (
                        <Evidence key={obs.index} obs={obs} {...props} />
                      ))}
                      {!!old.length && (
                        <details open={k === 0 && here > 0 && old.length <= 3}>
                          <summary>
                            {t('此前尝试', 'Earlier pulls')} · {old.length}
                          </summary>
                          {old.map((obs, i) => (
                            <Evidence key={i} obs={obs} {...props} />
                          ))}
                        </details>
                      )}
                    </div>
                  )
                })}
                {!member.skills.length && (
                  <div className="co-none">
                    {t('已加载的尝试里没有计入记录。', 'No tracked records in the loaded pulls.')}
                  </div>
                )}
              </>
            ) : (
              <div className="co-none">
                <Eye />
                {t(
                  '选择成员，查看相关技能、触发时间和改进建议。',
                  'Select a member for mechanics, timing and advice.',
                )}
              </div>
            )}
          </div>
        </div>
      ) : active ? (
        <div className="co-split">
          <div className="co-left">
            <div className="co-plan-top">
              <b>{t('本场机制', 'Mechanics')}</b>
              {!!msg && (
                <Copy
                  value={msg}
                  en={en}
                  title={t(
                    '复制前 ' + Math.min(3, actions.length) + ' 项安排',
                    'Copy top ' + Math.min(3, actions.length) + ' calls',
                  )}
                />
              )}
            </div>
            {plan.map((c) => (
              <button
                className="co-planrow"
                key={c.key}
                aria-pressed={c === active}
                onClick={() => {
                  chooseSpell(c.key)
                  if (matchMedia('(max-width:941px)').matches)
                    requestAnimationFrame(() =>
                      document.querySelector('.co-right')?.scrollIntoView({ block: 'start' }),
                    )
                }}
              >
                <Skill issue={c.issue} en={en} />
                <span>
                  {c.casts
                    ? c.totals.count + '/' + c.casts + t(' 漏断', ' missed')
                    : c.totals.count + t(' 条', ' events')}
                </span>
                <span>{c.totals.affected + t(' 人', ' hit')}</span>
                <em>{c.totals.losses ? c.totals.losses + t(' 阵亡', ' died') : '—'}</em>
              </button>
            ))}
          </div>
          <div className="co-right" key={active.key}>
            <div className="co-title">
              <Skill issue={active.issue} en={en} />
              <small>
                {clock(active.first)}
                {active.last !== active.first ? ' – ' + clock(active.last) : ''}
              </small>
              <button onClick={() => inspect(active.rows[0])}>
                {t('查看事件', 'Evidence')}
                <ChevronRight />
              </button>
            </div>
            {active.casts ? (
              <p className="co-stats">
                {active.totals.count} / {active.casts} {t('次漏断', 'casts unstopped')} ·{' '}
                {Math.round((active.totals.count * 100) / active.casts)}% · {active.attempts}{' '}
                {t(
                  '次有打断尝试',
                  active.attempts === 1
                    ? 'unstopped cast with a kick attempt'
                    : 'unstopped casts with kick attempts',
                )}
              </p>
            ) : (
              <p className="co-stats">
                {active.totals.count}
                {t(' 条记录', active.totals.count === 1 ? ' record' : ' records')} ·{' '}
                {fmt(active.totals.damage)} {t('伤害', 'damage')} · {active.totals.losses}
                {t(' 次关联阵亡', active.totals.losses === 1 ? ' linked death' : ' linked deaths')}
              </p>
            )}
            <p className="co-tip">
              {adviceFor(active.issue, f, en)}
              <CardSource issue={active.issue} f={f} en={en} journal={props.journal} />
            </p>
            {active.owners.length > 0 && (
              <p className="co-links">
                {t('涉及成员', 'Tracked members')} ·{' '}
                {active.owners.map((id) => (
                  <Person key={id} id={id} r={r} />
                ))}
              </p>
            )}
            <ol>
              {active.rows.map((obs) => (
                <li key={obs.index}>
                  {(!!obs.issue.affected.length || obs.assigned) && (
                    <small>
                      {obs.assigned
                        ? t('原定', 'Assigned') + ' ' + r.name(obs.assigned) + ' · '
                        : ''}
                      {obs.issue.affected.map((id) => r.name(id)).join(' / ')}
                    </small>
                  )}
                  <Evidence obs={obs} {...props} />
                </li>
              ))}
            </ol>
          </div>
        </div>
      ) : (
        <div className="co-none">
          {t(
            '本场暂无可归类的机制记录。可在「事件证据」中查看阵亡前后的情况。',
            'No matching mechanics here. Inspect the evidence around deaths.',
          )}
        </div>
      )}
    </section>
  )
}
