'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');
const pkg = require('../package.json');
const lock = require('../package-lock.json');

function fail(message) {
  console.error(`Lockfilecontrole mislukt: ${message}`);
  process.exit(1);
}

if (lock.lockfileVersion !== 3 || lock.name !== pkg.name || lock.version !== pkg.version) fail('rootmetadata of lockfileVersion wijkt af van package.json.');
if (!/^npm@11\./.test(pkg.packageManager || '') || pkg.engines?.node !== '>=26 <27' || pkg.engines?.npm !== '>=11 <12') fail('de vastgelegde Node/npm-toolchain is ongeldig.');
if (Number(process.versions.node.split('.')[0]) !== 26) fail(`Node ${process.versions.node} wijkt af van de vereiste Node 26.`);
const npmAgent = String(process.env.npm_config_user_agent || '');
if (npmAgent && !/^npm\/11\./.test(npmAgent)) fail(`npm user-agent wijkt af van de vereiste npm 11: ${npmAgent}`);
const root = lock.packages?.[''];
if (!root || root.name !== pkg.name || root.version !== pkg.version) fail('rootpackage ontbreekt of heeft een afwijkende versie.');
if (JSON.stringify(root.dependencies || {}) !== JSON.stringify(pkg.dependencies || {})) fail('productiondependencies wijken af van package.json.');
if (JSON.stringify(root.devDependencies || {}) !== JSON.stringify(pkg.devDependencies || {})) fail('developmentdependencies wijken af van package.json.');
if (JSON.stringify(root.engines || {}) !== JSON.stringify(pkg.engines || {})) fail('engines wijken af van package.json.');
const entries = Object.entries(lock.packages || {});
if (entries.length <= 50) fail('de exacte dependencyboom ontbreekt.');
for (const [location, metadata] of entries) {
  if (!location) continue;
  if (!location.startsWith('node_modules/')) fail(`onverwachte packagelocatie: ${location}`);
  if (!metadata || typeof metadata.version !== 'string' || !metadata.version) fail(`versie ontbreekt voor ${location}`);
  if (metadata.resolved && !/^https:\/\/registry\.npmjs\.org\//.test(metadata.resolved)) fail(`niet-toegestane dependencybron voor ${location}`);
  if (metadata.resolved && !/^[a-z0-9+/=:-]+$/i.test(String(metadata.integrity || ''))) fail(`integriteit ontbreekt voor ${location}`);
}
const lockBytes = fs.readFileSync(require.resolve('../package-lock.json'));
console.log(`Lockfile geldig: ${entries.length} package entries; SHA-256 ${crypto.createHash('sha256').update(lockBytes).digest('hex')}`);
