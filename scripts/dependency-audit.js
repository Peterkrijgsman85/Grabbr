'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const pkg = require('../package.json');
const lock = require('../package-lock.json');

if (Object.keys(lock.packages || {}).length <= 50) {
  console.error('Dependency-audit geblokkeerd: package-lock.json bevat geen volledige dependencyboom.');
  process.exit(1);
}

const output = path.resolve(process.env.AUDIT_OUTPUT || path.join('release-evidence', `Grabbr-${pkg.version}-npm-audit.json`));
fs.mkdirSync(path.dirname(output), { recursive:true });
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const result = spawnSync(npm, ['audit', '--json'], { encoding:'utf8', maxBuffer:32 * 1024 * 1024 });
const raw = String(result.stdout || '').trim();
if (!raw) {
  console.error(String(result.stderr || 'npm audit leverde geen JSON-resultaat.').trim());
  process.exit(1);
}
let report;
try { report = JSON.parse(raw); }
catch (error) { console.error(`npm audit JSON is ongeldig: ${error.message}`); process.exit(1); }
fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
if (report.error || !report.metadata?.vulnerabilities) {
  console.error(report.error?.summary || report.error?.detail || 'npm audit kon de dependencyboom niet beoordelen.');
  process.exit(1);
}
const vulnerabilities = report.metadata.vulnerabilities;
const blocking = Number(vulnerabilities.high || 0) + Number(vulnerabilities.critical || 0);
console.log(`Dependency-audit geschreven: ${output}`);
console.log(`Vulnerabilities: low=${vulnerabilities.low || 0}, moderate=${vulnerabilities.moderate || 0}, high=${vulnerabilities.high || 0}, critical=${vulnerabilities.critical || 0}`);
if (blocking > 0) {
  console.error('Releasegate geblokkeerd door high/critical dependency-vulnerabilities.');
  process.exit(1);
}
if (result.error) { console.error(result.error.message); process.exit(1); }
