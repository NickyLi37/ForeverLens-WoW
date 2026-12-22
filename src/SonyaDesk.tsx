import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Ghost,
  Orbit,
  Play,
  ShieldAlert,
  Timer,
} from 'lucide-react'
import { clock, fmt, nameColor, type Roster } from './analysis.ts'
import { classIcon } from './art.ts'
import { AbilityIcon } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { currentLocale, language, t as translate } from './locale.ts'
import { taiwan } from './clientNames.ts'
import {
  SONYA,
  beamMovement,
  firstTankLosses,
  ravenHistory,
  sonyaPulls,
  sonyaReport,
  sphereBuckets,
  type SonyaPhase,
  type SonyaReport,
} from './sonya.ts'
import type { Fight, LogEvent } from './model.ts'

type Panel = 'adds' | 'control' | 'orbs' | 'move' | 'tank'
type Props = {
  f: Fight
  r: Roster
  all: Fight[]
  pick: (id: string) => void
  seek: (time: number, follow?: string) => void
  review?: boolean
  hold?: (active: boolean) => void
}
type Context = Props & { data: SonyaReport; open: (value: Panel) => void }
type Active = Context & { p: SonyaPhase }
const t = (cn: string, en: string) => (language() ? en : cn)
const seconds = (v: number) => v.toFixed(1) + t(' 秒', 's')
const pct = (n: number) => (100 * n).toFixed(1) + '%'
const sum = (events: LogEvent[]) => events.reduce((a, e) => a + (e.amount ?? 0), 0)
const followUp = new WeakMap<Fight, Panel>()
const at = (n: number) => clock(Math.round(n * 10) / 10, true).slice(0, -2)
const actual = (ev: LogEvent) => ev.kind === 'damage' && (ev.amount ?? 0) > 0

