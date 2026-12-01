'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const pkg = require('../package.json');
const lock = require('../package-lock.json');

if (Object.keys(lock.packages || {}).length <= 50) {
  console.error('SBOM geblokkeerd: package-lock.json bevat geen volledige dependencyboom.');
  process.exit(1);
}

const output = path.resolve(process.env.SBOM_OUTPUT || path.join('release-evidence', `Grabbr-${pkg.version}-CycloneDX.json`));
fs.mkdirSync(path.dirname(output), { recursive:true });
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const result = spawnSync(npm, ['sbom', '--sbom-format', 'cyclonedx'], { encoding:'utf8', maxBuffer:64 * 1024 * 1024 });
if (result.error) { console.error(result.error.message); process.exit(1); }
if (result.status !== 0) { console.error(String(result.stderr || result.stdout || 'npm sbom is mislukt.').trim()); process.exit(result.status || 1); }
let sbom;
try { sbom = JSON.parse(result.stdout); }
catch (error) { console.error(`CycloneDX-output is ongeldig: ${error.message}`); process.exit(1); }
if (sbom.bomFormat !== 'CycloneDX' || !Array.isArray(sbom.components) || !sbom.metadata?.component) {
  console.error('CycloneDX-SBOM mist verplichte metadata of componenten.');
  process.exit(1);
}
fs.writeFileSync(output, `${JSON.stringify(sbom, null, 2)}\n`, 'utf8');
console.log(`CycloneDX-SBOM geschreven: ${output} (${sbom.components.length} componenten)`);
