(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GrabbrPersistence = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  class PersistenceCoordinator {
    constructor({ hasDocument, write, scheduleTask, commitTask, flushTask }) {
      if (typeof hasDocument !== 'function' || typeof write !== 'function') throw new TypeError('PersistenceCoordinator vereist hasDocument en write.');
      this.hasDocument = hasDocument;
      this.write = write;
      this.scheduleTask = scheduleTask;
      this.commitTask = commitTask;
      this.flushTask = flushTask;
    }

    schedule(trigger = 'autosave') {
      if (!this.hasDocument()) return false;
      return this.scheduleTask(() => this.write(trigger));
    }

    commit(trigger, preferredBasePath = null) {
      if (!this.hasDocument()) return Promise.resolve(null);
      return this.commitTask(() => this.write(trigger, preferredBasePath));
    }

    flush() { return this.flushTask(); }
  }

  return { PersistenceCoordinator };
});