function Player({ r, id }: { r: Roster; id: string }) {
  const a = r.actors.get(id)
  const pic = classIcon(a?.spec)
  return (
    <span className="sy-name" style={{ color: a?.kind === 'player' ? nameColor(a) : undefined }}>
      {pic && <img src={pic} alt="" />}
      {r.name(id)}
    </span>
  )
}
function Time({
  c,
  time,
  who,
  back = 2,
  children,
}: {
  c: Props
  time: number
  who?: string
  back?: number
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      className="sy-time"
      title={t('回放 ', 'Replay ') + clock(time, true)}
      onClick={() =>
        c.seek(
          Math.max(0, time - back),
          who && c.r.actors.get(who)?.samples.length ? who : undefined,
        )
      }
    >
      <Play />
      {children ?? at(time)}
    </button>
  )
}
function Spell({ e }: { e: LogEvent }) {
  return (
    <span className="sy-spell">
      <AbilityIcon name={e.spell} id={e.spellId} size={17} kind={e.kind} />
      {abilityName(e.spell, e.spellId)}
    </span>
  )
}
function Note({ children }: { children: ReactNode }) {
  return <div className="sy-note">{children}</div>
}
function Grid({ labels, children }: { labels: string[]; children: ReactNode }) {
  return (
    <div className="sy-scroll">
      <table>
        <thead>
          <tr>
            {labels.map((label) => (
              <th key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
function Go({ children, run }: { children: ReactNode; run: () => void }) {
  return (
    <button type="button" className="sy-go" onClick={run}>
      {children}
      <ArrowRight />
    </button>
  )
}

export function SonyaDesk(props: Props) {
  const { f, review, hold } = props
  const [panel, setPanel] = useState<Panel | null>(() => followUp.get(f) ?? null)
  useEffect(() => {
    followUp.delete(f)
  }, [f])
  useEffect(() => {
    hold?.(panel !== null)
    return () => hold?.(false)
  }, [panel, hold])
  const data = sonyaReport(f)
  if (!data) return null
  const shortName =
    currentLocale() === 'zh-TW' ? taiwan.bosses[SONYA].split(/[·‧]/)[0] : t('索尼娅', 'Sonya')
  const c = { ...props, data, open: setPanel }
  const p = data.phase
  const tabs = [
    ['adds', Ghost, t('复仇之魂', 'Spirits'), p?.spirits.length ?? '—'],
    ['control', Timer, t('化身昏迷', 'Stun time'), p ? seconds(p.covered) : '—'],
    ['orbs', Orbit, t('法球承伤', 'Sphere damage'), p ? fmt(p.loss) : '—'],
    [
      'move',
      Crosshair,
      t('多人刀扇 / 光线连中', 'Fan / Beam'),
      data.multi.length + ' / ' + data.repeated.length,
    ],
    ['tank', ShieldAlert, t('P3 倒坦', 'Tank deaths'), p?.recaps.length ?? '—'],
  ] as const
  const first = p?.recaps[0]
  return (
    <section
      className={'sy-desk' + (review ? ' sy-review' : '')}
      aria-label={shortName + t('专项复盘', ' review')}
    >
      <div className="sy-heading">
        <strong>
          {shortName} <span> / </span>{' '}
          {p ? t('P3 复仇化身', 'P3 · Avatar') : t('刀扇与渡鸦印记', 'Fan & Mark')}
        </strong>
        {p ? (
          <Time c={c} time={p.from} />
        ) : (
          <span>{t('未记录到化身阶段', 'Avatar phase not observed')}</span>
        )}
        {p?.dead && <b className="sy-ok">{t('化身已击杀', 'Avatar slain')}</b>}
        {first && (
          <button type="button" onClick={() => setPanel('tank')} className="sy-first">
            {t('首次倒坦', 'First tank loss')} +{seconds(first.death.t - p!.from)} ·{' '}
            <Player r={c.r} id={first.who} />
          </button>
        )}
        {panel && (
          <button type="button" className="sy-close" onClick={() => setPanel(null)}>
            {t('收起', 'Close')}
            <ChevronUp />
          </button>
        )}
      </div>
      <div className="sy-tabs">
        {tabs.map(([k, Icon, label, value]) => (
          <button
            type="button"
            data-sy={k}
            key={k}
            disabled={!p && k !== 'move' && k !== 'adds'}
            aria-expanded={panel === k}
            onClick={() => setPanel(panel === k ? null : k)}
          >
            <span>
              <Icon />
              {label}
            </span>
            <b>{value}</b>
            {panel === k ? <ChevronUp /> : <ChevronDown />}
          </button>
        ))}
      </div>
      {panel && (
        <div className="sy-body" data-sy-view={panel}>
          {panel === 'adds' && <Spirits {...c} />}
          {p && panel === 'control' && <Control {...c} p={p} />}
          {p && panel === 'orbs' && <Spheres {...c} p={p} />}
          {panel === 'move' && <Movement {...c} />}
          {p && panel === 'tank' && <Tanks {...c} p={p} />}
        </div>
      )}
    </section>
  )
}

function PhaseTrack(c: Active) {
  const { p, f } = c
  const pos = (time: number) =>
    100 * Math.max(0, Math.min(1, (time - p.from) / Math.max(0.001, f.duration - p.from)))
  const span = (a: number, b: number) => ({
    left: pos(a) + '%',
    width: Math.max(0.3, pos(b) - pos(a)) + '%',
  })
  function marker(k: string, time: number, label: string, end?: number, who?: string) {
    return (
      <button
        type="button"
        key={k}
        title={at(time) + ' · ' + label}
        aria-label={at(time) + ' · ' + label}
        style={end == null ? { left: pos(time) + '%' } : span(time, end)}
        onClick={() => c.seek(Math.max(0, time - 2), who)}
      />
    )
  }
  return (
    <div className="sy-track">
      <div>
        <b>P3</b>
        <div className="sy-clock">
          <span>{clock(p.from)}</span>
          <span>{clock(f.duration)}</span>
        </div>
      </div>
      <div>
        <b>{t('新出现', 'Spirits')}</b>
        <div className="sy-spirit">
          {p.spirits.map((s, i) => marker('s' + i, s.first, '#' + (i + 1)))}
        </div>
      </div>
      <div>
        <b>{t('硬控', 'Stuns')}</b>
        <div className="sy-stun">
          {p.stuns.map(({ e, by, end }, i) =>
            marker('c' + i, e.t, c.r.name(by) + ' · ' + abilityName(e.spell, e.spellId), end, by),
          )}
        </div>
      </div>
      <div>
        <b>{t('冰箱 / 石化', 'Block / Stone')}</b>
        <div className="sy-protect">
          {p.protections.map((w, i) =>
            marker(
              'p' + i,
              w.start,
              c.r.name(w.who) + ' · ' + (w.stone ? t('石化', 'Stone') : t('冰箱', 'Ice Block')),
              w.end,
              w.who,
            ),
          )}
        </div>
      </div>
      <div>
        <b>{t('倒坦', 'Tank deaths')}</b>
        <div className="sy-loss">
          {p.recaps.map((d, i) => marker('d' + i, d.death.t, c.r.name(d.who), undefined, d.who))}
        </div>
      </div>
    </div>
  )
}

function Spirits(c: Context) {
  const { data, f, all, pick } = c
  const p = data.phase
  const pulls = sonyaPulls(all, f)
  return (
    <>
      {p && (
        <>
          <div className="sy-caption">
            <b>
              {t('化身在场', 'Avatar window')} {seconds(p.until - p.from)}
            </b>
            <span>
              {t('转火首击', 'First hit')}{' '}
              {p.firstAttack == null ? '—' : '+' + seconds(p.firstAttack - p.from)}
            </span>
            <span>
              {t('对化身伤害', 'To Avatar')} {fmt(p.avatarDamage)}
            </span>
            <span>
              {p.dead
                ? t('击杀', 'Slain')
                : p.ended
                  ? t('减伤结束', 'Aura ended')
                  : t('未记录到化身阵亡', 'No death event')}{' '}
              {p.ended && <Time c={c} time={p.until} />}
            </span>
          </div>
          <PhaseTrack {...c} p={p} />
          <Note>
            {p.observed &&
              t(
                '缺少召唤记录，从首次出现时开始计时。',
                'No summon marker. Timing starts at first evidence. ',
              )}
            {t(
              '每只复仇之魂只计一次，时间以首次出现的战斗事件为准，包括近战和受击。未留下记录的复仇之魂无法计入。点击标记可回放。',
              'Distinct spirits in the log, including melee and incoming hits. First activity can lag the summon. Adds with no events are invisible. Click marks to replay.',
            )}
          </Note>
          <details>
            <summary>
              {t('逐只查看复仇之魂', 'Individual spirits')} · {p.spirits.length}
            </summary>
            <Grid
              labels={[
                '#',
                t('首次出现', 'First seen'),
                t('末次活动', 'Last seen'),
                t('法球施法', 'Sphere casts'),
                t('受伤 / 免疫', 'Hits / immune'),
                t('团队承伤', 'Damage'),
              ]}
            >
              {p.spirits.map((s, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>
                    <Time c={c} time={s.first} />
                  </td>
                  <td>{at(s.last)}</td>
                  <td>{s.casts}</td>
                  <td>
                    {s.hits} / {s.immunes}
                  </td>
                  <td>{fmt(s.loss)}</td>
                </tr>
              ))}
            </Grid>
          </details>
        </>
      )}
      <h4>
        {t('同一份日志 · 各场对比', 'Pulls from this log')}
        <small>{t('按开战时间', 'In pull order')}</small>
      </h4>
      <Grid
        labels={[
          t('开战', 'Pull'),
          t('复仇之魂', 'Adds'),
          t('硬控', 'Stuns'),
          t('进入 P3 至倒坦', 'First tank'),
          t('倒坦前法球', 'Before loss'),
          t('法球总伤', 'Spheres'),
          t('化身', 'Avatar'),
        ]}
      >
        {pulls.map((a) => {
          const q = sonyaReport(a)!.phase,
            d = q?.recaps[0]
          return (
            <tr key={a.id} className={a === f ? 'sy-active' : ''}>
              <td>
                <button
                  type="button"
                  className="sy-go"
                  disabled={a === f}
                  onClick={() => {
                    followUp.set(a, 'adds')
                    pick(a.id)
                  }}
                >
                  {a.started.slice(11, 19)}
                </button>
              </td>
              <td>{q?.spirits.length ?? '—'}</td>
              <td>{q ? seconds(q.covered) : '—'}</td>
              <td>{q && d ? '+' + seconds(d.death.t - q.from) : '—'}</td>
              <td>{q && d ? fmt(q.beforeLoss) : '—'}</td>
              <td>{q ? fmt(q.loss) : '—'}</td>
              <td className={q?.dead ? 'sy-ok' : ''}>
                {q?.dead ? t('已击杀', 'Slain') : q ? t('未确认', 'Unknown') : '—'}
              </td>
            </tr>
          )
        })}
      </Grid>
    </>
  )
}

function Control(c: Active) {
  const { p, r } = c
  const misses = p.controls.filter((a) => !a.success && a.type === 'stun')
  const taunts = p.controls.filter((a) => a.type === 'taunt' && a.success)
  const overlap = p.stuns.reduce((x, y) => x + y.overlap, 0)
  const unknown = p.stuns.filter((a) => a.end == null).length
  const people = [...new Set(p.controls.map((a) => a.by))]
  return (
    <>
      <div className="sy-caption">
        <b>
          {t('昏迷覆盖', 'Stun uptime')} {pct(p.coverage)} · {seconds(p.covered)}
        </b>
        <span>
          {t('生效', 'Landed')} {p.stuns.length}
        </span>
        <span>
          {t('未生效', 'Failed')} {misses.length}
        </span>
        <span>
          {t('重叠', 'Overlap')} {seconds(overlap)}
        </span>
        <span>
          {t('嘲讽', 'Taunts')} {taunts.length}
        </span>
      </div>
      <PhaseTrack {...c} />
      {p.longest && (
        <Note>
          {p.recaps.length > 0 && (
            <b>
              {t('首次倒坦前控制时长 ', 'Stuns before first tank loss ')}
              {seconds(p.secondsBefore)} ·{' '}
            </b>
          )}
          {t('最长无控制时长', 'Longest gap')} <Time c={c} time={p.longest.from} /> –{' '}
          {at(p.longest.to)} · {seconds(p.longest.to - p.longest.from)}
          {t(
            '。仅统计有起止记录的昏迷，重叠时段只计一次。嘲讽单独列出。',
            ' · Only closed stuns count. Overlaps count once. Taunts are separate.',
          )}
          {!!unknown && t(' 缺少结束记录 ', ' Missing ends ')}
          {!!unknown && unknown}
        </Note>
      )}
      {people.length > 0 && (
        <div className="sy-casters">
          {people.map((who) => {
            const stuns = p.stuns.filter((a) => a.by === who)
            const length = stuns.reduce(
              (x, y) => x + Math.max(0, Math.min(y.end ?? y.e.t, p.until) - y.e.t),
              0,
            )
            return (
              <div key={who}>
                <Player r={r} id={who} /> <b>{seconds(length)}</b>
                <small>
                  {t('昏迷', 'Stuns')} {stuns.length} · {t('未生效', 'Failed')}{' '}
                  {misses.filter((a) => a.by === who).length} · {t('嘲讽', 'Taunts')}{' '}
                  {taunts.filter((a) => a.by === who).length}
                </small>
              </div>
            )
          })}
        </div>
      )}
      <h4>
        {t('控制接力', 'Control sequence')}
        <small>{t('宠物技能计入主人', 'Pets credited to owners')}</small>
      </h4>
      {p.controls.length ? (
        <Grid
          labels={[
            t('时间', 'Time'),
            t('成员', 'Player'),
            t('技能', 'Ability'),
            t('结果', 'Outcome'),
            t('重叠', 'Overlap'),
          ]}
        >
          {p.controls.map(({ e, end, by, type, success, overlap }, i) => (
            <tr key={i}>
              <td>
                <Time c={c} time={e.t} who={by} />
              </td>
              <td>
                <Player r={r} id={by} />
              </td>
              <td>
                <Spell e={e} />
              </td>
              <td className={!success ? 'sy-bad' : type === 'stun' ? 'sy-ok' : ''}>
                {!success
                  ? translate(e.extra || '未命中')
                  : type === 'taunt'
                    ? t('嘲讽', 'Taunt')
                    : end != null
                      ? seconds(end - e.t)
                      : t('结束未知', 'End unknown')}
              </td>
              <td>{overlap > 0.05 ? seconds(overlap) : '—'}</td>
            </tr>
          ))}
        </Grid>
      ) : (
        <Note>
          {t(
            '未记录到对化身施放的已知控制技能。',
            'No known stun or taunt outcomes on the Avatar.',
          )}
        </Note>
      )}
    </>
  )
}
function SphereGraph({ c, until }: { c: Active; until: number }) {
  const { p } = c
  const { buckets, step } = sphereBuckets(p.orbs, p.from, until)
  const max = Math.max(1, ...buckets.map((b) => b.hits + b.immune))
  return (
    <div className="sy-hist">
      <div className="sy-caption">
        <b>{t('法球命中情况', 'Sphere outcomes')}</b>
        <span className="sy-bad">{t('受伤', 'Hits')}</span>
        <span className="sy-ok">{t('免疫', 'Immune')}</span>
        <span>
          {t('每格 ', 'Per bar ')}
          {seconds(step)} · {t('点击柱形图回放', 'Click to replay')}
        </span>
      </div>
      <div className="sy-bars">
        {buckets.map((b) => {
          const label =
            at(b.start) +
            ' – ' +
            at(b.end) +
            ' · ' +
            t('受伤 ', 'Hits ') +
            b.hits +
            ' / ' +
            fmt(b.loss) +
            ' · ' +
            t('免疫 ', 'Immune ') +
            b.immune
          return (
            <button
              key={b.start}
              title={label}
              aria-label={label}
              disabled={!(b.hits + b.immune)}
              type="button"
              onClick={() => c.seek(Math.max(0, b.start - 1))}
            >
              <i style={{ height: (100 * b.immune) / max + '%' }} />
              <i style={{ height: (100 * b.hits) / max + '%' }} />
            </button>
          )
        })}
      </div>
      <div className="sy-clock">
        <span>{at(p.from)}</span>
        <span>{at(until)}</span>
      </div>
    </div>
  )
}
function Spheres(c: Active) {
  const { p, r } = c
  const [before, limit] = useState(false)
  const [selected, select] = useState('')
  const rows = p.targets
    .map((row) => {
      const events = before ? row.events.filter((e) => e.t <= p.cutoff) : row.events
      const hits = events.filter(actual)
      const none = events.filter((e) => e.kind === 'miss')
      const immunity = none.filter((e) => e.extra === '免疫' || e.extra === 'IMMUNE')
      const absorbs = none.filter((e) => e.extra === '吸收' || e.extra === 'ABSORB').length
      const protections = p.protections.filter((w) => w.who === row.who)
      const cover = (stone: boolean) =>
        protections
          .filter((w) => w.stone === stone)
          .reduce((a, w) => a + w.immunes.filter((e) => !before || e.t <= p.cutoff).length, 0)
      const ice = cover(false),
        stone = cover(true)
      return {
        who: row.who,
        hits,
        events,
        loss: sum(hits),
        ice,
        stone,
        unknown: immunity.length - ice - stone,
        absorbs,
        avoided: none.length - immunity.length - absorbs,
      }
    })
    .filter((x) => x.events.length)
    .sort((a, b) => b.loss - a.loss || b.events.length - a.events.length)
  const loss = before ? p.beforeLoss : p.loss
  const chosen = rows.find((x) => x.who === selected)
  const windows = p.protections.filter((w) => !before || w.start <= p.cutoff)
  return (
    <>
      <div className="sy-caption">
        <b>
          {t('团队承伤', 'Health lost')} {fmt(loss)}
        </b>
        <span>
          {t('免疫', 'Immune')} {before ? p.beforeImmune : p.immunes}
        </span>
        <span>
          {t('受伤次数', 'Hits')} {rows.reduce((s, v) => s + v.hits.length, 0)}
        </span>
        <div className="sy-options">
          <button type="button" aria-pressed={!before} onClick={() => limit(false)}>
            {t('全阶段', 'All P3')}
          </button>
          <button
            type="button"
            disabled={!p.recaps.length}
            aria-pressed={before}
            onClick={() => limit(true)}
          >
            {t('首次倒坦前', 'Before tank loss')}
          </button>
        </div>
      </div>
      <PhaseTrack {...c} />
      {p.recaps.length > 0 && (
        <Note>
          {t('首次倒坦', 'First tank loss')}{' '}
          <Time c={c} time={p.cutoff} who={p.recaps[0].who} back={5} />
          {' · '}
          {p.beforeSpirits}
          {t(' 只复仇之魂，团队受到的法球伤害 ', ' spirits, sphere damage ')}
          {fmt(p.beforeLoss)} · {t('免疫 ', 'immune ')}
          {p.beforeImmune}
          {p.protections[0]?.start > p.cutoff && (
            <strong className="sy-bad">
              {t(' · 首次记录到冰箱或石化时，坦克已阵亡', ' · First block or stone came after this death')}
            </strong>
          )}
        </Note>
      )}
      <SphereGraph c={c} until={before ? p.cutoff : c.f.duration} />
      <h4>
        {t('冰箱与石化 · 接球记录', 'Ice Block and Petrification')}
        <small>{t('仅统计效果持续期间的免疫', 'Only immunity events during the aura')}</small>
      </h4>
      {windows.length ? (
        <Grid
          labels={[
            t('生效时间', 'Active'),
            t('成员', 'Player'),
            t('技能', 'Effect'),
            t('免疫', 'Immune'),
            t('个人承伤', 'Self loss'),
            t('队友受伤次数 / 伤害', 'Other hits / loss'),
          ]}
        >
          {windows.map((w, i) => {
            const stop = before ? p.cutoff : c.f.duration
            const leaks = w.leaks.filter((e) => e.t <= stop)
            return (
              <tr key={i}>
                <td>
                  <Time c={c} time={w.start} who={w.who} /> –{' '}
                  {w.end == null && !before ? '?' : at(Math.min(w.end ?? stop, stop))}
                </td>
                <td>
                  <Player r={r} id={w.who} />
                </td>
                <td>
                  <span className="sy-spell">
                    <AbilityIcon
                      id={w.stone ? 17624 : 11958}
                      name={w.stone ? '石化' : '寒冰屏障'}
                      size={17}
                    />
                    {w.stone ? t('石化', 'Stone') : t('冰箱', 'Block')}
                  </span>
                </td>
                <td className="sy-ok">{w.immunes.filter((e) => e.t <= stop).length}</td>
                <td>{fmt(sum(w.hits.filter((e) => e.t <= stop)))}</td>
                <td>
                  {leaks.length ? (
                    <Time c={c} time={leaks[0].t} who={leaks[0].dst}>
                      {leaks.length} / {fmt(sum(leaks))}
                    </Time>
                  ) : (
                    '0'
                  )}
                </td>
              </tr>
            )
          })}
        </Grid>
      ) : (
        <Note>
          {t(
            '所选时段内未记录到寒冰屏障或石化效果。',
            'No Ice Block or Petrification aura in this window.',
          )}
        </Note>
      )}
      {windows.map((w, i) => {
        const stop = before ? p.cutoff : c.f.duration
        const leaks = w.leaks.filter((e) => e.t <= stop)
        const confirmed = w.immunes.some((e) => e.t <= stop)
        const others = [...new Set(leaks.map((e) => e.dst))]
          .map((who) => ({ who, rows: leaks.filter((e) => e.dst === who) }))
          .sort((a, b) => sum(b.rows) - sum(a.rows))
        return (
          <details key={i}>
            <summary>
              {at(w.start)} · {r.name(w.who)} ·{' '}
              {confirmed
                ? t('免疫已确认', 'Immunity confirmed')
                : t('未见免疫', 'No observed immunity')}
              {' · '}
              {others.length
                ? t('同期另有 ', 'Allies hit ') + others.length + t(' 名队友受伤', '')
                : t('同期队友未记录到伤害', 'No sphere damage to allies')}
            </summary>
            <div className="sy-chips">
              {others.map((o) => (
                <Time key={o.who} c={c} who={o.who} time={o.rows[0].t}>
                  <Player r={r} id={o.who} /> ×{o.rows.length} · {fmt(sum(o.rows))}
                </Time>
              ))}
              {!others.length && <Time c={c} time={w.start} who={w.who} />}
            </div>
          </details>
        )
      })}
      <h4>
        {t('法球承伤明细', 'Sphere recipients')}
        <small>{t('点击成员展开明细', 'Select a player for events')}</small>
      </h4>
      {!rows.length ? (
        <Note>{t('未记录到法球对成员的命中或未命中事件。', 'No sphere outcome on a player.')}</Note>
      ) : (
        <Grid
          labels={[
            t('成员', 'Player'),
            t('受伤次数 / 伤害', 'Hits / loss'),
            t('冰箱', 'Block'),
            t('石化', 'Stone'),
            t('其他免疫', 'Other immune'),
            t('全吸收', 'Absorbed'),
            t('其他未中', 'Avoided'),
          ]}
        >
          {rows.map((row) => (
            <tr key={row.who} className={chosen === row ? 'sy-active' : ''}>
              <td>
                <button
                  type="button"
                  className="sy-person"
                  aria-expanded={chosen === row}
                  onClick={() => select(chosen === row ? '' : row.who)}
                >
                  <Player r={r} id={row.who} />
                  <ChevronDown />
                </button>
              </td>
              <td className="sy-bar">
                <i style={{ width: (100 * row.loss) / Math.max(1, rows[0].loss) + '%' }} />
                <b>
                  {row.hits.length} / {fmt(row.loss)}
                </b>
              </td>
              <td>{row.ice}</td>
              <td>{row.stone}</td>
              <td>{row.unknown}</td>
              <td>{row.absorbs}</td>
              <td>{row.avoided}</td>
            </tr>
          ))}
        </Grid>
      )}
      {chosen && (
        <div className="sy-chips">
          <Player id={chosen.who} r={r} />
          {chosen.events.map((e, i) => (
            <Time c={c} key={i} time={e.t} who={e.dst}>
              {at(e.t)} · {actual(e) ? fmt(e.amount!) : translate(e.extra ?? '未命中')}
            </Time>
          ))}
        </div>
      )}
      <Note>
        {t(
          '仅统计法球对成员的实际结果，不重复计算施法。队友可能同时被其他复仇之魂击中。多人的免疫时段有重叠时，队友承伤不能直接相加。',
          'Player outcomes only. Casts are separate. Other spirits may still hit allies. Do not add up ally losses in overlapping windows.',
        )}
      </Note>
    </>
  )
}

function MarkedPlayers({ c, all }: { c: Context; all: boolean }) {
  const { data, f, r } = c
  const rounds = data.volleys
  if (!rounds.length) return null
  const rows = rounds.filter((v) => all || v.marks.some((m) => m.repeated) || v.others.length)
  const fired = rounds.filter((v) => v.complete)
  const entries = fired.flatMap((v) => v.marks)
  const multi = entries.filter((m) => m.repeated)
  const names = ravenHistory(c.all, f)
  return (
    <div className="sy-marked">
      <h4>
        {t('点名与跑线', 'Marked players')} · {rounds.length} {t('轮', 'waves')}
        <small>
          {t('点名记录 ', 'Marks ')}
          {rounds.flatMap((v) => v.marks).reduce((n, m) => n + m.calls, 0)}
          {' · '}
          {t('发射记录完整 ', 'Complete ')}
          {fired.length} / {rounds.length}
        </small>
      </h4>
      <div className="sy-caption">
        <span>
          {t('点名人次', 'Player rounds')} <b>{entries.length}</b>
        </span>
        <span>
          {t('未记录到伤害', 'No loss')}{' '}
          <b className="sy-ok">{entries.filter((m) => !m.hits.length).length}</b>
        </span>
        <span>
          {t('点名后同线重复命中', 'Repeated while marked')} <b className="sy-bad">{multi.length}</b>
        </span>
        <span>
          {t('非点名成员受伤次数', 'Other hits')}{' '}
          <b>{fired.flatMap((v) => v.others).reduce((n, m) => n + m.hits.length, 0)}</b>
        </span>
      </div>
      {rows.length ? (
        <Grid
          labels={[
            t('点名时间', 'Mark'),
            t('点名成员 · 受伤次数 / 伤害', 'Marked · hits / loss'),
            t('同轮其他承伤', 'Others hit'),
            t('团队承伤', 'Total loss'),
          ]}
        >
          {rows.map((v, i) => (
            <tr key={i}>
              <td>
                <Time c={c} time={v.at} back={1} />
                {!v.complete && (
                  <small>
                    {v.rays.length ? t('记录不全', 'Partial') : t('未见发射', 'No launch')}
                  </small>
                )}
              </td>
              <td>
                {v.marks.map((m) => (
                  <div key={m.who}>
                    <button
                      type="button"
                      className="sy-person"
                      onClick={() =>
                        c.seek(
                          Math.max(0, m.at - 1),
                          r.actors.get(m.who)?.samples.length ? m.who : undefined,
                        )
                      }
                    >
                      <Player id={m.who} r={r} />
                      {m.calls > 1 && <b>{t('双点', 'Double mark')}</b>}
                      {m.missed && <small>{translate(m.missed.extra ?? '未命中')}</small>}
                      {m.hits.length ? (
                        <strong className={m.repeated ? 'sy-bad' : ''}>
                          ×{m.hits.length} / {fmt(m.loss)}
                          {m.repeated ? t(' 同线', ' repeat') : ''}
                        </strong>
                      ) : v.complete ? (
                        <strong className="sy-ok">{t('未记录到伤害', 'No loss')}</strong>
                      ) : (
                        '—'
                      )}
                      {m.move && (
                        <small>
                          {m.move.yards.toFixed(1)}
                          {t(' 码', ' yd')}
                        </small>
                      )}
                    </button>
                  </div>
                ))}
              </td>
              <td className="sy-wrap">
                {v.others.length
                  ? v.others.map((o) => (
                      <button
                        type="button"
                        className="sy-person"
                        key={o.who}
                        onClick={() =>
                          c.seek(
                            Math.max(0, v.at - 1),
                            r.actors.get(o.who)?.samples.length ? o.who : undefined,
                          )
                        }
                      >
                        <Player id={o.who} r={r} />
                        <b className={o.repeated ? 'sy-bad' : ''}>
                          ×{o.hits.length} / {fmt(o.loss)}
                        </b>
                      </button>
                    ))
                  : '—'}
              </td>
              <td>{v.complete || v.loss ? fmt(v.loss) : '—'}</td>
            </tr>
          ))}
        </Grid>
      ) : (
        <Note>
          {t(
            '本场未发现点名成员被同一条光线多次命中，也未记录到其他队友受伤。可切换至「全部轮次」查看。',
            'No repeats on marked players or damage to others. Select All waves to inspect every mark.',
          )}
        </Note>
      )}
      <Note>
        {t(
          '以读条开始时的渡鸦印记确认点名目标。距离为点名至发射时的直线位移，缺少坐标时留空。两座雕像同时发射时，不按点名顺序推断光线归属。分别被两条光线命中一次不算重复命中。点击成员可回放。',
          'Marks come from the start of the cast. Yards show displacement until launch when positions exist. Simultaneous casts identify the marked players but not which ray followed whom. One tick from each ray is not a repeat. Select a name to replay.',
        )}
      </Note>
      {!!names.length && (
        <details>
          <summary>{t('本场成员跑线统计', 'This roster across pulls')}</summary>
          <Grid
            labels={[
              t('成员', 'Player'),
              t('点名次数', 'Marks'),
              t('点名轮数', 'Waves'),
              t('未记录到伤害', 'No loss'),
              t('同线重复命中轮数', 'Repeat waves'),
              t('点名期间承伤', 'Marked loss'),
              t('未被点名时受伤次数', 'Other hits'),
            ]}
          >
            {names.map((m) => (
              <tr key={m.who}>
                <td>
                  <Player r={r} id={m.who} />
                </td>
                <td>{m.calls}</td>
                <td>{m.rounds}</td>
                <td>{m.clean}</td>
                <td className={m.repeated ? 'sy-bad' : ''}>{m.repeated}</td>
                <td>{fmt(m.loss)}</td>
                <td>{m.otherHits}</td>
              </tr>
            ))}
          </Grid>
          <Note>
            {t(
              '仅统计点名和发射记录完整的轮次。同一轮两次点名同一成员，计两次点名、一次跑线。免疫或战斗结束也可能导致未记录到伤害。',
              'Only waves with complete marks and launches. Two marks on one player count as one wave. Immunities and encounter end can also prevent ticks.',
            )}
          </Note>
        </details>
      )}
    </div>
  )
}

function Movement(c: Context) {
  const { data, r } = c
  const [all, showAll] = useState(false)
  const fans = all ? data.fans : data.multi
  const beams = all ? data.beams : data.repeated
  const statues = [...new Set(data.beams.map((w) => w.src))]
  return (
    <>
      <div className="sy-caption">
        <b>{t('分散与跑线', 'Spacing and beams')}</b>
        <div className="sy-options">
          <button type="button" aria-pressed={!all} onClick={() => showAll(false)}>
            {t('待复核', 'Check')}
          </button>
          <button type="button" aria-pressed={all} onClick={() => showAll(true)}>
            {t('全部轮次', 'All waves')}
          </button>
        </div>
      </div>
      <h4>
        {t('多人刀扇', 'Multi-hit fans')} · {data.multi.length} / {data.fans.length}
        <small>{t('同一轮至少两人，排除流血跳伤', 'At least two players, excluding bleeds')}</small>
      </h4>
      {fans.length ? (
        <Grid
          labels={[
            t('时间', 'Time'),
            t('直接命中', 'Direct targets'),
            t('人数', 'Targets'),
            t('直接伤害', 'Direct loss'),
          ]}
        >
          {fans.map((w, i) => (
            <tr key={i}>
              <td>
                <Time c={c} time={w.at} back={3} />
              </td>
              <td>
                {w.contacts.map((who) => (
                  <button
                    className="sy-person"
                    key={who}
                    type="button"
                    onClick={() => c.seek(Math.max(0, w.at - 3), who)}
                  >
                    <Player id={who} r={r} />
                  </button>
                ))}
              </td>
              <td className={w.contacts.length > 1 ? 'sy-bad' : ''}>{w.contacts.length}</td>
              <td>{fmt(sum(w.hits))}</td>
            </tr>
          ))}
        </Grid>
      ) : (
        <Note>{t('未记录到同一轮刀扇直接命中多人。', 'No multi-player fan recorded.')}</Note>
      )}
      <MarkedPlayers c={c} all={all} />
      <h4>
        {t('追踪光线 · 重复命中', 'Individual beams · repeated ticks')} · {data.repeated.length} /{' '}
        {data.beams.length}
      </h4>
      <Note>
        {t(
          '按雕像区分光线，红色表示同一条光线造成至少两次伤害。距离为首次接触至最后一次受伤的直线位移，缺少同期坐标时留空。首次接触者未必是点名目标，点击成员可回看路线。',
          'Red marks repeated hits from one beam. Yards show displacement from first contact to last hit when positions are available. First contact cannot identify the marked player. Select a name to replay.',
        )}
      </Note>
      {beams.length ? (
        <Grid
          labels={[
            t('时间', 'Time'),
            t('雕像', 'Statue'),
            t('点名', 'Marked'),
            t('受影响成员 · 受伤次数', 'Contact · hits'),
            t('总伤害', 'Loss'),
          ]}
        >
          {beams.map((w, i) => (
            <tr key={i}>
              <td>
                <Time c={c} time={w.at} back={3} />
              </td>
              <td>#{statues.indexOf(w.src) + 1}</td>
              <td>
                {w.target ? (
                  <Player r={r} id={w.target} />
                ) : data.volleys.some((v) => v.rays.includes(w) && v.marks.length > 1) ? (
                  t('同轮多人', 'Multiple')
                ) : (
                  t('未知', 'Unknown')
                )}
              </td>
              <td className="sy-wrap">
                {!w.contacts.length
                  ? '—'
                  : w.contacts.map((who) => {
                      const hits = w.hits.filter((e) => e.dst === who && actual(e))
                      const move = beamMovement(c.f, w, who)
                      return (
                        <button
                          className="sy-person"
                          title={
                            t('伤害 ', 'Loss ') +
                            fmt(sum(hits)) +
                            (move ? ' · ' + seconds(move.elapsed) : '')
                          }
                          key={who}
                          type="button"
                          onClick={() => c.seek(Math.max(0, w.at - 3), who)}
                        >
                          <Player id={who} r={r} />
                          <strong className={hits.length > 1 ? 'sy-bad' : ''}>
                            ×{hits.length}
                          </strong>
                          {move && (
                            <small>
                              {move.yards.toFixed(1)}
                              {t(' 码', ' yd')}
                            </small>
                          )}
                        </button>
                      )
                    })}
              </td>
              <td>{fmt(sum(w.hits))}</td>
            </tr>
          ))}
        </Grid>
      ) : (
        <Note>
          {t(
            '未见同一人多次受到同一条光线的伤害。',
            'No repeated damage on the same player from one beam.',
          )}
        </Note>
      )}
    </>
  )
}
function TankHistory(c: Active) {
  const a = firstTankLosses(c.all, c.f)
  const count = a.rows.length
  if (count < 2) return null
  return (
    <details className="sy-history">
      <summary>
        {t('P3 首次倒坦对比', 'First tank losses')} · {count}
        {t(' 场', ' pulls')}　{t('减甲期间受到近战攻击 ', 'Armor + melee ')}
        {a.armor}/{count} · {t('法球造成最后一击 ', 'Sphere last ')}
        {a.spheres}/{count} · {t('本体和化身均有近战命中 ', 'Both ')}
        {a.both}/{count}
      </summary>
      <Note>
        {t(
          '仅统计各场 P3 首次倒坦前 5 秒。减甲期间，受到本体近战攻击的有 ',
          'Last 5s before the first P3 tank loss in each pull. Melee during the armor debuff · Boss ',
        )}
        {a.boss}
        {t(' 场，受到化身近战攻击的有 ', ' · Avatar ')}
        {a.avatar}
        {t(
          ' 场。同一场可符合多项条件。点击开战时间切换场次。',
          '. Clues may overlap. Select a pull to inspect it.',
        )}
      </Note>
      <Grid
        labels={[
          t('开战', 'Pull'),
          t('距 P3', 'Into P3'),
          t('减甲后近战', 'Melee under debuff'),
          t('法球 / 伤害', 'Hits / sphere loss'),
          t('外部治疗', 'Ally heals'),
          t('末次伤害', 'Last hit'),
        ]}
      >
        {a.rows.map(({ pull, attempt, p, d }) => (
          <tr key={pull.id} className={pull === c.f ? 'sy-active' : ''}>
            <td>
              <button
                className="sy-go"
                data-sy-pull={attempt}
                type="button"
                disabled={pull === c.f}
                onClick={() => {
                  followUp.set(pull, 'tank')
                  c.pick(pull.id)
                }}
              >
                #{attempt} · {pull.started.slice(11, 19)}
              </button>
            </td>
            <td>+{seconds(d.death.t - p.from)}</td>
            <td className={d.armorHits.length ? 'sy-bad' : ''}>
              {[
                d.armorBoss.length ? t('本体', 'Boss') + ' ×' + d.armorBoss.length : '',
                d.armorAvatar.length ? t('化身', 'Avatar') + ' ×' + d.armorAvatar.length : '',
              ]
                .filter(Boolean)
                .join(' / ') || '—'}
            </td>
            <td className={d.orbFinal ? 'sy-bad' : ''}>
              {d.orbHits.length} / {fmt(d.orbLoss)}
            </td>
            <td>{fmt(d.external)}</td>
            <td>
              {d.source === 'boss'
                ? t('本体近战', 'Boss melee')
                : d.source === 'avatar'
                  ? t('化身近战', 'Avatar melee')
                  : d.lethal
                    ? abilityName(d.lethal.spell, d.lethal.spellId)
                    : '—'}
            </td>
          </tr>
        ))}
      </Grid>
    </details>
  )
}

function Tanks(c: Active) {
  const { p, r } = c
  const [index, choose] = useState(0)
  const d = p.recaps[index]
  return (
    <>
      <div className="sy-caption">
        <b>{t('坦克识别', 'Likely tanks')}</b>
        {p.tanks.map((who) => (
          <Player key={who} id={who} r={r} />
        ))}
        <small>
          {t('根据本体普攻、踢击和暗影打击推断', 'Inferred from swings, kicks and Shadow Strike')}
        </small>
      </div>
      <PhaseTrack {...c} />
      {!d ? (
        <Note>
          {p.tanks.length
            ? t('这些成员在 P3 没有阵亡记录。', 'No P3 deaths for these players.')
            : t('承伤记录不足，无法推测坦克。', 'Insufficient evidence to infer tanks.')}
        </Note>
      ) : (
        <>
          <div className="sy-options sy-fatal">
            {p.recaps.map((rec, i) => (
              <button type="button" key={i} aria-pressed={index === i} onClick={() => choose(i)}>
                {at(rec.death.t)} · {r.name(rec.who)}
              </button>
            ))}
          </div>
          <div className="sy-caption">
            <b>{t('阵亡前 5 秒', 'Last 5 seconds')}</b>
            <Time c={c} time={d.death.t} who={d.who} back={5}>
              {t('回放前 5 秒', 'Replay last 5s')}
            </Time>
            <span>
              {t('承伤 ', 'Loss ')}
              <strong className="sy-bad">{fmt(d.damage)}</strong>
            </span>
            <span>
              {t('有效治疗 ', 'Healing ')}
              <strong className="sy-ok">{fmt(d.healing)}</strong>
            </span>
            <span>
              {t('吸收 ', 'Absorbs ')}
              {fmt(d.absorbed)}
            </span>
          </div>
          <div className="sy-health" aria-label={t('伤害构成', 'Damage breakdown')}>
            {[
              d.meleeLoss,
              d.strikeLoss,
              d.orbLoss,
              Math.max(0, d.damage - d.meleeLoss - d.strikeLoss - d.orbLoss),
            ].map((n, i) => (
              <i key={i} style={{ width: (100 * n) / Math.max(1, d.damage) + '%' }} />
            ))}
          </div>
          <div className="sy-key">
            <span>
              {t('近战', 'Melee')} {fmt(d.meleeLoss)}
            </span>
            <span>
              {t('暗影打击', 'Strike')} {fmt(d.strikeLoss)}
            </span>
            <span>
              {t('法球', 'Spheres')} ×{d.orbHits.length} · {fmt(d.orbLoss)}
            </span>
            <span>
              {t('其他', 'Other')}{' '}
              {fmt(Math.max(0, d.damage - d.meleeLoss - d.strikeLoss - d.orbLoss))}
            </span>
          </div>
          <div className="sy-advice">
            <b>{t('如何提升', 'How to improve')}</b>
            {d.armorBoss.length > 0 && (
              <p>
                {t('减甲期间，索尼娅的近战攻击命中坦克 ', 'Boss swings during Shadow Strike ')}
                {d.armorBoss.length}
                {t(
                  ' 次。踢击时准备换坦，提前控住化身。减甲生效后立即换坦，接手后确认首领转向。',
                  ' · Prepare on the kick. Stun the Avatar and swap on the armor debuff. Confirm the boss turns.',
                )}
              </p>
            )}
            {d.armorAvatar.length > 0 && (
              <p>
                {t('减甲期间，化身近战命中 ', 'Avatar swings during Shadow Strike ')}
                {d.armorAvatar.length}
                {t(' 次，共 ', ' · Loss ')}
                {fmt(sum(d.armorAvatar))}
                {t(
                  ' 点伤害。换坦时衔接好化身的昏迷，等受到减甲的坦克撤离后再结束控制。',
                  '. Stun the Avatar through the handoff and let the debuffed tank move clear.',
                )}
              </p>
            )}
            {d.both && (
              <p>
                {t(
                  '5 秒内，本体和化身都对同一名坦克造成了近战伤害。建议两名坦克分别接怪，换坦前安排好下一次控制。',
                  'Both enemies landed swings in 5s. Split the targets and coordinate the next stun with the swap.',
                )}
              </p>
            )}
            {d.orbLoss >= d.damage * 0.25 && d.orbLoss > 0 && (
              <p>
                {t('法球占本次承伤的 ', 'Spheres account for ')}
                {pct(d.orbLoss / d.damage)}
                {t(
                  '。接球成员需提前就位，并在冰箱或石化结束前提醒下一位成员接替。',
                  ' of incoming damage. Pre-position the soaker and call the next one before immunity ends.',
                )}
              </p>
            )}
            {!d.armorHits.length && !d.both && d.orbLoss < d.damage * 0.25 && (
              <p>
                {t(
                  '检查阵亡前普攻和技能是否同时命中，在伤害高峰前开启减伤。',
                  'Check overlapping attacks and time mitigation before the spike.',
                )}
              </p>
            )}
            <p>
              {t('队友有效治疗 ', 'Healing from allies ')}
              {fmt(d.external)} ·{' '}
              {d.lastHeal
                ? t('最后一次治疗在阵亡前 ', 'Last heal before death ') +
                  seconds(d.death.t - d.lastHeal.t)
                : t('阵亡前 5 秒内未记录到队友的有效治疗', 'No effective external healing in this window')}
              {t(
                '。换坦前，明确两名坦克分别由谁治疗。',
                ' · Assign a healer to each tank during the swap.',
              )}
            </p>
          </div>
          <div className="sy-caption">
            <span>{t('末次伤害', 'Final hit')} </span>
            {d.lethal ? (
              <>
                <Player r={r} id={d.lethal.src} />
                <Spell e={d.lethal} />
                <b>{fmt(d.lethal.amount!)}</b>
              </>
            ) : (
              t('未确认', 'Unknown')
            )}
            <span>{t('命中时生效的防护', 'Observed mitigation')}</span>
            {d.defensives.length ? d.defensives.map((e, i) => <Spell key={i} e={e} />) : '—'}
          </div>
          <details key={index}>
            <summary>
              {t('伤害、治疗与吸收明细', 'Damage, healing and absorption')} · {d.events.length}
            </summary>
            <Grid
              labels={[
                t('距阵亡', 'Before'),
                t('来源', 'Source'),
                t('技能', 'Spell'),
                t('数值', 'Amount'),
              ]}
            >
              {d.events.map((e, i) => (
                <tr key={i}>
                  <td>
                    <Time c={c} time={e.t} who={d.who}>
                      −{seconds(d.death.t - e.t)}
                    </Time>
                  </td>
                  <td>
                    <Player r={r} id={e.src} />
                  </td>
                  <td>
                    <Spell e={e} />
                  </td>
                  <td className={e.kind === 'damage' ? 'sy-bad' : 'sy-ok'}>
                    {e.kind === 'damage'
                      ? '−'
                      : e.kind === 'heal'
                        ? '+'
                        : e.kind === 'absorb'
                          ? t('吸收 ', 'Shield ')
                          : t('生效', 'Applied')}
                    {e.amount != null && fmt(e.amount)}
                  </td>
                </tr>
              ))}
            </Grid>
          </details>
        </>
      )}
      <TankHistory {...c} />
      <h4>
        {t('暗影打击 · 交接记录', 'Shadow Strike · swaps')}
        <small>{t('减益期间观察到的事件', 'Events during the debuff')}</small>
      </h4>
      {p.windows.length ? (
        <Grid
          labels={[
            t('时间', 'Time'),
            t('减甲', 'Debuff'),
            t('减甲后近战命中', 'Melee after'),
            t('本体嘲讽', 'Taunt'),
            t('本体转攻其他成员', 'Next target'),
          ]}
        >
          {p.windows.map((w, i) => (
            <tr key={i}>
              <td>
                <Time c={c} time={w.at} who={w.who} back={3} />
              </td>
              <td>
                <Player id={w.who} r={r} />
              </td>
              <td className={w.hits.length ? 'sy-bad' : ''}>
                {w.hits.length} · {fmt(sum(w.hits))}
              </td>
              <td>
                {w.taunts
                  .map(
                    (e) =>
                      r.name(e.src) +
                      (e.kind === 'miss' ? ' · ' + translate(e.extra ?? '未命中') : ''),
                  )
                  .join(' / ') || '—'}
              </td>
              <td>
                {w.next ? (
                  <>
                    <Player id={w.next.dst} r={r} /> +{seconds(w.next.t - w.at)}
                  </>
                ) : (
                  '—'
                )}
              </td>
            </tr>
          ))}
        </Grid>
      ) : (
        <Note>{t('未见减甲光环生效。', 'No observed armor debuff.')}</Note>
      )}
      <Note>
        {t(
          '减益时长以光环记录为准，缺少移除记录时最多统计 14 秒。仅凭日志缺失，无法判断是否施放过嘲讽或治疗。',
          'Debuffs use aura events, capped at 14s if removal is missing. Missing taunts or heals do not prove a missed cast.',
        )}
      </Note>
      <div className="sy-caption">
        <Go run={() => c.open('control')}>{t('核对控制', 'Check stuns')}</Go>
        <Go run={() => c.open('orbs')}>{t('核对接球', 'Check soaks')}</Go>
      </div>
    </>
  )
}
