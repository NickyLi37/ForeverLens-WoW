// Shortcut hints and folder paths follow the reader's own keyboard and system.
export const mac =
  typeof navigator !== 'undefined' && /^(?:Mac|iP(?:hone|ad|od))/.test(navigator.platform || '')
// The key that goes with a letter: ⌘K on a Mac, Ctrl K elsewhere.
export const chord = (key: string, apple = mac) => (apple ? '⌘' + key : 'Ctrl ' + key)
// The same shortcut inside a sentence.
export const spoken = (key: string, apple = mac) => (apple ? '⌘' + key : 'Ctrl + ' + key)
// Windows writes folders with backslashes; macOS does not.
export const folder = (path: string, apple = mac) => (apple ? path.replaceAll('\\', '/') : path)
/** What files take up on the disk. */
export const storage = (bytes: number) =>
  bytes < 1048576
    ? Math.ceil(bytes / 1024) + ' KB'
    : (bytes / 1048576).toFixed(bytes < 104857600 ? 1 : 0) + ' MB'

// Global shortcuts. Must stay in step with desktop/preferences.cjs, which decides what is accepted.
const row = Array.from({ length: 11 }, (_, i) => 'F' + (i + 1))
const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']
export const shortcutChoices = (apple = mac) =>
  apple
    ? ['Command+Alt+', 'Control+Alt+', 'Control+Command+'].flatMap((s) =>
        [...digits, ...row].map((key) => s + key),
      )
    : ['Control+Shift+', 'Control+Alt+', 'Alt+Shift+'].flatMap((s) => row.map((key) => s + key))
export const defaultShortcuts = (apple = mac) =>
  apple
    ? { mainKey: 'Command+Alt+0', briefKey: 'Command+Alt+9' }
    : { mainKey: 'Control+Shift+F10', briefKey: 'Control+Shift+F9' }
// The text sizes of the desktop app. They must stay in step with desktop/preferences.cjs too.
export const textSizes = [1, 1.1, 1.25]
const glyphs = [
  ['Control', '⌃'],
  ['Alt', '⌥'],
  ['Shift', '⇧'],
  ['Command', '⌘'],
]
// Printed the way the keys are: Ctrl+Shift+F10 on Windows, ⌥⌘0 on a Mac.
export function shortcutLabel(key: string, apple = mac) {
  if (!apple) return key.replace('Control', 'Ctrl')
  const parts = key.split('+')
  return (
    glyphs
      .filter(([name]) => parts.includes(name))
      .map((pair) => pair[1])
      .join('') + parts[parts.length - 1]
  )
}
