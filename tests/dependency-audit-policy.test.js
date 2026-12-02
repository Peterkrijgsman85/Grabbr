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

test('production/runtime-audit is de harde high/critical releasegate', () => {
  assert.match(audit, /\['--omit=dev', '--audit-level=high'\]/);
  assert.match(audit, /productionCounts\.high \+ productionCounts\.critical/);
  assert.match(audit, /production\/runtime bevat high\/critical vulnerabilities/);
});

test('development/build high findings vereisen expliciete review en critical blijft blocker', () => {
  assert.equal(review.release, pkg.version);
  assert.equal(review.policy.developmentHigh, 'require-explicit-review');
  assert.equal(review.policy.developmentCritical, 'block');
  assert.match(audit, /unreviewedHigh\.length > 0/);
  assert.match(audit, /developmentCritical\.length > 0/);
  for (const name of ['tar','minimatch']) {
    const entry = finding(name);
    assert.ok(entry, `${name} review ontbreekt`);
    assert.equal(entry.scope, 'development/build');
    assert.equal(entry.decision, 'accepted-if-present');
    assert.equal(entry.requiresProductionAuditZero, true);
    assert.ok(Array.isArray(entry.advisories) && entry.advisories.length > 0);
    assert.ok(entry.rationale.length >= 40);
    assert.ok(entry.remediation.length >= 40);
  }
  assert.ok(finding('tar').advisories.includes('GHSA-25mm-r35j-6hgm'));
  assert.ok(finding('minimatch').advisories.includes('GHSA-g3hv-75wg-m249'));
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
