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
  systemLanguages: process.argv.find((s) => s.startsWith('--fl-languages='))
    ?.slice('--fl-languages='.length).split(',').filter(Boolean) || [],
  desktop: call('desktop'),
  desktopSettings: call('desktopSettings'),
  rescan: call('rescan'),
  addonAction: call('addonAction'),
  directory: call('directory'),
  quick: call('quick'),
  brief: call('brief'),
  updates: listen('desktop-update'),
  onLink: listen('brief-link'),
  onSelect: listen('brief-select'),
  onSettings: listen('open-control'),
  settings: call('settings'),
  configure: call('configure'),
  forget: call('forget'),
  ask: call('ask'),
  cancel: call('cancel'),
  reference: call('reference'),
})
