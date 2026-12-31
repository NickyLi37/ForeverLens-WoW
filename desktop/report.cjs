// Where the program may lead to besides the sources of its guides, and what it says about itself
// in a problem report. The page names a key and never an address.
const os = require('node:os')
const { sites, report } = require('../src/links.json')

/** The system by the name that its owner knows. */
function systemName(
  { platform, arch } = process,
  version = process.getSystemVersion?.() ?? os.release(),
) {
  if (platform === 'darwin') return 'macOS ' + version + ' ' + arch
  if (platform !== 'win32') return platform + ' ' + version + ' ' + arch
  // Windows 11 still calls itself 10.0. Its builds start at 22000.
  return 'Windows ' + (Number(version.split('.')[2]) < 22000 ? 10 : 11) + ' (' + version + ') ' + arch
}

/**
 * The address for a key, or nothing. A problem report opens as an empty form in the reader's
 * language. Only versions stand in it already. Windows takes no address over 2081 characters.
 */
function siteURL(key, version, system = systemName()) {
  if (typeof key !== 'string') return
  if (Object.hasOwn(sites, key)) return sites[key]
  if (/^(?:item|spell)=[1-9][0-9]{0,8}$/.test(key)) return sites.wowhead + '/' + key
  const [, locale] = /^issues:(.+)$/.exec(key) ?? []
  if (!locale || !Object.hasOwn(report, locale)) return
  const { desktop, body, diagnostics } = report[locale]
  const program = desktop + ' ' + version + ' · ' + system
  return sites.issues + '?' + new URLSearchParams({
    title: '[Bug] ', body: body.replace('{program}', () => program) + diagnostics,
  })
}
module.exports = { siteURL, systemName }
