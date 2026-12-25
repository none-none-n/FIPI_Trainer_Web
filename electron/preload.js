const { contextBridge, ipcRenderer } = require('electron')

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

contextBridge.exposeInMainWorld('api', {
  onUpdate: (callback) => subscribe('app:update', callback),
  onContent: (callback) => subscribe('content:updated', callback),
  installUpdate: () => ipcRenderer.invoke('app:installUpdate'),
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  setConfig: (patch) => ipcRenderer.invoke('app:setConfig', patch),
  addAttempt: (input) => ipcRenderer.invoke('attempt:add', input),
  toggleFavorite: (uid) => ipcRenderer.invoke('favorite:toggle', uid),
  getStats: () => ipcRenderer.invoke('stats:get'),
  addUsage: (seconds) => ipcRenderer.invoke('usage:add', seconds),
  shareReport: (name) => ipcRenderer.invoke('report:share', name),
  exportExcel: () => ipcRenderer.invoke('export:excel'),
  createVariant: (payload) => ipcRenderer.invoke('variant:create', payload),
  listVariants: () => ipcRenderer.invoke('variant:list'),
  saveComplaint: (text) => ipcRenderer.invoke('complaint:save', text),
  openPath: (target) => ipcRenderer.invoke('shell:openPath', target),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
})
