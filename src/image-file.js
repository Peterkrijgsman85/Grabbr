'use strict';

const path = require('node:path');

const IMAGE_EXTENSIONS = Object.freeze(['png', 'jpg', 'jpeg', 'webp']);
const MACOS_IMAGE_EXTENSIONS = Object.freeze(['heic', 'heif']);
const MAX_IMAGE_BYTES = 64 * 1024 * 1024;

function extensionOf(filePath) {
  if (typeof filePath !== 'string') return '';
  return path.extname(filePath).slice(1).toLowerCase();
}

function supportedImageExtensions(platform = process.platform) {
  return platform === 'darwin' ? [...IMAGE_EXTENSIONS,...MACOS_IMAGE_EXTENSIONS] : [...IMAGE_EXTENSIONS];
}

function isSupportedImagePath(filePath, platform = process.platform) {
  return supportedImageExtensions(platform).includes(extensionOf(filePath));
}

function openableFileKind(filePath, platform = process.platform) {
  if (typeof filePath !== 'string' || !filePath.trim()) return null;
  if (extensionOf(filePath) === 'grabbr') return 'project';
  return isSupportedImagePath(filePath,platform) ? 'image' : null;
}

function findOpenablePath(argv = [], platform = process.platform) {
  if (!Array.isArray(argv)) return null;
  return argv.find(value => openableFileKind(value,platform)) || null;
}

function imageDialogFilters(platform = process.platform) {
  const filters = [
    { name:'Afbeeldingen', extensions:supportedImageExtensions(platform) },
    { name:'PNG-afbeelding', extensions:['png'] },
    { name:'JPEG-afbeelding', extensions:['jpg', 'jpeg'] },
    { name:'WebP-afbeelding', extensions:['webp'] }
  ];
  if(platform==='darwin')filters.push({name:'HEIC/HEIF-afbeelding',extensions:[...MACOS_IMAGE_EXTENSIONS]});
  return filters;
}

function imageBaseName(filePath) {
  return path.basename(String(filePath || ''), path.extname(String(filePath || ''))) || 'Afbeelding';
}

async function readImageFile(filePath, fsApi, platform = process.platform) {
  if (!fsApi || typeof fsApi.stat !== 'function' || typeof fsApi.readFile !== 'function') throw new TypeError('Bestands-API ontbreekt.');
  const resolved = path.resolve(String(filePath || ''));
  if (!isSupportedImagePath(resolved,platform)) throw new Error(platform==='darwin'?'Kies een PNG-, JPEG-, WebP-, HEIC- of HEIF-afbeelding.':'Kies een PNG-, JPEG- of WebP-afbeelding.');
  const info = await fsApi.stat(resolved);
  if (!info.isFile()) throw new Error('De gekozen afbeelding is geen regulier bestand.');
  if (info.size < 1) throw new Error('De gekozen afbeelding is leeg.');
  if (info.size > MAX_IMAGE_BYTES) throw new Error('De gekozen afbeelding is groter dan 64 MB.');
  return {
    filePath:resolved,
    bytes:await fsApi.readFile(resolved),
    name:path.basename(resolved),
    baseName:imageBaseName(resolved)
  };
}

module.exports = { IMAGE_EXTENSIONS, MACOS_IMAGE_EXTENSIONS, MAX_IMAGE_BYTES, extensionOf, supportedImageExtensions, isSupportedImagePath, openableFileKind, findOpenablePath, imageDialogFilters, imageBaseName, readImageFile };