'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const pkg = require('../package.json');

const root = path.join(__dirname, '..');
const version = pkg.version;
const baseNames = [
  `Grabbr-${version}-macOS-arm64.zip`,
  `Grabbr-${version}-macOS-arm64.dmg`,
  `Grabbr-${version}-Windows-x64-Setup.exe`,
  `Grabbr-${version}-Windows-x64-Portable.exe`,
  `Grabbr-${version}-npm-audit-production.json`,
  `Grabbr-${version}-npm-audit-development.json`,
  `Grabbr-${version}-dependency-audit-summary.json`,
  `Grabbr-${version}-CycloneDX.json`
];

function digest(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'grabbr-release-artifacts-'));
  for (const name of baseNames.slice(0, 4)) fs.writeFileSync(path.join(directory, name), `binary:${name}`);
  fs.writeFileSync(path.join(directory, baseNames[4]), JSON.stringify({ metadata:{ vulnerabilities:{ total:0 } }, vulnerabilities:{} }));
  fs.writeFileSync(path.join(directory, baseNames[5]), JSON.stringify({ metadata:{ vulnerabilities:{ total:0 } }, vulnerabilities:{} }));
  fs.writeFileSync(path.join(directory, baseNames[6]), JSON.stringify({ release:version, result:'pass' }));
  fs.writeFileSync(path.join(directory, baseNames[7]), JSON.stringify({ bomFormat:'CycloneDX', components:[{ name:'grabbr' }] }));
  const generated = spawnSync(process.execPath, ['scripts/generate-artifact-manifest.js', directory, version], { cwd:root, encoding:'utf8', env:{ ...process.env, SOURCE_COMMIT:'a'.repeat(40) } });
  assert.equal(generated.status, 0, generated.stderr);
  const manifest = `Grabbr-${version}-artifact-manifest.json`;
  const checksum = `Grabbr-${version}-SHA256SUMS.txt`;
  const targets = [...baseNames, manifest];
  fs.writeFileSync(path.join(directory, checksum), targets.map(name => `${digest(path.join(directory, name))}  ${name}`).join('\n') + '\n');
  return directory;
}

test('exacte releaseartifactset met manifest, evidence en SHA-256 slaagt', t => {
  const directory = fixture();
  t.after(() => fs.rmSync(directory, { recursive:true, force:true }));
  const result = spawnSync(process.execPath, ['scripts/verify-release-artifacts.js', directory, version], { cwd:root, encoding:'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Release-artifactset geverifieerd/);
});

test('extra bestand of checksumwijziging blokkeert de releaseartifactset', t => {
  const directory = fixture();
  t.after(() => fs.rmSync(directory, { recursive:true, force:true }));
  fs.writeFileSync(path.join(directory, 'unexpected.tmp'), 'x');
  let result = spawnSync(process.execPath, ['scripts/verify-release-artifacts.js', directory, version], { cwd:root, encoding:'utf8' });
  assert.notEqual(result.status, 0);
  fs.rmSync(path.join(directory, 'unexpected.tmp'));
  fs.appendFileSync(path.join(directory, baseNames[0]), 'tampered');
  result = spawnSync(process.execPath, ['scripts/verify-release-artifacts.js', directory, version], { cwd:root, encoding:'utf8' });
  assert.notEqual(result.status, 0);
});
