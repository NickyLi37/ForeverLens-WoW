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
      if (partial.length > 4000000) throw new Error('日志行过长，请选择原始 UTF-8 文本。')
      for (const line of rows) if (line) parser.push(line)
      if (total - last >= 1024 * 1024) {
        self.postMessage({ progress: total / data.size })
        last = total
      }
    }
    partial += decoder.decode()
    if (partial.trim()) parser.push(partial)
    const result = parser.finish()
    if (!result.project || result.version !== 22)
      throw Error('请选择含无限服 v22 日志头的原始战斗文本。')
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
