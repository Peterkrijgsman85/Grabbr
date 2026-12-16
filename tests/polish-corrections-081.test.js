'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {buildApplicationMenuTemplate}=require('../src/application-menu.js');
const {buildTrayTemplate}=require('../src/tray-menu.js');
const Connections=require('../src/connection-model.js');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'src/styles.css'),'utf8');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
const main=fs.readFileSync(path.join(root,'main.js'),'utf8');
const gearSvg=fs.readFileSync(path.join(root,'assets/menu/settings.svg'),'utf8');
const gearPng=fs.readFileSync(path.join(root,'assets/menu/settings.png'));
const noop=()=>{};
function findItem(template,label){for(const item of template){if(item.label===label)return item;const nested=findItem(item.submenu||[],label);if(nested)return nested;}return null;}

test('appmenu en tray gebruiken hetzelfde bevestigde tandwielpad als de bovenbalk',()=>{
  const gearPath='M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.09a2 2 0 0 1 1 1.74v.5a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z';
  assert.ok(html.includes(`d="${gearPath}"`));assert.ok(gearSvg.includes(`d="${gearPath}"`));
  assert.equal(gearPng.readUInt32BE(16),32);assert.equal(gearPng.readUInt32BE(20),32);
  const icon={kind:'confirmed-gear'};for(const platform of ['darwin','win32']){const appMenu=buildApplicationMenuTemplate(platform,{openImage:noop,openProject:noop,openSettings:noop,openHelp:noop,quit:noop,settingsIcon:icon});assert.equal(findItem(appMenu,'Instellingen…').icon,icon);const tray=buildTrayTemplate(platform,{captureWindow:noop,captureRegion:noop,captureScreen:noop,captureOcr:noop,openImage:noop,openLastScreenshot:noop,openSettings:noop,openHelp:noop,openApp:noop,quit:noop},{icons:{settings:icon}});assert.equal(findItem(tray,'Instellingen').icon,icon);}
  assert.match(main,/assets','menu',`\$\{name\}\.png`/);assert.match(main,/resize\(\{width:16,height:16\}\)/);assert.match(main,/if\(isMac\) icon\.setTemplateImage\(true\)/);assert.match(main,/settingsIcon:menuIcons\.settings/);
});

test('Help is substantieel, praktisch, scanbaar en volledig lokaal',()=>{
  const help=html.slice(html.indexOf('data-settings-panel="help"'),html.indexOf('id="settingsError"'));
  assert.ok(help.length>11000,`Help is nog te kort: ${help.length} tekens`);
  for(const term of ['Venster','Gebied','Scherm','OCR-tekst','Selecteer','Pijl','Kader','Ellips','Lijn','Pen','Tekst','Stap','Vervaag','Pixel','Redact','Snij bij','Option','Alt','Recht','Gebogen','Automatisch','grab points','Modern','Klassiek','Recente screenshots','.grabbr','Autosave','Kopiëren en sluiten','Sneltoetsen','SHA-256','Gatekeeper','Windows.Media.Ocr','Problemen oplossen'])assert.match(help,new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'),`Help mist ${term}`);
  assert.match(help,/help-task-steps/);assert.match(help,/help-warning/);assert.match(help,/settings-help-index/);assert.doesNotMatch(help,/https?:\/\//);
});

test('hotkeycaps renderen per toets met één hoogte, fontmaat en verticale uitlijning',()=>{
  assert.match(renderer,/function shortcutTokens\(/);assert.match(renderer,/function renderShortcutKeys\(/);assert.match(renderer,/className=`shortcut-key\$\{token\.modifier\?' shortcut-modifier':''\}`/);assert.match(renderer,/shortcut-separator/);
  const keyRule=css.match(/\.shortcut-key\{([^}]*)\}/)?.[1]||'';for(const declaration of ['align-items:center','height:22px','font-size:11px','line-height:1'])assert.ok(keyRule.includes(declaration),`shortcut-key mist ${declaration}`);
  assert.match(css,/\.platform-darwin \.shortcut-key\.shortcut-modifier\{[^}]*font-size:11px/);
  assert.match(css,/\.empty-hotkeys kbd\{[^}]*min-height:28px[^}]*height:28px/);
});

test('stap, pijl en lijn gebruiken één gedeelde 30px-snap- en 60px-feedbackprobe',()=>{
  assert.equal(Connections.SNAP_DISTANCE,30);assert.equal(Connections.ANCHOR_FEEDBACK_DISTANCE,60);assert.equal(Connections.STEP_SNAP_DISTANCE,30);assert.equal(Connections.STEP_ANCHOR_FEEDBACK_DISTANCE,60);
  const target={id:'box',type:'rect',x1:20,y1:20,x2:120,y2:100};
  const atEdge=Connections.stepSnapProbe([target],{x:150,y:60});assert.equal(atEdge.candidate.anchor,'e');assert.equal(atEdge.nearby.anchor,'e');
  const outside=Connections.stepSnapProbe([target],{x:150.01,y:60});assert.equal(outside.candidate,null);assert.equal(outside.nearby.anchor,'e');
  assert.match(main,/version/); // versiecontract blijft onderdeel van de complete bron
});
