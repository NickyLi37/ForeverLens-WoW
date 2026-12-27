const known: Record<string, [string, string]> = {
  QuotaExceededError: ['磁盘空间不足，清理后再试。', 'The disk is full. Free some space and try again.'],
  RangeError: [
    '内存不足，减少导入的日志后再试。',
    'There is not enough memory. Import fewer logs and try again.',
  ],
  VersionError: [
    '存档来自较新的版本，请更新无限战纪。',
    'The saved logs come from a newer version. Update ForeverLens.',
  ],
}
/** Passes on what goes wrong on a page and is caught by nothing else. Returns the way in for the rest. */
export function watchErrors(note: (error: { name: string; message: string; stack: string }) => void) {
  const pass = (error: unknown) => {
    const { name = 'Error', message = error, stack = '' } = (error ?? {}) as Error
    // Somebody has stopped the work. Nothing went wrong.
    if (name !== 'AbortError') note({ name: String(name), message: String(message), stack: String(stack) })
  }
  window.addEventListener('error', (e) => e.error && pass(e.error))
  window.addEventListener('unhandledrejection', (e) => pass(e.reason))
  return pass
}
/** Why saving or exporting stopped, and what helps. */
export function reason(error: unknown, en: boolean) {
  const { name } = error as Error
  const text = Object.hasOwn(known, name)
    ? known[name]
    : ['重新打开后再试（' + name + '）。', 'Reopen ForeverLens and try again (' + name + ').']
  return text[+en]
}
