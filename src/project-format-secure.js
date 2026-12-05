'use strict';

const path = require('node:path');

const MAX_PROJECT_BYTES = 220 * 1024 * 1024;
const MAX_ENTRY_BYTES = 100 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 210 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 8;
const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_DOCUMENT_BYTES = 16 * 1024 * 1024;
const MAX_ANNOTATIONS = 10_000;
const MAX_JSON_DEPTH = 32;
const MAX_JSON_NODES = 250_000;
const MAX_JSON_STRING_BYTES = 1024 * 1024;
const SAFE_ZIP_FLAGS = 0x0800;
const BLOCKED_JSON_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function safeEntryName(name) {
  if (typeof name !== 'string' || !name || Buffer.byteLength(name, 'utf8') > 240 || name.includes('\\') || name.includes('\0')) return false;
  const normalized = path.posix.normalize(name);
  if (normalized !== name || normalized.startsWith('/') || normalized.startsWith('../') || normalized.includes('/../') || /^[A-Za-z]:/.test(normalized)) return false;
  return name.split('/').every(part => part && part !== '.' && part !== '..');
}

function assertProjectBuffer(buffer) {
  if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(buffer);
  if (buffer.length === 0 || buffer.length > MAX_PROJECT_BYTES) throw new Error('Grabbr-project is leeg of groter dan de toegestane limiet.');
  return buffer;
}

function assertZipFlags(flags) {
  if ((flags & ~SAFE_ZIP_FLAGS) !== 0) throw new Error('Versleutelde ZIP-items, data descriptors en onbekende ZIP-vlaggen worden niet ondersteund.');
}

function readEndOfCentralDirectory(buffer) {
  if (buffer.length < 22) throw new Error('Geen leesbare ZIP-items gevonden.');
  const offset = buffer.length - 22;
  if (buffer.readUInt32LE(offset) !== 0x06054b50) throw new Error('ZIP-project heeft geen geldige centrale directory of bevat niet-toegestane trailing data.');
  const disk = buffer.readUInt16LE(offset + 4);
  const centralDisk = buffer.readUInt16LE(offset + 6);
  const entriesOnDisk = buffer.readUInt16LE(offset + 8);
  const entriesTotal = buffer.readUInt16LE(offset + 10);
  const centralSize = buffer.readUInt32LE(offset + 12);
  const centralOffset = buffer.readUInt32LE(offset + 16);
  const commentLength = buffer.readUInt16LE(offset + 20);
  if (disk !== 0 || centralDisk !== 0 || entriesOnDisk !== entriesTotal || commentLength !== 0) throw new Error('Multi-disk-, ZIP64- en ZIP-commentaarprojecten worden niet ondersteund.');
  if (entriesTotal < 1 || entriesTotal > MAX_ZIP_ENTRIES) throw new Error('Grabbr-project bevat te veel ZIP-items.');
  if (centralOffset + centralSize !== offset) throw new Error('ZIP-project heeft een inconsistente centrale directory.');
  return { offset, entriesTotal, centralSize, centralOffset };
}

function parseCentralDirectory(buffer, end) {
  const records = [];
  let cursor = end.centralOffset;
  for (let index = 0; index < end.entriesTotal; index++) {
    if (cursor + 46 > end.offset || buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error('ZIP-project heeft een beschadigde centrale directory.');
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const crc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const diskStart = buffer.readUInt16LE(cursor + 34);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    assertZipFlags(flags);
    if (![0, 8].includes(method) || diskStart !== 0) throw new Error('ZIP-project gebruikt een niet-ondersteunde indeling.');
    if (compressedSize > MAX_ENTRY_BYTES || uncompressedSize > MAX_ENTRY_BYTES) throw new Error('Projectitem is te groot.');
    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLength;
    const recordEnd = nameEnd + extraLength + commentLength;
    if (recordEnd > end.offset) throw new Error('Afgekapt ZIP-project.');
    const name = buffer.subarray(nameStart, nameEnd).toString('utf8');
    if (!safeEntryName(name)) throw new Error(`Onveilig projectpad: ${name}`);
    records.push({ name, flags, method, crc, compressedSize, uncompressedSize, localOffset });
    cursor = recordEnd;
  }
  if (cursor !== end.offset) throw new Error('ZIP-project bevat onverwachte centrale-directorydata.');
  return records;
}

function assertCentralRecord(local, central) {
  for (const key of ['name', 'flags', 'method', 'crc', 'compressedSize', 'uncompressedSize', 'localOffset']) {
    if (local[key] !== central[key]) throw new Error(`ZIP-metadata voor ${local.name} is inconsistent.`);
  }
}

function validateJsonValue(value, label) {
  const stack = [{ value, depth: 0 }];
  let nodes = 0;
  while (stack.length) {
    const current = stack.pop();
    nodes += 1;
    if (nodes > MAX_JSON_NODES) throw new Error(`${label} bevat te veel waarden.`);
    if (current.depth > MAX_JSON_DEPTH) throw new Error(`${label} is te diep genest.`);
    const item = current.value;
    if (item === null || typeof item === 'boolean') continue;
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) throw new Error(`${label} bevat een ongeldig getal.`);
      continue;
    }
    if (typeof item === 'string') {
      if (Buffer.byteLength(item, 'utf8') > MAX_JSON_STRING_BYTES) throw new Error(`${label} bevat een te lange tekstwaarde.`);
      continue;
    }
    if (Array.isArray(item)) {
      if (item.length > 100_000) throw new Error(`${label} bevat een te grote lijst.`);
      for (const child of item) stack.push({ value: child, depth: current.depth + 1 });
      continue;
    }
    if (!item || typeof item !== 'object' || Object.getPrototypeOf(item) !== Object.prototype) throw new Error(`${label} bevat een ongeldig object.`);
    const keys = Object.keys(item);
    if (keys.length > 2_000) throw new Error(`${label} bevat een object met te veel velden.`);
    for (const key of keys) {
      if (BLOCKED_JSON_KEYS.has(key) || Buffer.byteLength(key, 'utf8') > 128) throw new Error(`${label} bevat een onveilige veldnaam.`);
      stack.push({ value: item[key], depth: current.depth + 1 });
    }
  }
  return value;
}

