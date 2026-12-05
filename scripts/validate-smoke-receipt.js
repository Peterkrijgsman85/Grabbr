'use strict';

const fs = require('node:fs');
const path = require('node:path');
const pkg = require('../package.json');

const [receiptArgument, expectedPlatform, expectedArchitecture] = process.argv.slice(2);
if (!receiptArgument || !expectedPlatform || !expectedArchitecture) {
  console.error('Gebruik: node scripts/validate-smoke-receipt.js <receipt.json> <platform> <architectuur>');
  process.exit(2);
}
const receiptPath = path.resolve(receiptArgument);
let receipt;
try { receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8')); }
catch (error) { console.error(`Smoke-receipt ontbreekt of is ongeldig: ${error.message}`); process.exit(1); }
const errors = [];
if (receipt.schemaVersion !== 2) errors.push('onbekende receiptversie');
if (receipt.ok !== true) errors.push(receipt.reason || 'packaged app rapporteerde geen succes');
if (receipt.version !== pkg.version) errors.push(`versie ${receipt.version} != ${pkg.version}`);
if (receipt.platform !== expectedPlatform) errors.push(`platform ${receipt.platform} != ${expectedPlatform}`);
if (receipt.architecture !== expectedArchitecture) errors.push(`architectuur ${receipt.architecture} != ${expectedArchitecture}`);
if (!/^\d+\./.test(String(receipt.electron || ''))) errors.push('Electron-runtime ontbreekt');
if (receipt.handshake !== 'home-ready') errors.push(`onverwachte preload-handshake: ${receipt.handshake}`);
if (!Array.isArray(receipt.missingApi) || receipt.missingApi.length) errors.push(`preload-API onvolledig: ${(receipt.missingApi || []).join(', ')}`);
if (!Number.isInteger(receipt.requiredApiCount) || receipt.requiredApiCount < 7) errors.push('preload-API-contract is niet volledig gevalideerd');
if (receipt.settingsSnapshot !== true) errors.push('instellingensnapshot ontbreekt of is ongeldig');
if (!String(receipt.url || '').startsWith('file:')) errors.push('hoofdvenster laadde geen lokale file-URL');
if (errors.length) { console.error(`Packaged smoke-test mislukt: ${errors.join('; ')}`); process.exit(1); }
console.log(`Packaged smoke-test geslaagd: ${receipt.version} ${receipt.platform}/${receipt.architecture}, Electron ${receipt.electron}`);
