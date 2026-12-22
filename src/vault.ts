import type { Book } from './storage.ts'
import { packDecisions, restoreDecisions } from './reviewArchive.ts'

type Snapshot = {
  schema: 1
  books: Book[]
  fight: string
  date: string
  review?: ReturnType<typeof packDecisions>
}
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const op = indexedDB.open('ForeverLens', 1)
    op.onupgradeneeded = () => op.result.createObjectStore('reports')
    op.onerror = () => reject(op.error)
    op.onsuccess = () => resolve(op.result)
  })
}
async function transaction(op: 'read' | 'write' | 'remove', data?: Blob) {
  const db = await database()
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction('reports', op === 'read' ? 'readonly' : 'readwrite')
      const store = tx.objectStore('reports')
      const key = 'latest'
      const req =
        op === 'read' ? store.get(key) : op === 'write' ? store.put(data, key) : store.delete(key)
      tx.oncomplete = () => resolve(op === 'read' ? req.result : undefined)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
export async function restore() {
  if (!window.lens) return
  const buffer = await transaction('read')
  if (!buffer) return
  const stream = buffer.stream().pipeThrough(new DecompressionStream('gzip'))
  const record: Snapshot = await new Response(stream).json()
  if (
    record.schema !== 1 ||
    !record.books?.length ||
    record.books.some((b) => b.project !== 18 || b.version !== 22 || !b.fights?.length)
  )
    throw Error('不兼容的存档')
  restoreDecisions(record.books, record.review)
  return record
}
export async function remember(books: Book[], fight: string) {
  const date = new Date().toLocaleString('zh-CN', { hour12: false })
  const stream = new Blob([
    JSON.stringify({ schema: 1, books, fight, date, review: packDecisions(books) }),
  ])
    .stream()
    .pipeThrough(new CompressionStream('gzip'))
  await transaction('write', await new Response(stream).blob())
  return date
}
export async function forget() {
  await transaction('remove')
}
