'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { atomicWriteJsonSync } = require('./atomic-file.js');

const RECOVERABLE_RENDERER_REASONS = new Set([
  'abnormal-exit',
  'killed',
  'crashed',
  'oom',
  'launch-failed',
  'integrity-failure'
]);

function boundedText(value, maximum = 1000) {
  if (value === undefined || value === null) return null;
  return String(value).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, maximum);
}

function safeDetails(value, depth = 0) {
  if (depth > 3) return '[depth-limit]';
  if (value === null || value === undefined || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') return boundedText(value);
  if (Array.isArray(value)) return value.slice(0, 20).map(item => safeDetails(item, depth + 1));
  if (typeof value === 'object') {
    const result = {};
    for (const [key, item] of Object.entries(value).slice(0, 40)) result[boundedText(key, 80)] = safeDetails(item, depth + 1);
    return result;
  }
  return boundedText(value);
}

function rendererRecoveryPlan(kind, details = {}) {
  const reason = boundedText(details.reason || 'unknown', 80);
  const recoverable = RECOVERABLE_RENDERER_REASONS.has(reason);
  return {
    recoverable,
    reason,
    strategy: !recoverable ? 'none' : kind === 'annotation' ? 'restore-project' : kind === 'overlay' ? 'cancel-capture' : 'recreate-window'
  };
}

class RecoveryBudget {
  constructor({ maximum = 2, windowMs = 60000, now = () => Date.now() } = {}) {
    this.maximum = Math.max(1, Number(maximum) || 2);
    this.windowMs = Math.max(1000, Number(windowMs) || 60000);
    this.now = now;
    this.attempts = new Map();
  }

  allow(key) {
    const timestamp = this.now();
    const previous = (this.attempts.get(key) || []).filter(value => timestamp - value < this.windowMs);
    if (previous.length >= this.maximum) {
      this.attempts.set(key, previous);
      return false;
    }
    previous.push(timestamp);
    this.attempts.set(key, previous);
    return true;
  }
}

class StartupSentinel {
  constructor(filePath, options = {}) {
    this.filePath = path.resolve(filePath);
    this.fs = options.fsImpl || fs;
    this.now = options.now || (() => new Date());
    this.sessionId = options.sessionId || `${process.pid}-${Date.now()}`;
  }

  read() {
    try { return JSON.parse(this.fs.readFileSync(this.filePath, 'utf8')); }
    catch { return null; }
  }

  write(status, details = {}) {
    const state = {
      schemaVersion: 1,
      status,
      sessionId: this.sessionId,
      updatedAt: this.now().toISOString(),
      ...safeDetails(details)
    };
    atomicWriteJsonSync(this.filePath, state, this.fs);
    return state;
  }

  begin(details = {}) {
    const previous = this.read();
    this.write('starting', details);
    return previous;
  }

  markReady(details = {}) { return this.write('ready', details); }
  markClean(details = {}) { return this.write('clean-exit', details); }
}

class RuntimeIncidentStore {
  constructor(filePath, options = {}) {
    this.filePath = path.resolve(filePath);
    this.fs = options.fsImpl || fs;
    this.maximumBytes = Math.max(16 * 1024, Number(options.maximumBytes) || 512 * 1024);
    this.now = options.now || (() => new Date());
  }

  rotateIfNeeded(nextBytes) {
    let size = 0;
    try { size = this.fs.statSync(this.filePath).size; } catch {}
    if (size + nextBytes <= this.maximumBytes) return;
    const previousPath = `${this.filePath}.previous`;
    try { this.fs.rmSync(previousPath, { force: true }); } catch {}
    try { this.fs.renameSync(this.filePath, previousPath); } catch {}
  }

  append(type, details = {}) {
    const incident = {
      schemaVersion: 1,
      type: boundedText(type, 80),
      recordedAt: this.now().toISOString(),
      pid: process.pid,
      details: safeDetails(details)
    };
    const line = `${JSON.stringify(incident)}\n`;
    this.fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    this.rotateIfNeeded(Buffer.byteLength(line));
    this.fs.appendFileSync(this.filePath, line, 'utf8');
    return incident;
  }
}

module.exports = {
  RECOVERABLE_RENDERER_REASONS,
  RecoveryBudget,
  RuntimeIncidentStore,
  StartupSentinel,
  atomicWriteJsonSync,
  boundedText,
  rendererRecoveryPlan,
  safeDetails
};
