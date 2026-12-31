// Windows code signing, chosen by environment variables. Without them the installer is built
// unsigned, as it always was. docs/SIGNING.md explains the ways to a certificate.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Where a Windows program keeps its signature: an entry in the header that points to the end of the
 * file. https://learn.microsoft.com/windows/win32/debug/pe-format#the-attribute-certificate-table-image-only
 */
function signatureOf(bytes) {
  const header = bytes.readUInt32LE(0x3c)
  if (bytes.toString('latin1', 0, 2) !== 'MZ' || bytes.toString('latin1', header, header + 4) !== 'PE\0\0')
    throw Error('Not a Windows program')
  const optional = header + 24
  // The fifth entry of the directory, which starts later in a 64-bit file.
  const entry = optional + (bytes.readUInt16LE(optional) === 0x20b ? 112 : 96) + 4 * 8
  return {
    checksum: optional + 64, entry, start: bytes.readUInt32LE(entry), size: bytes.readUInt32LE(entry + 4),
  }
}
export const isSigned = (bytes) => signatureOf(bytes).size > 0

/** Whether both files are the same program, and only the signature of the second may be another one. */
export function sameProgram(original, shipped) {
  const plain = (bytes) => {
    const { checksum, entry, start, size } = signatureOf(bytes)
    // Nothing may hide behind the signature.
    if (size && start + size !== bytes.length) return
    const copy = Buffer.from(size ? bytes.subarray(0, start) : bytes)
    copy.fill(0, checksum, checksum + 4)
    copy.fill(0, entry, entry + 8)
    return copy
  }
  const [a, b] = [plain(original), plain(shipped)]
  // A signature starts at a multiple of eight, so a few zeros may have come before it.
  return !!a && !!b && b.length - a.length >= 0 && b.length - a.length < 8 &&
    b.subarray(0, a.length).equals(a) && b.subarray(a.length).every((x) => !x)
}

/** The libraries in a folder that come without a signature. Smart App Control looks at each of them. */
export const unsignedLibraries = (dir) =>
  readdirSync(dir).filter((name) => name.endsWith('.dll') && !isSigned(readFileSync(join(dir, name)))).sort()

/**
 * What electron-builder needs to sign the programs and the unsigned libraries of `runtime`, or nothing.
 * - `FL_SIGN_THUMBPRINT` names a certificate in the certificate store of Windows. USB tokens and the
 *   cloud services of the certificate authorities put theirs there.
 * - `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` name a .pfx file, for example a home-made one for a rehearsal.
 */
export function signing(env = process.env, runtime) {
  const file = env.WIN_CSC_LINK?.trim() || env.CSC_LINK?.trim()
  if (env.FL_SIGN_THUMBPRINT === undefined && !file) return {}
  if (env.FL_SIGN_THUMBPRINT !== undefined && file) throw Error('Name one certificate: FL_SIGN_THUMBPRINT or WIN_CSC_LINK')
  // Copied from the certificate dialog it has spaces and an invisible mark in front.
  const thumbprint = env.FL_SIGN_THUMBPRINT?.replace(/[\s\u200e\u200f\ufeff:]/g, '').toUpperCase()
  if (!file && !/^[0-9A-F]{40}$/.test(thumbprint)) throw Error('FL_SIGN_THUMBPRINT needs the 40 digits of a thumbprint')
  return {
    // Rather no installer than an unsigned one that everybody takes for signed.
    forceCodeSigning: true,
    signExts: ['.exe', ...(runtime ? unsignedLibraries(runtime) : [])],
    signtoolOptions: {
      // A second signature with SHA-1 is only for Windows 7.
      signingHashAlgorithms: ['sha256'],
      ...(file ? {} : { certificateSha1: thumbprint }),
    },
  }
}
