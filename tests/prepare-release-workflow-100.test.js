'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'prepare-release.yml'), 'utf8');

function job(name, next) {
  const start = workflow.indexOf(`  ${name}:`);
  assert.notEqual(start, -1, `workflowjob ${name} ontbreekt`);
  const end = next ? workflow.indexOf(`  ${next}:`, start + name.length + 3) : workflow.length;
  return workflow.slice(start, end < 0 ? workflow.length : end);
}

test('Prepare Release is alleen handmatig en kan geen tag of release maken', () => {
  assert.match(workflow, /^on:\s*\n\s*workflow_dispatch:/m);
  assert.match(workflow, /commit_sha:/);
  assert.match(workflow, /security_exception_approval:/);
  assert.doesNotMatch(workflow, /push:\s*\n\s*tags:/);
  assert.doesNotMatch(workflow, /action-gh-release|gh api .*releases|contents: write/);
  assert.match(workflow, /permissions:\s*\n\s*contents: read/);
});

test('praktijkworkflow valideert eerst Node 26 lockfile tests checks audit en SBOM', () => {
  const source = job('test', 'macos-arm64');
  for (const marker of ['node-version: 26', 'npm ci --ignore-scripts', 'npm run lockfile:verify', 'npm run release:readiness', 'npm test', 'npm run check', 'npm run audit:dependencies', 'npm run sbom']) assert.match(source, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(source, /Required — tests/);
  assert.match(source, /current default-branch head/);
});

test('beide native jobs wachten op de gate en testen unpacked plus verzonden artifacts', () => {
  const mac = job('macos-arm64', 'windows-x64');
  const win = job('windows-x64');
  assert.match(mac, /needs: test/);
  assert.match(mac, /macos-15/);
  assert.match(mac, /Packaged smoke test/);
  assert.match(mac, /Validate shipped macOS ZIP and DMG/);
  assert.match(mac, /GRABBR_SMOKE_USER_DATA/);
  assert.match(mac, /retention-days: 14/);
  assert.match(win, /needs: test/);
  assert.match(win, /windows-latest/);
  assert.match(win, /Packaged smoke test/);
  assert.match(win, /Validate shipped Windows executables and portable runtime/);
  assert.match(win, /Clean-install and smoke-test the shipped Windows Setup/);
  assert.match(win, /GRABBR_SMOKE_USER_DATA/);
  assert.match(win, /retention-days: 14/);
});

test('laatste job verifieert de exacte kandidaatset en rapporteert READY zonder te publiceren', () => {
  const ready = job('ready');
  assert.match(ready, /needs: \[test, macos-arm64, windows-x64\]/);
  assert.match(ready, /verify-release-artifacts\.js/);
  assert.match(ready, /READY FOR RELEASE/);
  assert.match(ready, /did not create a tag or release/);
});
