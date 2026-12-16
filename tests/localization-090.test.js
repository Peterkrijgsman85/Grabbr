'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const I18n=require('../src/i18n.js');
const {migrateSettings}=require('../src/settings-schema.js');
const {buildApplicationMenuTemplate}=require('../src/application-menu.js');
const {buildTrayTemplate}=require('../src/tray-menu.js');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
const main=fs.readFileSync(path.join(root,'main.js'),'utf8');
const noop=()=>{};

function flatten(template){return template.flatMap(item=>[item,...flatten(item.submenu||[])]);}

test('taalkeuze volgt standaard het systeem en kan veilig op Nederlands of Engels worden vastgezet',()=>{
  assert.deepEqual(I18n.SUPPORTED_LANGUAGES,['nl','en']);
  assert.deepEqual(I18n.LANGUAGE_PREFERENCES,['system','nl','en']);
  assert.equal(migrateSettings({}).general.language,'system');
  assert.equal(migrateSettings({general:{language:'en'}}).general.language,'en');
  assert.equal(migrateSettings({general:{language:'nl'}}).general.language,'nl');
  assert.equal(migrateSettings({general:{language:'fr'}}).general.language,'system');
  assert.equal(I18n.resolveLanguage('system',['nl-NL']),'nl');
  assert.equal(I18n.resolveLanguage('system',['en-GB']),'en');
  assert.equal(I18n.resolveLanguage('system',['de-DE']),'en');
  assert.equal(I18n.resolveLanguage('nl',['de-DE']),'nl');
});

test('centrale vertalingen dekken interface, connectorcontrols, Help, tooltips en dynamische status',()=>{
  for(const value of ['Instellingen','Lijnpatroon','Pijlpunten','Problemen oplossen','Automatische curve opnieuw berekenen','Voortgang update downloaden']){
    assert.notEqual(I18n.translateStatic('en',value),value,`Engelse vertaling ontbreekt voor ${value}`);
  }
  assert.equal(I18n.t('en','tool_arrow'),'Drag to draw an arrow');
  assert.equal(I18n.t('nl','tool_arrow'),'Sleep om een pijl te tekenen');
  assert.equal(I18n.t('en','settingsSaved'),'Settings saved');
  assert.equal(I18n.translateRuntime('en','Download mislukt: netwerk'),'Download failed: netwerk');
  assert.equal(I18n.translateRuntime('nl','Download mislukt: netwerk'),'Download mislukt: netwerk');
});

test('appmenu en tray worden vanuit dezelfde centrale taalbron opgebouwd',()=>{
  const t=key=>I18n.t('en',key);
  const actions={openImage:noop,openProject:noop,openSettings:noop,openHelp:noop,quit:noop,captureWindow:noop,captureRegion:noop,captureScreen:noop,captureOcr:noop,openLastScreenshot:noop,openApp:noop};
  const appLabels=flatten(buildApplicationMenuTemplate('win32',actions,{t})).map(item=>item.label).filter(Boolean);
  const trayLabels=buildTrayTemplate('win32',actions,{t,shortcuts:{}}).map(item=>item.label).filter(Boolean);
  for(const label of ['File','Open image…','Open project…','Settings','Grabbr Help…'])assert.ok(appLabels.includes(label));
  for(const label of ['Capture window','Capture region','Capture screen','Capture OCR text','Open image…','Open last screenshot','Quit'])assert.ok(trayLabels.includes(label));
});

test('taalkeuze staat in Instellingen en wordt live toegepast in editor en capture-overlay',()=>{
  assert.match(html,/id="language"[^>]*>[\s\S]*value="system">🖥️ Systeem<[\s\S]*value="nl">🇳🇱 Nederlands<[\s\S]*value="en">🇬🇧 English</);
  assert.match(html,/script src="i18n\.js"/);
  assert.match(renderer,/GrabbrI18n\.applyDocument\(document,language\(\)\)/);
  assert.match(renderer,/general:\{language:\$\('#language'\)\.value\}/);
  assert.match(main,/language:effectiveLanguage\(\)/);
});

test('centrale HTML-vertalingen dekken alle betekenisvolle statische Nederlandse UI-teksten',()=>{
  const ignored=new Set(['Grabbr','Modern','English','🇬🇧 English','OCR','Editor','PNG','JPEG','GitHub','Option','Alt','.grabbr','Pen','T','Redact','×','Help','Platform','Download Portable','Snapping','Tip:','Editor:','11. Updates','macOS:','Windows:']);
  const values=[];
  for(const match of html.matchAll(/>([^<>]+)</g)){const value=match[1].replace(/\s+/g,' ').trim();if(value&&/[A-Za-zÀ-ÿ]/.test(value)&&!ignored.has(value))values.push(value);}
  const untranslated=[...new Set(values)].filter(value=>I18n.translateStatic('en',value)===value&&!/^\d+(?:\/\d+| px|%|\.)?$/.test(value)&&!value.startsWith('Tokens:'));
  assert.deepEqual(untranslated,[],`Statische vertalingen ontbreken:\n${untranslated.join('\n')}`);
});
