'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));

test('Grabbr legt Node 26 en npm 11 als één reproduceerbare toolchain vast', () => {
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(pkg.engines, { node:'>=26 <27', npm:'>=11 <12' });
  assert.match(pkg.packageManager, /^npm@11\./);
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
  assert.deepEqual(lock.packages[''].engines, pkg.engines);
});

test('lokale helpers stoppen vóór installatie bij een afwijkende Node- of npm-major', () => {
  for (const name of ['generate-lockfile-macos.command','generate-lockfile-windows.bat','start-macos.command','start-windows.bat','build-macos-development-app.command']) {
    const source = read(name);
    assert.match(source, /Node(?:\.js)? 26/);
    assert.match(source, /npm 11/);
  }
});

test('CI en release bouwen uitsluitend met Node 26 en verifiëren de lockfile', () => {
  for (const name of ['.github/workflows/ci.yml','.github/workflows/release.yml']) {
    const source = read(name);
    assert.doesNotMatch(source, /node-version:\s*24/);
    assert.match(source, /node-version:\s*26/);
    assert.match(source, /npm run lockfile:verify/);
  }
});

test('lokale preflight bevat dezelfde bron-, test- en securitygates als GitHub', () => {
  const preflight = pkg.scripts['ci:preflight'];
  const commands = [
    'npm ci --ignore-scripts --no-audit --no-fund',
    'npm run lockfile:verify',
    'npm test',
    'npm run check',
    'npm run release:readiness',
    'npm run security:release'
  ];
  let position = -1;
  for (const command of commands) {
    const next = preflight.indexOf(command);
    assert.ok(next > position, `${command} ontbreekt of staat in de verkeerde volgorde`);
    position = next;
  }
});
