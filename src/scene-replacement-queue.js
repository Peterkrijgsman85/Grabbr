(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GrabbrSceneReplacement = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  class SceneReplacementQueue {
    constructor(load, options = {}) {
      if (typeof load !== 'function') throw new TypeError('SceneReplacementQueue vereist een laadfunctie.');
      this.load = load;
      this.onError = typeof options.onError === 'function' ? options.onError : () => {};
      this.tail = Promise.resolve();
    }

    enqueue(payload) {
      const operation = this.tail.then(() => this.load(payload));
      this.tail = operation.catch(error => {
        this.onError(error, payload);
      });
      return operation;
    }
  }

  return { SceneReplacementQueue };
});
