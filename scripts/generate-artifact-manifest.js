'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const [directoryArgument, version] = process.argv.slice(2);
if (!directoryArgument || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version || '')) {
  console.error('Gebruik: node scripts/generate-artifact-manifest.js <artifactmap> <versie>');
  process.exit(1);
}
const directory = path.resolve(directoryArgument);
const expected = [
  `Grabbr-${version}-macOS-arm64.zip`,
  `Grabbr-${version}-macOS-arm64.dmg`,
  `Grabbr-${version}-Windows-x64-Setup.exe`,
  `Grabbr-${version}-Windows-x64-Portable.exe`,
  `Grabbr-${version}-npm-audit-production.json`,
  `Grabbr-${version}-npm-audit-development.json`,
  `Grabbr-${version}-dependency-audit-summary.json`,
  `Grabbr-${version}-CycloneDX.json`
];
const artifacts = expected.map(name => {
  const file = path.join(directory, name);
  const stats = fs.statSync(file);
  if (!stats.isFile() || stats.size < 1) throw new Error(`Release-artifact ontbreekt of is leeg: ${name}`);
  return {
    name,
    bytes: stats.size,
    sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  };
});
const manifest = {
  schemaVersion: 2,
  release: version,
  generatedAt: new Date().toISOString(),
  algorithm: 'SHA-256',
  source: {
    commit: process.env.SOURCE_COMMIT || process.env.GITHUB_SHA || null,
    repository: process.env.GITHUB_REPOSITORY || null,
    workflowRun: process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : null
  },
  artifacts
};
const output = path.join(directory, `Grabbr-${version}-artifact-manifest.json`);
fs.writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
console.log(`Artifactmanifest geschreven: ${output}`);
