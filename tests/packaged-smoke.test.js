const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { smokeRequested, smokeResultPath, writeReceipt } = require('../src/packaged-smoke.js');

const root = path.join(__dirname, '..');
const release = fs.readFileSync(path.join(root, '.github', 'workflows', 'release.yml'), 'utf8');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');

function block(start, end) {
  const from = release.indexOf(`  ${start}:`);
  const to = end ? release.indexOf(`  ${end}:`, from + 1) : release.length;
  return release.slice(from, to < 0 ? release.length : to);
}

test('smokemode is uitsluitend expliciet beschikbaar in een packaged app', () => {
  assert.equal(smokeRequested({ GRABBR_PACKAGED_SMOKE:'1' }, true), true);
  assert.equal(smokeRequested({ GRABBR_PACKAGED_SMOKE:'1' }, false), false);
  assert.equal(smokeRequested({}, true), false);
  assert.throws(() => smokeResultPath({ GRABBR_SMOKE_RESULT:'relative.json' }), /absoluut pad/);
});

test('smoke-receipt wordt atomisch als JSON geschreven', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'grabbr-smoke-'));
  const filePath = path.join(directory, 'receipt.json');
  await writeReceipt(filePath, { schemaVersion:2, ok:true });
  assert.deepEqual(JSON.parse(fs.readFileSync(filePath, 'utf8')), { schemaVersion:2, ok:true });
  assert.deepEqual(fs.readdirSync(directory), ['receipt.json']);
  fs.rmSync(directory, { recursive:true, force:true });
});

test('main plant de smoke-check vóór het laden van het hoofdvenster', () => {
  const schedule = main.indexOf('schedulePackagedSmoke(win');
  const load = main.indexOf("win.loadFile(path.join(__dirname, 'src', 'index.html')", schedule);
  assert.ok(schedule > 0 && load > schedule);
});

test('releaseworkflow draait echte packaged smoke-tests op macOS en Windows vóór upload', () => {
  const mac = block('macos-arm64', 'windows-x64');
  const windows = block('windows-x64', 'draft-release');
  for (const job of [mac, windows]) {
    assert.match(job, /GRABBR_PACKAGED_SMOKE/);
    assert.match(job, /GRABBR_SMOKE_RESULT/);
    assert.match(job, /validate-smoke-receipt\.js/);
  }
  assert.match(mac, /Contents\/MacOS\/Grabbr/);
  assert.match(mac, /Package ZIP and DMG/);
  assert.ok(mac.indexOf('validate-smoke-receipt.js') < mac.indexOf('Package ZIP and DMG'));
  assert.match(mac, /Validate shipped macOS ZIP and DMG/);
  assert.match(mac, /unzip -tq/);
  assert.match(mac, /grabbr-shipped-macos-smoke\.json/);
  assert.match(mac, /hdiutil attach -nobrowse -readonly/);
  assert.match(mac, /grabbr-shipped-dmg-smoke\.json/);
  assert.match(mac, /GRABBR_SMOKE_USER_DATA/);
  assert.match(windows, /win-unpacked/);
  assert.ok(windows.indexOf('validate-smoke-receipt.js') < windows.indexOf('Normalize and validate artifact names'));
  assert.match(windows, /Validate shipped Windows executables and portable runtime/);
  assert.match(windows, /grabbr-shipped-windows-smoke\.json/);
  assert.match(windows, /Windows-x64-Portable\.exe/);
  assert.match(windows, /Clean-install and smoke-test the shipped Windows Setup/);
});
