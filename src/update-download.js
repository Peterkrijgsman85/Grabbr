'use strict';
const path=require('node:path');
const {safeDownloadFilename,isAllowedDownloadRedirectUrl}=require('./update-assets.js');
function progressPayload(received,total){const safeReceived=Math.max(0,Number(received)||0),safeTotal=Math.max(0,Number(total)||0);return{received:safeReceived,total:safeTotal,percent:safeTotal>0?Math.min(100,Math.round(safeReceived/safeTotal*100)):null};}
function validateDestination(filePath,expectedName){if(typeof filePath!=='string'||!filePath)return false;const resolved=path.resolve(filePath),base=path.basename(resolved);return safeDownloadFilename(base)!==null&&base===expectedName;}
function observeDownloadItem(item,{destination,onStatus=()=>{},allowedUrl=isAllowedDownloadRedirectUrl}={}){
  if(!item||typeof item.on!=='function'||!validateDestination(destination,path.basename(destination)))return Promise.reject(new Error('Ongeldige downloadbestemming of DownloadItem.'));
  item.setSavePath(destination);onStatus({state:'starting',filePath:destination,...progressPayload(0,item.getTotalBytes?.()||0)});
  return new Promise((resolve,reject)=>{
    let settled=false;
    const fail=reason=>{if(settled)return;settled=true;try{item.cancel?.();}catch{}const error=reason instanceof Error?reason:new Error(String(reason));onStatus({state:'error',message:error.message});reject(error);};
    const redirectsAreSafe=()=>{const chain=item.getURLChain?.()||[];return chain.every(url=>allowedUrl(url));};
    item.on('updated',(_event,state)=>{if(!redirectsAreSafe())return fail(new Error('Downloadredirect naar een niet-toegestane host geblokkeerd.'));if(state==='interrupted')return fail(new Error('Download is onderbroken.'));onStatus({state:state==='progressing'?'downloading':state,filePath:destination,...progressPayload(item.getReceivedBytes?.(),item.getTotalBytes?.())});});
    item.once('done',(_event,state)=>{if(settled)return;if(!redirectsAreSafe())return fail(new Error('Downloadredirect naar een niet-toegestane host geblokkeerd.'));if(state==='completed'){settled=true;const result={ok:true,state:'completed',message:'Download voltooid.',filePath:destination,...progressPayload(item.getReceivedBytes?.(),item.getTotalBytes?.())};onStatus(result);resolve(result);}else if(state==='cancelled')fail(new Error('Download geannuleerd.'));else fail(new Error(`Download mislukt: ${state}.`));});
  });
}
module.exports={progressPayload,validateDestination,observeDownloadItem};
