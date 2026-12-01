const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

// Filename retained so an update overwrites the obsolete 0.7.7 release test in-place.
test('package en lockfile zijn consistent 0.7.8 en builddependencies blijven exact gepind', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const rootLock = lock.packages[''];

  assert.equal(pkg.version, '0.7.8');
  assert.equal(lock.version, pkg.version);
  assert.equal(rootLock.version, pkg.version);

  assert.equal(pkg.devDependencies.electron, '45.4.1');
  assert.equal(pkg.devDependencies['electron-builder'], '26.18.1');
  assert.deepEqual(rootLock.devDependencies, pkg.devDependencies);
  assert.doesNotMatch(pkg.devDependencies.electron, /^[~^]/);
  assert.doesNotMatch(pkg.devDependencies['electron-builder'], /^[~^]/);
});
