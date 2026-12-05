'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { evaluateTemporaryException } = require('./security-review');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
const review = require('../security/dependency-audit-review.json');

if (Object.keys(lock.packages || {}).length <= 50) {
  console.error('Dependency-audit geblokkeerd: package-lock.json bevat geen volledige dependencyboom.');
  process.exit(1);
}
if (review.release !== pkg.version || review.schemaVersion !== 2 || !Array.isArray(review.findings)) {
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
  development = runAudit('Development/build', ['--audit-level=moderate'], developmentOutput);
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
const developmentModerate = developmentFindings.filter(item => item.severity === 'moderate');
const highEvaluations = developmentHigh.map(finding => ({
  finding,
  evaluation:evaluateTemporaryException({ finding, review, lock, pkg, productionCounts, now:new Date() })
}));
const reviewedHigh = highEvaluations.filter(item => item.evaluation.accepted);
const unreviewedHigh = highEvaluations.filter(item => !item.evaluation.accepted);
const lockfileSha256 = crypto.createHash('sha256').update(fs.readFileSync(path.resolve('package-lock.json'))).digest('hex');

const summary = {
  schemaVersion:2,
  release:pkg.version,
  generatedAt:new Date().toISOString(),
  toolchain:{node:process.version,npm:process.env.npm_config_user_agent||null,lockfileSha256},
  policy:review.policy,
  production:{
    command:'npm audit --omit=dev --audit-level=high',
    output:path.basename(productionOutput),
    counts:productionCounts,
    hardBlockers:productionBlockers
  },
  development:{
    command:'npm audit --audit-level=moderate',
    output:path.basename(developmentOutput),
    counts:developmentCounts,
    criticalBlockers:developmentCritical,
    reviewedHigh:reviewedHigh.map(({ finding, evaluation }) => ({ ...finding, review:evaluation.entry, installedVersions:evaluation.installedVersions })),
    unreviewedHigh:unreviewedHigh.map(({ finding, evaluation }) => ({ ...finding, rejectionReasons:evaluation.reasons })),
    reportedModerate:developmentModerate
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
  const details = unreviewedHigh.map(({ finding, evaluation }) => `${finding.package} (${evaluation.reasons.join(', ')})`).join('; ');
  console.error(`Releasegate geblokkeerd: development/build high findings zonder geldige, nauw begrensde review: ${details}`);
  process.exit(1);
}
if (reviewedHigh.length > 0) {
  console.warn(`Tijdelijk beoordeelde development/build high findings: ${reviewedHigh.map(item => `${item.finding.package}@${item.evaluation.installedVersions.join('+')}`).join(', ')}`);
}
if (developmentModerate.length > 0) {
  console.warn(`Development/build moderate findings zijn report-only en blijven volledig in evidence/SBOM zichtbaar: ${developmentModerate.map(item => item.package).join(', ')}`);
}
