'use strict';

const PREFERRED_WIDTH = 1040;
const PREFERRED_HEIGHT = 820;
const PREFERRED_MIN_WIDTH = 840;
const PREFERRED_MIN_HEIGHT = 680;
const WORK_AREA_MARGIN = 40;

function finiteDimension(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}

function settingsWindowBounds(workAreaSize = {}) {
  const workWidth = finiteDimension(workAreaSize.width, 1440);
  const workHeight = finiteDimension(workAreaSize.height, 900);
  const availableWidth = Math.max(320, workWidth - WORK_AREA_MARGIN);
  const availableHeight = Math.max(320, workHeight - WORK_AREA_MARGIN);
  return {
    width: Math.min(PREFERRED_WIDTH, availableWidth),
    height: Math.min(PREFERRED_HEIGHT, availableHeight),
    minWidth: Math.min(PREFERRED_MIN_WIDTH, availableWidth),
    minHeight: Math.min(PREFERRED_MIN_HEIGHT, availableHeight)
  };
}

function normalizeSettingsSection(value) {
  const section = String(value || 'general').toLowerCase();
  return ['general', 'capture', 'shortcuts', 'editor', 'about', 'help'].includes(section) ? section : 'general';
}

module.exports = {
  PREFERRED_WIDTH,
  PREFERRED_HEIGHT,
  PREFERRED_MIN_WIDTH,
  PREFERRED_MIN_HEIGHT,
  WORK_AREA_MARGIN,
  settingsWindowBounds,
  normalizeSettingsSection
};