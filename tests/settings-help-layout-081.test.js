'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {settingsWindowBounds,normalizeSettingsSection}=require('../src/settings-window.js');
const root=path.join(__dirname,'..');
const main=fs.readFileSync(path.join(root,'main.js'),'utf8');
const preload=fs.readFileSync(path.join(root,'preload.js'),'utf8');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'src/styles.css'),'utf8');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');

test('Instellingen gebruikt ruime consistente contentmaten en past die veilig aan kleine work areas aan',()=>{
  for(const platform of ['darwin','win32']){
    const normal=settingsWindowBounds({width:1440,height:900});
    assert.deepEqual(normal,{width:1040,height:820,minWidth:840,minHeight:680},platform);
  }
  assert.deepEqual(settingsWindowBounds({width:1280,height:720}),{width:1040,height:680,minWidth:840,minHeight:680});
  assert.deepEqual(settingsWindowBounds({width:800,height:600}),{width:760,height:560,minWidth:760,minHeight:560});
  assert.match(main,/getDisplayNearestPoint\(cursorPoint\)/);
  assert.match(main,/\.\.\.bounds,useContentSize:true/);
  assert.doesNotMatch(main,/width:820,height:680,minWidth:720,minHeight:580/);
});

test('menu, tray en F1 sturen Help naar dezelfde Instellingen-sectie',()=>{
  assert.equal(normalizeSettingsSection('help'),'help');
  assert.equal(normalizeSettingsSection('HELP'),'help');
  assert.equal(normalizeSettingsSection('bad'),'general');
  assert.match(main,/function openHelpWindow\(\)\{\s*return openSettingsWindow\('help'\)/);
  assert.match(main,/webContents\.send\('settings:open',\{section:selectedSection\}\)/);
  assert.match(preload,/onOpenSettings:callback=>\{const listener=\(_event,payload\)=>callback\(payload\)/);
  assert.match(renderer,/onOpenSettings\(payload=>openSettings\(payload\?\.section\)\)/);
  assert.match(renderer,/event\.key === 'F1'.*showSettingsPanel\('help'\)/);
  assert.match(html,/data-settings-target="help">Help</);
  assert.match(html,/data-settings-panel="help"/);
  assert.doesNotMatch(html,/id="helpModal"/);
});

test('settingslayout voorkomt outer overflow en houdt interne scroll op kleine schermen beschikbaar',()=>{
  assert.match(css,/body\[data-window-mode="settings"\] #app\{display:none\}/);
  assert.match(css,/body\[data-window-mode="settings"\] #settingsModal\{[^}]*overflow:hidden/);
  assert.match(css,/\.settings-content\{[^}]*overflow-y:auto/);
  assert.match(css,/@media\(max-width:780px\)\{[^}]*\.empty-hotkeys/);
  assert.match(css,/\.settings-layout\{grid-template-columns:1fr;grid-template-rows:auto minmax\(0,1fr\)/);
  assert.match(css,/@media\(max-height:680px\)/);
});

test('echte renderer heeft normaal geen overbodige scrollbar en houdt Help bereikbaar op kleine schermen',t=>{
  const run=spawnSync('python3',[path.join(__dirname,'settings-layout-browser-check.py'),root],{encoding:'utf8',env:{...process.env}});
  if(run.status===77){t.skip('Een echte Chromium/Playwright-renderer is niet beschikbaar.');return;}
  assert.equal(run.status,0,run.stderr||run.stdout);
  const result=JSON.parse(run.stdout);
  assert.equal(result.normal.active,'general');
  assert.equal(result.help.active,'help');
  assert.equal(result.small.innerWidth,760);
  assert.equal(result.f1,'help');
});
