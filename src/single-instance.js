'use strict';

function acquireSingleInstance(app, focusExisting) {
  if (!app || typeof app.requestSingleInstanceLock !== 'function') throw new TypeError('Electron app ontbreekt.');
  const acquired = app.requestSingleInstanceLock();
  let pending = null;
  if (!acquired) {
    app.quit();
    return { acquired: false, consumePending: () => null };
  }
  app.on('second-instance', (_event, argv = []) => {
    const projectPath = argv.find(value => typeof value === 'string' && value.toLowerCase().endsWith('.grabbr')) || null;
    if (!app.isReady()) { pending = { argv, projectPath }; return; }
    focusExisting({ argv, projectPath });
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
