'use strict';

const path = require('node:path');
const fs = require('node:fs/promises');
const { atomicWriteFile } = require('./atomic-file.js');

function smokeRequested(env = process.env, isPackaged = false) {
  return isPackaged === true && env.GRABBR_PACKAGED_SMOKE === '1';
}

function smokeResultPath(env = process.env) {
  const value = env.GRABBR_SMOKE_RESULT;
  if (!value || !path.isAbsolute(value)) throw new Error('GRABBR_SMOKE_RESULT moet een absoluut pad zijn.');
  return path.resolve(value);
}

async function writeReceipt(filePath, receipt, fsImpl = fs) {
  await atomicWriteFile(filePath, `${JSON.stringify(receipt, null, 2)}\n`, { fsImpl });
}

function schedulePackagedSmoke(win, options = {}) {
  const env = options.env || process.env;
  if (!smokeRequested(env, options.isPackaged === true)) return false;
  const output = smokeResultPath(env);
  const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : 30000;
  const exit = typeof options.exit === 'function' ? options.exit : () => {};
  const fsImpl = options.fsImpl || fs;
  let finished = false;

  const finish = async (ok, details) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    const receipt = {
      schemaVersion: 2,
      ok,
      checkedAt: new Date().toISOString(),
      ...details
    };
    try { await writeReceipt(output, receipt, fsImpl); }
    finally { exit(ok ? 0 : 1); }
  };

  const timer = setTimeout(() => finish(false, { reason: 'Packaged smoke-test timeout.' }), timeoutMs);
  timer.unref?.();
  win.webContents.once('did-finish-load', async () => {
    try {
      const result = await win.webContents.executeJavaScript(`(async () => {
        const api = window.grabbr;
         const requiredApi = ['getAppInfo','rendererReady','openAnnotation','saveProject','listHistory','updateSettingsPatch','checkUpdatesNow'];
         if (!api || typeof api.getAppInfo !== 'function' || typeof api.rendererReady !== 'function') {
          return { ok: false, reason: 'Preload API ontbreekt.' };
        }
         const missingApi = requiredApi.filter(name => typeof api[name] !== 'function');
        const info = await api.getAppInfo();
        const handshake = await api.rendererReady();
         const settingsSnapshot = Boolean(
           info && info.general && info.storage && info.editor && info.capture && info.updates &&
           typeof info.general.language === 'string' && typeof info.storage.autoSave === 'boolean'
         );
        return {
           ok: Boolean(info && info.version && info.runtime && info.runtime.electron && !missingApi.length && settingsSnapshot),
          version: info && info.version,
          platform: info && info.platform,
          architecture: info && info.architecture,
          electron: info && info.runtime && info.runtime.electron,
          handshake: handshake === null ? 'home-ready' : 'payload-ready',
           missingApi,
           requiredApiCount: requiredApi.length,
           settingsSnapshot,
          url: location.href
        };
      })()`, true);
      if (!result?.ok || !String(result.url || '').startsWith('file:')) throw new Error(result?.reason || 'Main/preload/renderer IPC-roundtrip is ongeldig.');
      await finish(true, result);
    } catch (error) {
      await finish(false, { reason: error.message });
    }
  });
  win.webContents.once('did-fail-load', (_event, code, description, validatedUrl) => {
    finish(false, { reason: `Load failed ${code}: ${description}`, url: validatedUrl || null });
  });
  return true;
}

module.exports = { smokeRequested, smokeResultPath, writeReceipt, schedulePackagedSmoke };
