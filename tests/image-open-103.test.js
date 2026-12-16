'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  IMAGE_EXTENSIONS,
  MACOS_IMAGE_EXTENSIONS,
  MAX_IMAGE_BYTES,
  supportedImageExtensions,
  isSupportedImagePath,
  openableFileKind,
  findOpenablePath,
  imageDialogFilters,
  imageBaseName,
  readImageFile
} = require('../src/image-file.js');

const root = path.join(__dirname, '..');

test('PNG, JPEG en WebP zijn cross-platform; HEIC en HEIF uitsluitend macOS', () => {
  assert.deepEqual(IMAGE_EXTENSIONS, ['png','jpg','jpeg','webp']);
  assert.deepEqual(MACOS_IMAGE_EXTENSIONS,['heic','heif']);
  assert.deepEqual(supportedImageExtensions('win32'),['png','jpg','jpeg','webp']);
  assert.deepEqual(supportedImageExtensions('darwin'),['png','jpg','jpeg','webp','heic','heif']);
  for (const name of ['photo.PNG','photo.jpg','photo.JPEG','photo.webp']) assert.equal(isSupportedImagePath(name), true);
  for (const name of ['photo.HEIC','photo.heif']) {
    assert.equal(isSupportedImagePath(name,'darwin'),true);
    assert.equal(isSupportedImagePath(name,'win32'),false);
  }
  for (const name of ['photo.gif','photo.svg','photo.exe','photo']) assert.equal(isSupportedImagePath(name), false);
  assert.equal(openableFileKind('/tmp/work.grabbr'), 'project');
  assert.equal(openableFileKind('/tmp/photo.png'), 'image');
  assert.equal(openableFileKind('/tmp/readme.txt'), null);
});

test('commandoregelopening kiest alleen het eerste ondersteunde project of beeld', () => {
  assert.equal(findOpenablePath(['Grabbr','--dev','/tmp/readme.txt','/tmp/image.webp','/tmp/later.grabbr']), '/tmp/image.webp');
  assert.equal(findOpenablePath(['Grabbr','--dev']), null);
});

test('open-dialoog toont gecombineerde en formatspecifieke filters', () => {
  const filters=imageDialogFilters('win32');
  assert.deepEqual(filters[0],{name:'Afbeeldingen',extensions:['png','jpg','jpeg','webp']});
  assert.equal(filters.length,4);
  const macFilters=imageDialogFilters('darwin');
  assert.deepEqual(macFilters[0],{name:'Afbeeldingen',extensions:['png','jpg','jpeg','webp','heic','heif']});
  assert.deepEqual(macFilters.at(-1),{name:'HEIC/HEIF-afbeelding',extensions:['heic','heif']});
  assert.equal(imageBaseName('/tmp/my.image.JPEG'),'my.image');
});

test('afbeeldingslezer begrenst type, bestand en grootte vóór decoderen', async t => {
  const directory=await fsp.mkdtemp(path.join(os.tmpdir(),'grabbr-image-open-'));
  t.after(()=>fsp.rm(directory,{recursive:true,force:true}));
  const png=path.join(directory,'test.png');
  await fsp.writeFile(png,Buffer.from([137,80,78,71]));
  const loaded=await readImageFile(png,fsp);
  assert.equal(loaded.filePath,path.resolve(png));
  assert.equal(loaded.name,'test.png');
  assert.equal(loaded.baseName,'test');
  assert.deepEqual(loaded.bytes,Buffer.from([137,80,78,71]));
  await assert.rejects(()=>readImageFile(path.join(directory,'test.txt'),fsp),/PNG-, JPEG-(?:, WebP-, HEIC- of HEIF| of WebP)/);
  await assert.rejects(()=>readImageFile(directory,fsp),/PNG-, JPEG-(?:, WebP-, HEIC- of HEIF| of WebP)|regulier bestand/);
  const fakeFs={stat:async()=>({isFile:()=>true,size:MAX_IMAGE_BYTES+1}),readFile:async()=>assert.fail('oversized bestand mag niet worden gelezen')};
  await assert.rejects(()=>readImageFile('/tmp/large.png',fakeFs),/groter dan 64 MB/);
  const heic=path.join(directory,'test.heic');
  await fsp.writeFile(heic,Buffer.from([0,0,0,24,102,116,121,112]));
  assert.equal((await readImageFile(heic,fsp,'darwin')).name,'test.heic');
  await assert.rejects(()=>readImageFile(heic,fsp,'win32'),/PNG-, JPEG-(?:, WebP-, HEIC- of HEIF| of WebP)/);
});

test('hoofdproces, preload en startscherm bedraden openen naar een veilige annotatiepayload', () => {
  const main=fs.readFileSync(path.join(root,'main.js'),'utf8');
  const preload=fs.readFileSync(path.join(root,'preload.js'),'utf8');
  const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
  const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
  assert.match(main,/async function openImageFile/);
  assert.match(main,/decodeImageForAnnotation\(loaded,nativeImage,\{platform:process\.platform\}\)/);
  assert.match(main,/captureType:'image'/);
  assert.match(main,/historyMode:'new'/);
  assert.match(main,/skipAutoSave:true/);
  assert.match(main,/openIntent:OPEN_INTENTS\.IMAGE/);
  assert.match(preload,/openImageDialog: \(\) => ipcRenderer\.invoke\('image:open-dialog'\)/);
  assert.match(html,/id="openImageBtn"/);
  assert.match(renderer,/window\.grabbr\.openImageDialog\(\)/);
});

test('packaged app registreert projecten en ondersteunde afbeeldingen als bewerkbare bestandstypen', () => {
  const pkg=require('../package.json');
  assert.deepEqual(pkg.build.fileAssociations,[
    {ext:'grabbr',name:'Grabbr-project',description:'Bewerkbaar Grabbr-project',role:'Editor'},
    {ext:['png','jpg','jpeg','webp'],name:'Afbeelding',description:'Afbeelding openen met Grabbr',role:'Editor'}
  ]);
  const macTypes=pkg.build.mac.extendInfo.CFBundleDocumentTypes;
  assert.deepEqual(macTypes[1].CFBundleTypeExtensions,['png','jpg','jpeg','webp','heic','heif']);
  assert.equal(pkg.build.fileAssociations[1].ext.includes('heic'),false);
});