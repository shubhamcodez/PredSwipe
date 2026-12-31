const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('predswipeDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: process.versions.electron,
});
