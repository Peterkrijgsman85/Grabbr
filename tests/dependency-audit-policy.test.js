const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
const review = require('../security/dependency-audit-review.json');
const audit = fs.readFileSync(path.join(root, 'scripts', 'dependency-audit.js'), 'utf8');
const ci = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
const release = fs.readFileSync(path.join(root, '.github', 'workflows', 'release.yml'), 'utf8');

function finding(name) {
  return review.findings.find(item => item.package === name);
}

test('production/runtime-audit blokkeert iedere severity', () => {
  assert.match(audit, /\['--omit=dev', '--audit-level=high'\]/);
  assert.match(audit, /productionBlockers = productionCounts\.total/);
  assert.match(audit, /production\/runtime moet exact 0 kwetsbaarheden bevatten/);
  assert.equal(review.policy.productionAnySeverity, 'block');
});

test('development high accepteert alleen een exacte tijdelijke review en critical blijft blocker', () => {
  const entry = finding('tar');
  assert.equal(review.schemaVersion, 2);
  assert.equal(review.release, pkg.version);
  assert.equal(review.policy.developmentHigh, 'require-exact-temporary-review');
  assert.equal(review.policy.developmentCritical, 'block');
  assert.equal(entry.scope, 'development/build');
  assert.equal(entry.decision, 'temporary-exception');
  assert.deepEqual(entry.allowedVersions, ['7.5.24']);
  assert.deepEqual(entry.expectedNodes, ['node_modules/tar']);
  assert.equal(entry.auditRange, '<=8.0.1');
  assert.equal(entry.requiresProductionAuditZero, true);
  assert.ok(Date.parse(entry.validUntil) > Date.parse(review.reviewedAt));
  assert.equal(entry.advisories.length, 22);
  assert.ok(entry.advisories.includes('GHSA-9239-v992-p74f'));
  assert.ok(entry.advisories.includes('GHSA-343g-5v7x-x325'));
  assert.ok(entry.advisories.includes('GHSA-5qxq-cgm8-6j7r'));
  assert.equal(entry.requiredLockPackages['node_modules/electron-builder'], pkg.devDependencies['electron-builder']);
  assert.equal(entry.requiredLockPackages['node_modules/tar'], '7.5.24');
  assert.match(audit, /evaluateTemporaryException/);
  assert.match(audit, /unreviewedHigh\.length > 0/);
  assert.match(audit, /developmentCritical\.length > 0/);
});

test('development moderate blijft zichtbaar in evidence maar is geen generieke high bypass', () => {
  assert.equal(review.policy.developmentModerate, 'report-only-with-full-evidence');
  assert.match(audit, /reportedModerate:developmentModerate/);
  assert.match(audit, /moderate findings zijn report-only/);
  assert.doesNotMatch(audit, /unreviewedModerate\.length > 0/);
});

test('veilige remediation gebruikt nooit force en behoudt Electron-contract', () => {
  assert.match(pkg.scripts['audit:fix:safe'], /--package-lock-only/);
  assert.match(pkg.scripts['audit:fix:safe'], /--ignore-scripts/);
  assert.doesNotMatch(pkg.scripts['audit:fix:safe'], /--force/);
  assert.equal(pkg.devDependencies.electron, lock.packages[''].devDependencies.electron);
  assert.equal(pkg.devDependencies['electron-builder'], lock.packages[''].devDependencies['electron-builder']);
  assert.doesNotMatch(pkg.devDependencies.electron, /^[~^]/);
  assert.doesNotMatch(pkg.devDependencies['electron-builder'], /^[~^]/);
});

test('CI en releaseworkflow bewaren gescheiden audit evidence en samenvatting', () => {
  for (const source of [ci, release]) {
    assert.match(source, /release-evidence\/\*/);
    assert.match(source, /actions\/upload-artifact@/);
  }
  for (const name of ['npm-audit-production.json','npm-audit-development.json','dependency-audit-summary.json','CycloneDX.json']) {
    assert.match(release, new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});
