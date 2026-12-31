const { contextBridge, ipcRenderer } = require('electron')
const call = (channel) => async (arg) => {
  const r = await ipcRenderer.invoke(channel, arg)
  if (!r.ok) throw new Error(r.error)
  return r.data
}
const listen = (event) => (handler) => {
  const relay = (_event, data) => handler(data)
  ipcRenderer.on(event, relay)
  return () => ipcRenderer.removeListener(event, relay)
}
contextBridge.exposeInMainWorld('lens', {
  content: () => ipcRenderer.sendSync('content'),
  contentFailed: call('contentFailed'),
  contentStatus: call('contentStatus'),
  contentAction: call('contentAction'),
  onContent: listen('content-update'),
  systemLanguages: process.argv.find((s) => s.startsWith('--fl-languages='))
    ?.slice('--fl-languages='.length).split(',').filter(Boolean) || [],
  desktop: call('desktop'),
  desktopSettings: call('desktopSettings'),
  rescan: call('rescan'),
  addonAction: call('addonAction'),
  directory: call('directory'),
  logs: call('logs'),
  readLog: call('readLog'),
  watchLog: call('watchLog'),
  noteError: call('noteError'),
  diagnostics: call('diagnostics'),
  openFile: call('openFile'),
  quick: call('quick'),
  brief: call('brief'),
  updates: listen('desktop-update'),
  updateStatus: call('updateStatus'),
  updateAction: call('updateAction'),
  onUpdate: listen('app-update'),
  onLog: listen('desktop-log'),
  onLink: listen('brief-link'),
  onSelect: listen('brief-select'),
  onSettings: listen('open-control'),
  unsaved: call('unsaved'),
  onSaveAndLeave: listen('save-and-leave'),
  leave: call('leave'),
  crash: call('crash'),
  onDownloadEnd: listen('download-end'),
  settings: call('settings'),
  configure: call('configure'),
  forget: call('forget'),
  ask: call('ask'),
  onAnswer: listen('answer'),
  cancel: call('cancel'),
  reference: call('reference'),
})
