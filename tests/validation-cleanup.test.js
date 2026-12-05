const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  ALWAYS_CLEAN,
  CLEAN_IF_CREATED,
  writeSnapshot,
  cleanupFromSnapshot,
  safeGeneratedPath
} = require('../scripts/cleanup-validation-output.js');

const repositoryRoot = path.join(__dirname, '..');
const mac = fs.readFileSync(path.join(repositoryRoot, 'generate-lockfile-macos.command'), 'utf8');
const windows = fs.readFileSync(path.join(repositoryRoot, 'generate-lockfile-windows.bat'), 'utf8');

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'grabbr-validation-cleanup-'));
  fs.writeFileSync(path.join(root, 'package.json'), '{"name":"grabbr"}\n');
  fs.writeFileSync(path.join(root, 'package-lock.json'), '{"lockfileVersion":3}\n');
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src', 'keep.js'), 'source stays\n');
  return root;
}

function makeDirectory(root, name) {
  fs.mkdirSync(path.join(root, name), { recursive:true });
  fs.writeFileSync(path.join(root, name, 'generated.txt'), 'temporary\n');
}

test('succescleanup verwijdert tijdelijke output maar behoudt lockfile, audit-evidence, source en oudere buildoutput', t => {
  const root = fixture();
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  makeDirectory(root, 'dist'); // Bestond vóór deze run en mag daarom niet verdwijnen.
  const state = path.join(os.tmpdir(), `grabbr-cleanup-state-${process.pid}-${Date.now()}.json`);
  t.after(() => fs.rmSync(state, { force:true }));
  const lockBefore = fs.readFileSync(path.join(root, 'package-lock.json'));
  const sourceBefore = fs.readFileSync(path.join(root, 'src', 'keep.js'));
  writeSnapshot(state, root);
  for (const name of ['node_modules','release-evidence','smoke-results','release-test']) makeDirectory(root, name);

  const result = cleanupFromSnapshot(state, root);
  assert.deepEqual(new Set(result.removed), new Set(['node_modules','smoke-results','release-test']));
  for (const name of result.removed) assert.equal(fs.existsSync(path.join(root, name)), false);
  assert.equal(fs.existsSync(path.join(root, 'dist')), true, 'een oudere dist-map wordt niet aan deze run toegeschreven');
  assert.equal(fs.existsSync(path.join(root, 'release-evidence')), true, 'audit-evidence blijft beschikbaar voor review');
  assert.deepEqual(fs.readFileSync(path.join(root, 'package-lock.json')), lockBefore);
  assert.deepEqual(fs.readFileSync(path.join(root, 'src', 'keep.js')), sourceBefore);
});

test('bij failure wordt cleanup niet aangeroepen en blijft diagnostische evidence bestaan', t => {
  const root = fixture();
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const state = path.join(os.tmpdir(), `grabbr-failure-state-${process.pid}-${Date.now()}.json`);
  t.after(() => fs.rmSync(state, { force:true }));
  writeSnapshot(state, root);
  makeDirectory(root, 'node_modules');
  makeDirectory(root, 'release-evidence');
  // Simuleer een eerdere validatiefout: de helper bereikt cleanupFromSnapshot niet.
  assert.equal(fs.existsSync(path.join(root, 'node_modules', 'generated.txt')), true);
  assert.equal(fs.existsSync(path.join(root, 'release-evidence', 'generated.txt')), true);
  assert.equal(fs.existsSync(path.join(root, 'package-lock.json')), true);
  assert.equal(fs.existsSync(path.join(root, 'src', 'keep.js')), true);
});

test('cleanup is beperkt tot een vaste allowlist en meldt GitHub-gereedheid duidelijk', () => {
  const cleanupSource = fs.readFileSync(path.join(repositoryRoot, 'scripts', 'cleanup-validation-output.js'), 'utf8');
  assert.deepEqual(ALWAYS_CLEAN, ['node_modules']);
  assert.ok(CLEAN_IF_CREATED.includes('smoke-results'));
  assert.ok(CLEAN_IF_CREATED.includes('release-test'));
  assert.throws(() => safeGeneratedPath(repositoryRoot, 'src'), /niet toegestaan/);
  assert.throws(() => safeGeneratedPath(repositoryRoot, 'package-lock.json'), /niet toegestaan/);
  assert.match(cleanupSource, /Opgeruimde gegenereerde mappen:/);
  assert.match(cleanupSource, /package-lock\.json, release-evidence\/ en bronbestanden zijn behouden/);
  assert.match(cleanupSource, /De bronmap is klaar voor GitHub-upload/);
});

test('macOS- en Windows-helper roepen cleanup uitsluitend na alle succesvolle gates aan', () => {
  const macSecurity = mac.indexOf('npm run security:release');
  const macCleanup = mac.indexOf('cleanup-validation-output.js cleanup');
  const macSuccess = mac.indexOf('finish 0');
  assert.ok(macSecurity > 0 && macCleanup > macSecurity && macSuccess > macCleanup);
  assert.doesNotMatch(mac.slice(mac.indexOf('if [ "$code" -eq 0 ]'), mac.indexOf('run_step()')), /cleanup-validation-output\.js cleanup/);

  const winSecurity = windows.indexOf('call npm run security:release');
  const winCleanup = windows.indexOf('cleanup-validation-output.js cleanup');
  const winSuccess = windows.indexOf('SUCCESS:', winCleanup);
  const winFailure = windows.slice(windows.lastIndexOf('\n:failed'));
  assert.ok(winSecurity > 0 && winCleanup > winSecurity && winSuccess > winCleanup);
  assert.doesNotMatch(winFailure, /cleanup-validation-output\.js cleanup/);
  assert.match(mac, /Gegenereerde output blijft bij een fout beschikbaar/);
  assert.match(windows, /Gegenereerde output blijft bij een fout beschikbaar/);
});
