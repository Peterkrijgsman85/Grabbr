const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { installSessionSecurity } = require('../src/browser-window-security.js');
const { validateIpcArgs, createIpcRegistrar } = require('../src/ipc-security.js');

const root = path.join(__dirname, '..');
const srcRoot = path.join(root, 'src');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const index = fs.readFileSync(path.join(srcRoot, 'index.html'), 'utf8');
const overlay = fs.readFileSync(path.join(srcRoot, 'overlay.html'), 'utf8');

test('alle BrowserWindows houden expliciete Electron-securitydefaults aan', () => {
  for (const setting of [
    /contextIsolation:\s*true/,
    /nodeIntegration:\s*false/,
    /sandbox:\s*true/,
    /webSecurity:\s*true/,
    /allowRunningInsecureContent:\s*false/,
    /webviewTag:\s*false/,
    /navigateOnDragDrop:\s*false/,
    /safeDialogs:\s*true/
  ]) assert.match(main, setting);
  assert.match(main, /installSessionSecurity\(session\.defaultSession/);
  assert.match(main, /setDisplayMediaRequestHandler/);
});

test('CSP is default-deny en staat geen remote scripts, objecten, formulieren of frames toe', () => {
  for (const html of [index, overlay]) {
    assert.match(html, /default-src 'none'/);
    assert.match(html, /script-src 'self'/);
    assert.match(html, /connect-src 'none'/);
    assert.match(html, /object-src 'none'/);
    assert.match(html, /base-uri 'none'/);
    assert.match(html, /form-action 'none'/);
    assert.match(html, /frame-src 'none'/);
    assert.doesNotMatch(html, /script-src[^;]*https?:/);
  }
});

test('sessionrechten worden standaard geweigerd', () => {
  let check, request, device;
  const target = {
    setPermissionCheckHandler(handler) { check = handler; },
    setPermissionRequestHandler(handler) { request = handler; },
    setDevicePermissionHandler(handler) { device = handler; }
  };
  installSessionSecurity(target);
  assert.equal(check(null, 'notifications', 'file:///tmp/index.html'), false);
  let decision = true;
  request(null, 'media', value => { decision = value; }, { requestingUrl: 'file:///tmp/index.html' });
  assert.equal(decision, false);
  assert.equal(device({ deviceType: 'hid', origin: 'file:///tmp/index.html' }), false);
});

test('IPC gebruikt één vertrouwde sendergate en kanaalspecifieke payloadvalidatie', async () => {
  const handlers = new Map();
  const listeners = new Map();
  const ipcMain = {
    handle(channel, handler) { handlers.set(channel, handler); },
    on(channel, handler) { listeners.set(channel, handler); }
  };
  const registrar = createIpcRegistrar(ipcMain, { allowedRoots: [srcRoot] });
  registrar.handle('app:info', () => ({ ok: true }));
  const trusted = { sender: { getURL: () => pathToFileURL(path.join(srcRoot, 'index.html')).href } };
  const untrusted = { sender: { getURL: () => 'https://example.com/' } };
  await assert.rejects(() => handlers.get('app:info')(untrusted), /niet afkomstig uit een vertrouwd/);
  assert.deepEqual(await handlers.get('app:info')(trusted), { ok: true });
  await assert.rejects(() => handlers.get('app:info')(trusted, 'unexpected'), /accepteert geen argumenten/);
  assert.throws(() => validateIpcArgs('updates:download', ['other']), /update-assetkeuze/);
  assert.throws(() => validateIpcArgs('history:delete', ['']), /history-ID/);
  assert.doesNotThrow(() => validateIpcArgs('annotation:update-context', [{ historyId: 'history-1', projectPath: null }]));
  assert.doesNotThrow(() => validateIpcArgs('annotation:update-context', [{ historyId: null, projectPath: '/tmp/capture.grabbr' }]));
  assert.throws(() => validateIpcArgs('annotation:update-context', [{ historyId: 42, projectPath: null }]), /annotatiecontext/);
  const cyclic = {}; cyclic.self = cyclic;
  assert.throws(() => validateIpcArgs('project:save', [cyclic]), /cyclische verwijzing/);
  assert.match(main, /rawIpcRegistration = \{ handle: ipcMain\.handle\.bind\(ipcMain\), on: ipcMain\.on\.bind\(ipcMain\) \}/);
  assert.match(main, /createIpcRegistrar\(rawIpcRegistration/);
  assert.match(main, /ipcMain\.handle = ipcRegistrar\.handle/);
  assert.match(main, /ipcMain\.on = ipcRegistrar\.on/);
  assert.match(main, /approvedStorageDirectories\.has\(requestedDirectory\)/);
  assert.match(main, /requestedExisting===context\.projectPath\|\|requestedExisting===historyItem\?\.projectPath/);
  assert.match(main, /approvedOutputPaths\.has\(path\.resolve\(patch\.exportPath\)\)/);
});
