const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const model=require('../src/model.js');
const obscure=require('../src/obscure-render.js');
const coordinates=require('../src/coordinate-space.js');
const annotationIds=require('../src/annotation-ids.js');
const arrowStyle=require('../src/arrow-style.js');
const presets=require('../src/color-presets.js');
const {migrateSettings}=require('../src/settings-schema.js');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
const main=fs.readFileSync(path.join(root,'main.js'),'utf8');
const preload=fs.readFileSync(path.join(root,'preload.js'),'utf8');

function engineHarness(){
  global.window={GrabbrModel:model,GrabbrObscureRender:obscure,GrabbrCoordinateSpace:coordinates,GrabbrAnnotationIds:annotationIds,GrabbrArrowStyle:arrowStyle,addEventListener(){}};
  const ctx=new Proxy({measureText:()=>({width:10})},{get:(o,k)=>k in o?o[k]:(()=>{})});const canvas={style:{},width:100,height:100,addEventListener(){},getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})};
  delete require.cache[require.resolve('../src/canvas-engine.js')];require('../src/canvas-engine.js');const engine=new window.CanvasEngine(canvas,{});engine.image={naturalWidth:100,naturalHeight:100};engine.sourceImage=engine.image;engine.imageReady=true;engine.space=coordinates.createDocumentSpace(100,100);engine.shadow.enabled=false;engine.render=()=>{};return engine;
}

test('precies vijf vaste standaardkleuren blijven onveranderlijk beschikbaar',()=>{
  assert.deepEqual(presets.STANDARD_COLORS,['#ff3b5c','#ffb020','#45d483','#35a7ff','#765cff']);assert.equal(Object.isFrozen(presets.STANDARD_COLORS),true);
  const standardSection=html.slice(html.indexOf('id="standardColorPalette"'),html.indexOf('</div></div>',html.indexOf('id="standardColorPalette"')));assert.equal((standardSection.match(/data-color=/g)||[]).length,5);for(const color of presets.STANDARD_COLORS)assert.ok(standardSection.includes(`data-color="${color}"`));assert.doesNotMatch(standardSection,/#ffffff|#15171e/);
});

test('persoonlijke presets zijn begrensd op vijf, uniek en kunnen standaardkleuren niet overschrijven',()=>{
  const six=['#111111','#222222','#333333','#444444','#555555','#666666'];assert.deepEqual(presets.normalizePersonalPresets(six),six.slice(0,5));assert.deepEqual(presets.normalizePersonalPresets(['#111111','#111111','#ff3b5c','bad','#222222']),['#111111','#222222']);
  assert.equal(presets.addPersonalPreset(six.slice(0,5),'#777777').ok,false);assert.match(presets.addPersonalPreset([],'#ff3b5c').reason,/standaardkleur/);
});

test('persoonlijke presets kunnen worden toegevoegd gewijzigd en verwijderd',()=>{
  const added=presets.addPersonalPreset([],'#123456');assert.deepEqual(added.presets,['#123456']);
  const updated=presets.updatePersonalPreset(added.presets,0,'#abcdef');assert.deepEqual(updated.presets,['#abcdef']);
  const removed=presets.removePersonalPreset(updated.presets,0);assert.deepEqual(removed.presets,[]);
  assert.equal(presets.updatePersonalPreset(['#123456'],0,'#765cff').ok,false);
});

test('presets migreren en persisteren globaal via settings IPC, niet via een screenshotproject',()=>{
  const migrated=migrateSettings({editor:{colorPresets:['#123456','#abcdef','#ff3b5c','#123456']}});assert.deepEqual(migrated.editor.colorPresets,['#123456','#abcdef']);
  assert.match(main,/settings:update-color-presets/);assert.match(main,/persistSettingsPatch\(\{ editor: \{ colorPresets: normalizePersonalPresets\(presets\) \} \}\)/);assert.match(preload,/updateColorPresets/);assert.match(renderer,/window\.grabbr\.updateColorPresets\(presets\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(root,'src/project-format.js'),'utf8'),/colorPresets/);
});

test('compacte UI heeft twee groepen, vrije kleurkiezer en maximaal vijf persoonlijke swatches',()=>{
  assert.match(html,/id="standardColorPalette"/);assert.match(html,/id="personalColorPalette"/);assert.match(html,/id="personalColorCount"/);assert.match(html,/id="customColor"[^>]*type="color"/);assert.match(html,/id="saveColorPreset"/);assert.match(html,/id="deleteColorPreset"/);
  assert.match(renderer,/MAX_PERSONAL_PRESETS/);assert.match(renderer,/addPersonalPreset/);assert.match(renderer,/updatePersonalPreset/);assert.match(renderer,/removePersonalPreset/);
});

test('presetkleur wordt alleen op kleurgeschikte annotaties toegepast',()=>{
  const engine=engineHarness();engine.annotations=[{id:'r',type:'rect',x1:1,y1:1,x2:10,y2:10,color:'#765cff'},{id:'b',type:'blur',x1:1,y1:1,x2:10,y2:10,blurRadius:14}];
  engine.selectedIndex=0;assert.equal(engine.applySelectedProperties({color:'#123456'},false),true);assert.equal(engine.annotations[0].color,'#123456');
  engine.selectedIndex=1;assert.equal(engine.applySelectedProperties({color:'#abcdef'},false),false);assert.equal(engine.annotations[1].color,undefined);
  for(const type of ['arrow','line','rect','ellipse','pen','text','step'])assert.equal(model.supportsColor({type}),true);for(const type of ['blur','pixelate','redact'])assert.equal(model.supportsColor({type}),false);
});
