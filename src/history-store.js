'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const { dataUrlToBuffer } = require('./project-format.js');

class HistoryStore {
  constructor(root, fs, limit=50){this.root=root;this.fs=fs;this.limit=limit;this.indexPath=path.join(root,'index.json');this.items=[];}
  async init(){await this.fs.mkdir(this.root,{recursive:true});try{const parsed=JSON.parse(await this.fs.readFile(this.indexPath,'utf8'));this.items=Array.isArray(parsed.items)?parsed.items:[];this.sortItems();this.items=this.items.slice(0,this.limit);}catch{this.items=[];}return this.list();}
  async atomicWrite(){const temp=`${this.indexPath}.${process.pid}.${Date.now()}.tmp`;await this.fs.writeFile(temp,JSON.stringify({version:1,items:this.items},null,2),'utf8');await this.fs.rename(temp,this.indexPath);}
  sortItems(){this.items.sort((a,b)=>String(b.capturedAt||'').localeCompare(String(a.capturedAt||''))||String(a.id).localeCompare(String(b.id)));}
  list(){this.sortItems();return this.items.map(item=>({...item}));}
  get(id){const item=this.items.find(candidate=>candidate.id===id);return item?{...item}:null;}
  managedPath(id,name){if(!/^[a-f0-9-]{16,64}$/i.test(id))throw new Error('Ongeldige history-ID.');return path.join(this.root,id,name);}
  async register(input){
    const existing=input.id&&this.items.find(item=>item.id===input.id);if(existing)return{...existing};
    const id=input.id||crypto.randomUUID();const dir=this.managedPath(id,'');await this.fs.mkdir(dir,{recursive:true});const source=this.managedPath(id,'source.png');const preview=this.managedPath(id,'preview.png');await this.fs.writeFile(source,dataUrlToBuffer(input.dataUrl).bytes);await this.fs.writeFile(preview,dataUrlToBuffer(input.previewDataUrl||input.dataUrl).bytes);
    const item={id,capturedAt:input.capturedAt||new Date().toISOString(),captureType:input.captureType||'screen',name:input.name||'Screenshot',sourcePath:source,previewPath:preview,exportPath:input.exportPath||null,projectPath:input.projectPath||null,metadata:input.metadata&&typeof input.metadata==='object'?input.metadata:{}};this.items.push(item);this.sortItems();
    const removed=this.items.splice(this.limit);for(const stale of removed)await this.removeManagedFiles(stale).catch(()=>{});await this.atomicWrite();return{...item};
  }
  async update(id,patch){const index=this.items.findIndex(item=>item.id===id);if(index<0)return null;const allowed={};for(const key of ['exportPath','projectPath','name','metadata'])if(Object.prototype.hasOwnProperty.call(patch,key))allowed[key]=patch[key];this.items[index]={...this.items[index],...allowed};this.sortItems();await this.atomicWrite();return{...this.items.find(item=>item.id===id)};}
  async remove(id){const index=this.items.findIndex(item=>item.id===id);if(index<0)return false;const [item]=this.items.splice(index,1);await this.removeManagedFiles(item);await this.atomicWrite();return true;}
  async removeManagedFiles(item){for(const file of [item.sourcePath,item.previewPath]){if(!file)continue;const relative=path.relative(this.root,file);if(relative.startsWith('..')||path.isAbsolute(relative))continue;await this.fs.rm(file,{force:true}).catch(()=>{});}const dir=this.managedPath(item.id,'');await this.fs.rm(dir,{recursive:true,force:true}).catch(()=>{});}
  async availability(item){const exists=async file=>{if(!file)return false;try{await this.fs.access(file);return true;}catch{return false;}};return{source:await exists(item.sourcePath),preview:await exists(item.previewPath),export:await exists(item.exportPath),project:await exists(item.projectPath)};}
  async listWithAvailability(){const output=[];for(const item of this.items)output.push({...item,available:await this.availability(item)});return output;}
}
module.exports={HistoryStore};
