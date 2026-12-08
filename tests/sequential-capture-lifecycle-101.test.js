const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateIpcArgs } = require('../src/ipc-security.js');
const { SceneReplacementQueue } = require('../src/scene-replacement-queue.js');
const { WindowRegistry, selectReusableWindow } = require('../src/window-registry.js');

const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const renderer = fs.readFileSync(path.join(root, 'src', 'renderer.js'), 'utf8');

function editorWindow(id) {
  const loaded = [];
  const win = { id, hidden: false, destroyed: false, isDestroyed() { return this.destroyed; } };
  win.queue = new SceneReplacementQueue(async payload => {
    loaded.push(payload.captureType);
    validateIpcArgs('annotation:update-context', [{ historyId: `${payload.captureType}-${loaded.length}`, projectPath: null }]);
    return payload.captureType;
  });
  return { win, loaded };
}

test('opeenvolgende gebieds- en venstercaptures laden in hetzelfde bestaande editorvenster', async () => {
  const registry = new WindowRegistry();
  const editor = editorWindow(1);
  registry.add(editor.win);

  for (const captureType of ['region', 'window', 'region', 'window']) {
    const target = selectReusableWindow({ registry, requester: editor.win, lastActive: editor.win });
    assert.equal(target, editor.win);
    await target.queue.enqueue({ captureType });
  }

  assert.deepEqual(editor.loaded, ['region', 'window', 'region', 'window']);
});

test('een verborgen maar hergebruikt editorvenster blijft na sluiten bruikbaar voor een volgende capture', async () => {
  const registry = new WindowRegistry();
  const editor = editorWindow(2);
  registry.add(editor.win);
  await editor.win.queue.enqueue({ captureType: 'region' });

  editor.win.hidden = true;
  const target = selectReusableWindow({ registry, lastActive: editor.win });
  assert.equal(target, editor.win, 'macOS close/hide houdt het gepromoveerde editorvenster in de registry');
  await target.queue.enqueue({ captureType: 'window' });

  assert.deepEqual(editor.loaded, ['region', 'window']);
});

test('na werkelijk sluiten opent de volgende capture in een schoon editorvenster', async () => {
  const registry = new WindowRegistry();
  const first = editorWindow(3);
  registry.add(first.win);
  await first.win.queue.enqueue({ captureType: 'window' });
  first.win.destroyed = true;
  registry.remove(first.win);

  const second = editorWindow(4);
  registry.add(second.win);
  const target = selectReusableWindow({ registry, requester: second.win, lastActive: first.win });
  await target.queue.enqueue({ captureType: 'region' });

  assert.equal(target, second.win);
  assert.deepEqual(first.loaded, ['window']);
  assert.deepEqual(second.loaded, ['region']);
});

test('een mislukte editor-nevenstap vergiftigt de laadqueue niet voor de volgende screenshot', async () => {
  const attempts = [];
  const queue = new SceneReplacementQueue(async payload => {
    attempts.push(payload.name);
    if (payload.fail) throw new Error('context update failed');
    return payload.name;
  });

  await assert.rejects(queue.enqueue({ name: 'eerste', fail: true }), /context update failed/);
  assert.equal(await queue.enqueue({ name: 'tweede', fail: false }), 'tweede');
  assert.deepEqual(attempts, ['eerste', 'tweede']);
});

test('gebieds- en vensterflow leveren beide via dezelfde annotatie- en herstelroute', () => {
  const regionStart = main.indexOf("ipcMain.on('region:complete'");
  const regionEnd = main.indexOf("ipcMain.on('region:cancel'", regionStart);
  assert.match(main.slice(regionStart, regionEnd), /openAnnotationPayload\(/);
  assert.match(renderer, /const result = await window\.grabbr\.openAnnotation\(/);
  assert.match(renderer, /function queueSceneReplacement\(payload\)\{return sceneReplacements\.enqueue\(payload\);\}/);
  assert.doesNotMatch(renderer, /sceneSwitchChain=sceneSwitchChain\.then/);
});