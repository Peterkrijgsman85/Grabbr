'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {mergeSettingsPatch}=require('../src/settings-patch.js');
const {validateSettingsPatch}=require('../src/ipc-security.js');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
const preload=fs.readFileSync(path.join(root,'preload.js'),'utf8');
const main=fs.readFileSync(path.join(root,'main.js'),'utf8');

test('gerichte settingspatch bewaart alle niet-gewijzigde instellingen en negeert onbekende velden',()=>{
  const current={
    shortcuts:{window:'CommandOrControl+Shift+2',region:'CommandOrControl+Shift+3',screen:'CommandOrControl+Shift+4',ocr:'CommandOrControl+Shift+5'},
    general:{language:'nl',startup:false,afterCopy:'copy'},capture:{windowShadow:true},
    storage:{autoSave:true,directory:'/safe',filenamePattern:'Grabbr-{date}',format:'png',jpegQuality:90},
    editor:{strokeWidth:7,arrowStyle:'modern',colorPresets:['#ff0000']},updates:{automatic:true,lastCheckedAt:null},recent:{lastSavedPath:'/safe/a.png'}
  };
  const merged=mergeSettingsPatch(current,{general:{language:'system',unknown:true},editor:{strokeWidth:12},__proto__:{polluted:true}});
  assert.equal(merged.general.language,'system');
  assert.equal(merged.general.startup,false);
  assert.equal(merged.editor.strokeWidth,12);
  assert.equal(merged.editor.arrowStyle,'modern');
  assert.deepEqual(merged.editor.colorPresets,['#ff0000']);
  assert.equal(merged.storage.filenamePattern,'Grabbr-{date}');
  assert.equal(merged.recent.lastSavedPath,'/safe/a.png');
  assert.equal(merged.general.unknown,undefined);
  assert.equal({}.polluted,undefined);
});

test('instellingeninterface gebruikt autosave in plaats van een handmatige opslagactie',()=>{
  assert.match(html,/id="settingsSaveStatus"[^>]*>Wijzigingen worden automatisch opgeslagen\.<\/span>/);
  assert.match(html,/id="cancelSettings" class="primary">Sluiten<\/button>/);
  assert.doesNotMatch(html,/type="submit" class="primary">Opslaan<\/button>/);
  for(const id of ['language','startupEnabled','afterCopy','captureShadowEnabled','autoSaveEnabled','filenamePattern','outputFormat','jpegQuality','defaultArrowStyle','snappingEnabled','automaticUpdateCheck'])assert.match(renderer,new RegExp(`on\\('#${id}'`));
  assert.match(renderer,/defaultStrokeWidth:\['strokeWidth','defaultStrokeValue'\]/);
  assert.match(renderer,/scheduleSettingsPatch\(\{shortcuts:\{\.\.\.editingShortcuts\}\}\)/);
  assert.match(renderer,/scheduleSettingsPatch\(\{storage:\{directory:result\.directory\}\}\)/);
});

test('autosave gebruikt een beperkte preloadbrug, seriële main-processmutaties en vensterbrede synchronisatie',()=>{
  assert.match(preload,/updateSettingsPatch: patch => ipcRenderer\.invoke\('settings:update-patch', patch\)/);
  assert.match(main,/ipcMain\.handle\('settings:update-patch',[\s\S]*enqueueSettingsMutation/);
  assert.match(main,/settingsMutationQueue\.then\(task, task\)/);
  assert.match(main,/new Set\(\[mainWindow, settingsWindow, \.\.\.annotationWindows\.values\(\)\]\)/);
  const atomic=fs.readFileSync(path.join(__dirname,'..','src','atomic-file.js'),'utf8');
  assert.match(main,/await atomicWriteFile\(target,/);
  assert.match(atomic,/await handle\.writeFile\(bytes\)[\s\S]*await handle\.sync\(\)[\s\S]*await fsImpl\.rename\(temporary, target\)/);
  assert.match(main,/settingsRevision \+= 1/);
});

test('settingspatch-IPC accepteert alleen bekende secties en velden',()=>{
  assert.equal(validateSettingsPatch({general:{language:'system'},editor:{strokeWidth:9}},'settings:update-patch'),true);
  assert.throws(()=>validateSettingsPatch({general:{unknown:true}},'settings:update-patch'),/onbekend veld/);
  assert.throws(()=>validateSettingsPatch({unknown:{value:true}},'settings:update-patch'),/onbekende sectie/);
});

test('opslag- en editorpatches behouden bestaande sectievelden via het centrale schema',()=>{
  assert.match(main,/const merged = mergeSettingsPatch\(settingsDocument\(\), patch\)/);
  assert.match(main,/const migrated = migrateSettings\(merged, storage\.directory\)/);
  assert.match(main,/return \{ ok: false, reason: `Instellingen konden niet worden opgeslagen:/);
});
