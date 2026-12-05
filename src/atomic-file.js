'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function temporaryPath(filePath) {
  const nonce = crypto.randomBytes(8).toString('hex');
  return `${filePath}.${process.pid}.${Date.now()}.${nonce}.tmp`;
}

async function syncDirectory(directory, fsImpl) {
  let handle;
  try {
    handle = await fsImpl.open(directory, 'r');
    await handle.sync();
  } catch {
    // Directory fsync is not available on every supported filesystem/platform.
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function atomicWriteFile(filePath, bytes, options = {}) {
  const fsImpl = options.fsImpl || fs.promises;
  const target = path.resolve(filePath);
  const directory = path.dirname(target);
  const temporary = temporaryPath(target);
  const mode = options.mode ?? 0o600;
  let handle;

  await fsImpl.mkdir(directory, { recursive:true });
  try {
    handle = await fsImpl.open(temporary, 'wx', mode);
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    handle = null;
    await fsImpl.rename(temporary, target);
    await syncDirectory(directory, fsImpl);
  } catch (error) {
    await handle?.close().catch(() => {});
    await fsImpl.rm(temporary, { force:true }).catch(() => {});
    throw error;
  }
  return target;
}

function syncDirectorySync(directory, fsImpl) {
  let descriptor;
  try {
    descriptor = fsImpl.openSync(directory, 'r');
    fsImpl.fsyncSync(descriptor);
  } catch {
    // Directory fsync is not available on every supported filesystem/platform.
  } finally {
    if (descriptor !== undefined) {
      try { fsImpl.closeSync(descriptor); } catch {}
    }
  }
}

function atomicWriteJsonSync(filePath, value, fsImpl = fs) {
  const target = path.resolve(filePath);
  const directory = path.dirname(target);
  const temporary = temporaryPath(target);
  let descriptor;

  fsImpl.mkdirSync(directory, { recursive:true });
  try {
    descriptor = fsImpl.openSync(temporary, 'wx', 0o600);
    fsImpl.writeFileSync(descriptor, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    fsImpl.fsyncSync(descriptor);
    fsImpl.closeSync(descriptor);
    descriptor = undefined;
    fsImpl.renameSync(temporary, target);
    syncDirectorySync(directory, fsImpl);
  } catch (error) {
    if (descriptor !== undefined) {
      try { fsImpl.closeSync(descriptor); } catch {}
    }
    try { fsImpl.rmSync(temporary, { force:true }); } catch {}
    throw error;
  }
  return target;
}

module.exports = { atomicWriteFile, atomicWriteJsonSync, temporaryPath };
