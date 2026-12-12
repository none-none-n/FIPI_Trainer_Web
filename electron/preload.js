const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  setConfig: (patch) => ipcRenderer.invoke('app:setConfig', patch),
  addAttempt: (input) => ipcRenderer.invoke('attempt:add', input),
  toggleFavorite: (uid) => ipcRenderer.invoke('favorite:toggle', uid),
  getStats: () => ipcRenderer.invoke('stats:get'),
  addUsage: (seconds) => ipcRenderer.invoke('usage:add', seconds),
  resetProgress: () => ipcRenderer.invoke('db:reset'),
  exportExcel: () => ipcRenderer.invoke('export:excel'),
  createVariant: (payload) => ipcRenderer.invoke('variant:create', payload),
  listVariants: () => ipcRenderer.invoke('variant:list'),
  saveComplaint: (text) => ipcRenderer.invoke('complaint:save', text),
  openPath: (target) => ipcRenderer.invoke('shell:openPath', target),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
})
