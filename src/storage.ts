import { currentLocale } from './locale.ts'
import type { Parsed } from './model.ts'
import { withoutNames } from './nameless.ts'
declare const WORKER_JS: string
/** `nameless` marks a report exported without names. Its times count from the first pull. */
export type Book = Parsed & { file: string; nameless?: true }
export const demo = document.getElementById('seed')!.dataset.mode === 'demo'
const workerURL = URL.createObjectURL(new Blob([WORKER_JS], { type: 'text/javascript' }))
export function readFile(file: File, progress: (percent: number) => void): Promise<Book> {
  const worker = new Worker(workerURL)
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data.progress != null) {
        progress(data.progress)
        return
      }
      worker.terminate()
      if (data.error || !data.result?.fights.length)
        reject(new Error(data.error || '未找到副本战斗，请选择战斗日志原始文本'))
      else resolve({ file: file.name, ...data.result })
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || '无法启动本地解析器'))
    }
    worker.postMessage(file)
  })
}
export async function preload(): Promise<Book[]> {
  const compressed = atob(document.getElementById('seed')!.textContent!.trim())
  const bytes = Uint8Array.from(compressed, (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const body = await new Response(stream).text()
  if (demo) return [await readFile(new File([body], '示例团本.txt'), () => {})]
  return JSON.parse(body)
}

function save(data: Blob, file: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = file
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
// Reuse the pristine app shell. Only base64 is ever inserted into HTML.
export async function saveBook(books: Book[], names: boolean) {
  const stream = new Blob([JSON.stringify(names ? books : withoutNames(books))])
    .stream()
    .pipeThrough(new CompressionStream('gzip'))
  const buf = new Uint8Array(await new Response(stream).arrayBuffer())
  const chunks: string[] = []
  for (let i = 0; i < buf.length; i += 0x6000)
    chunks.push(btoa(String.fromCharCode(...buf.subarray(i, i + 0x6000))))
  const head = document.head.outerHTML
  const tail = document.getElementById('bundle')!.outerHTML
  const license = Array.from(document.body.childNodes)
    .filter((n) => n.nodeType === 8)
    .map((n) => '<!--' + n.textContent + '-->')
    .join('')
  const locale = currentLocale()
  const text = locale === 'en' ? 'Opening local combat data…' : locale === 'zh-TW' ? '正在讀取本機戰鬥資料…' : '正在读取本地战斗数据…'
  // People often export on the day of the raid, so only a personal copy is dated.
  const label = !names
    ? locale === 'en' ? 'No-names' : '不含姓名'
    : (locale === 'en' ? 'Personal' : locale === 'zh-TW' ? '個人復盤' : '个人复盘') +
      '-' + new Date().toISOString().slice(0, 10)
  const payload = [
    '<!doctype html><html lang="' + locale + '">',
    head,
    '<body><div id="app">' + text + '</div>',
    '<script id="seed" type="application/octet-stream" data-mode="private">',
    ...chunks,
    '</script>',
    tail,
    license,
    '</body></html>',
  ]
  save(new Blob(payload, { type: 'text/html;charset=utf-8' }), 'ForeverLens-' + label + '.html')
}
