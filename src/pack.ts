// One JSON value on each line, compressed. V8 cannot hold a string of more than about
// 537 million characters, which 840 MB of logs would exceed as a single value.
export function pack(values: Iterable<unknown>) {
  const rows = values[Symbol.iterator]()
  const text = new ReadableStream<string>({
    pull(out) {
      const { value, done } = rows.next()
      if (done) out.close()
      else out.enqueue(JSON.stringify(value) + '\n')
    },
  })
  return text.pipeThrough(new TextEncoderStream()).pipeThrough(new CompressionStream('gzip'))
}
export async function* unpack(packed: ReadableStream<BufferSource>): AsyncGenerator<any> {
  const text = packed
    .pipeThrough(new DecompressionStream('gzip'))
    .pipeThrough(new TextDecoderStream())
    .getReader()
  let row = ''
  for (;;) {
    const { value, done } = await text.read()
    if (done) break
    const [end, ...rows] = value.split('\n')
    row += end
    for (const next of rows) {
      yield JSON.parse(row)
      row = next
    }
  }
  // Archives up to 1.0.2 are one line without an end.
  if (row) yield JSON.parse(row)
}
