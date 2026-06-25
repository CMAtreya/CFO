const { contextBridge, ipcRenderer } = require('electron');

// Expose a safe, typed API to the renderer (React app)
// This runs in a sandboxed context — no direct Node.js access in React
contextBridge.exposeInMainWorld('electronAPI', {
  // Table operations
  getAll:      (table)            => ipcRenderer.invoke('db:getAll', table),
  upsert:      (table, row)       => ipcRenderer.invoke('db:upsert', { table, row }),
  delete:      (table, id)        => ipcRenderer.invoke('db:delete', { table, id }),
  bulkInsert:  (table, rows)      => ipcRenderer.invoke('db:bulkInsert', { table, rows }),

  // Settings (key/value store)
  getSetting:  (key)              => ipcRenderer.invoke('db:getSetting', key),
  setSetting:  (key, value)       => ipcRenderer.invoke('db:setSetting', { key, value }),

  // Backup / restore
  exportAll:   ()                 => ipcRenderer.invoke('db:exportAll'),
  importAll:   (data)             => ipcRenderer.invoke('db:importAll', data),

  // Utility
  getDbPath:   ()                 => ipcRenderer.invoke('db:getPath'),
  getSystemInfo: ()               => ipcRenderer.invoke('system:getInfo'),
  fetchUrl:      (url, options)   => ipcRenderer.invoke('net:fetchUrl', { url, options }),

  // Is running inside Electron?
  isElectron:  true,
  // Notifications & calendar
  scheduleNotification: (payload) => ipcRenderer.invoke('notify:schedule', payload),
  exportIcs: (payload) => ipcRenderer.invoke('notify:exportIcs', payload),
});
