'use strict';

const electron = require('electron');
const { app, BrowserWindow, ipcMain, desktopCapturer, dialog, nativeImage, globalShortcut, Tray, Menu, shell, systemPreferences, screen, session, net, Notification } = electron;
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { DEFAULTS, validateSettings } = require('./src/hotkeys.js');
const { isSupportedPlatform, loginItemOptions, normalizeState, shouldStartHidden } = require('./src/startup.js');
const { isOwnSourceName, filterExternalSources } = require('./src/capture-policy.js');
const { detectClipboardCapabilities, writePngToSystemClipboard } = require('./src/system-clipboard.js');
const { WindowRegistry, selectReusableWindow } = require('./src/window-registry.js');
const { DEFAULT_ANNOTATION_SETTINGS, normalizeAnnotationSettings } = require('./src/annotation-settings.js');
const { buildTrayTemplate } = require('./src/tray-menu.js');
const { registerApplicationMenu } = require('./src/application-menu.js');
const { createHistoryRevealHandler } = require('./src/history-reveal.js');
const { settingsWindowBounds, normalizeSettingsSection } = require('./src/settings-window.js');
const { loadRecentScreenshot } = require('./src/recent-screenshot.js');
const { WindowLifecyclePolicy } = require('./src/window-lifecycle.js');
const { OPEN_INTENTS, normalizeOpenIntent, shouldResetToHome } = require('./src/open-intent.js');
const { migrateSettings } = require('./src/settings-schema.js');
const { mergeSettingsPatch } = require('./src/settings-patch.js');
const { normalizePersonalPresets } = require('./src/color-presets.js');
const { filenameFromPattern, filenameForAttempt } = require('./src/filename-pattern.js');
const { isCheckDue, normalizeRepository, isSafeReleaseUrl, isSafeRepositoryUrl } = require('./src/update-check.js');
const { checkForUpdate } = require('./src/update-service.js');
const { isExpectedAssetUrl, isAllowedDownloadRedirectUrl, safeDownloadFilename } = require('./src/update-assets.js');
const { nextAvailableDownloadPath, observeDownloadItem } = require('./src/update-download.js');
const { checksumForAsset, verifyFileChecksum } = require('./src/update-integrity.js');
const { extractAndCopyText } = require('./src/ocr-service.js');
const { writeTextToSystemClipboard } = require('./src/system-text-clipboard.js');
const { completeOcrSelection } = require('./src/ocr-flow-controller.js');
const { showNativeNotification } = require('./src/native-notification.js');
const { acquireSingleInstance } = require('./src/single-instance.js');
const { ShortcutManager } = require('./src/shortcut-manager.js');
const { CaptureActionDispatcher } = require('./src/capture-action-dispatcher.js');
const { HistoryStore } = require('./src/history-store.js');
const { encodeProject, decodeProject, bufferToDataUrl, MAX_PROJECT_BYTES } = require('./src/project-format.js');
const { projectDecision } = require('./src/project-policy.js');
const { captureSize, planDisplayOverlays } = require('./src/multi-display.js');
const packageMetadata = require('./package.json');
const { resolveAppIdentity, isolatedUserDataPath, defaultPicturesPath } = require('./src/app-identity.js');
const { installBrowserWindowSecurity, installSessionSecurity } = require('./src/browser-window-security.js');
const { createIpcRegistrar } = require('./src/ipc-security.js');
const { schedulePackagedSmoke } = require('./src/packaged-smoke.js');
const { RecoveryBudget, RuntimeIncidentStore, StartupSentinel, rendererRecoveryPlan } = require('./src/runtime-health.js');
const { atomicWriteFile } = require('./src/atomic-file.js');
const { findProjectWindow, focusProjectWindow } = require('./src/project-session.js');
const { openableFileKind, findOpenablePath, imageDialogFilters, readImageFile } = require('./src/image-file.js');
const { decodeImageForAnnotation } = require('./src/native-image-decode.js');
const I18n = require('./src/i18n.js');

const appIdentity = resolveAppIdentity(packageMetadata);
app.setName(appIdentity.name);
const smokeUserDataPath = process.env.GRABBR_SMOKE_USER_DATA;
if (app.isPackaged && process.env.GRABBR_PACKAGED_SMOKE === '1' && smokeUserDataPath) {
  if (!path.isAbsolute(smokeUserDataPath)) throw new Error('GRABBR_SMOKE_USER_DATA moet een absoluut pad zijn.');
  app.setPath('userData', path.resolve(smokeUserDataPath));
}
const developmentUserDataPath = isolatedUserDataPath(app.getPath('appData'), appIdentity);
if (!smokeUserDataPath && developmentUserDataPath) app.setPath('userData', developmentUserDataPath);
if (process.platform === 'win32') app.setAppUserModelId(appIdentity.appId);

const electronClipboard = electron.clipboard;

let mainWindow;
const overlayWindows = new Map();
let tray;
let settingsWindow;
let lastSavedPath = null;
let pendingCapture = null;
let shortcuts = { ...DEFAULTS };
let shortcutStatus = {};
let storage = { autoSave: true, directory: null };
let startup = { openAtLogin: false };
let annotation = { ...DEFAULT_ANNOTATION_SETTINGS };
let general = { language:'system', autoCopyCapture:false, hideGrabbrDuringCapture: true, recentScreenshotsExpanded: false, newScreenshotInNewWindow: true, lastCaptureMode: 'region' };
let captureSettings = { windowShadow: true };
let editorSettings = { strokeWidth: 7, fontSize: 28, stepSize: 44, blurRadius: 14, pixelBlockSize: 12, annotationShadow: false, linePattern:'solid', arrowheads:'end', arrowStyle: 'modern', connectionStyle: 'auto', snapping: true, colorPresets: [] };
let recent = { lastSavedPath: null };
let updates = { automatic: true, lastCheckedAt: null, includePrereleases: false };
let updateStatus = { state: 'idle', message: 'Nog niet gecontroleerd.' };
let downloadedUpdatePath = null;
let updateDownloadInProgress = false;
const githubRepository = normalizeRepository(process.env.GRABBR_GITHUB_REPOSITORY || packageMetadata.grabbr?.githubRepository);
let regionContext = null;
const annotationWindows = new WindowRegistry();
const annotationPayloads = new Map();
const rendererReadyWindows = new Set();
const captureHiddenWindows = new Map();
const isMac = process.platform === 'darwin';
const lifecyclePolicy = new WindowLifecyclePolicy();
let shortcutManager = null;
let historyStore = null;
let historyRevealHandler = null;
let regionSelectionWon = false;
const pendingOpenFiles = [];
let runtimeReady = false;
let deferredSecondInstance = null;
let lastActiveAnnotationWindow = null;
const annotationFlushWaiters = new Map();
const captureActionDispatcher = new CaptureActionDispatcher();
const approvedStorageDirectories = new Set();
const approvedOutputPaths = new Set();
let quitFlushInProgress = false;
let quitFlushComplete = false;
let settingsRevision = 0;
let settingsWriteQueue = Promise.resolve();
let settingsMutationQueue = Promise.resolve();
const runtimeDirectory = path.join(app.getPath('userData'), 'runtime');
const runtimeIncidentStore = new RuntimeIncidentStore(path.join(runtimeDirectory, 'incidents.jsonl'));
const runtimeSentinel = new StartupSentinel(path.join(runtimeDirectory, 'session-state.json'));
const rendererRecoveryBudget = new RecoveryBudget({ maximum:2, windowMs:60000 });

function reportRuntimeIncident(type, details = {}) {
  try {
    return runtimeIncidentStore.append(type, {
      version:packageMetadata.version,
      platform:process.platform,
      architecture:process.arch,
      ...details
    });
  } catch (error) {
    console.error(`Runtime-incident kon niet worden vastgelegd: ${error.message}`);
    return null;
  }
}

process.on('uncaughtExceptionMonitor', error => {
  reportRuntimeIncident('main-process-uncaught-exception', { name:error?.name, message:error?.message, stack:error?.stack });
});
process.on('unhandledRejection', reason => {
  reportRuntimeIncident('main-process-unhandled-rejection', { name:reason?.name, message:reason?.message || String(reason), stack:reason?.stack });
  console.error('Onbehandelde Grabbr Promise-rejection:', reason);
});

function settingsPath() { return path.join(app.getPath('userData'), 'settings.json'); }

async function loadSettings() {
  const defaultDirectory = defaultPicturesPath(app.getPath('pictures'), appIdentity);
  try {
    const parsed = JSON.parse(await fs.readFile(settingsPath(), 'utf8'));
    const migrated=migrateSettings(parsed,defaultDirectory);
    shortcuts=migrated.shortcuts;
    storage=migrated.storage;
    startup={openAtLogin:migrated.general.startup};
    annotation={afterCopy:migrated.general.afterCopy};
    general={...migrated.general};
    captureSettings=migrated.capture;
    editorSettings=migrated.editor;
    updates=migrated.updates;
    recent=migrated.recent;
    lastSavedPath = recent.lastSavedPath;
  } catch {
    shortcuts = { ...DEFAULTS };
    storage = { autoSave: true, directory: defaultDirectory };
    startup = { openAtLogin: false };
    annotation = { ...DEFAULT_ANNOTATION_SETTINGS };
    general={language:'system',startup:false,afterCopy:'copy',autoCopyCapture:false,hideGrabbrDuringCapture:true,recentScreenshotsExpanded:false,newScreenshotInNewWindow:true,lastCaptureMode:'region'}; captureSettings={windowShadow:true}; editorSettings={strokeWidth:7,fontSize:28,stepSize:44,blurRadius:14,pixelBlockSize:12,annotationShadow:false,linePattern:'solid',arrowheads:'end',arrowStyle:'modern',connectionStyle:'auto',snapping:true,colorPresets:[]}; updates={automatic:true,lastCheckedAt:null,includePrereleases:false};
    recent = { lastSavedPath: null };
  }
  await fs.mkdir(storage.directory, { recursive: true }).catch(() => {});
  approvedStorageDirectories.add(path.resolve(storage.directory));
}

function settingsDocument() {
  return {
    shortcuts,
    general:{language:I18n.normalizeLanguagePreference(general.language),startup:startup.openAtLogin,afterCopy:annotation.afterCopy,autoCopyCapture:general.autoCopyCapture===true,hideGrabbrDuringCapture:general.hideGrabbrDuringCapture,recentScreenshotsExpanded:general.recentScreenshotsExpanded===true,newScreenshotInNewWindow:general.newScreenshotInNewWindow!==false,lastCaptureMode:general.lastCaptureMode||'region'},
    capture:captureSettings, storage, editor:editorSettings, updates, recent
  };
}

