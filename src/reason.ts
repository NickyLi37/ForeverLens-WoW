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
/** Why saving or exporting stopped, and what helps. */
export function reason(error: unknown, en: boolean) {
  const { name } = error as Error
  const text = Object.hasOwn(known, name)
    ? known[name]
    : ['重新打开后再试（' + name + '）。', 'Reopen ForeverLens and try again (' + name + ').']
  return text[+en]
}
