'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { findProjectWindow, focusProjectWindow } = require('../src/project-session.js');

function fakeWindow(id, webContentsId, destroyed = false) {
  const calls = [];
  return {
    id,
    webContents:{ id:webContentsId },
    isDestroyed:() => destroyed,
    isMinimized:() => true,
    restore:() => calls.push('restore'),
    show:() => calls.push('show'),
    focus:() => calls.push('focus'),
    calls
  };
}

test('een al geopend project krijgt één schrijvende venstersessie', () => {
  const first = fakeWindow(1, 101);
  const second = fakeWindow(2, 202);
  const registry = { values:() => [first, second] };
  const contexts = new Map([
    [101, { projectPath:path.join('/tmp', 'project.grabbr') }],
    [202, { projectPath:path.join('/tmp', 'ander.grabbr') }]
  ]);
  assert.equal(findProjectWindow(registry, contexts, path.join('/tmp', '.', 'project.grabbr')), first);
  assert.equal(findProjectWindow(registry, contexts, path.join('/tmp', 'nieuw.grabbr')), null);
});

test('een bestaande projectsessie wordt hersteld en gefocust in plaats van dubbel geopend', () => {
  const window = fakeWindow(1, 101);
  assert.equal(focusProjectWindow(window), true);
  assert.deepEqual(window.calls, ['restore', 'show', 'focus']);
  assert.equal(focusProjectWindow(fakeWindow(2, 202, true)), false);
});
