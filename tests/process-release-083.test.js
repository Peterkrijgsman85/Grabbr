const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const ci = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
const release = fs.readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8');
const contributing = fs.readFileSync(path.join(root, 'CONTRIBUTING.md'), 'utf8');
const protection = fs.readFileSync(path.join(root, 'GITHUB-BRANCH-PROTECTION.md'), 'utf8');
const pullRequestTemplate = fs.readFileSync(path.join(root, '.github/PULL_REQUEST_TEMPLATE.md'), 'utf8');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
const review = require('../security/dependency-audit-review.json');

test('PR-CI heeft afzonderlijk beschermbare tests, checks en securitygate', () => {
  assert.match(ci, /pull_request:[\s\S]*?- main/);
  assert.match(ci, /merge_group:/);
  for (const name of ['Required — tests', 'Required — static checks', 'Required — security gate']) assert.match(ci, new RegExp(name));
  assert.equal((ci.match(/npm ci --ignore-scripts --no-audit --no-fund/g) || []).length, 3);
  assert.match(ci, /run: npm test/);
  assert.match(ci, /run: npm run check/);
  assert.match(ci, /run: npm run security:release/);
  assert.match(ci, /permissions:\s*\n\s*contents: read/);
});

test('branchdocumentatie vereist gerichte branches en beschermde GitHub-instellingen', () => {
  for (const text of [contributing, protection]) {
    assert.match(text, /feature\/\*/);
    assert.match(text, /fix\/\*/);
  }
  assert.match(protection, /Required — tests/);
  assert.match(protection, /Required — static checks/);
  assert.match(protection, /Required — security gate/);
  assert.match(pullRequestTemplate, /npm run security:release/);
});

test('tagrelease blijft een draft, weigert overschrijven en publiceert integriteitsmetadata', () => {
  assert.match(release, /push:\s*\n\s*tags:\s*\n\s*- 'v\*'/);
  assert.match(release, /Enforce immutable released tags/);
  assert.match(release, /releases\/tags\/\$\{GITHUB_REF_NAME\}/);
  assert.match(release, /Tags en release-assets worden niet overschreven/);
  assert.match(release, /generate-artifact-manifest\.js/);
  assert.match(release, /artifact-manifest\.json/);
  assert.match(release, /SHA256SUMS\.txt/);
  assert.match(release, /Require a successful Prepare Release run/);
  assert.match(release, /environment: release/);
  assert.match(release, /verify-release-artifacts\.js/);
  assert.match(release, /draft:\s*true/);
  assert.doesNotMatch(release, /draft:\s*false/);
});

test('releaseversie en dependencyreview zijn consistent en builddependencies blijven exact vastgezet', () => {
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
  assert.match(pkg.devDependencies.electron, /^\d+\.\d+\.\d+$/);
  assert.match(pkg.devDependencies['electron-builder'], /^\d+\.\d+\.\d+$/);
  assert.equal(lock.packages[''].devDependencies.electron, pkg.devDependencies.electron);
  assert.equal(lock.packages[''].devDependencies['electron-builder'], pkg.devDependencies['electron-builder']);
  assert.equal(review.schemaVersion, 2);
  assert.equal(review.release, pkg.version);
  const tarReview = review.findings.find(item => item.package === 'tar');
  assert.ok(tarReview && tarReview.advisories.includes('GHSA-7c32-79xj-j3jp'));
  assert.equal(tarReview.requiredLockPackages['node_modules/electron-builder'], pkg.devDependencies['electron-builder']);
  assert.equal(review.policy.developmentHigh, 'require-exact-temporary-review');
  assert.equal(review.policy.developmentModerate, 'report-only-with-full-evidence');
});
