const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('pocket', {
  command: (data) => ipcRenderer.invoke('brief-command', data),
  listen: (fn) => {
    const relay = (_event, data) => fn(data)
    ipcRenderer.on('brief-update', relay)
    return () => ipcRenderer.removeListener('brief-update', relay)
  },
})
