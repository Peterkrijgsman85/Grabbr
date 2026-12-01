const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {parseChecksumManifest,checksumForAsset,verifyFileChecksum}=require('../src/update-integrity.js');

const version=require('../package.json').version;
const filename=`Grabbr-${version}-macOS-arm64.dmg`;
const digest=crypto.createHash('sha256').update('grabbr').digest('hex');

test('SHA256SUMS wordt strikt geparseerd en koppelt exact op assetnaam',()=>{
  const manifest=`${digest}  ${filename}\n${'b'.repeat(64)} *Grabbr-${version}-Windows-x64-Setup.exe\n`;
  const entries=parseChecksumManifest(manifest);
  assert.equal(entries.size,2);
  assert.equal(checksumForAsset(entries,filename),digest);
  assert.throws(()=>checksumForAsset(entries,`Grabbr-${version}-macOS-arm64.zip`),/Geen geldige SHA-256/);
});

test('ongeldige, dubbele en padbevattende manifestregels worden geweigerd',()=>{
  assert.throws(()=>parseChecksumManifest(`niet-een-hash  ${filename}`),/ongeldige regel/);
  assert.throws(()=>parseChecksumManifest(`${digest}  ../${filename}`),/onveilige bestandsnaam/);
  assert.throws(()=>parseChecksumManifest(`${digest}  ${filename}\n${digest}  ${filename}`),/meer dan eenmaal/);
});

test('gedownload bestand moet byte-voor-byte met gepubliceerde SHA-256 overeenkomen',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'grabbr-integrity-'));
  const filePath=path.join(directory,filename);
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  await fs.writeFile(filePath,'grabbr');
  const verified=await verifyFileChecksum(filePath,digest);
  assert.equal(verified.verified,true);
  assert.equal(verified.digest,digest);
  await assert.rejects(verifyFileChecksum(filePath,'0'.repeat(64)),error=>error.code==='ERR_UPDATE_INTEGRITY');
});
