'use strict';

const path = require('node:path');
const { normalizeRepository, parseSemver } = require('./update-check.js');

const ALLOWED_REDIRECT_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com'
]);

function releaseVersion(release) {
  const tag=String(release?.tag_name||'');
  return parseSemver(tag) ? tag.replace(/^v/i,'') : null;
}
function safeDownloadFilename(name) {
  const value=String(name||'');
  if(!value||value!==path.basename(value)||value.includes('/')||value.includes('\\')||value.includes('\0')||value==='.'||value==='..')return null;
  return /^[A-Za-z0-9][A-Za-z0-9._ -]{0,179}$/.test(value)?value:null;
}
function isExpectedAssetUrl(url,repository,version,filename) {
  try{
    const parsed=new URL(url),repo=normalizeRepository(repository),safe=safeDownloadFilename(filename);
    if(!repo||!safe||parsed.protocol!=='https:'||parsed.hostname!=='github.com'||parsed.search||parsed.hash)return false;
    const parts=decodeURIComponent(parsed.pathname).split('/').filter(Boolean);
    if(parts.length!==6)return false;
    return `${parts[0]}/${parts[1]}`.toLowerCase()===repo.toLowerCase()&&parts[2]==='releases'&&parts[3]==='download'&&parts[4].replace(/^v/i,'')===version&&parts[5]===safe;
  }catch{return false;}
}
function isAllowedDownloadRedirectUrl(url) { try { const parsed=new URL(url);return parsed.protocol==='https:'&&ALLOWED_REDIRECT_HOSTS.has(parsed.hostname); } catch { return false; } }
function validatedAsset(asset,release,repository,expectedName,kind){
  if(!asset||asset.name!==expectedName||!safeDownloadFilename(asset.name)||!isExpectedAssetUrl(asset.browser_download_url,repository,releaseVersion(release),asset.name))return null;
  return {kind,name:asset.name,url:asset.browser_download_url,size:Number.isFinite(asset.size)?asset.size:null,contentType:asset.content_type||null};
}
function exactAsset(assets,name){const matches=(Array.isArray(assets)?assets:[]).filter(asset=>asset?.name===name);if(matches.length>1)throw new Error(`Meerdere release-assets met naam ${name}; downloaden is geblokkeerd.`);return matches[0]||null;}
function selectReleaseAssets(release,{repository,platform,arch}={}){
  const repo=normalizeRepository(repository),version=releaseVersion(release);
  if(!repo||!version||!release||release.draft||release.prerelease)throw new Error('Release of repository is niet geldig voor directe download.');
  if(!((platform==='darwin'&&arch==='arm64')||(platform==='win32'&&arch==='x64')))throw new Error(`Directe download wordt niet ondersteund voor ${platform}/${arch}.`);
  const assets=release.assets||[];
  const checksumName=`Grabbr-${version}-SHA256SUMS.txt`;
  const checksums=validatedAsset(exactAsset(assets,checksumName),release,repo,checksumName,'checksums');
  if(!checksums)throw new Error('Geen geldig SHA-256-manifest in deze release gevonden; direct downloaden is geblokkeerd.');
  if(platform==='darwin'&&arch==='arm64'){
    const dmgName=`Grabbr-${version}-macOS-arm64.dmg`,zipName=`Grabbr-${version}-macOS-arm64.zip`;
    const dmg=validatedAsset(exactAsset(assets,dmgName),release,repo,dmgName,'dmg');
    const zip=validatedAsset(exactAsset(assets,zipName),release,repo,zipName,'zip');
    if(!dmg&&!zip)throw new Error('Geen geldige Grabbr macOS arm64 DMG of ZIP in deze release gevonden.');
    return {platform,arch,version,primary:dmg||zip,fallback:dmg?zip:null,portable:null,checksums};
  }
  if(platform==='win32'&&arch==='x64'){
    const setupName=`Grabbr-${version}-Windows-x64-Setup.exe`,portableName=`Grabbr-${version}-Windows-x64-Portable.exe`;
    const setup=validatedAsset(exactAsset(assets,setupName),release,repo,setupName,'setup');
    const portable=validatedAsset(exactAsset(assets,portableName),release,repo,portableName,'portable');
    if(!setup)throw new Error('Geen geldige Grabbr Windows x64 Setup in deze release gevonden.');
    return {platform,arch,version,primary:setup,fallback:null,portable,checksums};
  }
  throw new Error(`Directe download wordt niet ondersteund voor ${platform}/${arch}.`);
}

module.exports={ALLOWED_REDIRECT_HOSTS,releaseVersion,safeDownloadFilename,isExpectedAssetUrl,isAllowedDownloadRedirectUrl,selectReleaseAssets};
