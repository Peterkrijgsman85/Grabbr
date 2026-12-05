'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Paths=require('../src/path-geometry.js');
const Geometry=require('../src/connector-geometry.js');
const Connections=require('../src/connection-model.js');
const Model=require('../src/model.js');
const Arrows=require('../src/arrow-style.js');
const {encodeProject,decodeProject,encodeZip,decodeZip,SCHEMA_VERSION}=require('../src/project-format.js');
const {migrateSettings,DEFAULT_SETTINGS}=require('../src/settings-schema.js');

const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';
const line=(extra={})=>({id:'line',type:'line',x1:20,y1:40,x2:240,y2:140,width:6,color:'#765cff',connections:{start:null,end:null},connectionStyle:'straight',...extra});
const frame=(id,x1,y1,x2,y2)=>({id,type:'rect',x1,y1,x2,y2,width:5,color:'#45d483'});

function almost(actual,expected,epsilon=1e-8){assert.ok(Math.abs(actual-expected)<=epsilon,`${actual} ≠ ${expected}`);}

test('Recht, Gebogen en Automatisch vormen het canonieke verbindingsstijlcontract',()=>{
  assert.deepEqual(Geometry.CONNECTION_STYLES,['straight','curved','auto']);
  assert.equal(Geometry.normalizeConnectionStyle('curved'),'curved');
  assert.equal(Geometry.normalizeConnectionStyle('unknown'),'straight');
  assert.equal(DEFAULT_SETTINGS.editor.connectionStyle,'auto');
  assert.equal(migrateSettings({editor:{connectionStyle:'curved'}}).editor.connectionStyle,'curved');
  assert.equal(migrateSettings({editor:{connectionStyle:'invalid'}}).editor.connectionStyle,'auto');
});

test('Gebogen materialiseert twee relatieve grab points en een rustige cubic Bézier-bocht',()=>{
  const curved=Geometry.setConnectionStyle(line(),'curved');
  assert.equal(curved.connectionStyle,'curved');
  assert.ok(Number.isFinite(curved.curve.control1.dx));
  assert.ok(Number.isFinite(curved.curve.control2.dy));
  assert.equal(Geometry.grabPoints(curved).length,2);
  const pathValue=Geometry.pathForConnector(curved);
  assert.equal(pathValue.kind,'cubic');
  assert.ok(Paths.pathBounds(pathValue).height>100);
  assert.equal(Geometry.assertConnector(curved),true);
});

test('twee grab points ondersteunen zowel een enkele bocht als een uitgesproken S-curve',()=>{
  let curved=Geometry.setConnectionStyle(line({x1:0,y1:100,x2:300,y2:100}),'curved');
  curved=Geometry.setControlPoint(curved,'control1',{x:85,y:10});
  curved=Geometry.setControlPoint(curved,'control2',{x:215,y:190});
  const pathValue=Geometry.pathForConnector(curved);
  assert.deepEqual(pathValue.control1,{x:85,y:10});
  assert.deepEqual(pathValue.control2,{x:215,y:190});
  assert.ok(Paths.pointAt(pathValue,.25).y<100);
  assert.ok(Paths.pointAt(pathValue,.75).y>100);
});

test('Automatisch kiest deterministisch C- en S-control points uit positie en ankerzijden',()=>{
  const free=line({connectionStyle:'auto',x1:0,y1:0,x2:260,y2:120});
  const first=Geometry.automaticControls(free),second=Geometry.automaticControls(free);
  assert.deepEqual(first,second);
  assert.equal(first.kind,'s');
  const attached=line({connectionStyle:'auto',x1:100,y1:80,x2:300,y2:80,connections:{start:{targetId:'a',anchor:'e'},end:{targetId:'b',anchor:'w'}}});
  const controls=Geometry.automaticControls(attached);
  assert.ok(controls.control1.x>attached.x1);
  assert.ok(controls.control2.x<attached.x2);
  assert.equal(controls.kind,'s');
  const sameSide={...attached,connections:{start:{targetId:'a',anchor:'e'},end:{targetId:'b',anchor:'e'}}};
  assert.equal(Geometry.automaticControls(sameSide).kind,'c');
});

