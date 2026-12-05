(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GrabbrInteractionEngine = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const KINDS = Object.freeze(['draw', 'move', 'resize', 'place-step', 'crop']);

  class InteractionEngine {
    constructor({ onTransition = null } = {}) {
      this.onTransition = typeof onTransition === 'function' ? onTransition : null;
      this.sequence = 0;
      this.state = Object.freeze({ phase: 'idle', interactionId: 0, pointerId: null, kind: null, point: null });
    }

    get active() { return this.state.phase === 'active'; }

    start(kind, { pointerId = null, point = null, interactionId = null } = {}) {
      if (!KINDS.includes(kind)) throw new Error(`Onbekende interactie: ${kind}`);
      if (this.active) throw new Error(`Interactie ${this.state.interactionId} (${this.state.kind}) is nog actief.`);
      const id = Number.isInteger(interactionId) && interactionId > 0 ? interactionId : ++this.sequence;
      this.sequence = Math.max(this.sequence, id);
      this.transition({ phase: 'active', interactionId: id, pointerId, kind, point: clonePoint(point) }, 'start');
      return this.state;
    }

    update({ pointerId = null, point = null } = {}) {
      if (!this.active || !this.accepts(pointerId)) return false;
      this.transition({ ...this.state, point: clonePoint(point) || this.state.point }, 'update');
      return true;
    }

    complete({ pointerId = null } = {}) {
      if (!this.active || !this.accepts(pointerId)) return false;
      this.transition(idleState(this.state.interactionId), 'complete');
      return true;
    }

    cancel(reason = 'cancel', { pointerId = null, force = false } = {}) {
      if (!this.active) return false;
      if (!force && !this.accepts(pointerId)) return false;
      this.transition(idleState(this.state.interactionId), reason);
      return true;
    }

    handoff(reason = 'handoff') {
      return this.cancel(reason, { force: true });
    }

    accepts(pointerId) {
      return pointerId === null || pointerId === undefined || this.state.pointerId === null || this.state.pointerId === pointerId;
    }

    snapshot() { return { ...this.state, point: clonePoint(this.state.point) }; }

    transition(next, event) {
      const previous = this.state;
      this.state = Object.freeze(next);
      this.onTransition?.(event, this.snapshot(), { ...previous, point: clonePoint(previous.point) });
    }
  }

  function idleState(interactionId = 0) {
    return { phase: 'idle', interactionId, pointerId: null, kind: null, point: null };
  }

  function clonePoint(point) {
    return point && Number.isFinite(point.x) && Number.isFinite(point.y) ? { x: point.x, y: point.y } : null;
  }

  return { InteractionEngine, KINDS };
});
