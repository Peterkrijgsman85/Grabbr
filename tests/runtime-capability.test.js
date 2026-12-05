const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));

test('bron declareert exact dezelfde Electron-runtime als de lockfile en main inspecteert de daadwerkelijke module-export', () => {
  assert.match(pkg.devDependencies.electron, /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/);
  assert.equal(lock.packages[''].devDependencies.electron, pkg.devDependencies.electron);
  if (lock.packages['node_modules/electron']) {
    assert.equal(lock.packages['node_modules/electron'].version, pkg.devDependencies.electron);
  }
  assert.match(main, /const electron = require\('electron'\)/);
  assert.match(main, /const electronClipboard = electron\.clipboard/);
  assert.doesNotMatch(main, /\{[^\n}]*clipboard[^\n}]*\}\s*=\s*require\('electron'\)/);
});

test('app-info rapporteert echte runtimeversie en clipboard-capabilities', () => {
  assert.match(main, /process\.versions\.electron \|\| null/);
  assert.match(main, /clipboardCapabilities: detectClipboardCapabilities/);
});
