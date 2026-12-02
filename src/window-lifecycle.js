'use strict';

class WindowLifecyclePolicy {
  constructor(options = {}) {
    this.suppressDurationMs = options.suppressDurationMs || 1200;
    this.suppressActivateUntil = 0;
  }

  markProgrammaticAnnotationClose(now = Date.now()) {
    this.suppressActivateUntil = now + this.suppressDurationMs;
  }

  markBackgroundStart(now = Date.now()) {
    this.suppressActivateUntil = Math.max(this.suppressActivateUntil, now + this.suppressDurationMs);
  }

  shouldHandleActivate(now = Date.now()) {
    return now >= this.suppressActivateUntil;
  }

  activateMainWindow(mainWindow, createWindow) {
    if (!this.shouldHandleActivate()) return false;
    const target = !mainWindow || mainWindow.isDestroyed?.() ? createWindow?.() : mainWindow;
    if (!target || target.isDestroyed?.()) return false;
    target.show?.();
    target.focus?.();
    return true;
  }

  activateExistingMainWindow(mainWindow) { return this.activateMainWindow(mainWindow, null); }

  shouldQuitOnAllWindowsClosed(hasTray) {
    return !hasTray;
  }
}

module.exports = { WindowLifecyclePolicy };