test('een automatisch grab point verslepen maakt een stabiele handmatige curve; reset verwijdert overrides',()=>{
  const automatic=line({connectionStyle:'auto'});
  const before=Geometry.grabPoints(automatic);
  const manual=Geometry.setControlPoint(automatic,'control1',{x:before[0].x+30,y:before[0].y-20});
  assert.equal(manual.connectionStyle,'curved');
  assert.ok(manual.curve);
  const reset=Geometry.resetAutomatic(manual);
  assert.equal(reset.connectionStyle,'auto');
  assert.equal('curve' in reset,false);
  assert.deepEqual(Geometry.grabPoints(reset),before);
});

test('handmatige control-offsets blijven behouden wanneer gekoppelde kaders verplaatsen of resizen',()=>{
  const annotations=[
    frame('a',20,20,120,100),frame('b',260,100,360,200),
    Geometry.setControlPoint(Geometry.setControlPoint(line({x1:120,y1:60,x2:260,y2:150,connections:{start:{targetId:'a',anchor:'e'},end:{targetId:'b',anchor:'w'}},connectionStyle:'auto'}),'control1',{x:180,y:20}),'control2',{x:210,y:220})
  ];
  const original=annotations[2];
  const offsets=JSON.parse(JSON.stringify(original.curve));
  const moved=annotations.map(item=>item.id==='a'?{...item,x1:60,x2:180}:item.id==='b'?{...item,y1:140,y2:260}:item);
  const normalized=Connections.normalizeAnnotations(moved,{strict:true}).annotations.find(item=>item.id==='line');
  assert.deepEqual(normalized.curve,offsets);
  assert.deepEqual({x1:normalized.x1,y1:normalized.y1},{x1:180,y1:60});
  assert.deepEqual({x2:normalized.x2,y2:normalized.y2},{x2:260,y2:200});
  const controls=Geometry.controlsFor(normalized);
  assert.deepEqual(controls.control1,{x:normalized.x1+offsets.control1.dx,y:normalized.y1+offsets.control1.dy});
  assert.deepEqual(controls.control2,{x:normalized.x2+offsets.control2.dx,y:normalized.y2+offsets.control2.dy});
});

test('curve-hit-testing volgt het Bézier-pad en niet alleen de oude rechte koorde',()=>{
  let curved=Geometry.setConnectionStyle(line({x1:0,y1:0,x2:240,y2:0}),'curved');
  curved=Geometry.setControlPoint(curved,'control1',{x:60,y:160});
  curved=Geometry.setControlPoint(curved,'control2',{x:180,y:160});
  const onCurve=Paths.pointAt(Geometry.pathForConnector(curved),.5);
  assert.equal(Model.hitTest(curved,onCurve,2),true);
  assert.equal(Model.hitTest(curved,{x:120,y:0},2),false);
  assert.ok(Model.annotationBounds(curved).height>100);
});

test('Klassiek en Modern volgen exact de eindtangent van een curve',()=>{
  const pathValue=Paths.cubicPath({x:0,y:0},{x:80,y:0},{x:150,y:200},{x:200,y:100});
  const tangent=Paths.tangentAt(pathValue,1).angle;
  for(const geometry of [Arrows.classicPathGeometry(pathValue,8),Arrows.modernPathGeometry(pathValue,8)]){
    almost(geometry.angle,tangent);
    const wingMid={x:(geometry.wing1.x+geometry.wing2.x)/2,y:(geometry.wing1.y+geometry.wing2.y)/2};
    assert.ok(Math.hypot(geometry.x2-wingMid.x,geometry.y2-wingMid.y)>0);
  }
});

