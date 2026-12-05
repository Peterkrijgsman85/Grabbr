'use strict';

const zlib = require('node:zlib');
const { normalizeAnnotations, assertUniqueAnnotations } = require('./annotation-ids.js');
const { normalizeObscureIntensity } = require('./obscure-render.js');
const Connections = require('./connection-model.js');
const Secure = require('./project-format-secure.js');

const PROJECT_FORMAT = 'grabbr-project';
const SCHEMA_VERSION = 3;
const SUPPORTED_SCHEMA_VERSIONS = new Set([1, 2, SCHEMA_VERSION]);
const ALLOWED_TYPES = new Set(['connector', 'arrow', 'line', 'rect', 'ellipse', 'pen', 'text', 'step', 'blur', 'pixelate', 'redact']);
const ANNOTATION_SHADOW_TYPES = new Set(['connector', 'arrow', 'line', 'rect', 'ellipse', 'text', 'step']);
const {
  MAX_PROJECT_BYTES,
  MAX_ENTRY_BYTES,
  MAX_TOTAL_UNCOMPRESSED_BYTES,
  MAX_ZIP_ENTRIES,
  MAX_MANIFEST_BYTES,
  MAX_DOCUMENT_BYTES,
  MAX_ANNOTATIONS,
  safeEntryName
} = Secure;

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function encodeZip(entries) {
  const pairs = Object.entries(entries || {});
  if (pairs.length < 1 || pairs.length > MAX_ZIP_ENTRIES) throw new Error('Grabbr-project bevat te veel ZIP-items.');
  const locals = [], centrals = [];
  let offset = 0, totalBytes = 0;
  const names = new Set();
  for (const [name, value] of pairs) {
    if (!safeEntryName(name)) throw new Error(`Onveilig projectpad: ${name}`);
    if (names.has(name)) throw new Error(`Dubbel projectitem: ${name}`);
    names.add(name);
    const data = Buffer.isBuffer(value) ? value : Buffer.from(value);
    if (data.length > MAX_ENTRY_BYTES) throw new Error('Projectitem is te groot.');
    totalBytes += data.length;
    if (totalBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) throw new Error('Grabbr-project is uitgepakt te groot.');
    const nameBytes = Buffer.from(name);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const centralSize = centrals.reduce((sum, item) => sum + item.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(pairs.length, 8);
  end.writeUInt16LE(pairs.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  const output = Buffer.concat([...locals, ...centrals, end]);
  if (output.length > MAX_PROJECT_BYTES) throw new Error('Grabbr-project is groter dan de toegestane limiet.');
  return output;
}

function decodeZip(input) {
  const buffer = Secure.assertProjectBuffer(input);
  const end = Secure.readEndOfCentralDirectory(buffer);
  const centralRecords = Secure.parseCentralDirectory(buffer, end);
  const centralByOffset = new Map(centralRecords.map(record => [record.localOffset, record]));
  const entries = Object.create(null);
  let cursor = 0, totalUncompressed = 0, entryCount = 0;
  while (cursor < end.centralOffset) {
    const localOffset = cursor;
    if (cursor + 30 > end.centralOffset || buffer.readUInt32LE(cursor) !== 0x04034b50) throw new Error('ZIP-project bevat beschadigde lokale items.');
    const flags = buffer.readUInt16LE(cursor + 6);
    const method = buffer.readUInt16LE(cursor + 8);
    const expectedCrc = buffer.readUInt32LE(cursor + 14);
    const compressedSize = buffer.readUInt32LE(cursor + 18);
    const uncompressedSize = buffer.readUInt32LE(cursor + 22);
    const nameLength = buffer.readUInt16LE(cursor + 26);
    const extraLength = buffer.readUInt16LE(cursor + 28);
    if ((flags & ~0x0800) !== 0) throw new Error('Versleutelde ZIP-items, data descriptors en onbekende ZIP-vlaggen worden niet ondersteund.');
    if (![0, 8].includes(method)) throw new Error(`Niet-ondersteunde ZIP-compressie: ${method}`);
    if (compressedSize > MAX_ENTRY_BYTES || uncompressedSize > MAX_ENTRY_BYTES) throw new Error('Projectitem is te groot.');
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) throw new Error('Grabbr-project is uitgepakt te groot.');
    const nameStart = cursor + 30;
    const nameEnd = nameStart + nameLength;
    const dataStart = nameEnd + extraLength;
    const dataEnd = dataStart + compressedSize;
    if (nameEnd > end.centralOffset || dataEnd > end.centralOffset) throw new Error('Afgekapt ZIP-project.');
    const name = buffer.subarray(nameStart, nameEnd).toString('utf8');
    if (!safeEntryName(name)) throw new Error(`Onveilig projectpad: ${name}`);
    if (Object.prototype.hasOwnProperty.call(entries, name)) throw new Error(`Dubbel projectitem: ${name}`);
    const compressed = buffer.subarray(dataStart, dataEnd);
    let data;
    if (method === 0) {
      if (compressedSize !== uncompressedSize) throw new Error(`ZIP-grootte voor ${name} is inconsistent.`);
      data = Buffer.from(compressed);
    } else {
      try { data = zlib.inflateRawSync(compressed, { maxOutputLength: Math.max(1, uncompressedSize) }); }
      catch { throw new Error(`Projectitem ${name} kan niet veilig worden uitgepakt.`); }
    }
    if (data.length !== uncompressedSize || crc32(data) !== expectedCrc) throw new Error(`Beschadigd projectitem: ${name}`);
    const local = { name, flags, method, crc: expectedCrc, compressedSize, uncompressedSize, localOffset };
    const central = centralByOffset.get(localOffset);
    if (!central) throw new Error(`ZIP-item ${name} ontbreekt in de centrale directory.`);
    Secure.assertCentralRecord(local, central);
    entries[name] = data;
    entryCount += 1;
    if (entryCount > MAX_ZIP_ENTRIES) throw new Error('Grabbr-project bevat te veel ZIP-items.');
    cursor = dataEnd;
  }
  if (cursor !== end.centralOffset || entryCount !== centralRecords.length) throw new Error('ZIP-project bevat inconsistente itemaantallen.');
  return entries;
}

function dataUrlToBuffer(dataUrl) {
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]*={0,2})$/.exec(String(dataUrl || ''));
  if (!match || match[2].length % 4 !== 0) throw new Error('Projectbron is geen geldige PNG/JPEG-data.');
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > MAX_ENTRY_BYTES || bytes.toString('base64') !== match[2]) throw new Error('Projectbron is te groot of heeft ongeldige base64-data.');
  if (Secure.detectImageMime(bytes) !== match[1]) throw new Error('Projectbron en opgegeven afbeeldingsindeling komen niet overeen.');
  return { mime: match[1], bytes };
}

