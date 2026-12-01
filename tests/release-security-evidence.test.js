const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const pkg = require('../package.json');
const release = fs.readFileSync(path.join(root, '.github', 'workflows', 'release.yml'), 'utf8');
const ci = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');

for (const file of ['scripts/dependency-audit.js','scripts/generate-sbom.js','NATIVE-RELEASE-CHECKLIST.md','GITHUB-UPLOAD-MANIFEST-0.7.10.md']) {
  test(`${file} is onderdeel van de onderhoudsrelease`, () => assert.ok(fs.existsSync(path.join(root, file))));
}

test('package scripts maken audit en CycloneDX-SBOM reproduceerbaar', () => {
  assert.equal(pkg.scripts['audit:dependencies'], 'node scripts/dependency-audit.js');
  assert.equal(pkg.scripts.sbom, 'node scripts/generate-sbom.js');
  for (const script of ['scripts/dependency-audit.js','scripts/generate-sbom.js']) {
    assert.match(fs.readFileSync(path.join(root, script), 'utf8'), /Object\.keys\(lock\.packages \|\| \{\}\)\.length <= 50/);
  }
  assert.match(release, /npm run audit:dependencies/);
  assert.match(release, /npm run sbom/);
  assert.match(ci, /npm run security:release/);
  assert.match(release, /npm-audit\.json/);
  assert.match(release, /CycloneDX\.json/);
});

test('gegenereerde dependency-evidence en buildmappen horen niet in GitHub', () => {
  for (const entry of ['node_modules/','release/','release-development/','local-macos-build/','release-evidence/','smoke-results/']) {
    assert.match(gitignore, new RegExp(`^${entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  }
});

test('releasegate behoudt npm ci, tests en checks vóór native builds', () => {
  const install = release.indexOf('npm ci --ignore-scripts --no-audit --no-fund');
  const tests = release.indexOf('npm test', install);
  const checks = release.indexOf('npm run check', tests);
  const mac = release.indexOf('  macos-arm64:');
  assert.ok(install > 0 && tests > install && checks > tests && mac > checks);
});
