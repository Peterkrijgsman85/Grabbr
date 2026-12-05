'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const [directoryArgument, version] = process.argv.slice(2);
if (!directoryArgument || !/^\d+\.\d+\.\d+$/.test(version || '')) {
  console.error('Gebruik: node scripts/verify-release-artifacts.js <artifactmap> <versie>');
  process.exit(1);
}

const directory = path.resolve(directoryArgument);
const baseNames = [
  `Grabbr-${version}-macOS-arm64.zip`,
  `Grabbr-${version}-macOS-arm64.dmg`,
  `Grabbr-${version}-Windows-x64-Setup.exe`,
  `Grabbr-${version}-Windows-x64-Portable.exe`,
  `Grabbr-${version}-npm-audit-production.json`,
  `Grabbr-${version}-npm-audit-development.json`,
  `Grabbr-${version}-dependency-audit-summary.json`,
  `Grabbr-${version}-CycloneDX.json`
];
const manifestName = `Grabbr-${version}-artifact-manifest.json`;
const checksumName = `Grabbr-${version}-SHA256SUMS.txt`;
const expected = [...baseNames, manifestName, checksumName].sort();
const actual = fs.readdirSync(directory, { withFileTypes:true })
  .filter(entry => entry.isFile())
  .map(entry => entry.name)
  .sort();
if (JSON.stringify(actual) !== JSON.stringify(expected)) {
  throw new Error(`Artifactset is niet exact. Verwacht: ${expected.join(', ')}. Gevonden: ${actual.join(', ')}`);
}

function sha256(fileName) {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(directory, fileName))).digest('hex');
}

const manifest = JSON.parse(fs.readFileSync(path.join(directory, manifestName), 'utf8'));
if (manifest.schemaVersion !== 2 || manifest.release !== version || manifest.algorithm !== 'SHA-256') {
  throw new Error('Artifactmanifest heeft een onjuist schema, release of algoritme.');
}
const manifestNames = manifest.artifacts.map(item => item.name).sort();
if (JSON.stringify(manifestNames) !== JSON.stringify([...baseNames].sort())) throw new Error('Artifactmanifest bevat niet exact de acht basisartifacts.');
for (const item of manifest.artifacts) {
  const stats = fs.statSync(path.join(directory, item.name));
  if (!stats.isFile() || stats.size !== item.bytes || sha256(item.name) !== item.sha256) throw new Error(`Artifactmanifest klopt niet voor ${item.name}.`);
}

const checksumLines = fs.readFileSync(path.join(directory, checksumName), 'utf8').trim().split(/\r?\n/).filter(Boolean);
const checksums = new Map();
for (const line of checksumLines) {
  const match = line.match(/^([0-9a-f]{64})  ([^/\\]+)$/);
  if (!match || checksums.has(match[2])) throw new Error(`Ongeldige of dubbele checksumregel: ${line}`);
  checksums.set(match[2], match[1]);
}
const checksumTargets = [...baseNames, manifestName].sort();
if (JSON.stringify([...checksums.keys()].sort()) !== JSON.stringify(checksumTargets)) throw new Error('SHA256SUMS bevat niet exact de verwachte artifacts.');
for (const [name, digest] of checksums) if (sha256(name) !== digest) throw new Error(`SHA-256 mismatch voor ${name}.`);

const summary = JSON.parse(fs.readFileSync(path.join(directory, `Grabbr-${version}-dependency-audit-summary.json`), 'utf8'));
if (summary.release !== version || summary.result !== 'pass') throw new Error('Dependency-auditsamenvatting is niet groen voor deze release.');
const production = JSON.parse(fs.readFileSync(path.join(directory, `Grabbr-${version}-npm-audit-production.json`), 'utf8'));
if (Number(production.metadata?.vulnerabilities?.total) !== 0) throw new Error('Productionaudit bevat kwetsbaarheden.');
const sbom = JSON.parse(fs.readFileSync(path.join(directory, `Grabbr-${version}-CycloneDX.json`), 'utf8'));
if (sbom.bomFormat !== 'CycloneDX' || !Array.isArray(sbom.components) || !sbom.components.length) throw new Error('CycloneDX-SBOM is ongeldig of leeg.');

console.log(`Release-artifactset geverifieerd: ${expected.length} bestanden, SHA-256 en security-evidence geldig.`);
