const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mister', {
  loadConnection: () => ipcRenderer.invoke('connection:load'),
  connect: (connection) => ipcRenderer.invoke('connection:open', connection),
  forgetToken: () => ipcRenderer.invoke('connection:forgetToken'),
  disconnect: () => ipcRenderer.invoke('connection:close'),
  drop: () => ipcRenderer.invoke('api:drop'),
  call: (name, ...args) => ipcRenderer.invoke('api', name, args),
  // Files: the main process opens the system's dialog itself.
  setBoxart: (uid) => ipcRenderer.invoke('file:boxart', uid),
  chooseFile: () => ipcRenderer.invoke('file:choose'),
  install: (target) => ipcRenderer.invoke('file:install', target),
  stopInstall: () => ipcRenderer.invoke('file:stopInstall'),
  onUploadProgress: (listener) => ipcRenderer.on('upload:progress', (_event, progress) => listener(progress)),
  saveBackup: (includeKeys) => ipcRenderer.invoke('file:backup', includeKeys),
  restoreBackup: () => ipcRenderer.invoke('file:restore'),
  helpText: (topic) => ipcRenderer.invoke('help:read', topic),
  isFullScreen: () => ipcRenderer.invoke('window:isFullScreen'),
  toggleFullScreen: () => ipcRenderer.invoke('window:toggleFullScreen'),
  onFullScreen: (listener) => ipcRenderer.on('window:fullScreen', (_event, on) => listener(on)),
  openLink: (url) => ipcRenderer.invoke('link:open', url),
  // After the MiSTer fetched new data for a game: nothing kept about it counts any more.
  forgetGame: (uid) => ipcRenderer.invoke('cache:forgetGame', uid),
  cacheSize: () => ipcRenderer.invoke('cache:size'),
  clearCache: () => ipcRenderer.invoke('cache:clear'),
});
