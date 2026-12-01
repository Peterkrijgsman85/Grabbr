const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { WindowRegistry, selectReusableWindow } = require('../src/window-registry.js');

const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const renderer = fs.readFileSync(path.join(root, 'src/renderer.js'), 'utf8');
const preload = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
const alive = id => ({ id, isDestroyed: () => false });

test('eerste openactie na startup kiest het bestaande lege hoofdvenster', () => {
  const registry = new WindowRegistry();
  const home = alive(1);
  assert.equal(selectReusableWindow({ registry, requester: home, mainWindow: home }), home);
  assert.equal(registry.size, 0, 'selectie promoveert pas wanneer de payload gereed is');
});

test('een bestaand annotatievenster blijft vóór het lege hoofdvenster de hergebruikskandidaat', () => {
  const registry = new WindowRegistry();
  const home = alive(1);
  const annotation = alive(2);
  registry.add(annotation);
  assert.equal(selectReusableWindow({ registry, requester: home, lastActive: annotation, mainWindow: home }), annotation);
});

test('vernietigde vensters worden nooit voor startup-hergebruik gekozen', () => {
  const registry = new WindowRegistry();
  const destroyed = { id: 1, isDestroyed: () => true };
  assert.equal(selectReusableWindow({ registry, requester: destroyed, mainWindow: destroyed }), null);
});

test('main flow promoveert het hoofdvenster, bewaart context en sluit het niet als leeg', () => {
  const open = main.slice(main.indexOf('async function openAnnotationPayload'), main.indexOf('function ensureMainWindow'));
  assert.match(open, /const alreadyAnnotation=annotationWindows\.has\(reusable\)/);
  assert.match(open, /if\(!alreadyAnnotation\)annotationWindows\.add\(reusable\)/);
  assert.match(open, /annotationPayloads\.set\(reusable\.webContents\.id,normalized\)/);
  assert.match(open, /promoted:!alreadyAnnotation/);
  assert.match(main, /annotationWindows\.has\(win\)\|\|annotationPayloads\.has\(event\.sender\.id\)/);
  assert.match(renderer, /!engine\.image&&!result\.reused/);
});

test('renderer-ready-handshake levert een vroege startup-payload via de registrycontext', () => {
  assert.match(preload, /rendererReady: \(\) => ipcRenderer\.invoke\('window:renderer-ready'\)/);
  assert.match(main, /rendererReadyWindows\.add\(event\.sender\.id\)/);
  assert.match(main, /return annotationPayloads\.get\(event\.sender\.id\) \|\| null/);
  assert.match(main, /if\(rendererReadyWindows\.has\(reusable\.webContents\.id\)\)reusable\.webContents\.send\('annotation:replace',normalized\)/);
  const init = renderer.slice(renderer.indexOf('async function init()'), renderer.indexOf('function bindUI'));
  assert.ok(init.indexOf('onReplaceAnnotation') < init.indexOf("typeof window.grabbr.rendererReady==='function'"));
  assert.ok(init.indexOf("typeof window.grabbr.rendererReady==='function'") < init.indexOf('await loadHistory()'));
  assert.match(init, /readyPayload \|\| await window\.grabbr\.getInitialAnnotation\(\)/);
});

test('promotie blijft onderdeel van autosave-, history- en quit-flows', () => {
  assert.match(main, /annotationWindows\.add\(reusable\)/);
  assert.match(main, /requestAnnotationFlush\(reusable\)/);
  assert.match(main, /annotationPayloads\.get\(requester\.webContents\.id\)/);
  assert.match(main, /Promise\.all\(annotationWindows\.values\(\)\.map\(win=>requestAnnotationFlush\(win\)\)\)/);
  assert.match(main, /annotationWindows\.remove\(windowId\)/);
});
