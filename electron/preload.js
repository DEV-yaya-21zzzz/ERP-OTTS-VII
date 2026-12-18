const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronApp', {
  isElectron: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  syncCustomerDisplay: (payload) => ipcRenderer.invoke('erp:sync-customer-display', payload),
  openCustomerDisplay: (options = {}) => ipcRenderer.invoke('erp:open-customer-display', options),
  getDisplayInfo: () => ipcRenderer.invoke('erp:get-displays'),
  getInvoicesPathInfo: () => ipcRenderer.invoke('erp:get-invoices-path-info'),
  checkFolderProfile: (folderPath) => ipcRenderer.invoke('erp:check-folder-profile', folderPath),
  pickInvoicesFolder: (options = {}) => ipcRenderer.invoke('erp:pick-invoices-folder', options),
  showInFolder: (targetPath) => ipcRenderer.invoke('erp:show-in-folder', targetPath),
  renderHtmlToPng: (options) => ipcRenderer.invoke('erp:render-html-to-png', options),
  onCustomerDisplayState: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('customer-display:state', handler);
    return () => ipcRenderer.removeListener('customer-display:state', handler);
  },
});