function enqueueSettingsWrite(document) {
  const run = settingsWriteQueue.then(async () => {
    const target = settingsPath();
    await atomicWriteFile(target, `${JSON.stringify(document, null, 2)}\n`);
  });
  settingsWriteQueue = run.catch(() => {});
  return run;
}

async function saveSettings() {
  const snapshot = JSON.parse(JSON.stringify(settingsDocument()));
  await enqueueSettingsWrite(snapshot);
}

async function recordLastSavedPath(filePath) {
  lastSavedPath = filePath;
  approvedOutputPaths.add(path.resolve(filePath));
  while (approvedOutputPaths.size > 100) approvedOutputPaths.delete(approvedOutputPaths.values().next().value);
  recent = { lastSavedPath: filePath };
  await saveSettings();
}

function settingsSnapshot() {
  const resolvedLanguage = effectiveLanguage();
  return {
    shortcuts: { ...shortcuts },
    shortcutStatus: { ...shortcutStatus },
    storage: { ...storage },
    startup: nativeStartupState(),
    annotation: { ...annotation }
    ,general:{...general,resolvedLanguage},capture:{...captureSettings},editor:{...editorSettings},updates:{...updates},updateStatus:{...updateStatus},githubRepository,recent:{...recent},settingsRevision
  };
}

function preferredSystemLanguages() {
  const preferred = app.getPreferredSystemLanguages?.();
  if (Array.isArray(preferred) && preferred.length) return preferred;
  const locale = app.getLocale?.();
  return locale ? [locale] : [];
}
function effectiveLanguage() { return I18n.resolveLanguage(general.language, preferredSystemLanguages()); }
function tr(key, variables) { return I18n.t(effectiveLanguage(), key, variables); }
function localizedMessage(message) { return I18n.translateRuntime(effectiveLanguage(), message); }

function broadcastSettings() {
  const snapshot = settingsSnapshot();
  for (const win of new Set([mainWindow, settingsWindow, ...annotationWindows.values()])) {
    if (win && !win.isDestroyed()) win.webContents.send('settings:updated', snapshot);
  }
}

async function performUpdateCheck({ manual = false } = {}) {
  if (!manual && (!updates.automatic || !isCheckDue(updates.lastCheckedAt))) return { ...updateStatus, skipped: true };
  if (!githubRepository) {
    updateStatus = { state: 'error', message: 'Updatecontrole is niet geconfigureerd voor deze bronbuild.' };
    broadcastSettings();
    return updateStatus;
  }
  updateStatus = { state: 'checking', message: 'Controleren op updates…' };
  broadcastSettings();
  const checkedAt = new Date().toISOString();
  updateStatus = { ...(await checkForUpdate({repository:githubRepository,currentVersion:app.getVersion(),includePrereleases:updates.includePrereleases,platform:process.platform,arch:process.arch,fetchImpl:net?.fetch?.bind(net)})),checkedAt };
  updates.lastCheckedAt = checkedAt;
  await saveSettings().catch(() => {});
  broadcastSettings();
  return { ...updateStatus };
}

function updateDownloadStatus(status){updateStatus={...updateStatus,downloadStatus:{...status}};broadcastSettings();}
async function expectedUpdateChecksum(downloads,asset){
  const checksumAsset=downloads?.checksums;
  if(!checksumAsset||!safeDownloadFilename(checksumAsset.name)||!isExpectedAssetUrl(checksumAsset.url,githubRepository,updateStatus.version,checksumAsset.name))throw new Error('Het SHA-256-manifest voor deze release ontbreekt of is ongeldig.');
  updateDownloadStatus({state:'preparing',message:'Gepubliceerde SHA-256-controlewaarde ophalen…'});
  const response=await net.fetch(checksumAsset.url,{headers:{Accept:'text/plain','User-Agent':`Grabbr/${app.getVersion()}`}});
  if(!response?.ok)throw new Error(`SHA-256-manifest kon niet worden opgehaald (HTTP ${response?.status??'onbekend'}).`);
  if(!isAllowedDownloadRedirectUrl(response.url||checksumAsset.url))throw new Error('SHA-256-manifest werd naar een niet-toegestane host omgeleid.');
  return checksumForAsset(await response.text(),asset.name);
}
async function startUpdateDownload(event,assetKey='primary'){
  const parent=BrowserWindow.fromWebContents(event.sender)||mainWindow;
  const downloads=updateStatus.downloads,asset=downloads?.[assetKey];
  if(updateStatus.state!=='available'||!asset)return{ok:false,reason:'Geen geldige download voor dit platform beschikbaar. Gebruik Bekijk release.'};
  if(!safeDownloadFilename(asset.name)||!isExpectedAssetUrl(asset.url,githubRepository,updateStatus.version,asset.name))return{ok:false,reason:'De release-asset is niet veilig of hoort niet bij deze Grabbr-release.'};
  if(updateDownloadInProgress)return{ok:false,reason:'Er wordt al een Grabbr-update gedownload.'};
  updateDownloadInProgress=true;downloadedUpdatePath=null;
  try{
    updateDownloadStatus({state:'preparing',message:'Download voorbereiden…',percent:0});
    const destination=await nextAvailableDownloadPath(app.getPath('downloads'),asset.name);
    const expectedChecksum=await expectedUpdateChecksum(downloads,asset);
    const webContents=parent?.webContents;
    if(!webContents||webContents.isDestroyed())throw new Error('Het venster voor de update-download is niet meer beschikbaar.');
    const ses=webContents.session||session.defaultSession;
    return await new Promise(resolve=>{
      const onWillDownload=(_downloadEvent,item)=>{
        clearTimeout(timeout);
        const initialChain=[item.getURL?.(),...(item.getURLChain?.()||[])].filter(Boolean);if(!initialChain.includes(asset.url)){item.cancel();updateDownloadStatus({state:'error',message:'Onverwachte download-URL geblokkeerd.'});resolve({ok:false,reason:'Onverwachte download-URL geblokkeerd.'});return;}
        observeDownloadItem(item,{destination,onStatus:updateDownloadStatus,verify:filePath=>verifyFileChecksum(filePath,expectedChecksum)}).then(done=>{downloadedUpdatePath=done.filePath;resolve(done);}).catch(async error=>{downloadedUpdatePath=null;await fs.rm(destination,{force:true}).catch(()=>{});resolve({ok:false,reason:error.message});});
      };
      const timeout=setTimeout(()=>{ses.removeListener('will-download',onWillDownload);updateDownloadStatus({state:'error',message:'De download kon niet worden gestart.'});resolve({ok:false,reason:'De download kon niet worden gestart.'});},10000);
      ses.once('will-download',onWillDownload);
      try{webContents.downloadURL(asset.url);}catch(error){clearTimeout(timeout);ses.removeListener('will-download',onWillDownload);updateDownloadStatus({state:'error',message:error.message});resolve({ok:false,reason:error.message});}
    });
  }catch(error){updateDownloadStatus({state:'error',message:error.message});return{ok:false,reason:error.message};}
  finally{updateDownloadInProgress=false;}
}

function nativeStartupState() {
  if (!isSupportedPlatform(process.platform)) return normalizeState(process.platform, {}, startup.openAtLogin);
  const options = loginItemOptions(process.platform, process.execPath, startup.openAtLogin);
  const nativeState = process.platform === 'win32'
    ? app.getLoginItemSettings({ path: options.path, args: options.args })
    : app.getLoginItemSettings();
  return normalizeState(process.platform, nativeState, startup.openAtLogin);
}

function applyStartupPreference(enabled) {
  if (!isSupportedPlatform(process.platform)) {
    startup = { openAtLogin: false };
    return { ok: false, reason: 'Autostart wordt alleen ondersteund op macOS en Windows.', startup: nativeStartupState() };
  }
  try {
    const options = loginItemOptions(process.platform, process.execPath, enabled);
    app.setLoginItemSettings(options);
    const state = nativeStartupState();
    if (state.openAtLogin !== Boolean(enabled)) return { ok: false, reason: 'Het besturingssysteem heeft de autostartinstelling niet bevestigd.', startup: state };
    startup = { openAtLogin: state.openAtLogin };
    return { ok: true, startup: state };
  } catch (error) {
    return { ok: false, reason: `Autostart kon niet worden aangepast: ${error.message}`, startup: nativeStartupState() };
  }
}

