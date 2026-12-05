'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const { safeDownloadFilename } = require('./update-assets.js');

const MAX_MANIFEST_BYTES = 64 * 1024;
const SHA256_PATTERN = /^[a-f0-9]{64}$/i;

function parseChecksumManifest(source) {
  const text = String(source ?? '');
  if (!text || Buffer.byteLength(text, 'utf8') > MAX_MANIFEST_BYTES) {
    throw new Error('Het SHA-256-manifest ontbreekt of is te groot.');
  }
  const entries = new Map();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^([a-f0-9]{64})[\t ]+\*?(.+)$/i);
    if (!match) throw new Error('Het SHA-256-manifest bevat een ongeldige regel.');
    const filename = match[2].trim();
    if (!safeDownloadFilename(filename)) throw new Error('Het SHA-256-manifest bevat een onveilige bestandsnaam.');
    if (entries.has(filename)) throw new Error(`Het SHA-256-manifest bevat ${filename} meer dan eenmaal.`);
    entries.set(filename, match[1].toLowerCase());
  }
  if (!entries.size) throw new Error('Het SHA-256-manifest bevat geen bestanden.');
  return entries;
}

function checksumForAsset(manifest, filename) {
  const safeName = safeDownloadFilename(filename);
  if (!safeName) throw new Error('De update-asset heeft geen veilige bestandsnaam.');
  const entries = manifest instanceof Map ? manifest : parseChecksumManifest(manifest);
  const digest = entries.get(safeName);
  if (!digest || !SHA256_PATTERN.test(digest)) throw new Error(`Geen geldige SHA-256-controlewaarde voor ${safeName} gevonden.`);
  return digest.toLowerCase();
}

function sha256File(filePath, options = {}) {
  const createReadStream = options.createReadStream || fs.createReadStream;
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function verifyFileChecksum(filePath, expectedDigest, options = {}) {
  const expected = String(expectedDigest || '').toLowerCase();
  if (!SHA256_PATTERN.test(expected)) throw new Error('De verwachte SHA-256-controlewaarde is ongeldig.');
  const actual = await sha256File(filePath, options);
  if (actual !== expected) {
    const error = new Error('De gedownloade update komt niet overeen met de gepubliceerde SHA-256-controlewaarde. Het bestand is verwijderd.');
    error.code = 'ERR_UPDATE_INTEGRITY';
    throw error;
  }
  return { algorithm: 'sha256', digest: actual, verified: true };
}

module.exports = {
  MAX_MANIFEST_BYTES,
  parseChecksumManifest,
  checksumForAsset,
  sha256File,
  verifyFileChecksum
};
