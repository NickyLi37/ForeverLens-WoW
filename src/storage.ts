import { readChoices, withChoice } from './counted.ts'
import { LogError, logProblems } from './logProblems.ts'
import { currentLocale } from './locale.ts'
import type { Fight, Parsed } from './model.ts'
import { nameless } from './nameless.ts'
import { pack, unpack } from './pack.ts'
import { reportPictures } from './slim.ts'
declare const WORKER_JS: string
/** `nameless` marks a report exported without names. Its times count from the first pull. */
export type Book = Parsed & {
  file: string
  /** Original basename when two independent imports needed different archive keys. */
  source?: string
  nameless?: true
  /** How many bytes of the log were read. */
  read?: number
  /** When 1.0 saved it. It did not note how much of the log was read. */
  saved?: number
}
export const demo = document.getElementById('seed')!.dataset.mode === 'demo'
const workerURL = URL.createObjectURL(new Blob([WORKER_JS], { type: 'text/javascript' }))
export async function readFile(file: File, progress: (percent: number) => void): Promise<Book> {
  if (/\.(?:zip|rar|7z|gz)$/i.test(file.name)) throw new LogError(logProblems.packed)
  const worker = new Worker(workerURL)
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data.progress != null) {
        progress(data.progress)
        return
      }
      worker.terminate()
      if (data.error) reject(new LogError(data.error))
      else resolve({ file: file.name, read: file.size, ...data.result })
    }
    worker.onerror = () => {
      worker.terminate()
      reject(new LogError(logProblems.unreadable))
    }
    worker.postMessage(file)
  })
}
export async function preload(): Promise<Book[]> {
  const seed = document.getElementById('seed')!.textContent!
  let at = 0
  const packed = new ReadableStream<BufferSource>({
    pull(out) {
      if (at >= seed.length) return out.close()
      const part = atob(seed.slice(at, (at += 0x40000)))
      out.enqueue(Uint8Array.from(part, (c) => c.charCodeAt(0)))
    },
  })
  if (demo) {
    const text = await new Response(packed.pipeThrough(new DecompressionStream('gzip'))).text()
    return [await readFile(new File([text], '示例团本.txt'), () => {})]
  }
  const books: Book[] = []
  for await (const row of unpack(packed))
    if (typeof row.fights === 'number') books.push({ ...row, fights: [] })
    else books.at(-1)!.fights.push(row)
  return books
}
// A line for each log, followed by a line for each of its fights.
function* rows(books: Book[], names: boolean) {
  const copy = names
    ? { head: (b: object) => b, fight: ({ recorder: _recorder, ...f }: Fight) => f }
    : nameless(books)
  const choices = readChoices()
  for (const { fights, read: _read, saved: _saved, source: _source, ...book } of books) {
    yield { ...copy.head(book), fights: fights.length }
    for (const f of fights) yield withChoice(f, copy.fight(f), choices)
  }
}

export type DownloadEnd = { url: string; state: 'completed' | 'cancelled' | 'interrupted' }
/** Tells how the download ended. A browser keeps that to itself. */
export async function saveFile(data: Blob, file: string) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(data)
  a.href = url
  a.download = file
  const { lens } = window
  if (!lens) {
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    return
  }
  const state = await new Promise<DownloadEnd['state']>((resolve) => {
    const stop = lens.onDownloadEnd((end) => {
      if (end.url !== url) return
      stop()
      resolve(end.state)
    })
    a.click()
  })
  URL.revokeObjectURL(url)
  return state
}
/** Slim leaves out the pictures that the exported fights do not use. */
export type Profile = 'slim' | 'full'
const profile = document.documentElement.dataset.artProfile
export const slim = profile === 'slim'
const key = (picture: Element) => picture.id.slice('art/'.length)
// The pristine app shell without its report.
function shell() {
  const scripts = Array.from(
    document.querySelectorAll<HTMLScriptElement>('body > script:not(#seed)'),
  )
  return {
    head: document.head.outerHTML,
    pictures: scripts.filter((n) => n.type === 'text/plain'),
    code: scripts.filter((n) => n.type !== 'text/plain').map((n) => n.outerHTML).join(''),
    license: Array.from(document.body.childNodes)
      .filter((n) => n.nodeType === 8)
      .map((n) => '<!--' + n.textContent + '-->')
      .join(''),
  }
}
/** Bytes. The report itself is estimated: packed, an event or a position takes 17.5 on average. */
export function exportSizes(books: Book[]): Record<Profile, number> {
  const { head, pictures, code, license } = shell()
  const fights = books.flatMap((b) => b.fights)
  const keep = reportPictures(fights)
  let rows = 0
  for (const f of fights)
    rows += f.actors.reduce((n, a) => n + a.samples.length, f.events.length)
  const rest = new Blob([head, code, license]).size + rows * 17.5
  const total = (list: Element[]) => list.reduce((n, p) => n + p.textContent!.length, rest)
  return { slim: total(pictures.filter((p) => keep.has(key(p)))), full: total(pictures) }
}
// Only base64 is ever inserted into the page. `packed` is called before the download starts.
export async function saveBook(
  books: Book[],
  names: boolean,
  wanted: Profile,
  packed: () => void,
) {
  const buf = new Uint8Array(await new Response(pack(rows(books, names))).arrayBuffer())
  const chunks: string[] = []
  for (let i = 0; i < buf.length; i += 0x6000)
    chunks.push(btoa(String.fromCharCode(...buf.subarray(i, i + 0x6000))))
  const { head, pictures, code, license } = shell()
  const keep = wanted === 'slim' && reportPictures(books.flatMap((b) => b.fights))
  const art = pictures.filter((p) => !keep || keep.has(key(p))).map((p) => p.outerHTML)
  const locale = currentLocale()
  const text = locale === 'en' ? 'Opening local combat data…' : locale === 'zh-TW' ? '正在讀取本機戰鬥資料…' : '正在读取本地战斗数据…'
  // People often export on the day of the raid, so only a personal copy is dated. Swedish
  // writes the local day as 2026-01-31.
  const label = !names
    ? locale === 'en' ? 'No-names' : '不含姓名'
    : (locale === 'en' ? 'Personal' : locale === 'zh-TW' ? '個人復盤' : '个人复盘') +
      '-' + new Date().toLocaleDateString('sv')
  const payload = [
    '<!doctype html><html lang="' + locale + '" data-art-profile="' + (keep ? wanted : profile) + '">',
    head,
    '<body><div id="app">' + text + '</div>',
    '<script id="seed" type="application/octet-stream" data-mode="private">',
    ...chunks,
    '</script>',
    ...art,
    code,
    license,
    '</body></html>',
  ]
  packed()
  return saveFile(
    new Blob(payload, { type: 'text/html;charset=utf-8' }),
    'ForeverLens-' + label + '.html',
  )
}
