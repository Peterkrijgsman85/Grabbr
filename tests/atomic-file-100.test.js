'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { atomicWriteFile, atomicWriteJsonSync } = require('../src/atomic-file.js');

function temporaryDirectory() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'grabbr-atomic-file-'));
}

test('asynchrone projectwrite vervangt het doel pas na een volledige gesynchroniseerde tempwrite', async () => {
  const directory = temporaryDirectory();
  const target = path.join(directory, 'project.grabbr');
  fs.writeFileSync(target, 'old');
  await atomicWriteFile(target, Buffer.from('new-complete-project'));
  assert.equal(fs.readFileSync(target, 'utf8'), 'new-complete-project');
  assert.deepEqual(fs.readdirSync(directory), ['project.grabbr']);
  fs.rmSync(directory, { recursive:true, force:true });
});

test('mislukte rename bewaart het bestaande bestand en ruimt de tijdelijke write op', async () => {
  const directory = temporaryDirectory();
  const target = path.join(directory, 'settings.json');
  fs.writeFileSync(target, 'trusted');
  const fsImpl = Object.create(fs.promises);
  fsImpl.rename = async () => { throw new Error('simulated rename failure'); };
  await assert.rejects(atomicWriteFile(target, 'untrusted', { fsImpl }), /simulated rename failure/);
  assert.equal(fs.readFileSync(target, 'utf8'), 'trusted');
  assert.deepEqual(fs.readdirSync(directory), ['settings.json']);
  fs.rmSync(directory, { recursive:true, force:true });
});

test('schijfvol-fout tijdens schrijven bewaart het bestaande project en ruimt de tempfile op', async () => {
  const directory = temporaryDirectory();
  const target = path.join(directory, 'project.grabbr');
  fs.writeFileSync(target, 'last-known-good');
  const fsImpl = Object.create(fs.promises);
  fsImpl.open = async (...args) => {
    const handle = await fs.promises.open(...args);
    return {
      writeFile:async () => { const error = new Error('simulated disk full'); error.code = 'ENOSPC'; throw error; },
      sync:() => handle.sync(),
      close:() => handle.close()
    };
  };
  await assert.rejects(atomicWriteFile(target, 'incomplete', { fsImpl }), error => error.code === 'ENOSPC');
  assert.equal(fs.readFileSync(target, 'utf8'), 'last-known-good');
  assert.deepEqual(fs.readdirSync(directory), ['project.grabbr']);
  fs.rmSync(directory, { recursive:true, force:true });
});

test('gelijktijdige writes leveren altijd één compleet bestand zonder tijdelijke resten', async () => {
  const directory = temporaryDirectory();
  const target = path.join(directory, 'project.grabbr');
  const payloads = Array.from({ length:12 }, (_, index) => `complete-payload-${index}-${'x'.repeat(index * 17)}`);
  await Promise.all(payloads.map(payload => atomicWriteFile(target, payload)));
  assert.ok(payloads.includes(fs.readFileSync(target, 'utf8')));
  assert.deepEqual(fs.readdirSync(directory), ['project.grabbr']);
  fs.rmSync(directory, { recursive:true, force:true });
});

test('synchrone sentinelwrite is atomisch, privé en laat geen tijdelijke bestanden achter', () => {
  const directory = temporaryDirectory();
  const target = path.join(directory, 'session-state.json');
  atomicWriteJsonSync(target, { status:'ready' });
  assert.deepEqual(JSON.parse(fs.readFileSync(target, 'utf8')), { status:'ready' });
  if (process.platform !== 'win32') assert.equal(fs.statSync(target).mode & 0o777, 0o600);
  assert.deepEqual(fs.readdirSync(directory), ['session-state.json']);
  fs.rmSync(directory, { recursive:true, force:true });
});
