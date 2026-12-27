import { workerData, parentPort } from 'node:worker_threads'
import { gzipSync } from 'node:zlib'
import { LogFollower, readLog, type Cycle } from './follower.ts'
const { directory, file } = workerData
function post({ info, updates }: Cycle) {
  const compressed = updates.length
    ? gzipSync(JSON.stringify(updates), { level: 2 }).toString('base64')
    : undefined
  parentPort!.postMessage({ info, compressed })
}
const follower = new LogFollower(directory)
let last = ''
async function poll() {
  try {
    const cycle = await follower.poll()
    const key = JSON.stringify(cycle.info)
    if (last !== key || cycle.updates.length) {
      post(cycle)
      last = key
    }
    setTimeout(poll, cycle.again ? 12 : 900)
  } catch (error) {
    const { name, message, stack } = error as Error
    parentPort!.postMessage({ fault: { name, message, stack } })
  }
}
// With a file name this worker reads that one log and ends.
async function readOnce() {
  for await (const cycle of readLog(directory, file)) post(cycle)
}
if (file) void readOnce()
else {
  parentPort!.on('message', ({ follow }) => follower.follow(follow))
  void poll()
}
