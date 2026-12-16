'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('grabbr', {
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  rendererReady: () => ipcRenderer.invoke('window:renderer-ready'),
  updateShortcuts: settings => ipcRenderer.invoke('settings:update-shortcuts', settings),
  resetShortcuts: () => ipcRenderer.invoke('settings:reset-shortcuts'),
  chooseStorageDirectory: () => ipcRenderer.invoke('settings:choose-storage-directory'),
  updateStorage: settings => ipcRenderer.invoke('settings:update-storage', settings),
  updateStartup: enabled => ipcRenderer.invoke('settings:update-startup', enabled),
  updateAnnotationSettings: settings => ipcRenderer.invoke('settings:update-annotation', settings),
  updateSettingsPatch: patch => ipcRenderer.invoke('settings:update-patch', patch),
  updateAllSettings: settings => ipcRenderer.invoke('settings:update-all', settings),
  getInitialAnnotation: () => ipcRenderer.invoke('annotation:get-initial'),
  openAnnotation: payload => ipcRenderer.invoke('annotation:open', payload),
  closeSelf: () => ipcRenderer.invoke('window:close-self'),
  closeEmptyHome:()=>ipcRenderer.invoke('window:close-empty-home'),
  minimizeSelf:()=>ipcRenderer.invoke('window:minimize-self'),
  startRegionCapture: () => ipcRenderer.invoke('capture:start-region'),
  startOcrCapture: () => ipcRenderer.invoke('capture:start-ocr'),
  hideGrabbrWindows:()=>ipcRenderer.invoke('capture:hide-grabbr-windows'),
  restoreGrabbrWindows:()=>ipcRenderer.invoke('capture:restore-grabbr-windows'),
  listSources: kind => ipcRenderer.invoke('capture:list-sources', kind),
  prepareCapture: (id, kind) => ipcRenderer.invoke('capture:prepare', { id, kind }),
  getSourceImage: (id, kind) => ipcRenderer.invoke('capture:get-source-image', { id, kind }),
  writePngToClipboard: pngBytes => ipcRenderer.invoke('clipboard:write-png', pngBytes),
  autoSaveImage: payload => ipcRenderer.invoke('image:auto-save', payload),
  saveImage: payload => ipcRenderer.invoke('image:save', payload),
  showLastSaved: () => ipcRenderer.invoke('image:show-last'),
  saveProject: payload => ipcRenderer.invoke('project:save', payload),
  openImageDialog: () => ipcRenderer.invoke('image:open-dialog'),
  openProjectDialog: () => ipcRenderer.invoke('project:open-dialog'),
  registerHistory: payload => ipcRenderer.invoke('history:register', payload),
  updateHistory: (id, patch) => ipcRenderer.invoke('history:update', { id, patch }),
  listHistory: () => ipcRenderer.invoke('history:list'),
  openHistory: id => ipcRenderer.invoke('history:open', id),
  showHistory: id => ipcRenderer.invoke('history:show', id),
  copyHistory: id => ipcRenderer.invoke('history:copy', id),
  deleteHistory: id => ipcRenderer.invoke('history:delete', id),
  updateAnnotationContext: context => ipcRenderer.invoke('annotation:update-context', context),
  updateRecentScreenshotsExpanded: expanded => ipcRenderer.invoke('settings:update-carousel', expanded),
  updateColorPresets: presets => ipcRenderer.invoke('settings:update-color-presets', presets),
  updateLastCaptureMode: mode => ipcRenderer.invoke('settings:update-last-capture', mode),
  completeAnnotationFlush: (token, result) => ipcRenderer.send('annotation:flush-complete', { token, result }),
  hideWindow: () => ipcRenderer.invoke('window:hide'),
  checkUpdatesNow: () => ipcRenderer.invoke('updates:check-now'),
  downloadUpdate: assetKey => ipcRenderer.invoke('updates:download', assetKey),
  showDownloadedUpdate: () => ipcRenderer.invoke('updates:show-downloaded'),
  openDownloadedUpdate: () => ipcRenderer.invoke('updates:open-downloaded'),
  openRelease: url => ipcRenderer.invoke('updates:open-release', url),
  openGitHub: () => ipcRenderer.invoke('updates:open-github'),
  onOpenCapture: callback => {
    const listener = (_event, mode) => callback(mode);
    ipcRenderer.on('capture:open', listener);
    return () => ipcRenderer.removeListener('capture:open', listener);
  },
  onCaptureError: callback => {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on('capture:error', listener);
    return () => ipcRenderer.removeListener('capture:error', listener);
  },
  onSettingsUpdated: callback => {
    const listener = (_event, settings) => callback(settings);
    ipcRenderer.on('settings:updated', listener);
    return () => ipcRenderer.removeListener('settings:updated', listener);
  },
  onOpenSettings:callback=>{const listener=(_event,payload)=>callback(payload);ipcRenderer.on('settings:open',listener);return()=>ipcRenderer.removeListener('settings:open',listener);}
  ,onOpenHelp:callback=>{const listener=()=>callback();ipcRenderer.on('help:open',listener);return()=>ipcRenderer.removeListener('help:open',listener);}
  ,onReplaceAnnotation:callback=>{const listener=(_event,payload)=>callback(payload);ipcRenderer.on('annotation:replace',listener);return()=>ipcRenderer.removeListener('annotation:replace',listener);}
  ,onFlushAnnotation:callback=>{const listener=(_event,token)=>callback(token);ipcRenderer.on('annotation:flush-request',listener);return()=>ipcRenderer.removeListener('annotation:flush-request',listener);}
});
