const { contextBridge, ipcRenderer } = require('electron');
const call = (n) => (...a) => ipcRenderer.invoke(n, ...a);
contextBridge.exposeInMainWorld('api', {
  load: call('load'), save: call('save'), fetchFeed: call('fetchFeed'), chooseFolder: call('chooseFolder'),
  chooseImage: call('chooseImage'), openExternal: call('openExternal'), savePdf: call('savePdf'), printHtml: call('printHtml'),
  exportFile: call('exportFile'), importBookingPdf: call('importBookingPdf'), importFile: call('importFile'),
  version: call('version'), syncCall: call('syncCall'), copyText: call('copyText'), refocus: call('refocus'), legacyFound: call('legacyFound'), legacyImport: call('legacyImport'), updCheck: call('updCheck'), updDownload: call('updDownload'), updInstall: call('updInstall'),
  lanHost: call('lanHost'), lanStop: call('lanStop'), lanScan: call('lanScan'), lanPair: call('lanPair'),
  importDoc: call('importDoc'),
  onLan: cb => ipcRenderer.on('lan', (e, r) => cb(r)),
  onUpd: cb => ipcRenderer.on('upd', (e, p) => cb(p))
});
