const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));

const VERSION_LITERAL = /\b(?:0\.7\.\d+|4[0-9]\.\d+\.\d+|26\.\d+\.\d+)\b/g;
const ALLOWED_FIXTURE_FILES = new Set(['update-check.test.js', 'update-download.test.js']);

function exactVersion(value, label) {
  assert.match(value, /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/, `${label} moet exact zijn gepind`);
  assert.doesNotMatch(value, /^[~^<>=*]/, `${label} mag geen range zijn`);
}

test('Grabbr- en builddependencyversies komen uitsluitend uit package- en lockmetadata', () => {
  exactVersion(pkg.version, 'Grabbr');
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
  for (const name of ['electron', 'electron-builder']) {
    exactVersion(pkg.devDependencies[name], name);
    assert.equal(lock.packages[''].devDependencies[name], pkg.devDependencies[name]);
    if (lock.packages[`node_modules/${name}`]) {
      assert.equal(lock.packages[`node_modules/${name}`].version, pkg.devDependencies[name]);
    }
  }
});

test('onderhoudstests coderen geen actuele Grabbr-, Electron- of builderversie hard', () => {
  const offenders = [];
  for (const entry of fs.readdirSync(__dirname)) {
    if (!entry.endsWith('.test.js') || entry === path.basename(__filename) || ALLOWED_FIXTURE_FILES.has(entry)) continue;
    const source = fs.readFileSync(path.join(__dirname, entry), 'utf8');
    const literals = [...source.matchAll(VERSION_LITERAL)].map(match => match[0]);
    const current = literals.filter(value => [pkg.version, pkg.devDependencies.electron, pkg.devDependencies['electron-builder']].includes(value));
    if (current.length) offenders.push(`${entry}: ${[...new Set(current)].join(', ')}`);
  }
  assert.deepEqual(offenders, [], `Actuele onderhoudsversies moeten dynamisch uit metadata komen:\n${offenders.join('\n')}`);
});
