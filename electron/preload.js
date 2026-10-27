const { contextBridge, ipcRenderer } = require('electron');

// Expose 'api' for authentication and database channels
contextBridge.exposeInMainWorld('api', {
  register:          (data) => ipcRenderer.invoke('auth:register', data),
  login:             (data) => ipcRenderer.invoke('auth:login', data),
  googleAuth:        (data) => ipcRenderer.invoke('auth:googleAuth', data),
  linkGoogleAccount: (data) => ipcRenderer.invoke('auth:linkGoogleAccount', data),
  restoreSession:    (data) => ipcRenderer.invoke('auth:restoreSession', data),
  logout:            ()     => ipcRenderer.invoke('auth:logout'),
  deleteAccount:     (data) => ipcRenderer.invoke('auth:deleteAccount', data),
  unlock:            (data) => ipcRenderer.invoke('auth:unlock', data),
  updatePassword:    (data) => ipcRenderer.invoke('auth:updatePassword', data),
  activity:          ()     => ipcRenderer.invoke('auth:activity'),
  getSession:        ()     => ipcRenderer.invoke('auth:getSession'),
  onSessionExpired:  (cb)   => {
    const listener = (_e) => cb();
    ipcRenderer.on('auth:sessionExpired', listener);
    return () => ipcRenderer.removeListener('auth:sessionExpired', listener);
  },

  // Preserve all existing database operations under window.api
  getAll:      (table)            => ipcRenderer.invoke('db:getAll', table),
  upsert:      (table, row)       => ipcRenderer.invoke('db:upsert', { table, row }),
  delete:      (table, id)        => ipcRenderer.invoke('db:delete', { table, id }),
  bulkInsert:  (table, rows)      => ipcRenderer.invoke('db:bulkInsert', { table, rows }),
  getSetting:  (key)              => ipcRenderer.invoke('db:getSetting', key),
  setSetting:  (key, value)       => ipcRenderer.invoke('db:setSetting', { key, value }),
  exportAll:   ()                 => ipcRenderer.invoke('db:exportAll'),
  importAll:   (data)             => ipcRenderer.invoke('db:importAll', data),
  getDbPath:   ()                 => ipcRenderer.invoke('db:getPath'),
  getSystemInfo: ()               => ipcRenderer.invoke('system:getInfo'),
  fetchUrl:      (url, options)   => ipcRenderer.invoke('net:fetchUrl', { url, options }),
  isElectron:  true,
  scheduleNotification: (payload) => ipcRenderer.invoke('notify:schedule', payload),
  exportIcs: (payload) => ipcRenderer.invoke('notify:exportIcs', payload),
  checkPdfEncrypted: (data) => ipcRenderer.invoke('pdf:checkEncrypted', data),
  parseCASFile:      (data) => ipcRenderer.invoke('pdf:parseCAS', data),
  parseCASBuffer:    (data) => ipcRenderer.invoke('pdf:parseCASBuffer', data),
  getUserLocation:   ()     => ipcRenderer.invoke('geo:getUserLocation'),
  commodities: {
    fetchLivePrices: (params) => ipcRenderer.invoke('commodities:fetchLivePrices', params),
    fetchGoodReturnsRates: (params) => ipcRenderer.invoke('commodities:fetchGoodReturnsRates', params),
  },
  customAssets: {
    createType:    (params) => ipcRenderer.invoke('customAssets:createType', params),
    getAllTypes:   ()       => ipcRenderer.invoke('customAssets:getAllTypes'),
    deleteType:    (typeId) => ipcRenderer.invoke('customAssets:deleteType', typeId),
    addHolding:    (params) => ipcRenderer.invoke('customAssets:addHolding', params),
    getHoldings:   (typeId) => ipcRenderer.invoke('customAssets:getHoldings', typeId),
    updateHolding: (params) => ipcRenderer.invoke('customAssets:updateHolding', params),
    deleteHolding: (id)     => ipcRenderer.invoke('customAssets:deleteHolding', id),
  },
  tax: {
    generateReport: (params) => ipcRenderer.invoke('tax:generateReport', params),
  },
  stocks: {
    fetchPrice:   (params) => ipcRenderer.invoke('stocks:fetchPrice', params),
    batchUpdate:  (params) => ipcRenderer.invoke('stocks:batchUpdate', params),
    fetchIndices: ()       => ipcRenderer.invoke('stocks:fetchIndices'),
    search:       (params) => ipcRenderer.invoke('stocks:search', params),
  },
  mf: {
    fetchNav:     (params) => ipcRenderer.invoke('mf:fetchNav', params),
    batchUpdate:  (params) => ipcRenderer.invoke('mf:batchUpdate', params),
    search:       (params) => ipcRenderer.invoke('mf:search', params),
  },
  storage: {
    getStorageInfo:    ()          => ipcRenderer.invoke('storage:getStorageInfo'),
    selectFolder:      ()          => ipcRenderer.invoke('storage:selectFolder'),
    relocateDatabase:  (targetDir) => ipcRenderer.invoke('storage:relocateDatabase', { targetDir }),
    openStorageFolder: ()          => ipcRenderer.invoke('storage:openStorageFolder'),
  },
  google: {
    login:  (params) => {
      const payload = typeof params === 'string' ? { clientId: params } : (params || {});
      return ipcRenderer.invoke('google:login', payload);
    },
    logout: () => ipcRenderer.invoke('google:logout')
  }
});

