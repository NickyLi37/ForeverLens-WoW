import { workerData, parentPort } from 'node:worker_threads'
import { gzipSync } from 'node:zlib'
import { LogFollower } from './follower.ts'
const follower = new LogFollower(workerData.directory)
let last = ''
async function poll() {
  try {
    const { info, updates, again } = await follower.poll()
    const key = JSON.stringify(info)
    if (last !== key || updates.length) {
      const compressed = updates.length
        ? gzipSync(JSON.stringify(updates), { level: 2 }).toString('base64')
        : undefined
      parentPort!.postMessage({ info, compressed })
      last = key
    }
    setTimeout(poll, again ? 12 : 900)
  } catch {
    parentPort!.postMessage({ fault: true })
  }
}
void poll()
