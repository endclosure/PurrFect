'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('purrfect', {
  list: () => ipcRenderer.invoke('library:list'),
  import: () => ipcRenderer.invoke('library:import'),
  remove: (id) => ipcRenderer.invoke('library:remove', id),
  apply: (id, options) => ipcRenderer.invoke('wallpaper:apply', id, options),
  stop: () => ipcRenderer.invoke('wallpaper:stop'),
  status: () => ipcRenderer.invoke('wallpaper:status'),
  settings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  folder: () => ipcRenderer.invoke('app:folder'),
  openFolder: () => ipcRenderer.invoke('app:openFolder'),
  reveal: (id) => ipcRenderer.invoke('app:reveal', id),
  copy: (text) => ipcRenderer.invoke('app:copy', text),
  hide: () => ipcRenderer.invoke('app:hide'),
  quit: () => ipcRenderer.invoke('app:quit'),
  onFocus: (callback) => {
    ipcRenderer.on('window:focus', () => callback());
  }
});
