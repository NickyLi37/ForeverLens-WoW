const { createHash } = require('node:crypto')
const fs = require('node:fs')
const timers = require('node:timers/promises')

// Loads one file that a signed list names. What has arrived stays on the disk, and a stopped or
// broken download goes on from there. Its size and `proof`, the check against the list, decide at the end.
const silence = 45000
// How long to wait after a broken connection. One that brought something new starts the row again.
const pauses = [2000, 5000, 15000, 60000]

const fail = (reason, published) => { throw Object.assign(Error(reason), { reason, published }) }
const reasonOf = (error) => error.reason || (error.path || error.syscall ? 'disk' : 'network')

/**
 * One request. It ends with the job, after 45 seconds without data and, for a list, after `total`
 * milliseconds. The main process also checks every redirect. `open` looks at the answer and
 * returns how many bytes may follow.
 */
async function receive(fetch, url, job, { total, idle = silence, headers, open, consume }) {
  const timeout = new AbortController()
  const signal = AbortSignal.any([job, timeout.signal])
  const end = total && setTimeout(() => timeout.abort(), total)
  let quiet
  const heard = () => {
    clearTimeout(quiet)
    quiet = setTimeout(() => timeout.abort(), idle)
  }
  heard()
  try {
    const res = await fetch(url, { signal, headers, credentials: 'omit', cache: 'no-store' })
    if (res.status === 404) fail('unavailable', res.published)
    if (!res.body) fail('network')
    const limit = await open(res)
    if (Number(res.headers.get('content-length')) > limit) fail('integrity')
    let bytes = 0
    for await (const chunk of res.body) {
      signal.throwIfAborted()
      heard()
      bytes += chunk.length
      if (bytes > limit) fail('integrity')
      await consume(chunk)
    }
    signal.throwIfAborted()
    return res
  } finally {
    clearTimeout(end)
    clearTimeout(quiet)
    timeout.abort()
  }
}

async function digest(file, signal) {
  const hash = createHash('sha256')
  for await (const chunk of fs.createReadStream(file, { signal })) hash.update(chunk)
  return hash.digest('hex')
}
/** The bytes of a regular file, or zero. */
function lengthOf(file) {
  const entry = fs.lstatSync(file, { throwIfNoEntry: false })
  return entry?.isFile() ? entry.size : 0
}
async function write(out, bytes, at) {
  for (let done = 0; done < bytes.length;)
    done += (await out.write(bytes, done, bytes.length - done, at + done)).bytesWritten
}

/**
 * `file` keeps what has arrived. `tag` is the server's name for the copy it came from, so that the
 * rest is not taken from another one, and `remember` keeps it for the next start.
 */
async function load({ fetch, url, size, proof, file, tag, remember, signal, show, idle, pause = timers.setTimeout }) {
  let continued = false,
    restarted = false,
    last = 0,
    tries = 0
  function restart() {
    fs.rmSync(file, { force: true })
    tag = undefined
    continued = false
    tries = 0
  }
  async function connect() {
    const start = lengthOf(file)
    let at = start, out
    continued = start > 0
    try {
      await receive(fetch, url, signal, {
        idle,
        headers: start ? { Range: 'bytes=' + start + '-', ...(tag && { 'If-Range': tag }) } : undefined,
        async open(res) {
          const [, from, all] = /^bytes (\d+)-\d+\/(\d+)$/.exec(res.headers.get('content-range') ?? '') ?? []
          const name = /^"[^"\r\n]{1,200}"$/.exec(res.headers.get('etag') ?? '')?.[0]
          // A server that cannot continue, or has another file by now, sends all of it. GitHub's goes
          // on with the other file, and only its name for that file tells.
          if (res.status === 200) at = 0
          else if (start && [206, 416].includes(res.status)) {
            const other = tag && name && tag !== name
            if (res.status === 416 || Number(from) !== start || Number(all) !== size || other) fail('integrity')
          } else fail('network')
          continued = at > 0
          if (!at) {
            tag = name
            remember(tag)
          }
          out = await fs.promises.open(file, at ? 'r+' : 'w', 0o600)
          return size - at
        },
        async consume(chunk) {
          await write(out, chunk, at)
          at += chunk.length
          if (Date.now() - last > 200 || at === size) {
            last = Date.now()
            show('downloading', { received: at })
          }
        },
      })
    } finally {
      await out?.close()
    }
    if (at < size) fail('network')
  }
  const there = fs.lstatSync(file, { throwIfNoEntry: false })
  if (there && (!there.isFile() || there.size > size)) restart()
  let most = lengthOf(file)
  show('downloading', { received: most })
  for (;;) {
    try {
      if (lengthOf(file) < size) await connect()
      else continued = true
      show('verifying')
      if (lengthOf(file) !== size || !(await proof())) fail('integrity')
      return
    } catch (error) {
      signal.throwIfAborted()
      const reason = reasonOf(error)
      if (reason === 'integrity') {
        // The two halves can come from different files. That is worth one new start.
        const mixed = continued && !restarted
        restart()
        if (!mixed) throw error
        restarted = true
        most = 0
        show('downloading', { received: 0 })
        continue
      }
      if (reason !== 'network') throw error
      const received = lengthOf(file)
      tries = received > most ? 0 : tries + 1
      most = Math.max(most, received)
      if (tries >= pauses.length) throw error
      show('downloading', { received, waiting: true })
      await pause(pauses[tries], undefined, { signal })
    }
  }
}
module.exports = { fail, reasonOf, receive, digest, lengthOf, load }
