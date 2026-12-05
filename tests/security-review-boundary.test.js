const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateTemporaryException } = require('../scripts/security-review');

const advisories = [
  'GHSA-a111-aaaa-aaaa',
  'GHSA-b222-bbbb-bbbb'
];

function fixture() {
  return {
    finding:{
      package:'tar', severity:'high', range:'<=8.0.1',
      nodes:['node_modules/tar'], advisories:[...advisories]
    },
    review:{
      schemaVersion:2,
      findings:[{
        package:'tar', severity:'high', scope:'development/build', decision:'temporary-exception',
        allowedVersions:['7.5.24'], expectedNodes:['node_modules/tar'], auditRange:'<=8.0.1',
        requiresProductionAuditZero:true, validUntil:'2026-12-19T23:59:59Z',
        requiredLockPackages:{
          'node_modules/electron-builder':'99.1.2',
          'node_modules/tar':'7.5.24'
        },
        remediation:'Upgrade through a dependency that declares compatibility, then repeat all native packaged tests; never force the transitive major override.',
        rationale:'The exact vulnerable package is confined to pinned development tooling and production audit is zero; a forced transitive major is outside compatibility.',
        riskControls:['production zero','trusted inputs only','exact review match'],
        reassessmentTriggers:['expiry','version change','advisory change','scope change'],
        advisories:[...advisories]
      }]
    },
    lock:{packages:{
      '':{version:'0.8.3'},
      'node_modules/electron-builder':{version:'99.1.2'},
      'node_modules/tar':{version:'7.5.24'}
    }},
    pkg:{version:'0.8.3',devDependencies:{'electron-builder':'99.1.2'}},
    productionCounts:{info:0,low:0,moderate:0,high:0,critical:0,total:0},
    now:new Date('2026-12-05T16:00:00Z')
  };
}

test('exacte package-, versie-, node-, range-, advisory- en scopegrens accepteert de tijdelijke review', () => {
  const result = evaluateTemporaryException(fixture());
  assert.equal(result.accepted, true);
  assert.deepEqual(result.reasons, []);
  assert.deepEqual(result.installedVersions, ['7.5.24']);
});

test('een nieuw of ontbrekend advisory-ID blokkeert in plaats van generiek high te omzeilen', () => {
  const extra = fixture();
  extra.finding.advisories.push('GHSA-c333-cccc-cccc');
  assert.ok(evaluateTemporaryException(extra).reasons.includes('advisory-set-mismatch'));

  const missing = fixture();
  missing.finding.advisories.pop();
  assert.ok(evaluateTemporaryException(missing).reasons.includes('advisory-set-mismatch'));
});

test('een andere geïnstalleerde packageversie of auditnode blokkeert', () => {
  const version = fixture();
  version.lock.packages['node_modules/tar'].version = '7.5.25';
  assert.ok(evaluateTemporaryException(version).reasons.includes('installed-version-mismatch'));

  const node = fixture();
  node.finding.nodes = ['node_modules/app-builder-lib/node_modules/tar'];
  assert.ok(evaluateTemporaryException(node).reasons.includes('audit-node-set-mismatch'));
});

test('een gewijzigde dependencyketen of audit-range blokkeert', () => {
  const chain = fixture();
  chain.lock.packages['node_modules/electron-builder'].version = '99.1.3';
  assert.ok(evaluateTemporaryException(chain).reasons.some(reason => reason.startsWith('lock-package-mismatch:')));

  const range = fixture();
  range.finding.range = '<=8.0.2';
  assert.ok(evaluateTemporaryException(range).reasons.includes('audit-range-mismatch'));
});

test('de uitzondering vervalt automatisch op de herbeoordelingsdatum', () => {
  const value = fixture();
  value.now = new Date('2026-12-20T00:00:00Z');
  assert.ok(evaluateTemporaryException(value).reasons.includes('exception-expired'));
});

test('iedere productionfinding of runtime-scope blokkeert de dev-only uitzondering', () => {
  const production = fixture();
  production.productionCounts.moderate = 1;
  production.productionCounts.total = 1;
  assert.ok(evaluateTemporaryException(production).reasons.includes('production-audit-is-not-zero'));

  const runtime = fixture();
  runtime.pkg.dependencies = { tar:'7.5.24' };
  assert.ok(evaluateTemporaryException(runtime).reasons.includes('package-is-a-runtime-dependency'));
});