async function writeUniqueImage(dataUrl, baseName, directory = storage.directory, format=storage.format) {
  if (!directory) throw new Error('Er is geen opslagmap ingesteld.');
  await fs.mkdir(directory, { recursive: true });
  const image = nativeImage.createFromDataURL(dataUrl);
  if (image.isEmpty()) throw new Error('De screenshot kon niet als afbeelding worden verwerkt.');
  const bytes = format==='jpeg'?image.toJPEG(storage.jpegQuality):image.toPNG();
  const createdAt = new Date();
  for (let index = 1; index < 10000; index++) {
    const filename=filenameForAttempt(storage.filenamePattern,{date:createdAt,type:baseName,format},index);
    const filePath = path.join(directory, filename);
    try {
      await fs.writeFile(filePath, bytes, { flag: 'wx' });
      await recordLastSavedPath(filePath);
      return filePath;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  throw new Error('Er kon geen unieke bestandsnaam worden gemaakt.');
}

function windowOptions(title) {
  const options = {
    width: 1480,
    height: 920,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    backgroundColor: '#11131a',
    title,
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    autoHideMenuBar: process.platform !== 'win32',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
      safeDialogs: true,
      spellcheck: false
    }
  };
  if (isMac) {
    options.titleBarStyle = 'hiddenInset';
    options.titleBarSeparatorStyle = 'none';
    options.trafficLightPosition = { x: 18, y: 20 };
  }
  return options;
}

function secureLocalWindow(win) {
  return installBrowserWindowSecurity(win, {
    allowedRoots:[path.join(__dirname, 'src')],
    onBlocked:details=>{ if (!app.isPackaged) console.warn(`[Grabbr security] ${details.kind} geblokkeerd: ${details.url}`); }
  });
}

function attachWindowReliability(win, kind, options = {}) {
  if (!win?.webContents) return win;
  const webContentsId = win.webContents.id;
  let unresponsiveAt = null;
  win.webContents.on('unresponsive', () => {
    unresponsiveAt = new Date().toISOString();
    reportRuntimeIncident('renderer-unresponsive', { kind, webContentsId, unresponsiveAt });
  });
  win.webContents.on('responsive', () => {
    if (unresponsiveAt) reportRuntimeIncident('renderer-responsive', { kind, webContentsId, unresponsiveAt });
    unresponsiveAt = null;
  });
  win.webContents.on('render-process-gone', (_event, details = {}) => {
    const plan = rendererRecoveryPlan(kind, details);
    const snapshot = typeof options.snapshot === 'function' ? options.snapshot() : null;
    const allowed = plan.recoverable && !app.isQuitting && rendererRecoveryBudget.allow(kind);
    reportRuntimeIncident('renderer-process-gone', {
      kind,
      webContentsId,
      reason:plan.reason,
      exitCode:details.exitCode,
      strategy:plan.strategy,
      recoveryAllowed:allowed,
      hasProject:Boolean(snapshot?.projectPath)
    });
    if (!allowed || typeof options.recover !== 'function') return;
    setTimeout(async () => {
      if (app.isQuitting) return;
      try {
        if (!win.isDestroyed()) win.destroy();
        await options.recover(snapshot, plan);
        reportRuntimeIncident('renderer-recovery-complete', { kind, strategy:plan.strategy, hasProject:Boolean(snapshot?.projectPath) });
      } catch (error) {
        reportRuntimeIncident('renderer-recovery-failed', { kind, strategy:plan.strategy, message:error.message });
        console.error(`Grabbr ${kind}-venster kon niet worden hersteld:`, error);
      }
    }, 150).unref?.();
  });
  return win;
}

function createWindow({ startHidden = false } = {}) {
  const win = new BrowserWindow(windowOptions('Grabbr'));
  const windowId = win.id;
  const captureActionId = win.webContents.id;
  mainWindow = win;
  secureLocalWindow(win);
  attachWindowReliability(win, 'home', {
    recover:async () => { const recovered=createWindow({startHidden:false});recovered.show();recovered.focus(); }
  });
  schedulePackagedSmoke(win,{isPackaged:app.isPackaged,exit:code=>app.exit(code)});
  win.loadFile(path.join(__dirname, 'src', 'index.html'), { query: { mode: 'home' } });
  win.setContentProtection(general.hideGrabbrDuringCapture);
  win.once('ready-to-show', () => { if (!startHidden && !regionContext && !overlayWindows.size && !win.isDestroyed()) win.show(); });
  win.on('close', event => {
    if (!app.isQuitting && tray) {
      event.preventDefault();
      if(annotationWindows.has(win)&&!win.__grabbrAutosaveFlushed){
        requestAnnotationFlush(win).then(result=>{if(result.ok&&!win.isDestroyed()){win.__grabbrAutosaveFlushed=true;win.hide();}});
      }else win.hide();
    }
  });
  win.on('focus', () => { if (annotationWindows.has(windowId)) lastActiveAnnotationWindow = win; });
  win.on('closed', () => {
    captureActionDispatcher.clear(captureActionId);
    rendererReadyWindows.delete(captureActionId);
    annotationPayloads.delete(captureActionId);
    annotationWindows.remove(windowId);
    if (lastActiveAnnotationWindow === win) lastActiveAnnotationWindow = null;
    if(mainWindow===win)mainWindow = null;
  });
  return win;
}

function annotationPayload(payload) {
  if (!payload?.dataUrl || !String(payload.dataUrl).startsWith('data:image/')) throw new Error('Geen geldige screenshot voor het annotatievenster ontvangen.');
  return {
    dataUrl: payload.dataUrl,
    name: payload.name || 'Grabbr screenshot',
    shadow: payload.shadow === true,
    autoSaveBaseName: payload.autoSaveBaseName || payload.name || 'Screenshot',
    skipAutoSave: payload.skipAutoSave === true,
    coordinateSpace:payload.coordinateSpace||null,
    scene:payload.scene||null,
    originalDataUrl:payload.originalDataUrl||payload.dataUrl,
    historyId:payload.historyId||null,
    projectPath:payload.projectPath||null,
    previewDataUrl:payload.previewDataUrl||null,
    capturedAt:payload.capturedAt||null,
    captureType:payload.captureType||null,
    historyMode:payload.historyMode||'new',
    openIntent:normalizeOpenIntent(payload.openIntent||(payload.projectPath?OPEN_INTENTS.PROJECT:payload.historyMode==='existing'?OPEN_INTENTS.HISTORY:OPEN_INTENTS.CAPTURE)),
    idMigration:payload.idMigration||null,
    autoCopyResult:payload.autoCopyResult||null
  };
}

function createAnnotationWindow(payload) {
  const normalized = annotationPayload(payload);
  const title = `Grabbr — ${String(payload.name || 'Screenshot').slice(0, 80)}`;
  const win = new BrowserWindow(windowOptions(title));
  const windowId = win.id;
  const webContentsId = win.webContents.id;
  annotationWindows.add(win);
  annotationPayloads.set(webContentsId, normalized);
  secureLocalWindow(win);
  attachWindowReliability(win, 'annotation', {
    snapshot:()=>annotationPayloads.get(webContentsId) || normalized,
    recover:async snapshot=>{
      if(snapshot?.projectPath){const result=await openProjectFile(snapshot.projectPath);if(result?.ok)return;}
      if(snapshot)createAnnotationWindow({...snapshot,skipAutoSave:true,historyMode:'none'});
      else createWindow({startHidden:false});
    }
  });
  win.setContentProtection(general.hideGrabbrDuringCapture);
  win.loadFile(path.join(__dirname, 'src', 'index.html'), { query: { mode: 'annotation' } });
  win.once('ready-to-show', () => { win.show(); win.focus(); });
  win.on('focus', () => { lastActiveAnnotationWindow = win; });
  win.on('close', event => {
    if(!annotationWindows.has(win)){
      if(!app.isQuitting&&tray){event.preventDefault();win.hide();}
      return;
    }
    if (app.isQuitting || win.__grabbrAutosaveFlushed) return;
    event.preventDefault();
    requestAnnotationFlush(win).then(result => { if (result.ok && !win.isDestroyed()) { win.__grabbrAutosaveFlushed = true; win.close(); } });
  });
  win.on('closed', () => {
    rendererReadyWindows.delete(webContentsId);
    annotationPayloads.delete(webContentsId);
    annotationWindows.remove(windowId);
    if (lastActiveAnnotationWindow === win) lastActiveAnnotationWindow = null;
    if(mainWindow===win)mainWindow=null;
  });
  return win;
}

function reusableAnnotationWindow(requester = null) {
  const focused=BrowserWindow.getFocusedWindow();
  return selectReusableWindow({registry:annotationWindows,requester,lastActive:lastActiveAnnotationWindow,focused,mainWindow});
}

async function requestAnnotationFlush(win, timeoutMs = 4000) {
  if (!win || win.isDestroyed() || win.webContents.isDestroyed() || win.webContents.isLoading()) return { ok: true, skipped: true };
  const token=crypto.randomUUID();
  return new Promise(resolve=>{
    const timer=setTimeout(()=>{annotationFlushWaiters.delete(token);resolve({ok:false,reason:'Projectautosave flush timeout.'});},timeoutMs);
    annotationFlushWaiters.set(token,{senderId:win.webContents.id,resolve:value=>{clearTimeout(timer);resolve(value);}});
    win.webContents.send('annotation:flush-request',token);
  });
}

async function flushBeforeHistoryOpen(historyId, requester) {
  const candidates=[];
  if(requester&&annotationWindows.has(requester)&&!requester.isDestroyed())candidates.push(requester);
  for(const win of annotationWindows.values()){
    if(!win||win.isDestroyed()||candidates.includes(win))continue;
    if(annotationPayloads.get(win.webContents.id)?.historyId===historyId)candidates.push(win);
  }
  const activeIndex=candidates.indexOf(lastActiveAnnotationWindow);
  if(activeIndex>=0)candidates.push(candidates.splice(activeIndex,1)[0]);
  for(const win of candidates){const result=await requestAnnotationFlush(win);if(!result.ok)return{ok:false,reason:result.reason||'De actuele projectstatus kon niet worden opgeslagen.'};}
  const requesterContext=requester&&!requester.isDestroyed()?annotationPayloads.get(requester.webContents.id):null;
  if(requesterContext?.historyId===historyId){requester.show();requester.focus();return{ok:true,noOp:true,windowId:requester.id};}
  return{ok:true,noOp:false};
}

async function openAnnotationPayload(payload, requester = null) {
  const normalized=annotationPayload(payload);
  if(general.autoCopyCapture===true&&normalized.openIntent===OPEN_INTENTS.CAPTURE){
    const match=String(normalized.originalDataUrl||normalized.dataUrl).match(/^data:image\/png;base64,(.+)$/s);
    if(!match)normalized.autoCopyResult={ok:false,error:'De originele capture is geen geldige PNG voor het klembord.'};
    else normalized.autoCopyResult=await writePngToSystemClipboard(Buffer.from(match[1],'base64'),{electronClipboard,nativeImage,platform:process.platform,afterCopy:'copy'});
  }
  if (general.newScreenshotInNewWindow !== false) {
    const win=createAnnotationWindow(normalized);return {ok:true,windowId:win.id,reused:false};
  }
  const reusable=reusableAnnotationWindow(requester);
  if(!reusable){const win=createAnnotationWindow(normalized);return{ok:true,windowId:win.id,reused:false};}
  const alreadyAnnotation=annotationWindows.has(reusable);
  if(alreadyAnnotation){
    const flushed=await requestAnnotationFlush(reusable);
    if(!flushed.ok){const win=createAnnotationWindow(normalized);return{ok:true,windowId:win.id,reused:false,reason:'Bestaand venster niet hergebruikt omdat projectautosave niet kon worden bevestigd.'};}
  }
  if(reusable.isDestroyed()) { const win=createAnnotationWindow(normalized);return{ok:true,windowId:win.id,reused:false}; }
  if(!alreadyAnnotation)annotationWindows.add(reusable);
  reusable.__grabbrAutosaveFlushed=false;
  annotationPayloads.set(reusable.webContents.id,normalized);
  if(rendererReadyWindows.has(reusable.webContents.id))reusable.webContents.send('annotation:replace',normalized);
  reusable.setTitle(`Grabbr — ${String(normalized.name).slice(0,80)}`);
  reusable.show();reusable.focus();lastActiveAnnotationWindow=reusable;
  return{ok:true,windowId:reusable.id,reused:true,promoted:!alreadyAnnotation};
}

function ensureMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return createWindow();
  return mainWindow;
}