test('copy/paste en graph-copy bewaren curvevorm en remappen alleen interne relaties',()=>{
  const manual=Geometry.setControlPoint(Geometry.setConnectionStyle(line(),'curved'),'control1',{x:90,y:180});
  const pasted=Model.duplicateAnnotation(manual,16,16,'line-copy');
  assert.equal(pasted.connectionStyle,'curved');
  assert.deepEqual(pasted.curve,manual.curve);
  assert.deepEqual(pasted.connections,{start:null,end:null});
  const graph=Connections.duplicateAnnotations([frame('box',0,0,100,100),{...manual,connections:{start:{targetId:'box',anchor:'e'},end:null}}],{idFactory:item=>`${item.id}-copy`});
  assert.equal(graph.annotations.find(item=>item.type==='line').connections.start.targetId,'box-copy');
});

test('.grabbr schema 3 bewaart handmatige en automatische curves en migreert schema 2 recht',()=>{
  assert.equal(SCHEMA_VERSION,3);
  const manual=Geometry.setControlPoint(Geometry.setConnectionStyle(line(),'curved'),'control2',{x:190,y:220});
  const scene={coordinateVersion:2,coordinateSpace:{bitmapWidth:400,bitmapHeight:300,logicalWidth:400,logicalHeight:300,scaleX:1,scaleY:1},annotations:[manual,line({id:'auto',y1:220,y2:260,connectionStyle:'auto'})],shadow:{enabled:false}};
  const decoded=decodeProject(encodeProject({scene,sourceDataUrl:PNG,currentDataUrl:PNG,name:'Curves'}));
  assert.equal(decoded.document.schemaVersion,3);
  assert.deepEqual(decoded.scene.annotations.find(item=>item.id==='line').curve,manual.curve);
  assert.equal(decoded.scene.annotations.find(item=>item.id==='auto').connectionStyle,'auto');

  const entries=decodeZip(encodeProject({scene,sourceDataUrl:PNG,currentDataUrl:PNG,name:'Schema2'}));
  const manifest=JSON.parse(entries['manifest.json']),document=JSON.parse(entries['document.json']);
  manifest.schemaVersion=2;document.schemaVersion=2;
  for(const item of document.scene.annotations){delete item.connectionStyle;delete item.curve;}
  entries['manifest.json']=JSON.stringify(manifest);entries['document.json']=JSON.stringify(document);
  const migrated=decodeProject(encodeZip(entries));
  assert.ok(migrated.scene.annotations.every(item=>item.connectionStyle==='straight'));
  assert.equal(migrated.connectionMigration.fromSchemaVersion,2);
  assert.equal(migrated.connectionMigration.toSchemaVersion,3);
  assert.equal(migrated.connectionMigration.changed,true);
});

test('renderer/DOM biedt rustige stijlkeuze, automatische reset en export zonder editorhandles',()=>{
  const root=path.join(__dirname,'..');
  const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
  const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
  const engine=fs.readFileSync(path.join(root,'src/canvas-engine.js'),'utf8');
  const canvasRenderer=fs.readFileSync(path.join(root,'src/canvas-renderer.js'),'utf8');
  assert.match(html,/id="connectionStyle"[\s\S]*Recht[\s\S]*Gebogen[\s\S]*Automatisch/);
  assert.match(html,/id="resetAutomaticCurve"/);
  assert.match(html,/id="defaultConnectionStyle"/);
  assert.ok(html.indexOf('path-geometry.js')<html.indexOf('connector-geometry.js'));
  assert.ok(html.indexOf('connector-geometry.js')<html.indexOf('connection-model.js'));
  assert.match(renderer,/resetSelectedAutomaticCurve/);
  assert.match(renderer,/connectionStyle:\$\('#defaultConnectionStyle'\)\.value/);
  assert.match(canvasRenderer,/if \(!forExport\)/);
  assert.match(engine,/render\(true\)/);
  assert.match(engine,/visualScale\(\)/);
  assert.match(engine,/grabPoints/);
});
