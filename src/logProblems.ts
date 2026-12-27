import type { Parsed } from './model.ts'

/** Why a log cannot be used, in the words the player reads. Their English is in en.json. */
export const logProblems = {
  other: '这不是无限服的日志。请从游戏的 _forever_ 文件夹里选。',
  newer: '这个版本的日志还读不了，请更新无限战纪。',
  older: '日志版本太旧，读不了。',
  text: '这不是战斗日志。战斗日志的文件名以 WoWCombatLog 开头。',
  content: '文件名是对的，里面却不是战斗日志。',
  headless: '日志开头缺失，读不了。',
  damaged: '文件已经损坏。',
  blank: '文件是空的。',
  empty: '里面没有副本战斗。',
  packed: '压缩包要先解压。',
  unreadable: '读不了这个文件。',
  clock: '日志的时间中途往回跳过，那前后的战斗时长可能不准。',
}
export class LogError extends Error {}
/** What keeps an imported file from being used, if anything. `dated` tells of rows with a time. */
export function importProblem(
  file: string,
  { lines, project, version, fights }: Parsed,
  dated: boolean,
) {
  if (!lines) return logProblems.blank
  if (!project) {
    if (dated) return logProblems.headless
    return /^WoWCombatLog/i.test(file) ? logProblems.content : logProblems.text
  }
  if (version !== 22) return version > 22 ? logProblems.newer : logProblems.older
  if (!fights.length) return logProblems.empty
}
export type Report = { logs: number; pulls: number; lines: { file: string; text: string }[] }
/** The open report with one line for this file, or with none. Without a line left it is closed. */
export function withLine(report: Report | undefined, file: string, text = ''): Report | undefined {
  const lines = report?.lines.filter((line) => line.file !== file) ?? []
  if (text) lines.push({ file, text })
  return lines.length ? { logs: 0, pulls: 0, ...report, lines } : undefined
}
/** The same words for a log that the desktop reader gave up on. */
export const readerProblem = (state: string) =>
  ({
    invalid: logProblems.other,
    newer: logProblems.newer,
    older: logProblems.older,
    headless: logProblems.headless,
    oversize: logProblems.damaged,
  })[state] ?? logProblems.unreadable
