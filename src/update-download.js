'use strict';
const path=require('node:path');
const fs=require('node:fs/promises');
const {safeDownloadFilename,isAllowedDownloadRedirectUrl}=require('./update-assets.js');
function progressPayload(received,total){const safeReceived=Math.max(0,Number(received)||0),safeTotal=Math.max(0,Number(total)||0);return{received:safeReceived,total:safeTotal,percent:safeTotal>0?Math.min(100,Math.round(safeReceived/safeTotal*100)):null};}
function validateDestination(filePath,expectedName){if(typeof filePath!=='string'||!filePath)return false;const resolved=path.resolve(filePath),base=path.basename(resolved);return safeDownloadFilename(base)!==null&&base===expectedName;}
async function nextAvailableDownloadPath(downloadDirectory,assetName,{access=fs.access,mkdir=fs.mkdir,maxAttempts=1000}={}){
  if(typeof downloadDirectory!=='string'||!downloadDirectory||safeDownloadFilename(assetName)!==assetName)throw new Error('Ongeldige standaard downloadmap of assetnaam.');
  const directory=path.resolve(downloadDirectory);await mkdir(directory,{recursive:true});
  const extension=path.extname(assetName),stem=extension?assetName.slice(0,-extension.length):assetName;
  for(let attempt=0;attempt<maxAttempts;attempt+=1){
    const filename=attempt===0?assetName:`${stem}-${attempt+1}${extension}`,destination=path.join(directory,filename);
    try{await access(destination);}catch(error){if(error?.code==='ENOENT')return destination;throw error;}
  }
  throw new Error('Geen vrije bestandsnaam beschikbaar in de standaard downloadmap.');
}
function observeDownloadItem(item,{destination,onStatus=()=>{},allowedUrl=isAllowedDownloadRedirectUrl,verify=null}={}){
  if(!item||typeof item.on!=='function'||!validateDestination(destination,path.basename(destination)))return Promise.reject(new Error('Ongeldige downloadbestemming of DownloadItem.'));
  item.setSavePath(destination);onStatus({state:'starting',filePath:destination,...progressPayload(0,item.getTotalBytes?.()||0)});
  return new Promise((resolve,reject)=>{
    let settled=false;
    const fail=reason=>{if(settled)return;settled=true;try{item.cancel?.();}catch{}const error=reason instanceof Error?reason:new Error(String(reason));onStatus({state:'error',message:error.message});reject(error);};
    const redirectsAreSafe=()=>{const chain=item.getURLChain?.()||[];return chain.every(url=>allowedUrl(url));};
    item.on('updated',(_event,state)=>{if(!redirectsAreSafe())return fail(new Error('Downloadredirect naar een niet-toegestane host geblokkeerd.'));if(state==='interrupted')return fail(new Error('Download is onderbroken.'));onStatus({state:state==='progressing'?'downloading':state,filePath:destination,...progressPayload(item.getReceivedBytes?.(),item.getTotalBytes?.())});});
    item.once('done',async(_event,state)=>{
      if(settled)return;
      if(!redirectsAreSafe())return fail(new Error('Downloadredirect naar een niet-toegestane host geblokkeerd.'));
      if(state==='completed'){
        settled=true;
        try{
          onStatus({state:'verifying',message:'Download cryptografisch verifiëren…',filePath:destination,...progressPayload(item.getReceivedBytes?.(),item.getTotalBytes?.())});
          const verification=typeof verify==='function'?await verify(destination):null;
          const result={ok:true,state:'completed',message:verification?.verified?'Download voltooid en SHA-256 gecontroleerd.':'Download voltooid.',filePath:destination,verification,...progressPayload(item.getReceivedBytes?.(),item.getTotalBytes?.())};
          onStatus(result);resolve(result);
        }catch(error){settled=false;fail(error);}
      }else if(state==='cancelled')fail(new Error('Download geannuleerd.'));
      else fail(new Error(`Download mislukt: ${state}.`));
    });
  });
}
module.exports={progressPayload,validateDestination,nextAvailableDownloadPath,observeDownloadItem};
