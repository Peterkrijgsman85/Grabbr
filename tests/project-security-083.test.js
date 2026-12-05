const test = require('node:test');
const assert = require('node:assert/strict');
const {
  encodeZip,
  decodeZip,
  decodeProject,
  MAX_ZIP_ENTRIES,
  MAX_ANNOTATIONS
} = require('../src/project-format.js');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==', 'base64');

function projectEntries(overrides = {}) {
  const manifest = {
    format: 'grabbr-project',
    schemaVersion: 3,
    createdAt: '2026-12-05T12:00:00.000Z',
    name: 'Security fixture',
    entries: {
      document: 'document.json',
      source: 'source/original.png',
      current: 'source/current.png',
      preview: null
    },
    mime: { source: 'image/png', current: 'image/png' },
    ...(overrides.manifest || {})
  };
  const document = {
    schemaVersion: 3,
    scene: { annotations: [] },
    editor: { selectedId: null },
    extensions: {},
    ...(overrides.document || {})
  };
  return {
    'manifest.json': overrides.manifestBytes || JSON.stringify(manifest),
    'document.json': overrides.documentBytes || JSON.stringify(document),
    'source/original.png': png,
    'source/current.png': png,
    ...(overrides.extraEntries || {})
  };
}

test('project-ZIP accepteert geen trailing data, onbekende vlaggen of te veel items', () => {
  const archive = encodeZip(projectEntries());
  assert.throws(() => decodeZip(Buffer.concat([archive, Buffer.from('trailing')])), /centrale directory|trailing data/);
  const flagged = Buffer.from(archive);
  flagged.writeUInt16LE(flagged.readUInt16LE(6) | 1, 6);
  const end = flagged.length - 22;
  const centralOffset = flagged.readUInt32LE(end + 16);
  flagged.writeUInt16LE(flagged.readUInt16LE(centralOffset + 8) | 1, centralOffset + 8);
  assert.throws(() => decodeZip(flagged), /Versleutelde ZIP-items|onbekende ZIP-vlaggen/);
  const tooMany = Object.fromEntries(Array.from({ length: MAX_ZIP_ENTRIES + 1 }, (_, index) => [`item-${index}.txt`, 'x']));
  assert.throws(() => encodeZip(tooMany), /te veel ZIP-items/);
});

test('projectmanifest staat alleen de verwachte Grabbr-items en overeenkomende afbeeldingsformaten toe', () => {
  assert.throws(() => decodeProject(encodeZip(projectEntries({ extraEntries: { 'extra.bin': 'x' } }))), /Onverwacht projectitem/);
  assert.throws(() => decodeProject(encodeZip(projectEntries({ manifest: { mime: { source: 'image/jpeg', current: 'image/png' } } }))), /afbeelding en manifest/);
});

test('projectdocument begrenst annotaties en blokkeert prototypevelden vóór migratie', () => {
  const annotations = Array.from({ length: MAX_ANNOTATIONS + 1 }, (_, index) => ({ id: `a-${index}`, type: 'text', x: 1, y: 1, text: 'x' }));
  assert.throws(() => decodeProject(encodeZip(projectEntries({ document: { scene: { annotations } } }))), /te veel annotaties/);
  const dangerous = '{"schemaVersion":3,"scene":{"annotations":[]},"extensions":{"__proto__":{"polluted":true}}}';
  assert.throws(() => decodeProject(encodeZip(projectEntries({ documentBytes: dangerous }))), /onveilige veldnaam/);
  assert.equal({}.polluted, undefined);
});