function bufferToDataUrl(bytes, mime = 'image/png') {
  const detected = Secure.detectImageMime(Buffer.from(bytes));
  if (mime !== detected) throw new Error('Projectafbeelding en opgegeven afbeeldingsindeling komen niet overeen.');
  return `data:${detected};base64,${Buffer.from(bytes).toString('base64')}`;
}

function normalizeAnnotationProperties(annotations) {
  return (annotations || []).map(item => {
    const normalized = { ...item };
    if (ANNOTATION_SHADOW_TYPES.has(normalized.type)) normalized.annotationShadow = normalized.annotationShadow === true;
    else delete normalized.annotationShadow;
    if (normalized.type === 'blur') normalized.blurRadius = normalizeObscureIntensity('blur', normalized.blurRadius);
    if (normalized.type === 'pixelate') normalized.pixelBlockSize = normalizeObscureIntensity('pixelate', normalized.pixelBlockSize);
    return normalized;
  });
}
const normalizeAnnotationShadows = normalizeAnnotationProperties;

function normalizeDocumentAnnotations(annotations, seed) {
  const ids = normalizeAnnotations(annotations || [], { seed, repairDuplicates: true });
  const connections = Connections.normalizeAnnotations(normalizeAnnotationProperties(ids.annotations));
  return { annotations: connections.annotations, idMigration: ids.report, connectionMigration: connections.report };
}

function migrateDocument(document, seed = 'grabbr-project') {
  Secure.validateDocumentEnvelope(document, SUPPORTED_SCHEMA_VERSIONS);
  const sourceSchemaVersion = document.schemaVersion;
  const normalized = normalizeDocumentAnnotations(document.scene.annotations, seed);
  const migrated = {
    ...document,
    schemaVersion: SCHEMA_VERSION,
    scene: { ...document.scene, annotations: normalized.annotations },
    editor: { ...(document.editor || {}), selectedId: null },
    extensions: document.extensions && typeof document.extensions === 'object' ? document.extensions : {}
  };
  return {
    document: migrated,
    sourceSchemaVersion,
    idMigration: normalized.idMigration,
    connectionMigration: {
      ...normalized.connectionMigration,
      fromSchemaVersion: sourceSchemaVersion,
      toSchemaVersion: SCHEMA_VERSION,
      changed: sourceSchemaVersion !== SCHEMA_VERSION || normalized.connectionMigration.changed
    }
  };
}

function validateDocument(document) {
  Secure.validateDocumentEnvelope(document, new Set([SCHEMA_VERSION]));
  assertUniqueAnnotations(document.scene.annotations);
  for (const item of document.scene.annotations) if (!ALLOWED_TYPES.has(item.type)) throw new Error(`Onbekend annotatietype: ${item.type}`);
  Connections.assertConnections(document.scene.annotations);
  return document;
}

