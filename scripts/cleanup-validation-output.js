'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ALWAYS_CLEAN = Object.freeze(['node_modules']);
const CLEAN_IF_CREATED = Object.freeze([
  'smoke-results',
  'release-test',
  'release-development',
  'local-macos-build',
  'release',
  'dist'
]);
const ALLOWED = new Set([...ALWAYS_CLEAN, ...CLEAN_IF_CREATED]);

function assertSourceRoot(root) {
  const resolved = path.resolve(root);
  for (const required of ['package.json', 'package-lock.json']) {
    if (!fs.statSync(path.join(resolved, required), { throwIfNoEntry:false })?.isFile()) {
      throw new Error(`Ongeldige Grabbr-bronmap: ${required} ontbreekt.`);
    }
  }
  return resolved;
}

function directoryState(root) {
  const resolved = assertSourceRoot(root);
  return {
    schemaVersion:1,
    root:resolved,
    directories:Object.fromEntries([...ALLOWED].map(name => [name, fs.existsSync(path.join(resolved, name))]))
  };
}

function writeSnapshot(statePath, root) {
  const state = directoryState(root);
  fs.mkdirSync(path.dirname(path.resolve(statePath)), { recursive:true });
  fs.writeFileSync(path.resolve(statePath), `${JSON.stringify(state, null, 2)}\n`, { encoding:'utf8', flag:'wx' });
  return state;
}

function loadSnapshot(statePath, root) {
  const resolvedRoot = assertSourceRoot(root);
  const state = JSON.parse(fs.readFileSync(path.resolve(statePath), 'utf8'));
  if (state.schemaVersion !== 1 || path.resolve(state.root) !== resolvedRoot || !state.directories) {
    throw new Error('Validatie-cleanupstate hoort niet bij deze bronmap.');
  }
  return { state, root:resolvedRoot };
}

function safeGeneratedPath(root, name) {
  if (!ALLOWED.has(name)) throw new Error(`Cleanup-pad is niet toegestaan: ${name}`);
  const candidate = path.resolve(root, name);
  if (path.dirname(candidate) !== root) throw new Error(`Cleanup-pad valt buiten de bronmap: ${name}`);
  return candidate;
}

function cleanupFromSnapshot(statePath, root) {
  const loaded = loadSnapshot(statePath, root);
  const removed = [];
  const preserved = [];
  const absent = [];
  for (const name of ALLOWED) {
    const candidate = safeGeneratedPath(loaded.root, name);
    if (!fs.existsSync(candidate)) { absent.push(name); continue; }
    const createdByRun = loaded.state.directories[name] === false;
    if (ALWAYS_CLEAN.includes(name) || createdByRun) {
      fs.rmSync(candidate, { recursive:true, force:true, maxRetries:3, retryDelay:100 });
      if (fs.existsSync(candidate)) throw new Error(`Gegenereerde map kon niet worden verwijderd: ${name}`);
      removed.push(name);
    } else {
      preserved.push(name);
    }
  }
  return { removed, preserved, absent };
}

function printResult(result) {
  console.log('Opgeruimde gegenereerde mappen:');
  if (result.removed.length) for (const name of result.removed) console.log(`  - ${name}/`);
  else console.log('  - geen (waren al afwezig)');
  if (result.preserved.length) {
    console.log('Behouden omdat ze al vóór deze validatierun bestonden:');
    for (const name of result.preserved) console.log(`  - ${name}/`);
  }
  console.log('package-lock.json, release-evidence/ en bronbestanden zijn behouden.');
  console.log('De bronmap is klaar voor GitHub-upload.');
}

function main(argv) {
  const [mode, statePath, root] = argv;
  if (!['snapshot','cleanup'].includes(mode) || !statePath || !root) {
    throw new Error('Gebruik: cleanup-validation-output.js <snapshot|cleanup> <state.json> <bronmap>');
  }
  if (mode === 'snapshot') writeSnapshot(statePath, root);
  else printResult(cleanupFromSnapshot(statePath, root));
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(`Validatie-cleanup mislukt: ${error.message}`); process.exit(1); }
}

module.exports = {
  ALWAYS_CLEAN,
  CLEAN_IF_CREATED,
  directoryState,
  writeSnapshot,
  cleanupFromSnapshot,
  safeGeneratedPath
};
