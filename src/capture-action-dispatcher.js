'use strict';

class CaptureActionDispatcher {
  constructor() {
    this.pending = new Map();
    this.waiting = new Set();
    this.windowIds = new WeakMap();
  }

  isUsable(win) {
    return Boolean(win && !win.isDestroyed?.() && win.webContents && !win.webContents.isDestroyed?.());
  }

  isLoading(webContents) {
    return Boolean(webContents.isLoadingMainFrame?.() || webContents.isLoading?.());
  }

  deliver(id) {
    const entry = this.pending.get(id);
    this.pending.delete(id);
    if (!entry || !this.isUsable(entry.win)) return false;
    entry.win.show?.();
    entry.win.focus?.();
    entry.win.webContents.send('capture:open', entry.mode);
    return true;
  }

  dispatch(win, mode) {
    if (!this.isUsable(win) || !['window', 'screen'].includes(mode)) return false;
    const webContents = win.webContents;
    const id = webContents.id ?? win.id;
    if (id === undefined) return false;
    this.windowIds.set(win, id);
    this.pending.set(id, { win, mode });
    if (!this.isLoading(webContents)) return this.deliver(id);
    if (!this.waiting.has(id)) {
      this.waiting.add(id);
      webContents.once('did-finish-load', () => {
        this.waiting.delete(id);
        this.deliver(id);
      });
    }
    return true;
  }

  clear(winOrId) {
    let id = typeof winOrId === 'number' ? winOrId : this.windowIds.get(winOrId);
    if (id === undefined && winOrId) {
      try { id = winOrId.webContents?.id ?? winOrId.id; } catch { id = undefined; }
    }
    if (id === undefined) return;
    this.pending.delete(id);
    this.waiting.delete(id);
    if (typeof winOrId === 'object' && winOrId) this.windowIds.delete(winOrId);
  }
}

module.exports = { CaptureActionDispatcher };