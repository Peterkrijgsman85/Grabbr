'use strict';

const PROJECT_TRIGGERS = new Set(['save', 'autosave', 'copy', 'history']);
function hasAnnotations(scene) { return Array.isArray(scene?.annotations) && scene.annotations.length > 0; }
function projectDecision(scene, trigger, existingProjectPath = null) {
  if (!PROJECT_TRIGGERS.has(trigger)) return { create: false, retain: Boolean(existingProjectPath), reason: 'irrelevant-trigger' };
  if (!hasAnnotations(scene) && !existingProjectPath) return { create: false, retain: false, reason: 'no-annotations' };
  if (existingProjectPath) return { create: true, retain: false, reason: 'update' };
  return { create: true, retain: false, reason: 'annotations-present' };
}
module.exports = { PROJECT_TRIGGERS, hasAnnotations, projectDecision };