function visibleGrabbrWindow(){
  const focused=BrowserWindow.getFocusedWindow();
  if(focused&&!focused.isDestroyed()&&focused.isVisible()&&(focused===mainWindow||focused===settingsWindow||annotationWindows.has(focused)))return focused;
  return [mainWindow,settingsWindow,...annotationWindows.values()].find(win=>win&&!win.isDestroyed()&&win.isVisible())||null;
}

async function resetWindowToHome(win){
  if(!win||win.isDestroyed())return{ok:false,reason:'Geen bruikbaar Grabbr-venster.'};
  if(annotationWindows.has(win)){
    const flushed=await requestAnnotationFlush(win);
    if(!flushed.ok)return{ok:false,reason:flushed.reason||'De actuele projectstatus kon niet worden opgeslagen.'};
  }
  const webContentsId=win.webContents.id;
  annotationWindows.remove(win.id);annotationPayloads.delete(webContentsId);rendererReadyWindows.delete(webContentsId);
  if(lastActiveAnnotationWindow===win)lastActiveAnnotationWindow=null;
  if(mainWindow&&mainWindow!==win&&!mainWindow.isDestroyed()&&!mainWindow.isVisible())mainWindow.destroy();
  mainWindow=win;win.__grabbrAutosaveFlushed=true;win.setTitle('Grabbr');
  await win.loadFile(path.join(__dirname,'src','index.html'),{query:{mode:'home'}});
  if(!win.isDestroyed()){win.show();win.focus();}
  return{ok:true,intent:OPEN_INTENTS.HOME,windowId:win.id,reused:true,historyCreated:false};
}

async function openGrabbrHome({source='menu',onlyWhenNoVisible=false}={}){
  if(regionContext||overlayWindows.size)return{ok:false,reason:'capture-active'};
  const visible=visibleGrabbrWindow();
  if(onlyWhenNoVisible&&visible){visible.show();visible.focus();return{ok:true,preserved:true,windowId:visible.id};}
  if(!shouldResetToHome({intent:OPEN_INTENTS.HOME,source,hasVisibleWindow:Boolean(visible)}))return{ok:true,preserved:true,windowId:visible?.id||null};
  let target=mainWindow&&!mainWindow.isDestroyed()?mainWindow:null;
  if(!target&&general.newScreenshotInNewWindow===false)target=annotationWindows.values().find(win=>win&&!win.isDestroyed())||null;
  if(!target){const created=createWindow();return{ok:true,intent:OPEN_INTENTS.HOME,windowId:created.id,reused:false,historyCreated:false};}
  if(annotationWindows.has(target)||annotationPayloads.has(target.webContents.id))return resetWindowToHome(target);
  target.show();target.focus();return{ok:true,intent:OPEN_INTENTS.HOME,windowId:target.id,reused:true,historyCreated:false};
}

function handleAppActivate() {
  if(!lifecyclePolicy.shouldHandleActivate() || regionContext || overlayWindows.size)return false;
  openGrabbrHome({source:'activate',onlyWhenNoVisible:true}).catch(error=>console.error('Grabbr openen mislukt:',error));
  return true;
}

function activeGrabbrWindow() {
  const focused = BrowserWindow.getFocusedWindow();
  if (focused && (focused === mainWindow || annotationWindows.has(focused))) return focused;
  return ensureMainWindow();
}

function showCapture(mode = 'window') {
  if(['window','region','screen','ocr'].includes(mode)&&general.lastCaptureMode!==mode){general.lastCaptureMode=mode;saveSettings().then(broadcastSettings).catch(error=>console.warn('Laatste captureactie kon niet worden opgeslagen:',error.message));}
  if (mode === 'ocr') {
    const focused = BrowserWindow.getFocusedWindow();
    const requester = focused && (focused === mainWindow || focused === settingsWindow || annotationWindows.has(focused)) ? focused : null;
    beginRegionCapture(requester, 'ocr').catch(async error => {
      ocrDebug('selection-start-failed', { ok: false, errorName: error.name, platform: process.platform });
      try { await notifyOcrResult(false, `OCR-tekst vastleggen mislukt: ${error.message}`); }
      catch (notificationError) { console.error('[Grabbr OCR] melding mislukt', notificationError.message); }
    });
    return;
  }
  if (mode === 'region') {
    const focused=BrowserWindow.getFocusedWindow();
    const requester=focused&&(focused===mainWindow||focused===settingsWindow||annotationWindows.has(focused))?focused:(mainWindow&&!mainWindow.isDestroyed()?mainWindow:null);
    beginRegionCapture(requester).catch(error => notifyCaptureError(error, requester));
    return;
  }
  const host = activeGrabbrWindow();
  captureActionDispatcher.dispatch(host,mode);
}

function notifyCaptureError(error, target = mainWindow) {
  console.error(error);
  const win = target && !target.isDestroyed() ? target : ensureMainWindow();
  win.show();
  win.webContents.send('capture:error', error.message || 'Gebiedsselectie kon niet worden gestart.');
}

function ocrDebug(stage, metadata = {}) {
  if (app.isPackaged && process.env.GRABBR_OCR_DEBUG !== '1') return;
  const safe = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (['bytes', 'width', 'height', 'ok', 'stage', 'recognitionMethod', 'clipboardMethod', 'errorName', 'method', 'platform'].includes(key)) safe[key] = value;
  }
  console.info(`[Grabbr OCR] ${stage}`, safe);
}

async function electronNotification(success, title, message) {
  if (!Notification || typeof Notification.isSupported !== 'function' || !Notification.isSupported()) throw new Error('Electron Notification wordt niet ondersteund.');
  await new Promise((resolve, reject) => {
    const options={title,body:message,silent:false};
    if(process.platform==='win32'||process.platform==='linux')options.icon=nativeImage.createFromPath(path.join(__dirname,'assets',process.platform==='win32'?'icon.ico':'icon.png'));
    const notification = new Notification(options);
    let settled = false;
    const timer = setTimeout(() => { if (!settled) { settled = true; resolve(); } }, 1800);
    notification.once?.('show', () => { if (!settled) { settled = true; clearTimeout(timer); resolve(); } });
    notification.once?.('failed', (_event, error) => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error(error || 'Electron Notification faalde.')); } });
    notification.show();
  });
  return { ok: true, method: 'Electron Notification' };
}

async function notifyOcrResult(success, message) {
  const title = success ? tr('notification_textCopied') : tr('notification_ocr');
  const failures = [];
  if(app.isPackaged){
    try {
      const result=await electronNotification(success,title,message);
      ocrDebug('notification-electron-packaged',{ok:true,method:result.method,platform:process.platform});
      return result;
    } catch(error){failures.push(`packaged Electron: ${error.message}`);ocrDebug('notification-electron-packaged-failed',{ok:false,errorName:error.name,platform:process.platform});}
  }
  try {
    const result = await showNativeNotification(process.platform, title, message,{iconPath:process.platform==='win32'?path.join(__dirname,'assets','icon.ico'):null});
    ocrDebug('notification-native', { ok: true, method: result.method, platform: process.platform });
    return result;
  } catch (error) { failures.push(`native: ${error.message}`); ocrDebug('notification-native-failed', { ok: false, errorName: error.name, platform: process.platform }); }
  try {
    const result = await electronNotification(success, title, message);
    ocrDebug('notification-electron', { ok: true, method: result.method });
    return result;
  } catch (error) { failures.push(`electron: ${error.message}`); ocrDebug('notification-electron-failed', { ok: false, errorName: error.name }); }
  if (process.platform === 'win32' && tray && typeof tray.displayBalloon === 'function') {
    tray.displayBalloon({ title, content: message, iconType: success ? 'info' : 'warning', noSound: false });
    ocrDebug('notification-balloon', { ok: true, method: 'tray balloon' });
    return { ok: true, method: 'tray balloon' };
  }
  console[success ? 'info' : 'warn'](`${title}: ${message}`);
  throw new Error(`Geen native OCR-melding kon worden getoond (${failures.join(' | ')}).`);
}

async function processOcrSelection(payload) {
  return completeOcrSelection(payload, {
    extractAndCopy: extractAndCopyText,
    serviceDependencies: {
      platform: process.platform,
      ocrOptions: { log: ocrDebug },
      clipboardOptions: { electronClipboard, platform: process.platform }
    },
    notify: notifyOcrResult,
    log: ocrDebug
  });
}

