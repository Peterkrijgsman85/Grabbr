'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  RecoveryBudget,
  RuntimeIncidentStore,
  StartupSentinel,
  rendererRecoveryPlan,
  safeDetails
} = require('../src/runtime-health.js');

function temporaryDirectory() { return fs.mkdtempSync(path.join(os.tmpdir(), 'grabbr-runtime-health-')); }

test('renderer recovery kiest alleen bekende crashredenen en een veilig vensterplan', () => {
  assert.deepEqual(rendererRecoveryPlan('annotation', { reason:'crashed' }), { recoverable:true, reason:'crashed', strategy:'restore-project' });
  assert.deepEqual(rendererRecoveryPlan('home', { reason:'oom' }), { recoverable:true, reason:'oom', strategy:'recreate-window' });
  assert.deepEqual(rendererRecoveryPlan('overlay', { reason:'killed' }), { recoverable:true, reason:'killed', strategy:'cancel-capture' });
  assert.equal(rendererRecoveryPlan('home', { reason:'clean-exit' }).recoverable, false);
});

test('recovery budget voorkomt oneindige crash-herstartlussen en herstelt na het tijdvenster', () => {
  let now = 1000;
  const budget = new RecoveryBudget({ maximum:2, windowMs:1000, now:()=>now });
  assert.equal(budget.allow('annotation'), true);
  assert.equal(budget.allow('annotation'), true);
  assert.equal(budget.allow('annotation'), false);
  assert.equal(budget.allow('home'), true);
  now = 2101;
  assert.equal(budget.allow('annotation'), true);
});

test('startup sentinel detecteert een niet schoon afgesloten vorige sessie en schrijft atomisch', () => {
  const directory = temporaryDirectory();
  const filePath = path.join(directory, 'state.json');
  const first = new StartupSentinel(filePath, { sessionId:'one', now:()=>new Date('2026-12-05T19:00:00Z') });
  assert.equal(first.begin({ version:'1.0.0' }), null);
  first.markReady({ version:'1.0.0' });
  const second = new StartupSentinel(filePath, { sessionId:'two', now:()=>new Date('2026-12-05T19:01:00Z') });
  const previous = second.begin({ version:'1.0.0' });
  assert.equal(previous.status, 'ready');
  assert.equal(JSON.parse(fs.readFileSync(filePath, 'utf8')).status, 'starting');
  assert.deepEqual(fs.readdirSync(directory), ['state.json']);
  second.markClean();
  assert.equal(JSON.parse(fs.readFileSync(filePath, 'utf8')).status, 'clean-exit');
  fs.rmSync(directory, { recursive:true, force:true });
});

test('incident store begrenst velden en roteert zonder de app te laten groeien', () => {
  const directory = temporaryDirectory();
  const filePath = path.join(directory, 'incidents.jsonl');
  const store = new RuntimeIncidentStore(filePath, { maximumBytes:16 * 1024, now:()=>new Date('2026-12-05T19:00:00Z') });
  for (let index = 0; index < 120; index += 1) store.append('renderer-gone', { index, message:'x'.repeat(500) });
  assert.ok(fs.statSync(filePath).size <= 16 * 1024);
  assert.ok(fs.existsSync(`${filePath}.previous`));
  const last = JSON.parse(fs.readFileSync(filePath, 'utf8').trim().split('\n').at(-1));
  assert.equal(last.type, 'renderer-gone');
  assert.equal(last.details.index, 119);
  assert.equal(safeDetails({ password:'secret', nested:{ value:'ok' } }).nested.value, 'ok');
  fs.rmSync(directory, { recursive:true, force:true });
});

test('main koppelt crashdiagnostiek, startup-sentinel en begrensd herstel aan vensters', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(main, /attachWindowReliability\(/);
  assert.match(main, /render-process-gone/);
  assert.match(main, /rendererRecoveryPlan/);
  assert.match(main, /runtimeSentinel\.begin/);
  assert.match(main, /runtimeSentinel\.markReady/);
  assert.match(main, /runtimeSentinel\.markClean/);
  assert.match(main, /uncaughtExceptionMonitor/);
});
