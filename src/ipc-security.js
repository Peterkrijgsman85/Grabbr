'use strict';

const { isTrustedLocalUrl } = require('./browser-window-security.js');
const { ALLOWED_FIELDS, isRecord } = require('./settings-patch.js');

const MAX_IMAGE_BYTES = 100 * 1024 * 1024;
const MAX_GENERAL_STRING_BYTES = 1024 * 1024;
const MAX_IPC_NODES = 300_000;
const MAX_IPC_DEPTH = 32;
const BLOCKED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const NO_ARGUMENT_CHANNELS = new Set([
  'app:info', 'window:renderer-ready', 'annotation:get-initial', 'project:open-dialog',
  'window:close-self', 'window:close-empty-home', 'window:minimize-self',
  'settings:reset-shortcuts', 'settings:choose-storage-directory', 'updates:check-now',
  'updates:show-downloaded', 'updates:open-downloaded', 'updates:open-github',
  'image:show-last', 'window:hide', 'history:list', 'region:cancel'
]);
const BOOLEAN_CHANNELS = new Set(['settings:update-startup', 'settings:update-carousel']);
const HISTORY_ID_CHANNELS = new Set(['history:open', 'history:show', 'history:copy', 'history:delete']);

function senderUrl(event) {
  const frameUrl = event?.senderFrame?.url;
  if (typeof frameUrl === 'string' && frameUrl) return frameUrl;
  try { return event?.sender?.getURL?.() || ''; }
  catch { return ''; }
}

function isTrustedIpcEvent(event, allowedRoots) {
  return Boolean(event?.sender) && isTrustedLocalUrl(senderUrl(event), allowedRoots);
}

function assertTrustedIpcEvent(event, allowedRoots) {
  if (!isTrustedIpcEvent(event, allowedRoots)) throw new Error('IPC-aanroep is niet afkomstig uit een vertrouwd Grabbr-venster.');
  return true;
}

function stringWithin(value, maximumBytes = 4096) {
  return typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= maximumBytes;
}

function validateStructuredValue(value, limits = {}) {
  const maxStringBytes = Number.isSafeInteger(limits.maxStringBytes) ? limits.maxStringBytes : MAX_GENERAL_STRING_BYTES;
  const maxBinaryBytes = Number.isSafeInteger(limits.maxBinaryBytes) ? limits.maxBinaryBytes : MAX_IMAGE_BYTES;
  const stack = [{ value, depth: 0 }];
  const seen = new WeakSet();
  let nodes = 0;
  while (stack.length) {
    const current = stack.pop();
    nodes += 1;
    if (nodes > MAX_IPC_NODES || current.depth > MAX_IPC_DEPTH) throw new TypeError('IPC-payload is te groot of te diep genest.');
    const item = current.value;
    if (item === null || item === undefined || typeof item === 'boolean') continue;
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) throw new TypeError('IPC-payload bevat een ongeldig getal.');
      continue;
    }
    if (typeof item === 'string') {
      if (Buffer.byteLength(item, 'utf8') > maxStringBytes) throw new TypeError('IPC-payload bevat een te lange tekstwaarde.');
      continue;
    }
    if (Buffer.isBuffer(item) || ArrayBuffer.isView(item)) {
      if (item.byteLength > maxBinaryBytes) throw new TypeError('IPC-payload bevat te veel binaire data.');
      continue;
    }
    if (item instanceof ArrayBuffer) {
      if (item.byteLength > maxBinaryBytes) throw new TypeError('IPC-payload bevat te veel binaire data.');
      continue;
    }
    if (typeof item !== 'object') throw new TypeError('IPC-payload bevat een niet-ondersteunde waarde.');
    if (seen.has(item)) throw new TypeError('IPC-payload bevat een cyclische verwijzing.');
    seen.add(item);
    if (Array.isArray(item)) {
      if (item.length > 100_000) throw new TypeError('IPC-payload bevat een te grote lijst.');
      for (const child of item) stack.push({ value: child, depth: current.depth + 1 });
      continue;
    }
    const prototype = Object.getPrototypeOf(item);
    if (prototype !== Object.prototype && prototype !== null) throw new TypeError('IPC-payload bevat een niet-ondersteund object.');
    const keys = Object.keys(item);
    if (keys.length > 2_000) throw new TypeError('IPC-payload bevat te veel velden.');
    for (const key of keys) {
      if (BLOCKED_KEYS.has(key) || !stringWithin(key, 128)) throw new TypeError('IPC-payload bevat een onveilige veldnaam.');
      stack.push({ value: item[key], depth: current.depth + 1 });
    }
  }
  return true;
}

function assertSingleObject(args, channel) {
  if (args.length !== 1 || !args[0] || Array.isArray(args[0]) || typeof args[0] !== 'object') throw new TypeError(`Ongeldige IPC-payload voor ${channel}.`);
}

function validateSettingsPatch(value, channel) {
  if (!isRecord(value)) throw new TypeError(`Ongeldige IPC-payload voor ${channel}.`);
  for (const [section, fields] of Object.entries(value)) {
    if (!Object.prototype.hasOwnProperty.call(ALLOWED_FIELDS, section) || !isRecord(fields)) throw new TypeError('Instellingenpatch bevat een onbekende sectie.');
    const allowed = new Set(ALLOWED_FIELDS[section]);
    for (const field of Object.keys(fields)) if (!allowed.has(field)) throw new TypeError('Instellingenpatch bevat een onbekend veld.');
  }
  validateStructuredValue(value, { maxStringBytes: 4096, maxBinaryBytes: 0 });
  return true;
}

