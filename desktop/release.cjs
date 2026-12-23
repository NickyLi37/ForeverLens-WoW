// The app never asks the network for a newer version. Addon managers do update the
// addon, so its TOC names the desktop version that was current at its release.
const fs = require('node:fs')
const path = require('node:path')
const field = /^## X-ForeverLens-Desktop:[ \t]*(\d{1,4}\.\d{1,4}\.\d{1,4})[ \t]*\r?$/m
// The desktop version named by the addon in this folder if it is newer than the running one.
function newerVersion(folder, running) {
  const file = path.join(folder, 'ForeverLens.toc')
  const entry = fs.lstatSync(file)
  if (!entry.isFile() || entry.size > 65536) return ''
  const named = field.exec(fs.readFileSync(file, 'utf8'))?.[1]
  if (!named) return ''
  const [a, b] = [named, running].map((version) => version.split('.').map(Number))
  const i = a.findIndex((n, at) => n !== b[at])
  return i >= 0 && a[i] > b[i] ? named : ''
}
module.exports = { newerVersion }
