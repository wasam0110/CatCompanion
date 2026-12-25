const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('catCompanion', {
  isElectron: true,
  pets: {
    list: () => ipcRenderer.invoke('pets:list'),
    save: (pet) => ipcRenderer.invoke('pets:save', pet),
    update: (id, patch) => ipcRenderer.invoke('pets:update', id, patch),
    delete: (id) => ipcRenderer.invoke('pets:delete', id),
    onUpdated: (cb) => subscribe('pets:updated', cb),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    save: (partial) => ipcRenderer.invoke('settings:save', partial),
    onUpdated: (cb) => subscribe('settings:updated', cb),
  },
  displays: {
    list: () => ipcRenderer.invoke('displays:list'),
    onUpdated: (cb) => subscribe('displays:updated', cb),
  },
  overlay: {
    open: () => ipcRenderer.invoke('overlay:open'),
    hide: () => ipcRenderer.invoke('overlay:hide'),
    setInteractive: (interactive) => ipcRenderer.send('overlay:set-interactive', Boolean(interactive)),
  },
  studio: {
    open: (route = '/') => ipcRenderer.invoke('studio:open', route),
  },
  storage: {
    openFolder: () => ipcRenderer.invoke('storage:open-folder'),
  },
  python: {
    status: () => ipcRenderer.invoke('python:status'),
    processPet: (payload) => ipcRenderer.invoke('python:process-pet', payload),
  },
});