function validateIpcArgs(channel, args) {
  if (!Array.isArray(args)) throw new TypeError('IPC-argumenten ontbreken.');
  if (NO_ARGUMENT_CHANNELS.has(channel)) {
    if (args.length !== 0) throw new TypeError(`IPC-kanaal ${channel} accepteert geen argumenten.`);
    return true;
  }
  if (BOOLEAN_CHANNELS.has(channel)) {
    if (args.length !== 1 || typeof args[0] !== 'boolean') throw new TypeError(`IPC-kanaal ${channel} verwacht één boolean.`);
    return true;
  }
  if (HISTORY_ID_CHANNELS.has(channel)) {
    if (args.length !== 1 || !stringWithin(args[0], 256) || !args[0]) throw new TypeError(`IPC-kanaal ${channel} verwacht één history-ID.`);
    return true;
  }
  if (channel === 'capture:list-sources') {
    if (args.length > 1 || (args.length === 1 && !['window', 'screen'].includes(args[0]))) throw new TypeError('Ongeldige capturebronsoort.');
    return true;
  }
  if (channel === 'updates:download') {
    if (args.length !== 1 || !['primary', 'portable'].includes(args[0])) throw new TypeError('Ongeldige update-assetkeuze.');
    return true;
  }
  if (channel === 'updates:open-release') {
    if (args.length !== 1 || !stringWithin(args[0], 2048)) throw new TypeError('Ongeldige release-URL.');
    return true;
  }
  if (channel === 'settings:update-last-capture') {
    if (args.length !== 1 || !['window', 'region', 'screen', 'ocr'].includes(args[0])) throw new TypeError('Ongeldige capturemodus.');
    return true;
  }
  if (channel === 'settings:update-patch' || channel === 'settings:update-all') {
    assertSingleObject(args, channel);
    return validateSettingsPatch(args[0], channel);
  }
  if (channel === 'capture:prepare' || channel === 'capture:get-source-image') {
    assertSingleObject(args, channel);
    if (!stringWithin(args[0].id, 512) || !args[0].id || !['window', 'screen'].includes(args[0].kind || 'window')) throw new TypeError('Ongeldige capturebron.');
    return true;
  }
  if (channel === 'annotation:flush-complete') {
    assertSingleObject(args, channel);
    if (!stringWithin(args[0].token, 256) || !args[0].token) throw new TypeError('Ongeldig autosavetoken.');
    validateStructuredValue(args[0], { maxStringBytes: 4096, maxBinaryBytes: 0 });
    return true;
  }
  if (channel === 'annotation:update-context') {
    assertSingleObject(args, channel);
    for (const key of ['historyId', 'projectPath']) {
      const value = args[0][key];
      if (value !== undefined && value !== null && !stringWithin(value, key === 'projectPath' ? 4096 : 256)) throw new TypeError('Ongeldige annotatiecontext.');
    }
    validateStructuredValue(args[0], { maxStringBytes: 4096, maxBinaryBytes: 0 });
    return true;
  }
  if (channel === 'history:update') {
    assertSingleObject(args, channel);
    if (!stringWithin(args[0].id, 256) || !args[0].id) throw new TypeError('Ongeldige history-update.');
    validateStructuredValue(args[0], { maxStringBytes: 4096, maxBinaryBytes: 0 });
    return true;
  }
  if (channel === 'clipboard:write-png') {
    if (args.length !== 1) throw new TypeError('Clipboard-IPC verwacht precies één PNG-payload.');
    validateStructuredValue(args[0], { maxStringBytes: MAX_IMAGE_BYTES * 2, maxBinaryBytes: MAX_IMAGE_BYTES });
    return true;
  }
  if (['annotation:open', 'project:save', 'region:complete', 'image:auto-save', 'image:save', 'history:register'].includes(channel)) {
    assertSingleObject(args, channel);
    validateStructuredValue(args[0], { maxStringBytes: MAX_IMAGE_BYTES * 2, maxBinaryBytes: MAX_IMAGE_BYTES });
    return true;
  }
  validateStructuredValue(args, { maxStringBytes: 64 * 1024, maxBinaryBytes: MAX_IMAGE_BYTES });
  return true;
}

function createIpcRegistrar(ipcMain, options = {}) {
  if (!ipcMain?.handle || !ipcMain?.on) throw new TypeError('Een geldige ipcMain-implementatie is vereist.');
  const allowedRoots = (options.allowedRoots || []).map(String);
  if (!allowedRoots.length) throw new TypeError('Minimaal één vertrouwde IPC-root is vereist.');
  const onBlocked = typeof options.onBlocked === 'function' ? options.onBlocked : () => {};
  return {
    handle(channel, listener) {
      ipcMain.handle(channel, async (event, ...args) => {
        assertTrustedIpcEvent(event, allowedRoots);
        validateIpcArgs(channel, args);
        return listener(event, ...args);
      });
    },
    on(channel, listener) {
      ipcMain.on(channel, (event, ...args) => {
        try {
          assertTrustedIpcEvent(event, allowedRoots);
          validateIpcArgs(channel, args);
          return listener(event, ...args);
        } catch (error) {
          onBlocked({ channel, reason: error.message });
          return undefined;
        }
      });
    }
  };
}

module.exports = {
  MAX_IMAGE_BYTES,
  senderUrl,
  isTrustedIpcEvent,
  assertTrustedIpcEvent,
  validateStructuredValue,
  validateIpcArgs,
  validateSettingsPatch,
  createIpcRegistrar
};