function encodeProject({ scene, sourceDataUrl, currentDataUrl = null, previewDataUrl = null, name = 'Grabbr' }) {
  const original = dataUrlToBuffer(sourceDataUrl);
  const current = currentDataUrl ? dataUrlToBuffer(currentDataUrl) : original;
  const sourceExt = original.mime === 'image/jpeg' ? 'jpg' : 'png';
  const currentExt = current.mime === 'image/jpeg' ? 'jpg' : 'png';
  const cleanScene = JSON.parse(JSON.stringify(scene || {}));
  delete cleanScene.baseDataUrl;
  delete cleanScene.originalDataUrl;
  cleanScene.annotations = normalizeDocumentAnnotations(cleanScene.annotations || [], `${name}|encode`).annotations;
  const document = validateDocument({ schemaVersion: SCHEMA_VERSION, scene: cleanScene, editor: { selectedId: null }, extensions: {} });
  const safeName = String(name).slice(0, 120);
  const manifest = {
    format: PROJECT_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    name: safeName,
    entries: {
      document: 'document.json',
      source: `source/original.${sourceExt}`,
      current: `source/current.${currentExt}`,
      preview: previewDataUrl ? 'preview.png' : null
    },
    mime: { source: original.mime, current: current.mime }
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2));
  const documentBytes = Buffer.from(JSON.stringify(document, null, 2));
  if (manifestBytes.length > MAX_MANIFEST_BYTES || documentBytes.length > MAX_DOCUMENT_BYTES) throw new Error('Projectmanifest of document is te groot.');
  const entries = {
    'manifest.json': manifestBytes,
    'document.json': documentBytes,
    [manifest.entries.source]: original.bytes,
    [manifest.entries.current]: current.bytes
  };
  if (previewDataUrl) entries['preview.png'] = dataUrlToBuffer(previewDataUrl).bytes;
  return encodeZip(entries);
}

function decodeProject(buffer) {
  const entries = decodeZip(buffer);
  if (!entries['manifest.json'] || !entries['document.json']) throw new Error('Manifest of document ontbreekt.');
  let manifest = Secure.parseBoundedJson(entries['manifest.json'], MAX_MANIFEST_BYTES, 'Projectmanifest');
  let document = Secure.parseBoundedJson(entries['document.json'], MAX_DOCUMENT_BYTES, 'Projectdocument');
  Secure.validateManifest(manifest, entries);
  if (manifest.format !== PROJECT_FORMAT || !SUPPORTED_SCHEMA_VERSIONS.has(manifest.schemaVersion)) throw new Error('Niet-ondersteunde Grabbr-projectversie.');
  if (!document || document.schemaVersion !== manifest.schemaVersion) throw new Error('Manifest en document gebruiken verschillende projectversies.');
  Secure.validateDocumentEnvelope(document, SUPPORTED_SCHEMA_VERSIONS);
  const migration = migrateDocument(document, `${manifest.name || 'Grabbr'}|${manifest.createdAt || ''}`);
  document = validateDocument(migration.document);
  manifest = { ...manifest, sourceSchemaVersion: manifest.schemaVersion, schemaVersion: SCHEMA_VERSION };
  const source = entries[manifest.entries.source];
  const current = entries[manifest.entries.current];
  const sourceMime = Secure.detectImageMime(source);
  const currentMime = Secure.detectImageMime(current);
  if (sourceMime !== manifest.mime.source || currentMime !== manifest.mime.current) throw new Error('Projectafbeelding en manifest komen niet overeen.');
  if (manifest.entries.preview && Secure.detectImageMime(entries[manifest.entries.preview]) !== 'image/png') throw new Error('Projectvoorbeeld is geen geldige PNG.');
  const sourceDataUrl = bufferToDataUrl(source, sourceMime);
  const currentDataUrl = bufferToDataUrl(current, currentMime);
  return {
    manifest,
    document,
    sourceDataUrl,
    currentDataUrl,
    idMigration: migration.idMigration,
    connectionMigration: migration.connectionMigration,
    scene: { ...document.scene, baseDataUrl: currentDataUrl, originalDataUrl: sourceDataUrl }
  };
}

module.exports = {
  PROJECT_FORMAT,
  SCHEMA_VERSION,
  SUPPORTED_SCHEMA_VERSIONS,
  MAX_PROJECT_BYTES,
  MAX_ENTRY_BYTES,
  MAX_TOTAL_UNCOMPRESSED_BYTES,
  MAX_ZIP_ENTRIES,
  MAX_MANIFEST_BYTES,
  MAX_DOCUMENT_BYTES,
  MAX_ANNOTATIONS,
  safeEntryName,
  encodeZip,
  decodeZip,
  encodeProject,
  decodeProject,
  validateDocument,
  migrateDocument,
  dataUrlToBuffer,
  bufferToDataUrl,
  normalizeAnnotationProperties,
  normalizeAnnotationShadows
};
