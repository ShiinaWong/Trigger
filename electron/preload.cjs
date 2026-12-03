const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('triggerDesktop', {
  pickDirectory: () => ipcRenderer.invoke('trigger:pick-directory'),
});
