// This offline hint also works when network update checks are disabled.
const fs = require('node:fs')
const path = require('node:path')
const { newer } = require('./update-manifest.cjs')
const field = /^## X-ForeverLens-Desktop:[ \t]*(\d{1,4}\.\d{1,4}\.\d{1,4})[ \t]*\r?$/m
// The desktop version named by the addon in this folder if it is newer than the running one.
function newerVersion(folder, running) {
  const file = path.join(folder, 'ForeverLens.toc')
  const entry = fs.lstatSync(file)
  if (!entry.isFile() || entry.size > 65536) return ''
  const named = field.exec(fs.readFileSync(file, 'utf8'))?.[1]
  if (!named) return ''
  return newer(named, running) ? named : ''
}
module.exports = { newerVersion }
