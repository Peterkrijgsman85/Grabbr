'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
const review = require('../security/dependency-audit-review.json');
const failures = [];
const warnings = [];
const checks = [];

function check(name, condition, detail) {
  checks.push({ name, ok:Boolean(condition), detail });
  if (!condition) failures.push(`${name}: ${detail}`);
}

function command(commandName, args) {
  return spawnSync(commandName, args, { cwd:root, encoding:'utf8' });
}

const versionPattern = /^\d+\.\d+\.\d+$/;
check('stable-version', versionPattern.test(pkg.version), `package.json bevat geen stabiele semver: ${pkg.version}`);
check('lock-version', lock.version === pkg.version && lock.packages?.['']?.version === pkg.version, 'package-lock.json hoort niet exact bij package.json.');
check('complete-lockfile', Object.keys(lock.packages || {}).length > 50, `package-lock.json bevat slechts ${Object.keys(lock.packages || {}).length} package entries; voer eerst de Node 26-validatiehelper uit.`);
check('exact-electron', /^\d+\.\d+\.\d+$/.test(pkg.devDependencies?.electron || ''), 'Electron moet exact zijn gepind.');
check('exact-builder', /^\d+\.\d+\.\d+$/.test(pkg.devDependencies?.['electron-builder'] || ''), 'electron-builder moet exact zijn gepind.');
check('review-release', review.release === pkg.version && review.schemaVersion === 2, 'De dependencyreview hoort niet bij deze release.');

const nodeMajor = Number(process.versions.node.split('.')[0]);
check('node-lts', nodeMajor === 26, `Node.js 26 is vereist; actief is ${process.version}.`);
const npmResult = command(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['--version']);
const npmVersion = String(npmResult.stdout || '').trim();
check('npm-major', npmResult.status === 0 && Number(npmVersion.split('.')[0]) === 11, `npm 11 is vereist; actief is ${npmVersion || 'onbekend'}.`);

for (const file of [
  'README.md', 'LICENSE', 'CHANGELOG.md', 'RELEASE.md', 'NATIVE-RELEASE-CHECKLIST.md',
  '.github/workflows/ci.yml', '.github/workflows/prepare-release.yml', '.github/workflows/release.yml'
]) check(`required:${file}`, fs.existsSync(path.join(root, file)), `${file} ontbreekt.`);

const obsoletePatterns = [
  /^DEVELOPMENT-READINESS-/i,
  /^GITHUB-UPLOAD-MANIFEST-/i,
  /^FINAL-READINESS-/i
];
const obsolete = fs.readdirSync(root).filter(name => obsoletePatterns.some(pattern => pattern.test(name)));
check('no-handoff-documents', obsolete.length === 0, `Verwijder interne overdrachtsdocumenten: ${obsolete.join(', ')}`);

const publicDocuments = ['README.md','ARCHITECTURE.md','BUILDING.md','CHANGELOG.md','CONTRIBUTING.md','RELEASE.md','TROUBLESHOOTING.md','NATIVE-RELEASE-CHECKLIST.md','GITHUB-BRANCH-PROTECTION.md'];
const staleReferences = [];
for (const file of publicDocuments) {
  const filePath = path.join(root, file);
  if (!fs.existsSync(filePath)) continue;
  const source = fs.readFileSync(filePath, 'utf8');
  const matches = source.match(/\b0\.\d+\.\d+\b|development-source|pre-?release\b/gi) || [];
  if (matches.length) staleReferences.push(`${file}: ${[...new Set(matches)].join(', ')}`);
}
check('public-docs-current', staleReferences.length === 0, `Publieke documentatie bevat oude ontwikkelreleaseverwijzingen: ${staleReferences.join('; ')}`);

const generatedDirectories = ['release','release-development','release-test','release-evidence','local-macos-build','dist','smoke-results'];
const git = command('git', ['rev-parse', '--is-inside-work-tree']);
if (git.status === 0 && String(git.stdout).trim() === 'true') {
  const tracked = command('git', ['ls-files', '--', ...generatedDirectories]);
  const trackedGenerated = String(tracked.stdout || '').trim().split(/\r?\n/).filter(Boolean);
  check('no-tracked-build-output', trackedGenerated.length === 0, `Gegenereerde output is getrackt: ${trackedGenerated.join(', ')}`);

  if (process.env.REQUIRE_CLEAN_WORKTREE === '1') {
    const status = command('git', ['status', '--porcelain']);
    check('clean-worktree', status.status === 0 && !String(status.stdout).trim(), 'De worktree bevat niet-gecommitte wijzigingen.');
  }
  if (process.env.EXPECTED_COMMIT) {
    const head = command('git', ['rev-parse', 'HEAD']);
    check('expected-commit', head.status === 0 && String(head.stdout).trim() === process.env.EXPECTED_COMMIT, 'HEAD wijkt af van de bevestigde commit-SHA.');
  }
} else if (process.env.REQUIRE_GIT === '1') {
  failures.push('git-context: een Git-worktree is verplicht voor deze releasegate.');
} else {
  warnings.push('Geen Git-worktree gevonden; branch-, commit- en tracked-filecontroles zijn lokaal overgeslagen.');
}

const temporaryExceptions = (review.findings || []).filter(item => item.decision === 'temporary-exception');
for (const item of temporaryExceptions) {
  const expiry = Date.parse(item.validUntil || '');
  check(`security-review:${item.package}`, Number.isFinite(expiry) && expiry > Date.now(), `De tijdelijke review voor ${item.package} is verlopen of ongeldig.`);
}
if (temporaryExceptions.length && process.env.REQUIRE_SECURITY_APPROVAL === '1') {
  check(
    'explicit-security-approval',
    process.env.GRABBR_SECURITY_APPROVAL === 'I_ACCEPT_REVIEWED_BUILD_TOOLING_RISK',
    'Een geldige tijdelijke buildtoolingreview vereist de exacte bewuste goedkeuring.'
  );
} else if (temporaryExceptions.length) {
  warnings.push(`${temporaryExceptions.length} tijdelijke securityreview(s) aanwezig; de Prepare Release-workflow vereist expliciete goedkeuring.`);
}

const report = {
  schemaVersion:1,
  release:pkg.version,
  generatedAt:new Date().toISOString(),
  commit:process.env.EXPECTED_COMMIT || null,
  result:failures.length ? 'BLOCKED' : 'READY_FOR_RELEASE_SOURCE_GATES',
  checks,
  warnings,
  failures
};
const output = process.env.RELEASE_READINESS_OUTPUT;
if (output) {
  const resolved = path.resolve(output);
  fs.mkdirSync(path.dirname(resolved), { recursive:true });
  fs.writeFileSync(resolved, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
}

for (const item of checks) console.log(`${item.ok ? 'PASS' : 'FAIL'} ${item.name}`);
for (const warning of warnings) console.warn(`WARN ${warning}`);
if (failures.length) {
  console.error(`BLOCKED (${failures.length}):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('READY FOR RELEASE — source gates passed.');
