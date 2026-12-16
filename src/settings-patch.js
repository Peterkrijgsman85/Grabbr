'use strict';

const ALLOWED_FIELDS = Object.freeze({
  shortcuts: Object.freeze(['window', 'region', 'screen', 'ocr']),
  general: Object.freeze(['language', 'startup', 'afterCopy', 'autoCopyCapture', 'hideGrabbrDuringCapture', 'recentScreenshotsExpanded', 'newScreenshotInNewWindow', 'lastCaptureMode']),
  capture: Object.freeze(['windowShadow']),
  storage: Object.freeze(['autoSave', 'directory', 'filenamePattern', 'format', 'jpegQuality']),
  editor: Object.freeze(['strokeWidth', 'fontSize', 'stepSize', 'blurRadius', 'pixelBlockSize', 'annotationShadow', 'linePattern', 'arrowheads', 'arrowStyle', 'connectionStyle', 'snapping', 'colorPresets']),
  updates: Object.freeze(['automatic', 'lastCheckedAt', 'includePrereleases']),
  recent: Object.freeze(['lastSavedPath'])
});

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloneSection(value) {
  if (!isRecord(value)) return {};
  const result = {};
  for (const [key, item] of Object.entries(value)) result[key] = Array.isArray(item) ? [...item] : item;
  return result;
}

function mergeSettingsPatch(current = {}, patch = {}) {
  const result = {};
  for (const section of Object.keys(ALLOWED_FIELDS)) result[section] = cloneSection(current[section]);
  if (!isRecord(patch)) return result;
  for (const [section, fields] of Object.entries(ALLOWED_FIELDS)) {
    if (!isRecord(patch[section])) continue;
    for (const field of fields) {
      if (Object.prototype.hasOwnProperty.call(patch[section], field)) {
        const value = patch[section][field];
        result[section][field] = Array.isArray(value) ? [...value] : value;
      }
    }
  }
  return result;
}

module.exports = { ALLOWED_FIELDS, isRecord, mergeSettingsPatch };
