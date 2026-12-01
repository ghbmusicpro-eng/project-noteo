const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('noteoDesktop', {
  platform: process.platform,
  omr: (bytes) => ipcRenderer.invoke('noteo:omr', bytes),
  omrCancel: (id) => ipcRenderer.invoke('noteo:omr-cancel', id),
  onOmrProgress: (callback) => { const fn = (_e, data) => callback(data); ipcRenderer.on('noteo:omr-progress', fn); return () => ipcRenderer.removeListener('noteo:omr-progress', fn); },
});