// Preserve 'electronAPI' for compatibility with existing database code in the renderer
contextBridge.exposeInMainWorld('electronAPI', {
  getAll:      (table)            => ipcRenderer.invoke('db:getAll', table),
  upsert:      (table, row)       => ipcRenderer.invoke('db:upsert', { table, row }),
  delete:      (table, id)        => ipcRenderer.invoke('db:delete', { table, id }),
  bulkInsert:  (table, rows)      => ipcRenderer.invoke('db:bulkInsert', { table, rows }),
  getSetting:  (key)              => ipcRenderer.invoke('db:getSetting', key),
  setSetting:  (key, value)       => ipcRenderer.invoke('db:setSetting', { key, value }),
  exportAll:   ()                 => ipcRenderer.invoke('db:exportAll'),
  importAll:   (data)             => ipcRenderer.invoke('db:importAll', data),
  login:          (data) => ipcRenderer.invoke('auth:login', data),
  googleAuth:     (data) => ipcRenderer.invoke('auth:googleAuth', data),
  linkGoogleAccount: (data) => ipcRenderer.invoke('auth:linkGoogleAccount', data),
  restoreSession: (data) => ipcRenderer.invoke('auth:restoreSession', data),
  logout:         ()     => ipcRenderer.invoke('auth:logout'),
  deleteAccount:  (data) => ipcRenderer.invoke('auth:deleteAccount', data),
  updatePassword: (data) => ipcRenderer.invoke('auth:updatePassword', data),
  getSystemInfo: ()               => ipcRenderer.invoke('system:getInfo'),
  fetchUrl:      (url, options)   => ipcRenderer.invoke('net:fetchUrl', { url, options }),
  isElectron:  true,
  scheduleNotification: (payload) => ipcRenderer.invoke('notify:schedule', payload),
  exportIcs: (payload) => ipcRenderer.invoke('notify:exportIcs', payload),
  checkPdfEncrypted: (data) => ipcRenderer.invoke('pdf:checkEncrypted', data),
  parseCASFile:      (data) => ipcRenderer.invoke('pdf:parseCAS', data),
  parseCASBuffer:    (data) => ipcRenderer.invoke('pdf:parseCASBuffer', data),
  getUserLocation:   ()     => ipcRenderer.invoke('geo:getUserLocation'),
  commodities: {
    fetchLivePrices: (params) => ipcRenderer.invoke('commodities:fetchLivePrices', params),
    fetchGoodReturnsRates: (params) => ipcRenderer.invoke('commodities:fetchGoodReturnsRates', params),
  },
  customAssets: {
    createType:    (params) => ipcRenderer.invoke('customAssets:createType', params),
    getAllTypes:   ()       => ipcRenderer.invoke('customAssets:getAllTypes'),
    deleteType:    (typeId) => ipcRenderer.invoke('customAssets:deleteType', typeId),
    addHolding:    (params) => ipcRenderer.invoke('customAssets:addHolding', params),
    getHoldings:   (typeId) => ipcRenderer.invoke('customAssets:getHoldings', typeId),
    updateHolding: (params) => ipcRenderer.invoke('customAssets:updateHolding', params),
    deleteHolding: (id)     => ipcRenderer.invoke('customAssets:deleteHolding', id),
  },
  tax: {
    generateReport: (params) => ipcRenderer.invoke('tax:generateReport', params),
  },
  stocks: {
    fetchPrice:   (params) => ipcRenderer.invoke('stocks:fetchPrice', params),
    batchUpdate:  (params) => ipcRenderer.invoke('stocks:batchUpdate', params),
    fetchIndices: ()       => ipcRenderer.invoke('stocks:fetchIndices'),
    search:       (params) => ipcRenderer.invoke('stocks:search', params),
  },
  mf: {
    fetchNav:     (params) => ipcRenderer.invoke('mf:fetchNav', params),
    batchUpdate:  (params) => ipcRenderer.invoke('mf:batchUpdate', params),
    search:       (params) => ipcRenderer.invoke('mf:search', params),
  },
  storage: {
    getStorageInfo:    ()          => ipcRenderer.invoke('storage:getStorageInfo'),
    selectFolder:      ()          => ipcRenderer.invoke('storage:selectFolder'),
    relocateDatabase:  (targetDir) => ipcRenderer.invoke('storage:relocateDatabase', { targetDir }),
    openStorageFolder: ()          => ipcRenderer.invoke('storage:openStorageFolder'),
  },
  google: {
    login:  (params) => {
      const payload = typeof params === 'string' ? { clientId: params } : (params || {});
      return ipcRenderer.invoke('google:login', payload);
    },
    logout: () => ipcRenderer.invoke('google:logout')
  }
});
