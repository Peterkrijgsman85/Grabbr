const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
const { migrateSettings } = require('../src/settings-schema.js');
const { duplicateAnnotation } = require('../src/model.js');
const {
  normalizeArrowStyle,
  classicGeometry,
  modernGeometry
} = require('../src/arrow-style.js');

// Filename retained so an update overwrites the obsolete 0.7.7 release test in-place.
test('0.7.8 gebruikt Modern als standaard, biedt Klassiek aan en migreert legacy pijlpuntstijlen', () => {
  assert.equal(migrateSettings({}).editor.arrowStyle, 'modern');
  assert.equal(migrateSettings({ editor: { arrowStyle: 'modern' } }).editor.arrowStyle, 'modern');
  assert.equal(migrateSettings({ editor: { arrowStyle: 'classic' } }).editor.arrowStyle, 'classic');

  assert.equal(migrateSettings({ editor: { arrowHead: 'round' } }).editor.arrowStyle, 'modern');
  assert.equal(migrateSettings({ editor: { arrowHead: 'sharp' } }).editor.arrowStyle, 'classic');
  assert.equal(normalizeArrowStyle(undefined, 'round'), 'modern');
  assert.equal(normalizeArrowStyle(undefined, 'sharp'), 'classic');

  assert.match(html, /<option value="modern">Modern<\/option>/);
  assert.match(html, /<option value="classic">Klassiek<\/option>/);
  assert.doesNotMatch(html, /<option value="(?:round|sharp)">/);
});

test('0.7.8 behoudt pijlstijl bij copy-paste en schaalt geometrie via de publieke geometriefuncties', () => {
  const original = {
    id: 'arrow-a',
    type: 'arrow',
    x1: 0,
    y1: 0,
    x2: 240,
    y2: 0,
    width: 6,
    arrowStyle: 'classic'
  };
  const copy = duplicateAnnotation(original, 16, 16, 'arrow-b');
  assert.equal(copy.arrowStyle, 'classic');
  assert.equal(copy.width, original.width);

  const classicThin = classicGeometry(0, 0, 240, 0, 4);
  const classicThick = classicGeometry(0, 0, 240, 0, 8);
  assert.ok(classicThick.headLength > classicThin.headLength);
  assert.equal(classicThin.spread, Math.PI / 4);
  assert.equal(classicThick.spread, Math.PI / 4);

  const modernThin = modernGeometry(0, 0, 240, 0, 4, 16);
  const modernThick = modernGeometry(0, 0, 240, 0, 8, 16);
  assert.ok(modernThick.headLength > modernThin.headLength);
  assert.equal(modernThin.segments.length, modernThick.segments.length);
  modernThin.segments.forEach((segment, index) => {
    assert.ok(modernThick.segments[index].width > segment.width);
  });
});