function createTray() {
  if (tray) return tray;
  const iconPath = isMac ? path.join(__dirname, 'assets', 'trayTemplate.png') : path.join(__dirname, 'assets', 'icon.png');
  const sourceIcon = nativeImage.createFromPath(iconPath);
  if (isMac) sourceIcon.setTemplateImage(true);
  tray = new Tray(isMac ? sourceIcon : sourceIcon.resize({ width: 18, height: 18 }));
  tray.setToolTip('Grabbr');
  refreshTrayMenu();
  tray.on('double-click', () => showCapture('window'));
  return tray;
}
function trayMenuIcons(){
  const result={};
  for(const name of ['window','region','screen','ocr','settings','grabbr']){
    const icon=nativeImage.createFromPath(path.join(__dirname,'assets','menu',`${name}.png`)).resize({width:16,height:16});
    if(isMac) icon.setTemplateImage(true); result[name]=icon;
  }
  return result;
}
function openSettingsWindow(section='general'){
  const selectedSection=normalizeSettingsSection(section);
  if(settingsWindow&&!settingsWindow.isDestroyed()){if(settingsWindow.isMinimized?.())settingsWindow.restore();settingsWindow.show();settingsWindow.focus();settingsWindow.webContents.send('settings:open',{section:selectedSection});return settingsWindow;}
  const cursorPoint=screen.getCursorScreenPoint();
  const display=screen.getDisplayNearestPoint(cursorPoint);
  const bounds=settingsWindowBounds(display?.workAreaSize);
  settingsWindow=new BrowserWindow({...windowOptions('Grabbr — Instellingen'),...bounds,useContentSize:true});
  const settingsWebContentsId=settingsWindow.webContents.id;
  secureLocalWindow(settingsWindow);
  attachWindowReliability(settingsWindow, selectedSection==='help'?'help':'settings', {
    recover:async()=>{openSettingsWindow(selectedSection);}
  });
  settingsWindow.setContentProtection(general.hideGrabbrDuringCapture);
  settingsWindow.loadFile(path.join(__dirname,'src','index.html'),{query:{mode:'settings',section:selectedSection}});
  settingsWindow.once('ready-to-show',()=>{settingsWindow.show();settingsWindow.focus();settingsWindow.webContents.send('settings:open',{section:selectedSection});});
  settingsWindow.on('closed',()=>{rendererReadyWindows.delete(settingsWebContentsId);settingsWindow=null;});return settingsWindow;
}
function openHelpWindow(){
  return openSettingsWindow('help');
}
async function openProjectDialog(parent=BrowserWindow.getFocusedWindow()||mainWindow){
  const result=await dialog.showOpenDialog(parent||undefined,{title:'Grabbr-project openen',properties:['openFile'],filters:[{name:'Grabbr-project',extensions:['grabbr']}]});
  if(result.canceled||!result.filePaths[0])return{canceled:true};
  return openProjectFile(result.filePaths[0],{requester:parent||null});
}
async function openImageDialog(parent=BrowserWindow.getFocusedWindow()||mainWindow){
  const result=await dialog.showOpenDialog(parent||undefined,{title:tr('dialog_openImage'),defaultPath:app.getPath('pictures'),properties:['openFile'],filters:imageDialogFilters()});
  if(result.canceled||!result.filePaths[0])return{canceled:true};
  return openImageFile(result.filePaths[0],{requester:parent||null});
}
function installApplicationMenu(){
  const menuIcons=trayMenuIcons();
  return registerApplicationMenu(Menu,process.platform,{
    openImage:()=>openImageDialog().catch(error=>showLastScreenshotMessage(`Afbeelding openen mislukt: ${error.message}`)),
    openProject:()=>openProjectDialog().catch(error=>showLastScreenshotMessage(`Project openen mislukt: ${error.message}`)),
    openSettings:()=>openSettingsWindow(),
    openHelp:()=>openHelpWindow(),
    quit:()=>{app.isQuitting=true;app.quit();},
    settingsIcon:menuIcons.settings
  },{t:key=>tr(key)});
}
function refreshTrayMenu(){
  if(!tray)return;
  tray.setContextMenu(Menu.buildFromTemplate(buildTrayTemplate(process.platform, {
    captureWindow: () => showCapture('window'),
    captureRegion: () => showCapture('region'),
    captureScreen: () => showCapture('screen'),
    captureOcr: () => showCapture('ocr'),
    openImage: () => openImageDialog().catch(error=>showLastScreenshotMessage(`Afbeelding openen mislukt: ${error.message}`)),
    openLastScreenshot: () => openLastScreenshot(),
    openSettings:()=>openSettingsWindow(),
    openHelp:()=>openHelpWindow(),
    openApp: () => { openGrabbrHome({source:'tray'}).catch(error=>console.error('Grabbr openen mislukt:',error)); },
    quit: () => { app.isQuitting = true; app.quit(); }
  },{shortcuts,icons:trayMenuIcons(),t:key=>tr(key)})));
}

function applyCaptureVisibilityProtection() {
  for(const win of new Set([mainWindow,settingsWindow,...annotationWindows.values()])) if(win&&!win.isDestroyed()) win.setContentProtection(general.hideGrabbrDuringCapture);
}

async function showLastScreenshotMessage(message) {
  const options = { type: 'info', title: 'Grabbr', message:localizedMessage(message), buttons: ['OK'], defaultId: 0 };
  if (mainWindow && !mainWindow.isDestroyed()) await dialog.showMessageBox(mainWindow, options);
  else await dialog.showMessageBox(options);
}

async function openLastScreenshot() {
  const filePath = lastSavedPath || recent.lastSavedPath;
  const loaded = await loadRecentScreenshot(filePath, fs);
  if (loaded.reason === 'missing-history') {
    await showLastScreenshotMessage('Er is nog geen door Grabbr opgeslagen screenshot beschikbaar.');
    return { ok: false, reason: 'missing-history' };
  }
  if (loaded.reason === 'file-missing') {
    lastSavedPath = null; recent = { lastSavedPath: null }; await saveSettings();
    await showLastScreenshotMessage('De laatst opgeslagen screenshot bestaat niet meer. Maak of bewaar eerst een nieuwe screenshot.');
    return { ok: false, reason: 'file-missing' };
  }
  if (!loaded.ok) {
    await showLastScreenshotMessage(`De laatste screenshot kon niet worden geopend: ${loaded.error?.message || 'onbekende leesfout'}`);
    return { ok: false, reason: loaded.reason };
  }
  try {
    const image = nativeImage.createFromBuffer(loaded.bytes);
    if (image.isEmpty()) throw new Error('Het bestand bevat geen leesbare afbeelding.');
    await openAnnotationPayload({ dataUrl: image.toDataURL(), name: path.basename(filePath), shadow: false, autoSaveBaseName: path.basename(filePath), skipAutoSave: true, historyMode: 'none', openIntent:OPEN_INTENTS.LAST_SCREENSHOT });
    return { ok: true, filePath };
  } catch (error) {
    await showLastScreenshotMessage(`De laatste screenshot kon niet worden geopend: ${error.message}`);
    return { ok: false, reason: 'open-failed' };
  }
}

async function openImageFile(filePath, options = {}) {
  try {
    const loaded=await readImageFile(filePath,fs);
    const {image}=await decodeImageForAnnotation(loaded,nativeImage,{platform:process.platform});
    const opened=await openAnnotationPayload({
      dataUrl:image.toDataURL(),
      name:loaded.name,
      shadow:false,
      autoSaveBaseName:loaded.baseName,
      skipAutoSave:true,
      captureType:'image',
      historyMode:'new',
      openIntent:OPEN_INTENTS.IMAGE
    },options.requester||null);
    return{ok:true,filePath:loaded.filePath,...opened};
  }catch(error){
    await showLastScreenshotMessage(`De afbeelding kon niet worden geopend: ${error.message}`);
    return{ok:false,reason:error.message};
  }
}

function registerShortcuts(next = shortcuts) {
  if (!shortcutManager) return { ok: false, reason: 'Grabbr is nog niet gereed.' };
  const result = shortcutManager.register(next);
  shortcutStatus = { ...shortcutManager.status };
  if (!result.ok) return result;
  shortcuts = result.shortcuts;
  refreshTrayMenu();
  return result;
}

function restoreRegionRequester() {
  const context = regionContext;
  regionContext = null;
  if(context?.hiddenWindows?.length){
    for(const win of context.hiddenWindows) if(win&&!win.isDestroyed()) win.show();
  }
  if (context?.wasVisible && context.requester && !context.requester.isDestroyed()) context.requester.focus();
}

async function beginRegionCapture(requester = activeGrabbrWindow(), action = 'capture') {
  if (overlayWindows.size) { overlayWindows.values().next().value?.focus(); return; }
  const displays = screen.getAllDisplays();
  const requesterWasVisible=Boolean(requester?.isVisible());
  const hiddenWindows=[];
  const mustHideGrabbr=action==='ocr'||general.hideGrabbrDuringCapture;
  if(mustHideGrabbr){
    for(const win of new Set([mainWindow,settingsWindow,...annotationWindows.values()])) if(win&&!win.isDestroyed()&&win.isVisible()){hiddenWindows.push(win);win.hide();}
  }
  regionContext = { requester, wasVisible: requesterWasVisible, hiddenWindows, action };
  regionSelectionWon = false;
  await new Promise(resolve => setTimeout(resolve, 160));
  const size = captureSize(displays);
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size, fetchWindowIcons: false });
  const plans = planDisplayOverlays(displays,sources).filter(plan=>!plan.source.thumbnail.isEmpty());
  if (!plans.length) { restoreRegionRequester(); throw new Error('De aangesloten beeldschermen konden niet worden vastgelegd.'); }
  for (const plan of plans) {
    const overlayWindow = new BrowserWindow({
      x: plan.bounds.x, y: plan.bounds.y, width: plan.bounds.width, height: plan.bounds.height,
      frame: false, title: 'Grabbr selectie', show: false, transparent: false,
      backgroundColor: '#05070b', alwaysOnTop: true, skipTaskbar: true,
      resizable: false, movable: false, minimizable: false, maximizable: false,
      fullscreenable: false, enableLargerThanScreen: true, hasShadow: false,
      webPreferences: {
        preload: path.join(__dirname, 'overlay-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        navigateOnDragDrop: false,
        safeDialogs: true,
        spellcheck: false
      }
    });
    secureLocalWindow(overlayWindow);
    overlayWindows.set(plan.displayId,overlayWindow);
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    overlayWindow.setContentProtection(true);
    if (isMac) overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    attachWindowReliability(overlayWindow, 'overlay', {
      recover:async()=>{closeAllOverlays();restoreRegionRequester();notifyCaptureError(new Error('De gebiedsselectie is na een runtimefout veilig geannuleerd. Start de selectie opnieuw.'));}
    });
    overlayWindow.loadFile(path.join(__dirname, 'src', 'overlay.html'));
    overlayWindow.webContents.once('did-finish-load', () => {
      if(overlayWindow.isDestroyed())return;
       overlayWindow.webContents.send('region:initialize', { image: plan.source.thumbnail.toDataURL(),displayId:plan.displayId,scaleFactor:plan.scaleFactor,language:effectiveLanguage() });
      overlayWindow.show();
      const cursorDisplay=screen.getDisplayNearestPoint(screen.getCursorScreenPoint());if(String(cursorDisplay.id)===plan.displayId)overlayWindow.focus();
    });
    overlayWindow.on('closed', () => { overlayWindows.delete(plan.displayId);if(!overlayWindows.size&&regionContext&&!regionSelectionWon)restoreRegionRequester(); });
  }
}

function closeAllOverlays() {
  const windows=[...overlayWindows.values()];overlayWindows.clear();
  for(const overlayWindow of windows)if(!overlayWindow.isDestroyed())overlayWindow.destroy();
}
function closeOverlay(){ closeAllOverlays(); }

async function openProjectFile(filePath, options = {}) {
  try {
    const resolved=path.resolve(filePath);if(path.extname(resolved).toLowerCase()!=='.grabbr')throw new Error('Kies een .grabbr-projectbestand.');
    const existingWindow=findProjectWindow(annotationWindows,annotationPayloads,resolved);
    if(existingWindow){focusProjectWindow(existingWindow);return{ok:true,filePath:resolved,reused:true,windowId:existingWindow.id};}
    const fileInfo=await fs.stat(resolved);if(!fileInfo.isFile()||fileInfo.size<1||fileInfo.size>MAX_PROJECT_BYTES)throw new Error('Het projectbestand is leeg, geen regulier bestand of groter dan de toegestane limiet.');
    const project=decodeProject(await fs.readFile(resolved));
    const historyItem=options.historyItem||null;
    const opened=await openAnnotationPayload({dataUrl:project.currentDataUrl,originalDataUrl:project.sourceDataUrl,scene:project.scene,name:historyItem?.name||project.manifest.name||path.basename(resolved,'.grabbr'),shadow:project.scene.shadow?.enabled===true,coordinateSpace:project.scene.coordinateSpace,projectPath:resolved,skipAutoSave:true,captureType:historyItem?.captureType||'project',historyId:historyItem?.id||null,capturedAt:historyItem?.capturedAt||null,historyMode:historyItem?'existing':'none',openIntent:historyItem?OPEN_INTENTS.HISTORY:OPEN_INTENTS.PROJECT,idMigration:project.idMigration},options.requester||null);
    return {ok:true,filePath:resolved,...opened};
  } catch(error) { await showLastScreenshotMessage(`Het Grabbr-project kon niet worden geopend: ${error.message}`);return{ok:false,reason:error.message}; }
}

