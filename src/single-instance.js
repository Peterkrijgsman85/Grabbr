'use strict';

const { findOpenablePath, openableFileKind } = require('./image-file.js');

function acquireSingleInstance(app, focusExisting) {
  if (!app || typeof app.requestSingleInstanceLock !== 'function') throw new TypeError('Electron app ontbreekt.');
  const acquired = app.requestSingleInstanceLock();
  let pending = null;
  if (!acquired) {
    app.quit();
    return { acquired: false, consumePending: () => null };
  }
  app.on('second-instance', (_event, argv = []) => {
    const filePath = findOpenablePath(argv);
    const projectPath = openableFileKind(filePath) === 'project' ? filePath : null;
    const details = { argv, filePath, projectPath };
    if (!app.isReady()) { pending = details; return; }
    focusExisting(details);
  });
  return {
    acquired: true,
    consumePending() { const value = pending; pending = null; return value; }
  };
}

function focusWindow(win) {
  if (!win || win.isDestroyed?.()) return false;
  if (win.isMinimized?.()) win.restore();
  win.show?.();
  win.focus?.();
  return true;
}

module.exports = { acquireSingleInstance, focusWindow };
