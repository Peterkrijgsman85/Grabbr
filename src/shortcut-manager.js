'use strict';

class ShortcutManager {
  constructor(globalShortcut, actions, validate) {
    this.globalShortcut = globalShortcut;
    this.actions = actions;
    this.validate = validate;
    this.ready = false;
    this.current = null;
    this.status = {};
  }
  markReady() { this.ready = true; }
  register(next) {
    if (!this.ready) return { ok: false, reason: 'Globale sneltoetsen kunnen pas worden geregistreerd nadat Grabbr gereed is.' };
    const checked = this.validate(next);
    if (!checked.valid) return { ok: false, reason: checked.reason, action: checked.action };
    const previous = this.current;
    this.globalShortcut.unregisterAll();
    const status = {};
    for (const [action, accelerator] of Object.entries(checked.settings)) {
      const ok = this.globalShortcut.register(accelerator, this.actions[action]);
      status[action] = ok;
      if (!ok) {
        this.globalShortcut.unregisterAll();
        if (previous) for (const [oldAction, oldAccelerator] of Object.entries(previous)) status[oldAction] = this.globalShortcut.register(oldAccelerator, this.actions[oldAction]);
        this.status = status;
        return { ok: false, action, reason: `De sneltoets ${accelerator} is al in gebruik door een andere applicatie.` };
      }
    }
    this.current = { ...checked.settings };
    this.status = status;
    return { ok: true, shortcuts: { ...this.current }, status: { ...status } };
  }
  unregister() {
    if (this.ready) this.globalShortcut.unregisterAll();
    this.current = null;
    this.status = {};
  }
}

module.exports = { ShortcutManager };