async function uniqueProjectPath(preferredBasePath,name) {
  if(preferredBasePath){const base=preferredBasePath.replace(/\.(png|jpe?g|grabbr)$/i,'');for(let i=1;i<10000;i++){const candidate=`${base}${i===1?'':`-${i}`}.grabbr`;try{await fs.access(candidate);}catch{return candidate;}}}
  for(let i=1;i<10000;i++){const candidate=path.join(storage.directory||app.getPath('pictures'),filenameForAttempt(storage.filenamePattern,{date:new Date(),type:name||'Screenshot',format:'grabbr'},i));try{await fs.access(candidate);}catch{return candidate;}}
  throw new Error('Er kon geen unieke projectnaam worden gemaakt.');
}

function openExternalFile(filePath,options={}){const kind=openableFileKind(filePath);if(kind==='project')return openProjectFile(filePath,options);if(kind==='image')return openImageFile(filePath,options);return Promise.resolve({ok:false,reason:'Dit bestandstype wordt niet door Grabbr ondersteund.'});}
function focusOrOpenSecondInstance(details){if(!runtimeReady){deferredSecondInstance=details;return;}if(details.filePath||details.projectPath){openExternalFile(details.filePath||details.projectPath);return;}openGrabbrHome({source:'app-reopen',onlyWhenNoVisible:true}).catch(error=>console.error('Grabbr heropenen mislukt:',error));}
const instanceController=acquireSingleInstance(app,focusOrOpenSecondInstance);
app.on('open-file',(event,filePath)=>{event.preventDefault();if(!openableFileKind(filePath))return;if(!app.isReady())pendingOpenFiles.push(filePath);else openExternalFile(filePath);});

if (instanceController.acquired) app.whenReady().then(async () => {
  const previousRuntimeState=runtimeSentinel.begin({version:packageMetadata.version,platform:process.platform,architecture:process.arch});
  if(previousRuntimeState&&previousRuntimeState.status!=='clean-exit')reportRuntimeIncident('previous-session-not-clean',{previousStatus:previousRuntimeState.status,previousUpdatedAt:previousRuntimeState.updatedAt});
  await loadSettings();
  historyStore=new HistoryStore(path.join(app.getPath('userData'),'history'),fs,50);await historyStore.init();
  historyRevealHandler=createHistoryRevealHandler({historyStore,fs,shell,platform:process.platform});
  shortcutManager=new ShortcutManager(globalShortcut,{ window: () => showCapture('window'), region: () => showCapture('region'), screen: () => showCapture('screen'), ocr: () => showCapture('ocr') },validateSettings);shortcutManager.markReady();
  const loginOptions=isSupportedPlatform(process.platform)?loginItemOptions(process.platform,process.execPath,startup.openAtLogin):null;
  const launchState=isSupportedPlatform(process.platform)?(process.platform==='win32'?app.getLoginItemSettings({path:loginOptions.path,args:loginOptions.args}):app.getLoginItemSettings()):{};
  const startHidden=shouldStartHidden(process.platform,process.argv,launchState,startup.openAtLogin);
  if(startHidden)lifecyclePolicy.markBackgroundStart();
  const startupResult = applyStartupPreference(startup.openAtLogin);
  if (!startupResult.ok && startup.openAtLogin) console.warn(startupResult.reason);
  if (isMac) app.dock?.setIcon(path.join(__dirname, 'assets', 'icon.png'));
  installSessionSecurity(session.defaultSession,{onBlocked:details=>{if(!app.isPackaged)console.warn(`[Grabbr security] ${details.kind} geblokkeerd.`);}});
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    const selection = pendingCapture;
    pendingCapture = null;
    if (!selection) { callback(null); return; }
    try {
      const sources = await desktopCapturer.getSources({ types: selection.kind === 'window' ? ['window'] : ['screen'], thumbnailSize: { width: 0, height: 0 } });
      const source = sources.find(item => item.id === selection.id && (!general.hideGrabbrDuringCapture || !isOwnSourceName(item.name)));
      callback(source ? { video: source } : null);
    } catch (error) {
      console.error('Capturebron kon niet worden voorbereid:', error); callback(null);
    }
  });
  installApplicationMenu();createWindow({startHidden}); createTray(); registerShortcuts(shortcuts);
  runtimeReady=true;
  runtimeSentinel.markReady({version:packageMetadata.version,platform:process.platform,architecture:process.arch});
  const pendingInstance=instanceController.consumePending();if(pendingInstance)focusOrOpenSecondInstance(pendingInstance);
  if(deferredSecondInstance){const details=deferredSecondInstance;deferredSecondInstance=null;focusOrOpenSecondInstance(details);}
  for(const filePath of pendingOpenFiles.splice(0))await openExternalFile(filePath);
  const commandLineFile=findOpenablePath(process.argv);if(commandLineFile)await openExternalFile(commandLineFile);
  setTimeout(() => performUpdateCheck({ manual: false }), 2500).unref?.();
  setInterval(() => performUpdateCheck({ manual: false }), 60 * 60 * 1000).unref?.();
  app.on('activate',handleAppActivate);
  const displaysChanged=()=>{if(overlayWindows.size){closeAllOverlays();restoreRegionRequester();notifyCaptureError(new Error('De beeldschermindeling is gewijzigd. Start de gebiedsselectie opnieuw.'));}};
  screen.on('display-added',displaysChanged);screen.on('display-removed',displaysChanged);screen.on('display-metrics-changed',displaysChanged);
}).catch(error=>{
  reportRuntimeIncident('startup-failed',{name:error?.name,message:error?.message,stack:error?.stack});
  console.error('Grabbr kon niet volledig starten:',error);
  app.exit(1);
});

app.on('before-quit', event => {
  if (!quitFlushComplete && annotationWindows.size) {
    event.preventDefault();app.isQuitting=false;
    if(!quitFlushInProgress){quitFlushInProgress=true;Promise.all(annotationWindows.values().map(win=>requestAnnotationFlush(win))).finally(()=>{quitFlushComplete=true;app.isQuitting=true;app.quit();});}
    return;
  }
  app.isQuitting = true; shortcutManager?.unregister(); closeAllOverlays();
  try { runtimeSentinel.markClean({version:packageMetadata.version}); } catch (error) { console.error('Runtime-sentinel kon niet schoon worden afgesloten:',error); }
});
app.on('window-all-closed', () => { if (lifecyclePolicy.shouldQuitOnAllWindowsClosed(Boolean(tray))) app.quit(); });

const rawIpcRegistration = { handle: ipcMain.handle.bind(ipcMain), on: ipcMain.on.bind(ipcMain) };
const ipcRegistrar = createIpcRegistrar(rawIpcRegistration, {
  allowedRoots: [path.join(__dirname, 'src')],
  onBlocked: details => { if (!app.isPackaged) console.warn(`[Grabbr security] IPC ${details.channel} geblokkeerd: ${details.reason}`); }
});
ipcMain.handle = ipcRegistrar.handle;
ipcMain.on = ipcRegistrar.on;

function enqueueSettingsMutation(task) {
  const run = settingsMutationQueue.then(task, task);
  settingsMutationQueue = run.catch(() => {});
  return run;
}

function runtimeSettingsState() {
  return {
    shortcuts: { ...shortcuts }, shortcutStatus: { ...shortcutStatus }, storage: { ...storage }, startup: { ...startup },
    annotation: { ...annotation }, general: { ...general }, capture: { ...captureSettings }, editor: { ...editorSettings },
    updates: { ...updates }, recent: { ...recent }
  };
}

function restoreRuntimeSettings(previous) {
  shortcuts = { ...previous.shortcuts }; shortcutStatus = { ...previous.shortcutStatus }; storage = { ...previous.storage };
  startup = { ...previous.startup }; annotation = { ...previous.annotation }; general = { ...previous.general };
  captureSettings = { ...previous.capture }; editorSettings = { ...previous.editor }; updates = { ...previous.updates }; recent = { ...previous.recent };
  lastSavedPath = recent.lastSavedPath;
}

async function persistSettingsPatch(patch = {}) {
  const previous = runtimeSettingsState();
  const merged = mergeSettingsPatch(settingsDocument(), patch);
  const migrated = migrateSettings(merged, storage.directory);
  const requestedDirectory = path.resolve(migrated.storage.directory || storage.directory);
  const changesShortcuts = Boolean(patch?.shortcuts && typeof patch.shortcuts === 'object');
  const changesStartup = Object.prototype.hasOwnProperty.call(patch?.general || {}, 'startup');
  let shortcutsApplied = false;
  let startupApplied = false;
  try {
    if (patch?.storage && typeof patch.storage === 'object') {
      if (!approvedStorageDirectories.has(requestedDirectory) && requestedDirectory !== path.resolve(storage.directory)) return { ok: false, reason: 'Kies de opslagmap eerst via de mapdialoog.' };
      await fs.mkdir(requestedDirectory, { recursive: true });
      await fs.access(requestedDirectory);
    }
    if (changesShortcuts) {
      const shortcutResult = registerShortcuts(migrated.shortcuts);
      if (!shortcutResult.ok) return shortcutResult;
      shortcutsApplied = true;
    }
    if (changesStartup) {
      const startupResult = applyStartupPreference(migrated.general.startup);
      if (!startupResult.ok) {
        if (shortcutsApplied) registerShortcuts(previous.shortcuts);
        return startupResult;
      }
      startupApplied = true;
    }
    shortcuts = migrated.shortcuts;
    general = migrated.general;
    captureSettings = migrated.capture;
    storage = migrated.storage;
    editorSettings = migrated.editor;
    updates = migrated.updates;
    recent = migrated.recent;
    startup = { openAtLogin: migrated.general.startup };
    annotation = { afterCopy: migrated.general.afterCopy };
    lastSavedPath = recent.lastSavedPath;
    applyCaptureVisibilityProtection();
    await saveSettings();
    settingsRevision += 1;
    try { installApplicationMenu(); } catch (error) { console.error('Applicatiemenu kon na instellingenwijziging niet worden vernieuwd:', error); }
    try { refreshTrayMenu(); } catch (error) { console.error('Traymenu kon na instellingenwijziging niet worden vernieuwd:', error); }
    try { broadcastSettings(); } catch (error) { console.error('Instellingensynchronisatie naar vensters is mislukt:', error); }
    return { ok: true, ...settingsSnapshot() };
  } catch (error) {
    restoreRuntimeSettings(previous);
    if (shortcutsApplied) registerShortcuts(previous.shortcuts);
    if (startupApplied) applyStartupPreference(previous.startup.openAtLogin);
    try { installApplicationMenu(); } catch (menuError) { console.error('Applicatiemenu kon na rollback niet worden vernieuwd:', menuError); }
    try { refreshTrayMenu(); } catch (menuError) { console.error('Traymenu kon na rollback niet worden vernieuwd:', menuError); }
    try { broadcastSettings(); } catch (syncError) { console.error('Instellingensynchronisatie na rollback is mislukt:', syncError); }
    return { ok: false, reason: `Instellingen konden niet worden opgeslagen: ${error.message}`, ...settingsSnapshot() };
  }
}

