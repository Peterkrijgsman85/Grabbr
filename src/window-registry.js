'use strict';

function isUsableWindow(window) {
  return Boolean(window) && !(typeof window.isDestroyed === 'function' && window.isDestroyed());
}

class WindowRegistry {
  constructor() { this.windows = new Map(); }
  add(window) {
    if (!window || typeof window.id !== 'number') throw new TypeError('Ongeldig annotatievenster.');
    this.windows.set(window.id, window);
    return window;
  }
  remove(windowOrId) {
    const id = typeof windowOrId === 'number' ? windowOrId : windowOrId?.id;
    return this.windows.delete(id);
  }
  has(windowOrId) {
    const id = typeof windowOrId === 'number' ? windowOrId : windowOrId?.id;
    return this.windows.has(id);
  }
  get size() { return this.windows.size; }
  values() { return [...this.windows.values()]; }
}

function selectReusableWindow({ registry, requester = null, lastActive = null, focused = null, mainWindow = null } = {}) {
  if (!registry || typeof registry.has !== 'function' || typeof registry.values !== 'function') {
    throw new TypeError('Een geldig vensterregister is vereist.');
  }
  for (const candidate of [requester, lastActive, focused]) {
    if (isUsableWindow(candidate) && registry.has(candidate)) return candidate;
  }
  const registered = registry.values().find(isUsableWindow);
  if (registered) return registered;
  return isUsableWindow(mainWindow) ? mainWindow : null;
}

module.exports = { WindowRegistry, isUsableWindow, selectReusableWindow };
