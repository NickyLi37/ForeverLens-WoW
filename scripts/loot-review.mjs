// Print only the allowlisted facts from the optional addon or the client
// cache. Review names with an item link before changing the shared snapshot.
import { readFileSync, statSync } from 'node:fs'
import { basename } from 'node:path'
import { maxCacheBytes, readItemCache } from '../src/lootCache.ts'
import { lootData } from '../src/lootData.ts'
import { probeFile, probeLimit, readProbe, verifyNames } from '../src/lootProbe.ts'

function review(path, locale) {
  const cache = basename(path).toLowerCase() === 'dbcache.bin'
  if (!cache && path !== '-' && basename(path).toLowerCase() !== probeFile.toLowerCase())
    throw Error('file')
  if (path !== '-') {
    const stat = statSync(path)
    if (!stat.isFile() || stat.size > (cache ? maxCacheBytes : probeLimit)) throw Error('size')
  }
  const data = Uint8Array.from(readFileSync(path === '-' ? 0 : path)).buffer
  const result = { build: lootData.build, locales: {}, observations: [] }
  const report = ({ additions, agreeing, contrary }) =>
    ({ agreeing, contrary, candidates: Object.fromEntries(additions) })
  if (cache) {
    if (!['zh-CN', 'zh-TW'].includes(locale)) throw Error('locale')
    result.locales[locale] = report(readItemCache(data, locale))
  } else {
    const { names, drops, fight } = readProbe(data)
    result.encounter3312 = { ...fight, creatures: [...fight.creatures] }
    for (const key of ['zh-CN', 'zh-TW']) {
      if (!names[key].size) continue
      try {
        result.locales[key] = report(verifyNames(names[key], key))
      } catch {
        result.locales[key] = { rejected: 'insufficient or conflicting language controls' }
      }
    }
    result.observations = [...drops].map(([item, sources]) => ({ item, sources: [...sources] }))
  }
  return result
}

try {
  if (process.argv.length < 3) throw Error('file')
  console.log(JSON.stringify(review(process.argv[2], process.argv[3]), null, 2))
} catch {
  console.error('Check build, file and locale. Pass ForeverLensProbe.lua or DBCache.bin [zh-CN|zh-TW].')
  process.exitCode = 1
}
