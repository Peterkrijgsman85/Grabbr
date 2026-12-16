'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { runProcess } = require('./native-clipboard.js');
const { extensionOf } = require('./image-file.js');

const MACOS_IMAGE_DECODER = '/usr/bin/sips';
const MAX_DECODED_IMAGE_BYTES = 256 * 1024 * 1024;

function macosNativeDecodeCommand(sourcePath, outputPath) {
  return {
    command: MACOS_IMAGE_DECODER,
    args: ['--setProperty', 'format', 'png', sourcePath, '--out', outputPath],
    input: Buffer.alloc(0),
    label: 'macOS ImageIO-decoder'
  };
}

function isMacosNativeFormat(filePath) {
  return ['heic', 'heif'].includes(extensionOf(filePath));
}

function createElectronImage(bytes, nativeImageApi) {
  if (!nativeImageApi || typeof nativeImageApi.createFromBuffer !== 'function') throw new TypeError('Electron image-decoder ontbreekt.');
  const image = nativeImageApi.createFromBuffer(Buffer.from(bytes));
  if (!image || typeof image.isEmpty !== 'function' || image.isEmpty()) throw new Error('Het bestand bevat geen leesbare afbeelding.');
  return image;
}

async function decodeImageForAnnotation(loaded, nativeImageApi, options = {}) {
  if (!loaded?.filePath || !Buffer.isBuffer(loaded.bytes)) throw new TypeError('Ongeldige afbeeldingsbron.');
  const platform = options.platform || process.platform;
  if (!isMacosNativeFormat(loaded.filePath)) {
    return { image:createElectronImage(loaded.bytes,nativeImageApi), decoder:'electron' };
  }
  if (platform !== 'darwin') throw new Error('HEIC en HEIF worden alleen op macOS ondersteund.');

  const fsApi = options.fsApi || fs;
  const decoderPath = options.decoderPath || MACOS_IMAGE_DECODER;
  try { await fsApi.access(decoderPath); }
  catch { throw new Error(`De native macOS-afbeeldingsdecoder ontbreekt of is niet toegankelijk: ${decoderPath}`); }

  const tempDirectory = await fsApi.mkdtemp(path.join((options.osApi || os).tmpdir(), 'grabbr-image-decode-'));
  const outputPath = path.join(tempDirectory, 'decoded.png');
  try {
    const command = { ...macosNativeDecodeCommand(loaded.filePath,outputPath), command:decoderPath };
    if (options.runProcessImpl) await options.runProcessImpl(command);
    else await runProcess(command,{timeoutMs:options.timeoutMs||45000,spawnImpl:options.spawnImpl});
    const info = await fsApi.stat(outputPath);
    if (!info.isFile() || info.size < 1) throw new Error('De native macOS-decoder leverde geen afbeelding op.');
    if (info.size > MAX_DECODED_IMAGE_BYTES) throw new Error('De gedecodeerde afbeelding is groter dan 256 MB.');
    const decodedBytes = await fsApi.readFile(outputPath);
    return { image:createElectronImage(decodedBytes,nativeImageApi), decoder:'macos-imageio' };
  } finally {
    await fsApi.rm(tempDirectory,{recursive:true,force:true}).catch(()=>{});
  }
}

module.exports = { MACOS_IMAGE_DECODER, MAX_DECODED_IMAGE_BYTES, macosNativeDecodeCommand, isMacosNativeFormat, createElectronImage, decodeImageForAnnotation };
