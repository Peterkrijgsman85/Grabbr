'use strict';

const path = require('node:path');

function normalizedProjectPath(value) {
  return typeof value === 'string' && value.trim() ? path.resolve(value) : null;
}

function findProjectWindow(registry, contexts, projectPath) {
  const target = normalizedProjectPath(projectPath);
  if (!target || !registry || typeof registry.values !== 'function' || !contexts || typeof contexts.get !== 'function') return null;
  for (const window of registry.values()) {
    if (!window || (typeof window.isDestroyed === 'function' && window.isDestroyed())) continue;
    const webContentsId = window.webContents?.id;
    if (!Number.isInteger(webContentsId)) continue;
    const current = normalizedProjectPath(contexts.get(webContentsId)?.projectPath);
    if (current === target) return window;
  }
  return null;
}

function focusProjectWindow(window) {
  if (!window || (typeof window.isDestroyed === 'function' && window.isDestroyed())) return false;
  if (typeof window.isMinimized === 'function' && window.isMinimized()) window.restore?.();
  window.show?.();
  window.focus?.();
  return true;
}

module.exports = { normalizedProjectPath, findProjectWindow, focusProjectWindow };
