'use strict';

const zlib = require('node:zlib');
const path = require('node:path');
const { normalizeAnnotations, assertUniqueAnnotations } = require('./annotation-ids.js');
const { normalizeObscureIntensity } = require('./obscure-render.js');
const Connections = require('./connection-model.js');
const PROJECT_FORMAT = 'grabbr-project';
const SCHEMA_VERSION = 3;
const SUPPORTED_SCHEMA_VERSIONS = new Set([1, 2, SCHEMA_VERSION]);
const MAX_ENTRY_BYTES = 100 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['arrow','line','rect','ellipse','pen','text','step','blur','pixelate','redact']);
const ANNOTATION_SHADOW_TYPES = new Set(['arrow','line','rect','ellipse','text','step']);

const crcTable = (() => { const table = new Uint32Array(256); for (let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0;} return table; })();
function crc32(buffer){let c=0xffffffff;for(const byte of buffer)c=crcTable[(c^byte)&0xff]^(c>>>8);return (c^0xffffffff)>>>0;}
function safeEntryName(name){
  if(typeof name!=='string'||!name||name.includes('\\')||name.includes('\0'))return false;
  const normalized=path.posix.normalize(name);
  return normalized===name&&!normalized.startsWith('/')&&!normalized.startsWith('../')&&!normalized.includes('/../')&&!/^[A-Za-z]:/.test(normalized);
}
function encodeZip(entries){
  const locals=[],centrals=[];let offset=0;
  for(const [name,value] of Object.entries(entries)){
    if(!safeEntryName(name))throw new Error(`Onveilig projectpad: ${name}`);
    const data=Buffer.isBuffer(value)?value:Buffer.from(value);const nameBytes=Buffer.from(name);const crc=crc32(data);
    const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt16LE(0,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(nameBytes.length,26);
    locals.push(local,nameBytes,data);
    const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x800,8);central.writeUInt16LE(0,10);central.writeUInt32LE(crc,16);central.writeUInt32LE(data.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(nameBytes.length,28);central.writeUInt32LE(offset,42);centrals.push(central,nameBytes);offset+=local.length+nameBytes.length+data.length;
  }
  const centralSize=centrals.reduce((sum,b)=>sum+b.length,0);const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(Object.keys(entries).length,8);end.writeUInt16LE(Object.keys(entries).length,10);end.writeUInt32LE(centralSize,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...locals,...centrals,end]);
}
function decodeZip(buffer){
  if(!Buffer.isBuffer(buffer))buffer=Buffer.from(buffer);const entries={};let cursor=0;
  while(cursor+4<=buffer.length&&buffer.readUInt32LE(cursor)===0x04034b50){
    if(cursor+30>buffer.length)throw new Error('Afgekapt ZIP-project.');const flags=buffer.readUInt16LE(cursor+6);const method=buffer.readUInt16LE(cursor+8);const expectedCrc=buffer.readUInt32LE(cursor+14);const compressedSize=buffer.readUInt32LE(cursor+18);const uncompressedSize=buffer.readUInt32LE(cursor+22);const nameLength=buffer.readUInt16LE(cursor+26);const extraLength=buffer.readUInt16LE(cursor+28);
    if(flags&0x08)throw new Error('ZIP data descriptors worden niet ondersteund.');if(uncompressedSize>MAX_ENTRY_BYTES||compressedSize>MAX_ENTRY_BYTES)throw new Error('Projectitem is te groot.');
    const nameStart=cursor+30,nameEnd=nameStart+nameLength,dataStart=nameEnd+extraLength,dataEnd=dataStart+compressedSize;if(dataEnd>buffer.length)throw new Error('Afgekapt ZIP-project.');const name=buffer.subarray(nameStart,nameEnd).toString('utf8');if(!safeEntryName(name))throw new Error(`Onveilig projectpad: ${name}`);if(entries[name])throw new Error(`Dubbel projectitem: ${name}`);
    const compressed=buffer.subarray(dataStart,dataEnd);let data;if(method===0)data=Buffer.from(compressed);else if(method===8)data=zlib.inflateRawSync(compressed,{maxOutputLength:MAX_ENTRY_BYTES});else throw new Error(`Niet-ondersteunde ZIP-compressie: ${method}`);if(data.length!==uncompressedSize||crc32(data)!==expectedCrc)throw new Error(`Beschadigd projectitem: ${name}`);entries[name]=data;cursor=dataEnd;
  }
  if(!Object.keys(entries).length)throw new Error('Geen leesbare ZIP-items gevonden.');return entries;
}
function dataUrlToBuffer(dataUrl){const match=/^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl||''));if(!match)throw new Error('Projectbron is geen geldige PNG/JPEG-data.');return{mime:match[1],bytes:Buffer.from(match[2],'base64')};}
function bufferToDataUrl(bytes,mime='image/png'){return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;}
function normalizeAnnotationProperties(annotations){return(annotations||[]).map(item=>{const normalized={...item};if(ANNOTATION_SHADOW_TYPES.has(normalized.type))normalized.annotationShadow=normalized.annotationShadow===true;else delete normalized.annotationShadow;if(normalized.type==='blur')normalized.blurRadius=normalizeObscureIntensity('blur',normalized.blurRadius);if(normalized.type==='pixelate')normalized.pixelBlockSize=normalizeObscureIntensity('pixelate',normalized.pixelBlockSize);return normalized;});}
const normalizeAnnotationShadows=normalizeAnnotationProperties;
function normalizeDocumentAnnotations(annotations,seed){
  const ids=normalizeAnnotations(annotations||[],{seed,repairDuplicates:true});
  const connections=Connections.normalizeAnnotations(normalizeAnnotationProperties(ids.annotations));
  return{annotations:connections.annotations,idMigration:ids.report,connectionMigration:connections.report};
}
function migrateDocument(document,seed='grabbr-project'){
  if(!document||!SUPPORTED_SCHEMA_VERSIONS.has(document.schemaVersion)||!document.scene||!Array.isArray(document.scene.annotations))throw new Error('Ongeldig of niet-ondersteund Grabbr-project.');
  const sourceSchemaVersion=document.schemaVersion;
  const normalized=normalizeDocumentAnnotations(document.scene.annotations,seed);
  const migrated={...document,schemaVersion:SCHEMA_VERSION,scene:{...document.scene,annotations:normalized.annotations},editor:{...(document.editor||{}),selectedId:null},extensions:document.extensions&&typeof document.extensions==='object'?document.extensions:{}};
  return{document:migrated,sourceSchemaVersion,idMigration:normalized.idMigration,connectionMigration:{...normalized.connectionMigration,fromSchemaVersion:sourceSchemaVersion,toSchemaVersion:SCHEMA_VERSION,changed:sourceSchemaVersion!==SCHEMA_VERSION||normalized.connectionMigration.changed}};
}
function validateDocument(document){
  if(!document||document.schemaVersion!==SCHEMA_VERSION||!document.scene||!Array.isArray(document.scene.annotations))throw new Error('Ongeldig of niet-ondersteund Grabbr-project.');
  assertUniqueAnnotations(document.scene.annotations);for(const item of document.scene.annotations){if(!ALLOWED_TYPES.has(item.type))throw new Error(`Onbekend annotatietype: ${item.type}`);}
  Connections.assertConnections(document.scene.annotations);
  return document;
}
function encodeProject({scene,sourceDataUrl,currentDataUrl=null,previewDataUrl=null,name='Grabbr'}){
  const original=dataUrlToBuffer(sourceDataUrl);const current=currentDataUrl?dataUrlToBuffer(currentDataUrl):original;const sourceExt=original.mime==='image/jpeg'?'jpg':'png';const currentExt=current.mime==='image/jpeg'?'jpg':'png';
  const cleanScene=JSON.parse(JSON.stringify(scene||{}));delete cleanScene.baseDataUrl;delete cleanScene.originalDataUrl;
  cleanScene.annotations=normalizeDocumentAnnotations(cleanScene.annotations||[],`${name}|encode`).annotations;
  const document=validateDocument({schemaVersion:SCHEMA_VERSION,scene:cleanScene,editor:{selectedId:null},extensions:{}});
  const manifest={format:PROJECT_FORMAT,schemaVersion:SCHEMA_VERSION,createdAt:new Date().toISOString(),name:String(name).slice(0,120),entries:{document:'document.json',source:`source/original.${sourceExt}`,current:`source/current.${currentExt}`,preview:previewDataUrl?'preview.png':null},mime:{source:original.mime,current:current.mime}};
  const entries={'manifest.json':JSON.stringify(manifest,null,2),'document.json':JSON.stringify(document,null,2),[manifest.entries.source]:original.bytes,[manifest.entries.current]:current.bytes};if(previewDataUrl)entries['preview.png']=dataUrlToBuffer(previewDataUrl).bytes;return encodeZip(entries);
}
function decodeProject(buffer){
  const entries=decodeZip(buffer);if(!entries['manifest.json']||!entries['document.json'])throw new Error('Manifest of document ontbreekt.');let manifest,document;try{manifest=JSON.parse(entries['manifest.json']);document=JSON.parse(entries['document.json']);}catch{throw new Error('Project-JSON is beschadigd.');}
  if(manifest.format!==PROJECT_FORMAT||!SUPPORTED_SCHEMA_VERSIONS.has(manifest.schemaVersion))throw new Error('Niet-ondersteunde Grabbr-projectversie.');for(const value of Object.values(manifest.entries||{}))if(value!==null&&!safeEntryName(value))throw new Error('Manifest bevat een onveilig pad.');
  if(!document||document.schemaVersion!==manifest.schemaVersion)throw new Error('Manifest en document gebruiken verschillende projectversies.');
  const migration=migrateDocument(document,`${manifest.name||'Grabbr'}|${manifest.createdAt||''}`);document=validateDocument(migration.document);manifest={...manifest,sourceSchemaVersion:manifest.schemaVersion,schemaVersion:SCHEMA_VERSION};
  const source=entries[manifest.entries.source],current=entries[manifest.entries.current];if(!source||!current)throw new Error('Projectbron ontbreekt.');const sourceDataUrl=bufferToDataUrl(source,manifest.mime?.source);const currentDataUrl=bufferToDataUrl(current,manifest.mime?.current);return{manifest,document,sourceDataUrl,currentDataUrl,idMigration:migration.idMigration,connectionMigration:migration.connectionMigration,scene:{...document.scene,baseDataUrl:currentDataUrl,originalDataUrl:sourceDataUrl}};
}
module.exports={PROJECT_FORMAT,SCHEMA_VERSION,SUPPORTED_SCHEMA_VERSIONS,MAX_ENTRY_BYTES,safeEntryName,encodeZip,decodeZip,encodeProject,decodeProject,validateDocument,migrateDocument,dataUrlToBuffer,bufferToDataUrl,normalizeAnnotationProperties,normalizeAnnotationShadows};
