import { LogError, importProblem, logProblems } from './logProblems.ts'
import { createParser } from './parser.ts'

// Split chunks on complete lines to keep large file import independent of the DOM.
self.onmessage = async ({ data }: MessageEvent<File>) => {
  try {
    const parser = createParser(data.name)
    const decoder = new TextDecoder()
    const reader = data.stream().getReader()
    let partial = '',
      total = 0,
      last = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      total += value.byteLength
      const rows = (partial + decoder.decode(value, { stream: true })).split(/\r?\n/)
      partial = rows.pop()!
      if (partial.length > 4000000) throw new LogError(logProblems.damaged)
      for (const line of rows) if (line) parser.push(line)
      if (total - last >= 1024 * 1024) {
        self.postMessage({ progress: total / data.size })
        last = total
      }
    }
    partial += decoder.decode()
    if (partial.trim()) parser.push(partial)
    const result = parser.finish()
    const problem = importProblem(data.name, result, parser.progress().last > 0)
    if (problem) throw new LogError(problem)
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({ error: error instanceof LogError ? error.message : logProblems.unreadable })
  }
}
