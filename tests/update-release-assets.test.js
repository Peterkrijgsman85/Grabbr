const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {selectReleaseAssets}=require('../src/update-assets.js');
const root=path.join(__dirname,'..');
const workflow=fs.readFileSync(path.join(root,'.github/workflows/release.yml'),'utf8');
const packageVersion=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;

test('directe updatedownload kiest exact de assets die de releaseworkflow publiceert',()=>{
  const repository='Peterkrijgsman85/Grabbr',version=packageVersion;
  const names=[`Grabbr-${version}-macOS-arm64.zip`,`Grabbr-${version}-macOS-arm64.dmg`,`Grabbr-${version}-Windows-x64-Setup.exe`,`Grabbr-${version}-Windows-x64-Portable.exe`,`Grabbr-${version}-SHA256SUMS.txt`];
  const assets=names.map(name=>({name,browser_download_url:`https://github.com/${repository}/releases/download/v${version}/${name}`}));
  const release={tag_name:`v${version}`,draft:false,prerelease:false,assets};
  assert.equal(selectReleaseAssets(release,{repository,platform:'darwin',arch:'arm64'}).primary.name,names[1]);
  const windows=selectReleaseAssets(release,{repository,platform:'win32',arch:'x64'});
  assert.equal(windows.primary.name,names[2]);assert.equal(windows.portable.name,names[3]);
  assert.equal(windows.checksums.name,names[4]);
  for(const pattern of ['Grabbr-${VERSION}-macOS-arm64.zip','Grabbr-${VERSION}-macOS-arm64.dmg','Grabbr-$env:VERSION-Windows-x64-Setup.exe','Grabbr-$env:VERSION-Windows-x64-Portable.exe'])assert.ok(workflow.includes(pattern),pattern);
});

test('direct downloaden blijft handmatig en installeert nooit automatisch',()=>{
  const main=fs.readFileSync(path.join(root,'main.js'),'utf8');
  const start=main.slice(main.indexOf('async function startUpdateDownload'),main.indexOf('function nativeStartupState'));
  assert.match(start,/app\.getPath\('downloads'\)/);assert.doesNotMatch(start,/showSaveDialog/);assert.match(main,/updates:download/);
  assert.doesNotMatch(main,/autoUpdater|quitAndInstall/);
});