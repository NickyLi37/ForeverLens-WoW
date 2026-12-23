// Is this the address of that file? Chromium writes the drive letter in capitals, while Node
// keeps it as the program was started, for example d:\ForeverLens\ForeverLens.exe.
const path = require('node:path')
const { fileURLToPath, pathToFileURL } = require('node:url')
function shows(url, file, windows = process.platform === 'win32') {
  const { relative } = windows ? path.win32 : path.posix
  try {
    // A program can also be started as \\?\D:\folder. The address leaves that prefix out.
    const own = fileURLToPath(pathToFileURL(file, { windows }), { windows })
    return relative(fileURLToPath(url, { windows }), own) === ''
  } catch {
    return false
  }
}
module.exports = { shows }
