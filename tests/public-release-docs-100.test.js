'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const documents = ['README.md','ARCHITECTURE.md','BUILDING.md','CHANGELOG.md','CONTRIBUTING.md','RELEASE.md','TROUBLESHOOTING.md','NATIVE-RELEASE-CHECKLIST.md','GITHUB-BRANCH-PROTECTION.md'];

test('publieke documentatie presenteert Grabbr als eerste actuele release zonder oude ontwikkelversies', () => {
  for (const file of documents) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert.doesNotMatch(source, /\b0\.\d+\.\d+\b|development-source|pre-?release\b/i, file);
  }
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  for (const topic of ['Downloaden','Installatie','Privacy','Sneltoets','Projecten en gegevensbescherming','Releasekwaliteit','Licentie']) assert.match(readme, new RegExp(topic, 'i'));
});

test('interne overdrachts- en oude bootstrapbestanden zijn verwijderd', () => {
  const names = fs.readdirSync(root);
  assert.deepEqual(names.filter(name => /^(?:DEVELOPMENT-READINESS|GITHUB-UPLOAD-MANIFEST|FINAL-READINESS)-/i.test(name)), []);
  assert.equal(fs.existsSync(path.join(root, 'build-macos-arm64-test-app.sh')), false);
  assert.equal(fs.existsSync(path.join(root, 'macos')), false);
});
