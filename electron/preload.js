'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('arus', {
  isDesktop: true,
  windowControl: (action) => ipcRenderer.send('window-control', action),
  pickFolder: (current) => ipcRenderer.invoke('pick-folder', current),
  syncSettings: (settings) => ipcRenderer.send('sync-settings', settings),
  setLaunchAtLogin: (enabled) => ipcRenderer.invoke('set-launch-at-login', enabled),
  notify: (title, body) => ipcRenderer.send('notify', { title, body }),
  onClipboardLink: (callback) => {
    ipcRenderer.on('clipboard-link', (_event, url) => callback(url));
  },
  onAddLink: (callback) => {
    ipcRenderer.on('add-link', (_event, url) => callback(url));
  }
});