ipcMain.handle('app:info', () => ({
  platform: process.platform,
  version: app.getVersion(),
  development: !app.isPackaged || process.argv.includes('--dev'),
  runtime: { electron: process.versions.electron || null, node: process.versions.node || null },
  architecture: process.arch,
  clipboardCapabilities: detectClipboardCapabilities({ electronClipboard, nativeImage, platform: process.platform }),
  ...settingsSnapshot(),
  screenPermission: isMac ? systemPreferences.getMediaAccessStatus('screen') : 'granted'
}));
ipcMain.handle('window:renderer-ready', event => {
  rendererReadyWindows.add(event.sender.id);
  return annotationPayloads.get(event.sender.id) || null;
});
ipcMain.handle('annotation:get-initial', event => annotationPayloads.get(event.sender.id) || null);
ipcMain.handle('annotation:open', async (event, payload) => openAnnotationPayload(payload,BrowserWindow.fromWebContents(event.sender)));
ipcMain.handle('image:open-dialog',async event=>openImageDialog(BrowserWindow.fromWebContents(event.sender)||mainWindow));
ipcMain.handle('project:open-dialog',async event=>openProjectDialog(BrowserWindow.fromWebContents(event.sender)||mainWindow));
ipcMain.on('annotation:flush-complete',(event,{token,result}={})=>{const waiter=annotationFlushWaiters.get(token);if(!waiter||waiter.senderId!==event.sender.id)return;annotationFlushWaiters.delete(token);waiter.resolve(result?.ok===false?{ok:false,reason:result.reason||'Projectautosave is mislukt.'}:{ok:true});});
ipcMain.handle('annotation:update-context',(event,context={})=>{
  const current=annotationPayloads.get(event.sender.id);if(!current)return{ok:false};
  const requestedHistory=typeof context.historyId==='string'?historyStore?.get(context.historyId):null;
  const historyId=requestedHistory?.id||current.historyId||null;
  const trustedProject=requestedHistory?.projectPath&&context.projectPath===requestedHistory.projectPath?requestedHistory.projectPath:current.projectPath||null;
  annotationPayloads.set(event.sender.id,{...current,historyId,projectPath:trustedProject});return{ok:true,historyId,projectPath:trustedProject};
});
ipcMain.handle('window:close-self', event => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || !annotationWindows.has(win)) return { ok: false, reason: 'Alleen een annotatievenster kan zichzelf na kopiëren sluiten.' };
  lifecyclePolicy.markProgrammaticAnnotationClose();
  win.close(); return { ok: true };
});
ipcMain.handle('window:close-empty-home',event=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||win!==mainWindow)return {ok:false};
  if(annotationWindows.has(win)||annotationPayloads.has(event.sender.id))return {ok:false,reason:'Het hoofdvenster bevat inmiddels een screenshot en wordt niet gesloten.'};
  mainWindow=null;win.destroy();return {ok:true};
});
ipcMain.handle('window:minimize-self',event=>{
  const win=BrowserWindow.fromWebContents(event.sender);if(!win||!annotationWindows.has(win))return{ok:false,reason:'Alleen een annotatievenster kan worden geminimaliseerd.'};
  if(isMac)win.hide();else win.minimize();return{ok:true};
});

ipcMain.handle('settings:update-shortcuts', async (_event, next) => enqueueSettingsMutation(() => persistSettingsPatch({ shortcuts: next })));
ipcMain.handle('settings:reset-shortcuts', async () => enqueueSettingsMutation(() => persistSettingsPatch({ shortcuts: { ...DEFAULTS } })));
ipcMain.handle('settings:choose-storage-directory', async event => {
  const parent = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showOpenDialog(parent, { title: 'Kies de standaard opslagmap', defaultPath: storage.directory || app.getPath('pictures'), properties: ['openDirectory', 'createDirectory'] });
  if(result.canceled||!result.filePaths[0])return{canceled:true};
  const directory=path.resolve(result.filePaths[0]);approvedStorageDirectories.add(directory);return{canceled:false,directory};
});
ipcMain.handle('settings:update-storage', async (_event, next) => {
  return enqueueSettingsMutation(() => persistSettingsPatch({ storage: next }));
});
ipcMain.handle('settings:update-startup', async (_event, enabled) => {
  return enqueueSettingsMutation(() => persistSettingsPatch({ general: { startup: Boolean(enabled) } }));
});
ipcMain.handle('settings:update-annotation', async (_event, next) => {
  const normalized = normalizeAnnotationSettings(next);
  return enqueueSettingsMutation(() => persistSettingsPatch({ general: { afterCopy: normalized.afterCopy } }));
});
ipcMain.handle('settings:update-carousel',async(_event,expanded)=>enqueueSettingsMutation(() => persistSettingsPatch({ general: { recentScreenshotsExpanded: expanded === true } })));
ipcMain.handle('settings:update-color-presets',async(_event,presets)=>{const result=await enqueueSettingsMutation(() => persistSettingsPatch({ editor: { colorPresets: normalizePersonalPresets(presets) } }));return{...result,colorPresets:[...(result.editor?.colorPresets||editorSettings.colorPresets||[])]};});
ipcMain.handle('settings:update-last-capture',async(_event,mode)=>{if(!['window','region','screen','ocr'].includes(mode))return{ok:false,reason:'Onbekende capturemodus.'};return enqueueSettingsMutation(() => persistSettingsPatch({ general: { lastCaptureMode: mode } }));});
ipcMain.handle('settings:update-patch',async(_event,patch)=>enqueueSettingsMutation(() => persistSettingsPatch(patch)));
ipcMain.handle('settings:update-all',async(_event,next)=>enqueueSettingsMutation(() => persistSettingsPatch(next)));
ipcMain.handle('updates:check-now', async () => performUpdateCheck({ manual: true }));
ipcMain.handle('updates:download', (event,assetKey) => startUpdateDownload(event,assetKey));
ipcMain.handle('updates:show-downloaded',async()=>{if(!downloadedUpdatePath)return{ok:false,reason:'Er is nog geen voltooide update-download.'};try{await fs.access(downloadedUpdatePath);shell.showItemInFolder(downloadedUpdatePath);return{ok:true};}catch{return{ok:false,reason:'Het gedownloade bestand bestaat niet meer.'};}});
ipcMain.handle('updates:open-downloaded',async()=>{if(!downloadedUpdatePath)return{ok:false,reason:'Er is nog geen voltooide update-download.'};try{await fs.access(downloadedUpdatePath);const error=await shell.openPath(downloadedUpdatePath);return error?{ok:false,reason:error}:{ok:true};}catch{return{ok:false,reason:'Het gedownloade bestand bestaat niet meer.'};}});
ipcMain.handle('updates:open-release', async (_event, url) => {
  if (!isSafeReleaseUrl(url, githubRepository)) return { ok: false, reason: 'De release-URL is niet toegestaan.' };
  try { await shell.openExternal(url); return { ok: true }; }
  catch (error) { return { ok: false, reason: `De releasepagina kon niet worden geopend: ${error.message}` }; }
});
ipcMain.handle('updates:open-github', async () => {
  if (!githubRepository) return { ok: false, reason: 'GitHub-repository is niet geconfigureerd.' };
  const url = `https://github.com/${githubRepository}`;
  if (!isSafeRepositoryUrl(url, githubRepository)) return { ok: false, reason: 'De GitHub-URL is niet toegestaan.' };
  try { await shell.openExternal(url); return { ok: true }; }
  catch (error) { return { ok: false, reason: `GitHub kon niet worden geopend: ${error.message}` }; }
});

ipcMain.handle('capture:start-region', async event => {
  const requester = BrowserWindow.fromWebContents(event.sender) || activeGrabbrWindow();
  try { await beginRegionCapture(requester); return true; }
  catch (error) { restoreRegionRequester(); if (requester && !requester.isDestroyed()) { requester.show(); requester.focus(); } throw error; }
});
ipcMain.handle('capture:start-ocr',async event=>{const requester=BrowserWindow.fromWebContents(event.sender)||activeGrabbrWindow();try{await beginRegionCapture(requester,'ocr');return{ok:true};}catch(error){restoreRegionRequester();if(requester&&!requester.isDestroyed()){requester.show();requester.focus();}return{ok:false,reason:error.message};}});
ipcMain.handle('capture:hide-grabbr-windows',event=>{
  if(!general.hideGrabbrDuringCapture)return {hidden:false};
  const hidden=[];for(const win of new Set([mainWindow,settingsWindow,...annotationWindows.values()]))if(win&&!win.isDestroyed()&&win.isVisible()){hidden.push(win);win.hide();}
  captureHiddenWindows.set(event.sender.id,hidden);return {hidden:true};
});
ipcMain.handle('capture:restore-grabbr-windows',event=>{
  const hidden=captureHiddenWindows.get(event.sender.id)||[];captureHiddenWindows.delete(event.sender.id);
  for(const win of hidden)if(win&&!win.isDestroyed())win.show();return true;
});
ipcMain.on('region:complete',async(_event,payload)=>{
  if(regionSelectionWon)return;regionSelectionWon=true;
  const action=regionContext?.action||'capture';
  const requester=regionContext?.requester||null;
  if(action==='ocr') ocrDebug('region-complete', { ok: true, width: payload?.coordinateSpace?.bitmapWidth || null, height: payload?.coordinateSpace?.bitmapHeight || null, platform: process.platform });
  closeOverlay();restoreRegionRequester();
  if(action==='ocr'){
    try { await processOcrSelection(payload); }
    catch (error) {
      ocrDebug('region-handler-failed', { ok: false, errorName: error.name, platform: process.platform });
      try { await notifyOcrResult(false, `OCR-tekst vastleggen is mislukt: ${error.message}`); }
      catch (notificationError) { console.error('[Grabbr OCR] melding mislukt', notificationError.message); }
    }
    return;
  }
  await openAnnotationPayload({dataUrl:payload.dataUrl,name:'Grabbr gebied',shadow:false,autoSaveBaseName:'Gebied',coordinateSpace:payload.coordinateSpace,captureType:'region',historyMode:'new'},requester);
});
ipcMain.on('region:cancel', () => { if(regionSelectionWon)return;regionSelectionWon=true;closeAllOverlays(); restoreRegionRequester(); });

