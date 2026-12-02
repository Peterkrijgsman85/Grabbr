'use strict';

class ProjectAutosaveQueue {
  constructor(options = {}) {
    this.delay = Number.isFinite(options.delay) ? Math.max(0, options.delay) : 180;
    this.setTimer = options.setTimer || ((callback, delay) => setTimeout(callback, delay));
    this.clearTimer = options.clearTimer || (timer => clearTimeout(timer));
    this.onError = options.onError || (() => {});
    this.timer = null;
    this.pending = null;
    this.chain = Promise.resolve(null);
    this.closed = false;
  }

  schedule(task) {
    if (this.closed || typeof task !== 'function') return false;
    this.pending = task;
    if (this.timer) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.drain().catch(error => this.onError(error));
    }, this.delay);
    return true;
  }

  commit(task) {
    if (this.closed || typeof task !== 'function') return Promise.resolve(null);
    this.pending = task;
    if (this.timer) { this.clearTimer(this.timer); this.timer = null; }
    return this.drain();
  }

  drain() {
    if (!this.pending) return this.chain;
    const task = this.pending;
    this.pending = null;
    this.chain = this.chain.then(() => task(), () => task());
    return this.chain.then(async result => {
      if (this.pending && !this.timer) return this.drain();
      return result;
    });
  }

  async flush() {
    if (this.timer) { this.clearTimer(this.timer); this.timer = null; }
    while (this.pending) await this.drain();
    return this.chain;
  }

  async close() {
    await this.flush();
    this.closed = true;
  }
}

if (typeof module === 'object' && module.exports) module.exports = { ProjectAutosaveQueue };
else window.ProjectAutosaveQueue = ProjectAutosaveQueue;
