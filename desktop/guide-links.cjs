// Only static references shipped with this build can open outside the app.
// Neither chat output, log text nor an arbitrary renderer-supplied URL is a link.
const own = {
  sources: require('../src/guides/sources.json'),
  best: require('../src/gear/best.json'),
  plans: require('../src/gear/plans.json'),
}
// Newer guide data bring their own addresses. The rules for them stay the same.
const read = new WeakMap()
function tablesOf(newer) {
  if (!newer) return own
  if (!read.has(newer))
    read.set(newer, {
      sources: JSON.parse(newer['src/guides/sources.json']),
      best: JSON.parse(newer['src/gear/best.json']),
      plans: JSON.parse(newer['src/gear/plans.json']),
    })
  return read.get(newer)
}
const trusted = new Set([
  'www.method.gg',
  'www.warcrafttavern.com',
  'www.icy-veins.com',
  'wow.blizzard.cn',
  'www.wowhead.com',
  'azeroth.wiki',
  'mobalytics.gg',
  'lvren.fun',
  'umbralmarket.com',
  'wowhandbook.com',
  'foreverchanges.pro',
  'infinitysims.org',
  'forg.gg',
  'warcraft.wiki.gg',
  'moredots.io',
  'www.x1x.tw',
  'wowforever.go-huu.com',
  'wago.tools',
  'news.17173.com',
  'kami-labs.fr',
])
/** `newer` are the tables of the guide data in use, unless they are the program's own. */
function referenceURL(key, newer) {
  const { sources, best: { sets }, plans } = tablesOf(newer)
  if (typeof key === 'string' && /^(bis|raid|talents):[a-z-]+\/[a-z-]+$/.test(key)) {
    const [kind, id] = key.split(':')
    const profile = sets.find((entry) => entry.id === id)
    const target = kind === 'talents' ? plans[id]?.guide : kind === 'bis' ? profile?.guide : profile?.supplement
    if (target && /^https:\/\/(?:www\.wowhead\.com\/forever\/guide\/classes|www\.method\.gg\/wow-forever\/class-guides|forever\.bisbeard\.com\/guides)\/[a-z0-9/-]+$/.test(target)) return target
    return
  }
  if (typeof key !== 'string' || !/^guide:[a-z0-9-]{1,64}$/.test(key)) return
  const id = key.slice(6)
  if (!Object.hasOwn(sources, id)) return
  const url = new URL(sources[id])
  if (
    url.protocol !== 'https:' ||
    !trusted.has(url.hostname) ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    return
  return url.href
}
module.exports = { referenceURL }
