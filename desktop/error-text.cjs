// An error can quote arbitrary log text, including a perfectly ordinary English name.
// Keep only known error classes, fixed reasons and positions in the program's own code.
const names = new Set([
  'Error', 'TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'URIError', 'EvalError',
  'AggregateError', 'DOMException', 'QuotaExceededError', 'VersionError', 'InvalidStateError',
  'NotFoundError', 'DataError', 'DataCloneError', 'ConstraintError', 'TransactionInactiveError',
  'SecurityError', 'UnknownError', 'NotReadableError', 'PageGone', 'ReaderGone', 'GuideData',
])
const codes = /^(?:EACCES|EEXIST|EBUSY|EMFILE|ENFILE|EINVAL|EIO|EISDIR|ENOENT|ENOMEM|ENOSPC|ENOTDIR|ENOTEMPTY|EPERM|EPIPE|EROFS|MODULE_NOT_FOUND)\b/
const reasons = /^(?:Invalid time value|Invalid array length|Invalid string length|Maximum call stack size exceeded|Unexpected end of JSON input|Failed to fetch|Out of memory|integrity|network|unavailable|disk|page failed with \d+|exit code -?\d+|(?:clean-exit|abnormal-exit|killed|crashed|oom|launch-failed|integrity-failure|memory-eviction) \(-?\d+\))$/
function messageOf(text) {
  if (!text) return ''
  if (reasons.test(text)) return text
  const code = codes.exec(text)?.[0]
  if (code) return code
  const property = /^Cannot (?:read|set) properties of (?:undefined|null)\b/.exec(text)?.[0]
  if (property) return property
  if (/ is not a function$/.test(text)) return '… is not a function'
  if (/ is not defined$/.test(text)) return '… is not defined'
  if (/^Bad line\b/.test(text)) return 'Bad line …'
  if (/^Unexpected token\b/.test(text)) return 'Unexpected token …'
  return '…'
}

const own = /^(?:ForeverLens\.html|watcher\.cjs|(?:addon|assistant|brief-preload|content(?:-pack|-shape|-updates)?|crash|download|error-text|guide-links|host|leave|lua-data|main|page|preferences|preload|release|report|update-manifest|updater|zoom)\.cjs)$/
function place(line) {
  const match = /^\s*at (?:.* \()?([^()]*?)(:\d+:\d+)\)?$/.exec(line)
  if (!match) return ''
  const [, file, at] = match
  const name = file.split(/[\\/]/).at(-1)
  const label = own.test(name) ? name : file.startsWith('node:') || file === 'node' ? 'node' : '…'
  return '    at ' + label + at
}

function describe(error) {
  const name = names.has(error?.name) ? error.name : 'Error'
  const code = codes.exec(String(error?.code ?? ''))?.[0]
  const message = code || messageOf(String(typeof error === 'string' ? error : error?.message ?? ''))
  const stack = String(error?.stack ?? '').split(/\r?\n/).map(place).filter(Boolean).slice(0, 12)
  return [name + (message && ': ' + message), ...stack].join('\n')
}

// Older installations can already have unquoted names in errors.txt. Apply the same
// rules on the way out, including to the header and to old stack frame labels.
const header = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d · (?:ForeverLens \d+(?:\.\d+){2,3} · (?:win32|darwin|linux) (?:x64|arm64|ia32) · )?(?:page|quick window|reader|program|guide data)$/
function safeRecord(text) {
  return text.split(/\r?\n\r?\n/).flatMap((entry) => {
    const [head, line, ...stack] = entry.trim().split(/\r?\n/)
    if (!header.test(head) || !line) return []
    const [, name, message] = /^(\w+)(?:: (.*))?$/.exec(line) ?? []
    return [head + '\n' + describe({ name, message, stack: stack.join('\n') })]
  }).slice(0, 5).join('\n\n')
}
exports.describe = describe
exports.safeRecord = safeRecord
