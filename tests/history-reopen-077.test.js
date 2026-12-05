const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {HistoryStore}=require('../src/history-store.js');

const root=path.join(__dirname,'..');
const main=fs.readFileSync(path.join(root,'main.js'),'utf8');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';
const section=(source,start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));

async function temp(){return fsp.mkdtemp(path.join(os.tmpdir(),'grabbr-reopen-'));}

test('open-from-history registreert niet opnieuw en behoudt exact hetzelfde history-ID',()=>{
  const init=section(renderer,'async function initializeAnnotation','async function captureFullResolution');
  assert.match(init,/currentHistoryId=payload\.historyId\|\|null/);
  assert.match(init,/if\(payload\.historyMode==='new'\)/);
  assert.doesNotMatch(init,/registerHistory\(\{id:payload\.historyId/);
  const open=section(main,"ipcMain.handle('history:open'","ipcMain.handle('history:show'");
  assert.match(open,/historyMode:'existing'/);
  assert.match(open,/historyId:item\.id/);
});

test('project reopen herstelt bewerkbare scene en koppelt hetzelfde project/history-record',()=>{
  const openProject=section(main,'async function openProjectFile','async function uniqueProjectPath');
  assert.match(openProject,/scene:project\.scene/);
  assert.match(openProject,/projectPath:resolved/);
  assert.match(openProject,/historyId:historyItem\?\.id\|\|null/);
  assert.match(openProject,/historyMode:historyItem\?'existing':'none'/);
  const historyOpen=section(main,"ipcMain.handle('history:open'","ipcMain.handle('history:show'");
  assert.match(historyOpen,/openProjectFile\(item\.projectPath,\{historyItem:item,requester\}\)/);
});

test('alleen openen maakt geen nieuwe projectfile; later bewerken bewaart naar het gekoppelde pad',()=>{
  const init=section(renderer,'async function initializeAnnotation','async function captureFullResolution');
  assert.match(init,/currentProjectPath=payload\.projectPath\|\|null/);
  assert.doesNotMatch(init,/saveProject/);
  const persist=section(renderer,'async function writeEditableProject','async function loadHistory');
  assert.match(persist,/existingProjectPath:currentProjectPath/);
  assert.match(persist,/historyId:currentHistoryId/);
  const save=section(main,"ipcMain.handle('project:save'","ipcMain.handle('history:register'");
  assert.match(save,/payload\.existingProjectPath\|\|historyItem\?\.projectPath\|\|null/);
  assert.match(save,/existing\|\|await uniqueProjectPath/);
});

test('herhaald openen en meerdere onafhankelijke vensters dupliceren history of managed bestanden niet',async t=>{
  const dir=await temp();t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const store=new HistoryStore(dir,fsp,50);await store.init();
  const original=await store.register({dataUrl:png,previewDataUrl:png,name:'Bestaand',captureType:'region',capturedAt:'2026-11-30T10:00:00.000Z'});
  const before=await fsp.readdir(path.join(dir,original.id));
  const repeated=await store.register({id:original.id,dataUrl:png,previewDataUrl:png,name:'Mag niet dupliceren'});
  const third=await store.register({id:original.id,dataUrl:png,previewDataUrl:png,name:'Ook niet dupliceren'});
  assert.equal(repeated.id,original.id);assert.equal(third.id,original.id);assert.equal(store.list().length,1);
  assert.deepEqual(await fsp.readdir(path.join(dir,original.id)),before);
  assert.equal(store.list()[0].name,'Bestaand');
  const open=section(main,"ipcMain.handle('history:open'","ipcMain.handle('history:show'");
  assert.match(open,/openAnnotationPayload\(/);
  assert.doesNotMatch(open,/historyStore\.register/);
});

test('updates behouden één record, maximaal 50 en deterministische capturevolgorde',async t=>{
  const dir=await temp();t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const store=new HistoryStore(dir,fsp,50);await store.init();
  const ids=[];for(let i=0;i<52;i++){const item=await store.register({dataUrl:png,name:`shot-${i}`,capturedAt:new Date(Date.UTC(2026,0,1,0,0,i)).toISOString()});ids.push(item.id);}
  assert.equal(store.list().length,50);assert.equal(store.list()[0].name,'shot-51');
  const target=store.list()[10];await store.update(target.id,{projectPath:'/tmp/same.grabbr',exportPath:'/tmp/same.png'});await store.update(target.id,{projectPath:'/tmp/same.grabbr'});
  assert.equal(store.list().length,50);assert.equal(store.get(target.id).projectPath,'/tmp/same.grabbr');assert.equal(store.list()[10].id,target.id);
});

test('multimonitor-area-capture blijft ongewijzigd actief',()=>{
  assert.match(main,/screen\.getAllDisplays\(\)/);
  assert.match(main,/planDisplayOverlays\(displays,sources\)/);
  assert.match(main,/regionSelectionWon/);
  assert.match(main,/display-added/);
  assert.match(main,/display-removed/);
});
