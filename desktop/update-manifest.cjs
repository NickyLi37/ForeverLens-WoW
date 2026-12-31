const { createPublicKey, verify } = require('node:crypto')

// The server supplies a version, never an arbitrary URL, path or command line.
const releases = 'https://github.com/NickyLi37/ForeverLens-WoW/releases/'
const manifestName = 'ForeverLens-windows-x64.json'
const installerName = (version) => 'ForeverLens-Setup-' + version + '-x64.exe'
const feed = releases + 'latest/download/' + manifestName
const versionPattern = /^(0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){2}$/
const tagged = releases + 'download/v'
const download = (version) => tagged + version + '/'
const installerURL = (version) => download(version) + installerName(version)
const pinned = createPublicKey({
  key: Buffer.from('MCowBQYDK2VwAyEAu6Ql84gCfmRV7MUNY7AzGuhVxSnUynkpuI9znjrGbxw=', 'base64'),
  format: 'der',
  type: 'spki',
})
// GitHub sends latest/download to a tag first. A tag is a display hint only.
function tagOf(value) {
  const version = String(value).slice(tagged.length).split('/')[0]
  if (versionPattern.test(version) && value === download(version) + manifestName) return version
}
/** GitHub sends every download on to this host, with a long address of its own. */
function assetURL(value) {
  const url = URL.parse(value)
  return !!url && !url.username && !url.password &&
    url.origin === 'https://release-assets.githubusercontent.com' &&
    url.pathname.startsWith('/github-production-release-asset/')
}
function allowedURL(value) {
  if (assetURL(value)) return true
  const url = URL.parse(value)
  if (!url || url.username || url.password || url.protocol !== 'https:') return false
  const version = url.href.slice(tagged.length).split('/')[0]
  return url.href === feed || !!tagOf(url.href) ||
    (versionPattern.test(version) && url.href === installerURL(version))
}
function newer(version, current) {
  const a = version.split('.').map(Number)
  const b = current.split('.').map(Number)
  const i = a.findIndex((n, at) => n !== b[at])
  return i >= 0 && a[i] > b[i]
}
function signedBytes({ product, platform, version, size, sha256 }) {
  return Buffer.from(JSON.stringify([product, platform, version, size, sha256]))
}
/** Did the publisher sign exactly these bytes? */
function signed(bytes, signature, key = pinned) {
  return typeof signature === 'string' && /^[A-Za-z0-9+/]{86}==$/.test(signature) &&
    verify(null, bytes, key, Buffer.from(signature, 'base64'))
}
function verifyManifest(data, key = pinned) {
  const { product, platform, version, size, sha256, signature } = data
  if (
    Object.keys(data).length !== 6 || product !== 'ForeverLens' || platform !== 'windows-x64' ||
    typeof version !== 'string' || !versionPattern.test(version) ||
    !Number.isSafeInteger(size) || size <= 0 || size > 512 * 1024 * 1024 ||
    typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256) ||
    !signed(signedBytes(data), signature, key)
  ) throw Error('Invalid ForeverLens update manifest or release signature')
  return data
}
const matchesPublisher = (key) => pinned.equals(key)
module.exports = {
  releases, feed, manifestName, installerName, installerURL, tagOf, assetURL, allowedURL, newer, signed, signedBytes,
  verifyManifest, matchesPublisher,
}
