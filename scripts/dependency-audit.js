'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
const review = require('../security/dependency-audit-review.json');

if (Object.keys(lock.packages || {}).length <= 50) {
  console.error('Dependency-audit geblokkeerd: package-lock.json bevat geen volledige dependencyboom.');
  process.exit(1);
}
if (review.release !== pkg.version || review.schemaVersion !== 1 || !Array.isArray(review.findings)) {
  console.error('Dependency-audit geblokkeerd: security/dependency-audit-review.json is ongeldig of hoort niet bij deze release.');
  process.exit(1);
}

const evidenceDir = path.resolve(process.env.AUDIT_EVIDENCE_DIR || 'release-evidence');
const productionOutput = path.resolve(process.env.PRODUCTION_AUDIT_OUTPUT || path.join(evidenceDir, `Grabbr-${pkg.version}-npm-audit-production.json`));
const developmentOutput = path.resolve(process.env.DEVELOPMENT_AUDIT_OUTPUT || path.join(evidenceDir, `Grabbr-${pkg.version}-npm-audit-development.json`));
const summaryOutput = path.resolve(process.env.AUDIT_SUMMARY_OUTPUT || path.join(evidenceDir, `Grabbr-${pkg.version}-dependency-audit-summary.json`));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive:true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function runAudit(kind, args, output) {
  const result = spawnSync(npm, ['audit', ...args, '--json'], { encoding:'utf8', maxBuffer:64 * 1024 * 1024 });
  if (result.error) throw new Error(`${kind}-audit kon niet starten: ${result.error.message}`);
  const raw = String(result.stdout || '').trim();
  if (!raw) throw new Error(String(result.stderr || `${kind}-audit leverde geen JSON-resultaat.`).trim());
  let report;
  try { report = JSON.parse(raw); }
  catch (error) { throw new Error(`${kind}-audit JSON is ongeldig: ${error.message}`); }
  writeJson(output, report);
  if (report.error || !report.metadata?.vulnerabilities || !report.vulnerabilities) {
    throw new Error(report.error?.summary || report.error?.detail || `${kind}-audit kon de dependencyboom niet beoordelen.`);
  }
  return { report, status:result.status ?? 1 };
}

function counts(report) {
  const value = report.metadata.vulnerabilities;
  return Object.fromEntries(['info','low','moderate','high','critical','total'].map(key => [key, Number(value[key] || 0)]));
}

function reviewFor(finding) {
  return review.findings.find(entry =>
    entry.package === finding.package &&
    entry.severity === finding.severity &&
    entry.scope === 'development/build' &&
    entry.decision === 'accepted-if-present' &&
    entry.requiresProductionAuditZero === true &&
    typeof entry.rationale === 'string' && entry.rationale.length >= 40 &&
    typeof entry.remediation === 'string' && entry.remediation.length >= 40 &&
    Array.isArray(entry.advisories) && finding.advisories.length > 0 &&
    finding.advisories.every(advisory => entry.advisories.includes(advisory))
  );
}

function auditFindings(report) {
  return Object.entries(report.vulnerabilities).map(([name, value]) => ({
    package:name,
    severity:value.severity,
    direct:Boolean(value.isDirect),
    range:value.range || null,
    nodes:Array.isArray(value.nodes) ? value.nodes : [],
    fixAvailable:value.fixAvailable ?? false,
    advisories:(Array.isArray(value.via) ? value.via : [])
      .map(via => typeof via === 'object' && via ? String(via.url || '').match(/GHSA-[0-9a-z-]+/i)?.[0] : null)
      .filter(Boolean)
  }));
}

let production;
let development;
try {
  production = runAudit('Production/runtime', ['--omit=dev', '--audit-level=high'], productionOutput);
  development = runAudit('Development/build', ['--audit-level=high'], developmentOutput);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const productionCounts = counts(production.report);
const developmentCounts = counts(development.report);
const productionBlockers = productionCounts.high + productionCounts.critical;
const developmentFindings = auditFindings(development.report);
const developmentCritical = developmentFindings.filter(item => item.severity === 'critical');
const developmentHigh = developmentFindings.filter(item => item.severity === 'high');
const reviewedHigh = developmentHigh.filter(item => reviewFor(item));
const unreviewedHigh = developmentHigh.filter(item => !reviewFor(item));

const summary = {
  schemaVersion:1,
  release:pkg.version,
  generatedAt:new Date().toISOString(),
  policy:review.policy,
  production:{
    command:'npm audit --omit=dev --audit-level=high',
    output:path.basename(productionOutput),
    counts:productionCounts,
    hardBlockers:productionBlockers
  },
  development:{
    command:'npm audit --audit-level=high',
    output:path.basename(developmentOutput),
    counts:developmentCounts,
    criticalBlockers:developmentCritical,
    reviewedHigh:reviewedHigh.map(item => ({ ...item, review:reviewFor(item) })),
    unreviewedHigh
  },
  reviewSource:'security/dependency-audit-review.json',
  result:productionBlockers === 0 && developmentCritical.length === 0 && unreviewedHigh.length === 0 ? 'pass' : 'block'
};
writeJson(summaryOutput, summary);

console.log(`Production/runtime-audit: ${productionOutput}`);
console.log(`Production vulnerabilities: low=${productionCounts.low}, moderate=${productionCounts.moderate}, high=${productionCounts.high}, critical=${productionCounts.critical}`);
console.log(`Development/build-audit: ${developmentOutput}`);
console.log(`Development vulnerabilities: low=${developmentCounts.low}, moderate=${developmentCounts.moderate}, high=${developmentCounts.high}, critical=${developmentCounts.critical}`);
console.log(`Audit-samenvatting: ${summaryOutput}`);

if (productionBlockers > 0) {
  console.error('Releasegate geblokkeerd: production/runtime bevat high/critical vulnerabilities.');
  process.exit(1);
}
if (developmentCritical.length > 0) {
  console.error('Releasegate geblokkeerd: development/build bevat critical vulnerabilities.');
  process.exit(1);
}
if (unreviewedHigh.length > 0) {
  console.error(`Releasegate geblokkeerd: development/build high findings zonder expliciete review: ${unreviewedHigh.map(item => item.package).join(', ')}`);
  process.exit(1);
}
if (reviewedHigh.length > 0) {
  console.warn(`Beoordeelde development/build high findings (geen runtime-blocker bij production=0): ${reviewedHigh.map(item => item.package).join(', ')}`);
}
