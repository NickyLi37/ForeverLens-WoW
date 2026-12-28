import { useMemo, useState } from 'react'
import { ArrowLeft, Check, Copy, Download } from 'lucide-react'
import { exportRoster, fmt, summarize, type Roster } from './analysis.ts'
import { csvName, downloadCsv } from './csv.ts'
import { KeepNames, useKeepNames } from './KeepNames.tsx'
import { language } from './locale.ts'
import { manaRanking, manaReport, manaTable, manaTransfer, type ManaReport } from './mana.ts'
import { ManaTeam, SourceFilter } from './ManaTeam.tsx'
import { manaTerms } from './manaTerms.ts'
import { MemberMana } from './MemberMana.tsx'
import type { Fight } from './model.ts'
import { Person } from './Person.tsx'
import { ResourceSwitch } from './ResourceSwitch.tsx'
import type { Seek } from './watch.ts'

type ReportProps = { f: Fight; r: Roster; seek: Seek }

// The choice outlives a change of the fight.
let healersOnly = false

function useManaCopy(f: Fight, r: Roster, report: ManaReport, demo: boolean, hidden: boolean) {
  const names = useKeepNames(hidden)
  const who = useMemo(() => exportRoster(f, r, names.keep), [f, r, names.keep])
  const payload = manaTransfer(f, who, report, demo)
  // Whatever changes the text also ends what is said about the last copy.
  const [last, remember] = useState<{ payload: string; failed: boolean }>()
  const state = !payload || last?.payload !== payload ? '' : last.failed ? 'manual' : 'copied'
  async function copy() {
    if (!payload) return
    try {
      await navigator.clipboard.writeText(payload)
      remember({ payload, failed: false })
    } catch {
      remember({ payload, failed: true })
    }
  }
  return { names, who, payload, state, copy } as const
}

/** 补给与回蓝 · 回蓝: who gained how much from what, then one member in time. */
export function ManaPanel({ f, r, seek, demo, hidden, initial, open, back }: ReportProps & {
  demo: boolean; hidden: boolean; initial?: string
  open: (page: 'supplies' | 'mana') => void; back?: () => void
}) {
  const en = language()
  const report = useMemo(() => manaReport(f), [f])
  const [who, choose] = useState(initial || f.recorder)
  const [spell, filter] = useState(0)
  const [healing, heal] = useState(!initial && healersOnly)
  const { names, who: written, payload, state, copy } = useManaCopy(f, r, report, demo, hidden)
  const ranks = useMemo(() => manaRanking(report, spell), [report, spell])
  // Whoever healed more than he hit, as in a report without names.
  const healers = useMemo(() => {
    const { rows } = summarize(f)
    return ranks.filter(({ member }) => {
      const row = rows.get(member.actor.id)
      return !!row && row.heal > row.damage
    })
  }, [f, ranks])
  const mixed = healers.length > 0 && healers.length < ranks.length
  const listed = healing && mixed ? healers : ranks
  const total = report.sources.find((s) => s.id === spell) ?? report
  // Only a member asked for by name is shown without a row of his own.
  const without = who && who === initial && !report.members.some((m) => m.actor.id === who)
    ? r.actors.get(who) : undefined
  const row = without ? undefined : (listed.find((m) => m.member.actor.id === who) ?? listed[0])?.member
  const transferable = report.members.some((m) => m.sources.length || m.buffs.length)
  const note = !!report.members.length && !report.sources.length
    ? en ? 'No explicit mana gains were logged' : '未记录到直接回蓝事件'
    : transferable && !payload && (en ? 'Too large for the addon. Use the CSV.' : '本场超出插件容量，可导出 CSV')
  return <div className="mana-page">
    <div className="resource-bar">
      {back && <button className="resource-back" onClick={back}><ArrowLeft />{en ? 'Back to player' : '返回成员'}</button>}
      <ResourceSwitch page="mana" open={open} />
      {!!report.sources.length && <p>
        {manaTerms.gained[+en]} <strong>{fmt(total.amount)}</strong>
        <span>{manaTerms.waste[+en]} <b>{fmt(total.waste)}</b></span>
      </p>}
      {!!report.members.length && <div className="resource-export">
        <KeepNames {...names} en={en} />
        <button onClick={() => downloadCsv(csvName(en ? 'Mana' : '回蓝', f, names.keep), manaTable(written, report))}>
          <Download />CSV
        </button>
        {transferable && <button className="primary" disabled={!payload} onClick={copy}>
          <Copy />{en ? 'Copy to addon' : '复制到插件'}
        </button>}
      </div>}
    </div>
    {(!!report.sources.length || note || state) && <div className="resource-bar">
      {!!report.sources.length && <SourceFilter report={report} spell={spell} choose={filter} />}
      <p role="status">
        {state ? <>
          {state === 'copied' && <Check />}
          <span>
            {state === 'manual'
              ? en ? 'Copy the text below' : '请复制下方文字'
              : names.keep
                ? en ? 'Copied with names' : '已复制，含姓名'
                : en ? 'Copied without names' : '已复制，不含姓名'}
            {en ? ' · After combat, paste it in ' : ' · 脱战后在游戏里输入 '}
            <b>/fl mana team</b>
            {!en && ' 粘贴'}
          </span>
        </> : note}
      </p>
      {state === 'manual' && <textarea readOnly aria-label={en ? 'Mana data for the addon' : '插件回蓝数据'}
        value={payload} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()} />}
    </div>}
    {!report.tracked ? <p className="rs-empty">{en
      ? 'Import the original log again for mana details.'
      : '旧战报没有回蓝明细，请重新导入原始日志。'}</p>
    : !row && !without ? <p className="rs-empty">{en
      ? 'No mana gains, buffs or samples in this fight.'
      : '本场没有回蓝记录、相关增益或蓝量采样。'}</p>
    : <div className="mana-columns">
      {!!listed.length && <ManaTeam {...{ r, report, spell, selected: row, choose }} rows={listed}
        healers={mixed ? healing : undefined} heal={(on) => heal((healersOnly = on))} />}
      {row ? <MemberMana key={row.actor.id} {...{ f, r, row, spell, seek }} />
      : <section className="mana-card mana-member">
        <header><h3><Person r={r} actor={without!} /></h3></header>
        <p className="mana-none">{en ? 'No mana was recorded for this player.' : '本场没有这名成员的蓝量记录。'}</p>
      </section>}
    </div>}
  </div>
}