ipcMain.handle('capture:list-sources', async (_event, kind = 'window') => {
  const sources = await desktopCapturer.getSources({ types: kind === 'window' ? ['window'] : ['screen'], thumbnailSize: { width: 640, height: 400 }, fetchWindowIcons: true });
  const displays=screen.getAllDisplays();const primary=screen.getPrimaryDisplay();
  const visibleSources=general.hideGrabbrDuringCapture?filterExternalSources(sources):sources;
  return visibleSources.map(source => {const display=displays.find(d=>String(d.id)===String(source.display_id))||primary;return { id: source.id, name: source.name || 'Naamloos venster', displayId: source.display_id || null, scaleFactor:display.scaleFactor||1,logicalDisplaySize:display.size,image: source.thumbnail.toDataURL(), size: source.thumbnail.getSize(), icon: source.appIcon && !source.appIcon.isEmpty() ? source.appIcon.toDataURL() : null };});
});
ipcMain.handle('capture:prepare', (_event, { id, kind = 'window' }) => { pendingCapture = { id, kind }; return true; });
ipcMain.handle('capture:get-source-image', async (_event, { id, kind = 'window' }) => {
  const displays = screen.getAllDisplays();
  const maxWidth = Math.min(8192, Math.max(2560, ...displays.map(d => Math.round(d.size.width * d.scaleFactor))));
  const maxHeight = Math.min(8192, Math.max(1440, ...displays.map(d => Math.round(d.size.height * d.scaleFactor))));
  const sources = await desktopCapturer.getSources({ types: kind === 'window' ? ['window'] : ['screen'], thumbnailSize: { width: maxWidth, height: maxHeight }, fetchWindowIcons: false });
  const source = sources.find(item => item.id === id && (!general.hideGrabbrDuringCapture || !isOwnSourceName(item.name)));
  if (!source || source.thumbnail.isEmpty()) throw new Error('De geselecteerde bron is niet meer beschikbaar.');
  return source.thumbnail.toDataURL();
});

ipcMain.handle('clipboard:write-png', async (_event, payload) => writePngToSystemClipboard(payload, {
  electronClipboard,
  nativeImage,
  platform: process.platform,
  electronVersion: process.versions.electron || null,
  nodeVersion: process.versions.node || null,
  afterCopy:annotation.afterCopy||'copy'
}));
ipcMain.handle('image:auto-save', async (_event, { dataUrl, baseName = 'Screenshot', format=storage.format }) => {
  if (!storage.autoSave) return { saved: false, disabled: true };
  return { saved: true, filePath: await writeUniqueImage(dataUrl, baseName, storage.directory,format) };
});
ipcMain.handle('image:save', async (event, { dataUrl, suggestedName = 'Grabbr.png', format = 'png' }) => {
  const extension = format === 'jpeg' ? 'jpg' : 'png';
  const parent = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showSaveDialog(parent, {
    title: 'Screenshot opslaan', defaultPath: path.join(storage.directory || app.getPath('pictures'), filenameFromPattern(storage.filenamePattern,{date:new Date(),type:suggestedName.replace(/\.(png|jpe?g)$/i,''),counter:1,format})),
    filters: format === 'jpeg' ? [{ name: 'JPEG-afbeelding', extensions: ['jpg', 'jpeg'] }] : [{ name: 'PNG-afbeelding', extensions: ['png'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const image = nativeImage.createFromDataURL(dataUrl);
  const bytes = format === 'jpeg' ? image.toJPEG(92) : image.toPNG();
  await fs.writeFile(result.filePath, bytes); await recordLastSavedPath(result.filePath);
  return { canceled: false, filePath: result.filePath };
});
ipcMain.handle('image:show-last', () => { if (lastSavedPath) shell.showItemInFolder(lastSavedPath); return Boolean(lastSavedPath); });
ipcMain.handle('window:hide', event => { BrowserWindow.fromWebContents(event.sender)?.hide(); return true; });

ipcMain.handle('project:save',async(event,payload)=>{
  const win=BrowserWindow.fromWebContents(event.sender);if(!win||!annotationWindows.has(win))return{saved:false,reason:'Alleen een annotatievenster kan een project bewaren.'};
  const context=annotationPayloads.get(event.sender.id)||{};const historyId=context.historyId||payload.historyId||null;const historyItem=historyId?historyStore?.get(historyId):null;const requestedExisting=payload.existingProjectPath||historyItem?.projectPath||null;const existing=requestedExisting&&(requestedExisting===context.projectPath||requestedExisting===historyItem?.projectPath)?requestedExisting:context.projectPath||null;const decision=projectDecision(payload.scene,payload.trigger,existing);if(!decision.create)return{saved:false,retained:decision.retain,reason:decision.reason,projectPath:existing};
  try{const requestedBase=typeof payload.preferredBasePath==='string'?path.resolve(payload.preferredBasePath):null;const preferredBasePath=requestedBase&&approvedOutputPaths.has(requestedBase)?requestedBase:null;const projectPath=existing||await uniqueProjectPath(preferredBasePath,payload.name);const bytes=encodeProject({scene:payload.scene,sourceDataUrl:payload.sourceDataUrl,currentDataUrl:payload.currentDataUrl,previewDataUrl:payload.previewDataUrl,name:payload.name});await atomicWriteFile(projectPath,bytes);approvedOutputPaths.add(path.resolve(projectPath));annotationPayloads.set(event.sender.id,{...context,historyId,projectPath});if(historyId&&historyStore)await historyStore.update(historyId,{projectPath});return{saved:true,projectPath};}catch(error){return{saved:false,reason:`Project opslaan mislukt: ${error.message}`};}
});

ipcMain.handle('history:register',async(_event,payload)=>{
  if(!historyStore)throw new Error('Screenshotgeschiedenis is nog niet gereed.');
  const image=nativeImage.createFromDataURL(payload.previewDataUrl||payload.dataUrl);if(image.isEmpty())throw new Error('Ongeldige history-afbeelding.');const size=image.getSize();const width=Math.min(360,size.width);const preview=image.resize({width,quality:'good'}).toDataURL();const exportPath=typeof payload.exportPath==='string'&&approvedOutputPaths.has(path.resolve(payload.exportPath))?path.resolve(payload.exportPath):null;
  return historyStore.register({...payload,previewDataUrl:preview,exportPath,projectPath:null});
});
ipcMain.handle('history:update',async(event,{id,patch})=>{const context=annotationPayloads.get(event.sender.id)||{};const safePatch={};if(typeof patch?.name==='string')safePatch.name=patch.name;if(patch?.metadata&&typeof patch.metadata==='object')safePatch.metadata=patch.metadata;if(typeof patch?.exportPath==='string'&&approvedOutputPaths.has(path.resolve(patch.exportPath)))safePatch.exportPath=path.resolve(patch.exportPath);if(typeof patch?.projectPath==='string'&&context.projectPath===path.resolve(patch.projectPath))safePatch.projectPath=context.projectPath;return historyStore?.update(id,safePatch);});
ipcMain.handle('history:list',async()=>{
  if(!historyStore)return[];const items=await historyStore.listWithAvailability();const output=[];for(const item of items){let previewDataUrl=null;if(item.available.preview)try{previewDataUrl=bufferToDataUrl(await fs.readFile(item.previewPath),'image/png');}catch{}output.push({...item,previewDataUrl});}return output;
});
ipcMain.handle('history:open',async(event,id)=>{
  const requester=BrowserWindow.fromWebContents(event.sender);const item=historyStore?.get(id);if(!item)return{ok:false,reason:'History-item bestaat niet meer.'};const flushed=await flushBeforeHistoryOpen(id,requester);if(!flushed.ok)return flushed;if(flushed.noOp)return flushed;const available=await historyStore.availability(item);if(available.project)return openProjectFile(item.projectPath,{historyItem:item,requester});if(!available.source)return{ok:false,reason:'De bronafbeelding en het projectbestand ontbreken.'};try{const image=nativeImage.createFromBuffer(await fs.readFile(item.sourcePath));if(image.isEmpty())throw new Error('Onleesbare bronafbeelding.');return openAnnotationPayload({dataUrl:image.toDataURL(),name:item.name,shadow:false,skipAutoSave:true,historyId:item.id,capturedAt:item.capturedAt,captureType:item.captureType,historyMode:'existing',openIntent:OPEN_INTENTS.HISTORY},requester);}catch(error){return{ok:false,reason:error.message};}
});
ipcMain.handle('history:show',async(_event,id)=>historyRevealHandler?historyRevealHandler(id):{ok:false,reason:'Screenshotgeschiedenis is nog niet gereed.'});
ipcMain.handle('history:copy',async(_event,id)=>{const item=historyStore?.get(id);if(!item)return{ok:false,reason:'History-item bestaat niet meer.'};const available=await historyStore.availability(item);const filePath=available.export?item.exportPath:available.source?item.sourcePath:null;if(!filePath)return{ok:false,reason:'De afbeelding ontbreekt.'};try{const image=nativeImage.createFromBuffer(await fs.readFile(filePath));if(image.isEmpty())throw new Error('De afbeelding is onleesbaar.');return writePngToSystemClipboard(image.toPNG(),{electronClipboard,nativeImage,platform:process.platform,electronVersion:process.versions.electron||null,nodeVersion:process.versions.node||null,afterCopy:'copy'});}catch(error){return{ok:false,reason:error.message};}});
ipcMain.handle('history:delete',async(_event,id)=>({ok:Boolean(await historyStore?.remove(id))}));
