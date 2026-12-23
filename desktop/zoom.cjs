const { textSizes } = require('./preferences.cjs')

// Changes the text size of the main window from the keyboard, the wheel and the menu. The quick
// window is a page of its own and stays at 100 %.
function zooming(win, size, save, mac = process.platform === 'darwin') {
  const page = win.webContents
  const apply = () => page.setZoomFactor(size())
  const after = (step) => (step ? textSizes[textSizes.indexOf(size()) + step] : textSizes[0])
  function change(step) {
    const next = after(step)
    if (next && next !== size()) save(next)
  }
  page.on('did-navigate', apply)
  page.on('zoom-changed', (_e, direction) => change(direction === 'in' ? 1 : -1))
  page.on('before-input-event', (e, { type, key, code, control, meta, alt }) => {
    if (type !== 'keyDown' || alt || !(mac ? meta : control)) return
    const step = { '+': 1, '=': 1, '-': -1, _: -1, 0: 0 }[code === 'Digit0' ? 0 : key]
    if (step === undefined) return
    e.preventDefault()
    change(step)
  })
  const entry = (label, key, step) => ({
    label,
    accelerator: 'Command+' + key,
    enabled: !!after(step) && after(step) !== size(),
    click: (_item, focused) => focused === win && change(step),
  })
  return {
    apply,
    menu: (label) => [
      entry(label('实际大小', 'Actual Size', '實際大小'), '0', 0),
      entry(label('放大', 'Zoom In', '放大'), 'Plus', 1),
      entry(label('缩小', 'Zoom Out', '縮小'), '-', -1),
    ],
  }
}
module.exports = { zooming }
