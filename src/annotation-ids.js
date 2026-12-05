(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GrabbrAnnotationIds=api;})(typeof self!=='undefined'?self:this,function(){
'use strict';
const VALID_ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
function validAnnotationId(value){return typeof value==='string'&&VALID_ID.test(value);}
function stable(value){if(Array.isArray(value))return`[${value.map(stable).join(',')}]`;if(value&&typeof value==='object')return`{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;return JSON.stringify(value);}
function canonical(item){const copy={...item};delete copy.id;return stable(copy);}
function hash(value){let h=2166136261;for(const char of String(value)){h^=char.charCodeAt(0);h=Math.imul(h,16777619);}return(h>>>0).toString(36);}
function migratedId(item,index,seed,used){const base=`ann-${hash(`${seed}|${index}|${canonical(item)}`)}`;let candidate=base,counter=1;while(used.has(candidate))candidate=`${base}-${counter++}`;return candidate;}
function normalizeAnnotations(annotations,options={}){
  const seed=String(options.seed||'grabbr-scene-v1'),repairDuplicates=options.repairDuplicates!==false,used=new Set(),migrated=[],duplicates=[];
  const result=(Array.isArray(annotations)?annotations:[]).map((source,index)=>{
    const item=JSON.parse(JSON.stringify(source||{}));const current=item.id;
    if(validAnnotationId(current)&&!used.has(current)){used.add(current);return item;}
    if(validAnnotationId(current)&&used.has(current)){duplicates.push({index,id:current});if(!repairDuplicates)throw new Error(`Dubbele annotatie-ID: ${current}`);}
    const reason=validAnnotationId(current)?'duplicate':'missing-or-invalid';item.id=migratedId(item,index,seed,used);used.add(item.id);migrated.push({index,from:validAnnotationId(current)?current:null,to:item.id,reason});return item;
  });
  return{annotations:result,ids:used,report:{migrated,duplicates,changed:migrated.length>0}};
}
function createUniqueId(used=new Set()){
  let id;do{if(globalThis.crypto?.randomUUID)id=globalThis.crypto.randomUUID();else id=`ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,12)}`;}while(used.has(id));return id;
}
function assertUniqueAnnotations(annotations){const used=new Set();for(const item of annotations||[]){if(!validAnnotationId(item?.id))throw new Error('Annotaties moeten een geldige stabiele ID hebben.');if(used.has(item.id))throw new Error(`Dubbele annotatie-ID: ${item.id}`);used.add(item.id);}return true;}
return{VALID_ID,validAnnotationId,normalizeAnnotations,createUniqueId,assertUniqueAnnotations};
});