function parseBoundedJson(bytes, maximumBytes, label) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > maximumBytes) throw new Error(`${label} ontbreekt of is te groot.`);
  let value;
  try { value = JSON.parse(bytes.toString('utf8')); }
  catch { throw new Error(`${label} is beschadigd.`); }
  if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error(`${label} moet een JSON-object zijn.`);
  return validateJsonValue(value, label);
}

function detectImageMime(bytes) {
  if (!Buffer.isBuffer(bytes)) bytes = Buffer.from(bytes);
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) && bytes.subarray(12, 16).toString('ascii') === 'IHDR') {
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    if (width < 1 || height < 1 || width > 100_000 || height > 100_000 || width * height > 400_000_000) throw new Error('Projectafbeelding heeft ongeldige afmetingen.');
    return 'image/png';
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9) return 'image/jpeg';
  throw new Error('Projectafbeelding is geen geldige PNG of JPEG.');
}

function validateManifest(manifest, entries) {
  if (manifest.format !== 'grabbr-project' || !Number.isSafeInteger(manifest.schemaVersion)) throw new Error('Niet-ondersteunde Grabbr-projectversie.');
  if (typeof manifest.name !== 'string' || manifest.name.length > 120) throw new Error('Projectnaam is ongeldig.');
  if (typeof manifest.createdAt !== 'string' || manifest.createdAt.length > 64 || !Number.isFinite(Date.parse(manifest.createdAt))) throw new Error('Projectdatum is ongeldig.');
  if (!manifest.entries || Array.isArray(manifest.entries) || typeof manifest.entries !== 'object') throw new Error('Projectmanifest mist de itemlijst.');
  if (manifest.entries.document !== 'document.json') throw new Error('Projectmanifest verwijst niet naar document.json.');
  if (!/^source\/original\.(?:png|jpg)$/.test(manifest.entries.source || '') || !/^source\/current\.(?:png|jpg)$/.test(manifest.entries.current || '')) throw new Error('Projectmanifest bevat ongeldige afbeeldingspaden.');
  if (manifest.entries.source === manifest.entries.current) throw new Error('Bron- en actuele projectafbeelding moeten afzonderlijke items zijn.');
  if (manifest.entries.preview !== null && manifest.entries.preview !== 'preview.png') throw new Error('Projectmanifest bevat een ongeldig voorbeeldpad.');
  if (!manifest.mime || !['image/png', 'image/jpeg'].includes(manifest.mime.source) || !['image/png', 'image/jpeg'].includes(manifest.mime.current)) throw new Error('Projectmanifest bevat ongeldige afbeeldingsformaten.');
  const allowed = new Set(['manifest.json', 'document.json', manifest.entries.source, manifest.entries.current]);
  if (manifest.entries.preview) allowed.add(manifest.entries.preview);
  for (const name of allowed) if (!entries[name]) throw new Error(`Projectitem ontbreekt: ${name}`);
  for (const name of Object.keys(entries)) if (!allowed.has(name)) throw new Error(`Onverwacht projectitem: ${name}`);
  return manifest;
}

function validateDocumentEnvelope(document, supportedSchemaVersions) {
  if (!supportedSchemaVersions.has(document.schemaVersion) || !document.scene || Array.isArray(document.scene) || typeof document.scene !== 'object') throw new Error('Ongeldig of niet-ondersteund Grabbr-project.');
  if (!Array.isArray(document.scene.annotations) || document.scene.annotations.length > MAX_ANNOTATIONS) throw new Error('Project bevat geen geldige annotatielijst of te veel annotaties.');
  for (const item of document.scene.annotations) if (!item || Array.isArray(item) || typeof item !== 'object') throw new Error('Project bevat een ongeldige annotatie.');
  if (document.extensions !== undefined && (!document.extensions || Array.isArray(document.extensions) || typeof document.extensions !== 'object')) throw new Error('Projectextensies zijn ongeldig.');
  return document;
}

module.exports = {
  MAX_PROJECT_BYTES,
  MAX_ENTRY_BYTES,
  MAX_TOTAL_UNCOMPRESSED_BYTES,
  MAX_ZIP_ENTRIES,
  MAX_MANIFEST_BYTES,
  MAX_DOCUMENT_BYTES,
  MAX_ANNOTATIONS,
  safeEntryName,
  assertProjectBuffer,
  readEndOfCentralDirectory,
  parseCentralDirectory,
  assertCentralRecord,
  parseBoundedJson,
  detectImageMime,
  validateManifest,
  validateDocumentEnvelope
};
