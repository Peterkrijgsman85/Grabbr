'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  MACOS_IMAGE_DECODER,
  macosNativeDecodeCommand,
  isMacosNativeFormat,
  decodeImageForAnnotation
} = require('../src/native-image-decode.js');

// Mock only the decoder executable availability; keep real temp-file I/O.
const mockedDecoderFs = {
  ...fs,
  access: async target => target === '/bin/true' ? undefined : fs.access(target)
};

function fakeNativeImage(expectedBytes) {
  return {
    createFromBuffer(bytes) {
      assert.deepEqual(Buffer.from(bytes),expectedBytes);
      return {isEmpty:()=>false,toDataURL:()=> 'data:image/png;base64,AA=='};
    }
  };
}

test('native macOS-opdracht gebruikt sips zonder shell of wijziging van de bron', () => {
  const command=macosNativeDecodeCommand('/Users/test/bron foto.heic','/private/tmp/decoded.png');
  assert.equal(command.command,MACOS_IMAGE_DECODER);
  assert.deepEqual(command.args,['--setProperty','format','png','/Users/test/bron foto.heic','--out','/private/tmp/decoded.png']);
  assert.deepEqual(command.input,Buffer.alloc(0));
  assert.equal(isMacosNativeFormat('foto.HEIC'),true);
  assert.equal(isMacosNativeFormat('foto.heif'),true);
  assert.equal(isMacosNativeFormat('foto.webp'),false);
});

test('PNG, JPEG en WebP blijven de bestaande Electron-decoder gebruiken', async () => {
  const bytes=Buffer.from([137,80,78,71]);
  const result=await decodeImageForAnnotation({filePath:'/tmp/test.png',bytes},fakeNativeImage(bytes),{platform:'win32'});
  assert.equal(result.decoder,'electron');
});

test('HEIC en HEIF worden buiten macOS fail-closed geweigerd', async () => {
  await assert.rejects(()=>decodeImageForAnnotation({filePath:'C:/test.heic',bytes:Buffer.from('original')},fakeNativeImage(Buffer.alloc(0)),{platform:'win32'}),/alleen op macOS/);
});

test('macOS HEIC-decodering behoudt het origineel, gebruikt een tijdelijke PNG en ruimt die altijd op', async t => {
  const decoded=Buffer.from([137,80,78,71,13,10,26,10]);
  const original=Buffer.from('ongewijzigde originele bytes');
  const sourceDirectory=await fs.mkdtemp(path.join(os.tmpdir(),'grabbr-image-source-'));
  t.after(()=>fs.rm(sourceDirectory,{recursive:true,force:true}));
  const sourcePath=path.join(sourceDirectory,'original.heic');
  await fs.writeFile(sourcePath,original);
  let command;
  let temporaryDirectory;
  const result=await decodeImageForAnnotation(
    {filePath:sourcePath,bytes:original},
    fakeNativeImage(decoded),
    {
      platform:'darwin',
      decoderPath:'/bin/true',fsApi:mockedDecoderFs,
      runProcessImpl:async spec=>{
        command=spec;
        const outputPath=spec.args.at(-1);
        temporaryDirectory=path.dirname(outputPath);
        await fs.writeFile(outputPath,decoded);
      }
    }
  );
  assert.equal(result.decoder,'macos-imageio');
  assert.equal(command.command,'/bin/true');
  assert.equal(command.args.at(-2),'--out');
  assert.deepEqual(await fs.readFile(sourcePath),original);
  await assert.rejects(()=>fs.access(temporaryDirectory));
});

test('een lege native decode-uitvoer wordt geweigerd en opgeruimd', async () => {
  let temporaryDirectory;
  await assert.rejects(()=>decodeImageForAnnotation(
    {filePath:'/Users/test/original.heif',bytes:Buffer.from('original')},
    fakeNativeImage(Buffer.alloc(0)),
    {
      platform:'darwin',decoderPath:'/bin/true',fsApi:mockedDecoderFs,osApi:os,
      runProcessImpl:async spec=>{
        const outputPath=spec.args.at(-1);temporaryDirectory=path.dirname(outputPath);await fs.writeFile(outputPath,Buffer.alloc(0));
      }
    }
  ),/leverde geen afbeelding op/);
  await assert.rejects(()=>fs.access(temporaryDirectory));
});
