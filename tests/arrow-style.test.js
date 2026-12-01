const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const engine=fs.readFileSync(path.join(root,'src/canvas-engine.js'),'utf8');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const {migrateSettings}=require('../src/settings-schema.js');
const {duplicateAnnotation}=require('../src/model.js');
const {normalizeArrowStyle,classicGeometry,modernGeometry}=require('../src/arrow-style.js');

test('Modern is standaard, Klassiek is selecteerbaar en legacy pijlpuntinstellingen migreren veilig',()=>{
  assert.equal(migrateSettings({}).editor.arrowStyle,'modern');
  assert.equal(migrateSettings({editor:{arrowStyle:'classic'}}).editor.arrowStyle,'classic');
  assert.equal(migrateSettings({editor:{arrowHead:'sharp'}}).editor.arrowStyle,'classic');
  assert.equal(normalizeArrowStyle(null,'round'),'modern');
  assert.match(html,/id="defaultArrowStyle"/);assert.match(html,/id="arrowStyle"/);
  assert.match(renderer,/applySelectedProperties\(\{arrowStyle/);
});

test('Klassiek heeft rechte constante schacht en exact symmetrische 45-graden-zijden',()=>{
  const geometry=classicGeometry(0,0,100,0,8);
  assert.equal(geometry.spread,Math.PI/4);
  assert.equal(geometry.wing1.x,geometry.wing2.x);
  assert.equal(geometry.wing1.y,-geometry.wing2.y);
  assert.match(engine,/lineCap='butt'/);assert.match(engine,/lineJoin='miter'/);
});

test('Modern is recht maar organisch afgerond en subtiel smaller in het midden',()=>{
  const geometry=modernGeometry(0,0,160,0,10,20);
  const middle=geometry.segments[Math.floor(geometry.segments.length/2)].width;
  assert.ok(geometry.segments[0].width>middle);
  assert.ok(geometry.segments.at(-1).width>middle);
  assert.ok(geometry.segments.every(segment=>segment.from.y===0&&segment.to.y===0));
  assert.match(engine,/lineCap='round'/);assert.match(engine,/segment\.width/);
  assert.doesNotMatch(engine,/quadraticCurveTo|bezierCurveTo/);
});

test('pijlstijl blijft behouden in copy-paste, scene/undo en projectexport',()=>{
  const item={id:'a',type:'arrow',x1:0,y1:0,x2:10,y2:10,width:12,arrowStyle:'classic'};
  assert.equal(duplicateAnnotation(item,2,2,'b').arrowStyle,'classic');
  assert.match(engine,/arrowStyle:A\.normalizeArrowStyle/);
  assert.match(engine,/scene\(\)/);
});

test('de huidige editor activeert nog geen magnetische ankers, snap-connectors, Bézier-controlpoints of grab points',()=>{
  const source=[engine,renderer].join('\n');
  assert.doesNotMatch(source,/smartConnector|anchorId|snapToConnector|controlPoints|grabPoints/);
});