'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Connections = require('../src/connection-model.js');
const Model = require('../src/model.js');
const Ids = require('../src/annotation-ids.js');
const Types = require('../src/annotation-types.js');
const Obscure = require('../src/obscure-render.js');
const Coordinates = require('../src/coordinate-space.js');
const ArrowStyle = require('../src/arrow-style.js');
const { encodeProject, decodeProject, encodeZip, decodeZip, SCHEMA_VERSION } = require('../src/project-format.js');

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';

function framesAndLine() {
  return [
    { id:'frame-a', type:'rect', x1:10, y1:20, x2:110, y2:80, color:'#f00', width:4 },
    { id:'frame-b', type:'rect', x1:200, y1:100, x2:280, y2:180, color:'#0f0', width:4 },
    { id:'line-1', type:'line', x1:0, y1:0, x2:1, y2:1, color:'#fff', width:6, connections:{ start:null, end:null } }
  ];
}

function connectedScene() {
  let annotations = framesAndLine();
  annotations = Connections.connectEndpoint(annotations, 'line-1', 'start', 'frame-a', 'e').annotations;
  annotations = Connections.connectEndpoint(annotations, 'line-1', 'end', 'frame-b', 'w').annotations;
  return { coordinateVersion:2, coordinateSpace:{bitmapWidth:320,bitmapHeight:220,logicalWidth:320,logicalHeight:220,scaleX:1,scaleY:1}, annotations, shadow:{enabled:false}, stepCounter:1 };
}

function engineHarness(callbacks = {}) {
  const handlers = {};
  global.window = {
    GrabbrModel: Model,
    GrabbrObscureRender: Obscure,
    GrabbrCoordinateSpace: Coordinates,
    GrabbrAnnotationIds: Ids,
    GrabbrArrowStyle: ArrowStyle,
    GrabbrConnectionModel: Connections,
    GrabbrAnnotationTypes: Types,
    addEventListener() {}
  };
  delete require.cache[require.resolve('../src/canvas-engine.js')];
  require('../src/canvas-engine.js');
  const ctx = new Proxy({ measureText:()=>({width:10}), roundRect(){}, ellipse(){}, setLineDash(){} }, { get:(object,key)=>key in object?object[key]:(()=>{}) });
  const canvas = {
    style:{}, width:320, height:220,
    addEventListener:(name,handler)=>{ handlers[name]=handler; },
    getContext:()=>ctx,
    getBoundingClientRect:()=>({left:0,top:0,width:320,height:220}),
    setPointerCapture(){}, hasPointerCapture:()=>false, releasePointerCapture(){}
  };
  const engine = new window.CanvasEngine(canvas, callbacks);
  engine.image = { naturalWidth:320, naturalHeight:220 };
  engine.sourceImage = engine.image;
  engine.space = Coordinates.createDocumentSpace(320,220);
  engine.baseDataUrl = PNG;
  engine.originalDataUrl = PNG;
  engine.shadow.enabled = false;
  return { engine, handlers };
}

test('ieder kader levert acht stabiel benoemde ankerpunten, ook met omgekeerde hoeken', () => {
  const points = Connections.anchorPoints({ id:'r', type:'rect', x1:110, y1:80, x2:10, y2:20 });
  assert.deepEqual(points.map(point=>point.id), ['nw','n','ne','e','se','s','sw','w']);
  assert.deepEqual(points, [
    {id:'nw',x:10,y:20},{id:'n',x:60,y:20},{id:'ne',x:110,y:20},{id:'e',x:110,y:50},
    {id:'se',x:110,y:80},{id:'s',x:60,y:80},{id:'sw',x:10,y:80},{id:'w',x:10,y:50}
  ]);
  const ellipse=Connections.anchorPoints({id:'ellipse',type:'ellipse',x1:0,y1:0,x2:10,y2:10});
  assert.deepEqual(ellipse.map(point=>point.id),['nw','n','ne','e','se','s','sw','w']);
  assert.ok(ellipse.every(point=>point.targetType==='ellipse'&&Number.isFinite(point.normal.x)&&Number.isFinite(point.normal.y)));
});

test('pijl of lijn bewaart onafhankelijke begin- en eindrelaties en volgt verplaatsen/resizen van kaders', () => {
  const scene = connectedScene();
  let line = scene.annotations.find(item=>item.id==='line-1');
  assert.deepEqual({x1:line.x1,y1:line.y1,x2:line.x2,y2:line.y2}, {x1:110,y1:50,x2:200,y2:140});

  const changed = scene.annotations.map(item=>item.id==='frame-a'?{...item,x1:40,y1:30,x2:160,y2:110}:item.id==='frame-b'?{...item,x2:320,y2:220}:item);
  const resolved = Connections.normalizeAnnotations(changed, {strict:true});
  line = resolved.annotations.find(item=>item.id==='line-1');
  assert.deepEqual({x1:line.x1,y1:line.y1,x2:line.x2,y2:line.y2}, {x1:160,y1:70,x2:200,y2:160});
  assert.equal(resolved.report.realigned.length, 2);
});

test('losmaken behoudt de laatste eindpuntcoördinaat en opnieuw verbinden kiest een nieuw anker', () => {
  const scene = connectedScene();
  const detached = Connections.disconnectEndpoint(scene.annotations, 'line-1', 'start');
  let line = detached.annotations.find(item=>item.id==='line-1');
  assert.equal(detached.changed, true);
  assert.equal(line.connections.start, null);
  assert.deepEqual({x:line.x1,y:line.y1}, {x:110,y:50});

  const reconnected = Connections.connectEndpoint(detached.annotations, 'line-1', 'start', 'frame-a', 's');
  line = reconnected.annotations.find(item=>item.id==='line-1');
  assert.deepEqual(line.connections.start, {targetId:'frame-a',anchor:'s'});
  assert.deepEqual({x:line.x1,y:line.y1}, {x:60,y:80});
});

test('veilig verwijderen laat connectors bestaan en maakt alleen verwijzingen naar het verwijderde kader los', () => {
  const scene = connectedScene();
  const removed = Connections.removeAnnotation(scene.annotations, 'frame-a');
  assert.equal(removed.removed.id, 'frame-a');
  assert.deepEqual(removed.detached.map(value=>[value.connectorId,value.endpoint]), [['line-1','start']]);
  const line = removed.annotations.find(item=>item.id==='line-1');
  assert.equal(line.connections.start, null);
  assert.deepEqual(line.connections.end, {targetId:'frame-b',anchor:'w'});
  assert.deepEqual({x:line.x1,y:line.y1,x2:line.x2,y2:line.y2}, {x:110,y:50,x2:200,y2:140});
  assert.equal(Connections.assertConnections(removed.annotations), true);
});

test('copy/paste remapt interne relaties en maakt externe of enkelvoudig gekopieerde relaties veilig los', () => {
  const scene = connectedScene();
  const copiedGraph = Connections.duplicateAnnotations(scene.annotations, {dx:20,dy:30,idFactory:item=>`${item.id}-copy`});
  const line = copiedGraph.annotations.find(item=>item.id==='line-1-copy');
  assert.deepEqual(line.connections.start, {targetId:'frame-a-copy',anchor:'e'});
  assert.deepEqual(line.connections.end, {targetId:'frame-b-copy',anchor:'w'});
  assert.deepEqual({x1:line.x1,y1:line.y1,x2:line.x2,y2:line.y2}, {x1:130,y1:80,x2:220,y2:170});

  const originalLine = scene.annotations.find(item=>item.id==='line-1');
  const pastedLine = Model.duplicateAnnotation(originalLine, 16, 16, 'line-paste');
  assert.deepEqual(pastedLine.connections, {start:null,end:null});
  assert.deepEqual({x1:pastedLine.x1,y1:pastedLine.y1,x2:pastedLine.x2,y2:pastedLine.y2}, {x1:126,y1:66,x2:216,y2:156});
});

test('endpoint-resize maakt alleen dat eindpunt los; verplaatsing kan beide relaties losmaken', () => {
  const line = connectedScene().annotations.find(item=>item.id==='line-1');
  const resized = Model.resizeAnnotation(line, 'start', {x:25,y:35});
  assert.equal(resized.connections.start, null);
  assert.deepEqual(resized.connections.end, {targetId:'frame-b',anchor:'w'});
  assert.deepEqual({x:resized.x1,y:resized.y1}, {x:25,y:35});
  const free = Connections.detachAllFromAnnotation(line);
  assert.deepEqual(free.connections, {start:null,end:null});
});

test('Undo/Redo bewaart de volledige relatiegraph zonder objectreferenties te delen', () => {
  const history = new Model.History(10);
  const connected = connectedScene();
  history.push({annotations:framesAndLine()});
  history.push(connected);
  const detached = {...connected,annotations:Connections.disconnectEndpoint(connected.annotations,'line-1','end').annotations};
  history.push(detached);
  assert.deepEqual(history.undo(), connected);
  const restored = history.redo();
  assert.deepEqual(restored, detached);
  restored.annotations[0].x1 = 999;
  assert.notEqual(history.undo().annotations[0].x1, 999);
});

test('.grabbr schema 3 roundtrip bewaart relaties en migreert schema 1 zonder verbindingen', () => {
  const scene = connectedScene();
  const decoded = decodeProject(encodeProject({scene,sourceDataUrl:PNG,currentDataUrl:PNG,name:'Connections'}));
  assert.equal(decoded.manifest.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(decoded.scene.annotations.map(item=>({...item,annotationShadow:undefined})), scene.annotations.map(item=>({...item,annotationShadow:undefined,...(Connections.isConnector(item)?{connectionStyle:'straight'}:{})})));
  assert.ok(decoded.scene.annotations.every(item=>item.annotationShadow===false));
  assert.equal(decoded.connectionMigration.changed, false);

  const entries = decodeZip(encodeProject({scene:{...scene,annotations:framesAndLine()},sourceDataUrl:PNG,currentDataUrl:PNG,name:'Legacy'}));
  const manifest = JSON.parse(entries['manifest.json']);
  const document = JSON.parse(entries['document.json']);
  manifest.schemaVersion = 1;
  document.schemaVersion = 1;
  for (const item of document.scene.annotations) delete item.connections;
  entries['manifest.json'] = JSON.stringify(manifest);
  entries['document.json'] = JSON.stringify(document);
  const migrated = decodeProject(encodeZip(entries));
  assert.equal(migrated.document.schemaVersion, SCHEMA_VERSION);
  assert.equal(migrated.connectionMigration.fromSchemaVersion, 1);
  assert.equal(migrated.connectionMigration.changed, true);
  assert.deepEqual(migrated.scene.annotations.find(item=>item.type==='line').connections, {start:null,end:null});
});

test('projectmigratie maakt ontbrekende doelen veilig los in plaats van een corrupt project te bewaren', () => {
  const scene = connectedScene();
  const entries = decodeZip(encodeProject({scene,sourceDataUrl:PNG,currentDataUrl:PNG,name:'Dangling'}));
  const document = JSON.parse(entries['document.json']);
  document.scene.annotations = document.scene.annotations.filter(item=>item.id!=='frame-a');
  entries['document.json'] = JSON.stringify(document);
  const decoded = decodeProject(encodeZip(entries));
  const line = decoded.scene.annotations.find(item=>item.id==='line-1');
  assert.equal(line.connections.start, null);
  assert.deepEqual(line.connections.end, {targetId:'frame-b',anchor:'w'});
  assert.equal(decoded.connectionMigration.detached.length, 1);
});

test('manifest en document mogen niet ongemerkt verschillende projectversies gebruiken', () => {
  const entries = decodeZip(encodeProject({scene:connectedScene(),sourceDataUrl:PNG,currentDataUrl:PNG,name:'Mismatch'}));
  const manifest = JSON.parse(entries['manifest.json']);
  manifest.schemaVersion = 1;
  entries['manifest.json'] = JSON.stringify(manifest);
  assert.throws(()=>decodeProject(encodeZip(entries)), /verschillende projectversies/);
});

test('CanvasEngine synchroniseert relaties bij move/resize, ondersteunt expliciet losmaken en verwijdert veilig', async () => {
  let commits = 0;
  const {engine,handlers} = engineHarness({onCommit:()=>{commits++;}});
  await engine.restoreScene(connectedScene());
  engine.selectedIndex = engine.annotations.findIndex(item=>item.id==='frame-a');
  handlers.pointerdown({button:0,pointerId:1,clientX:60,clientY:50});
  handlers.pointermove({pointerId:1,buttons:1,clientX:80,clientY:70});
  handlers.pointerup({pointerId:1,clientX:80,clientY:70});
  let line = engine.annotations.find(item=>item.id==='line-1');
  assert.deepEqual({x:line.x1,y:line.y1}, {x:130,y:70});
  assert.equal(commits, 1);

  assert.equal(engine.disconnectEndpoint('line-1','start'), true);
  line = engine.annotations.find(item=>item.id==='line-1');
  assert.equal(line.connections.start, null);
  assert.equal(engine.reconnectEndpoint('line-1','start','frame-a','n'), true);
  line = engine.annotations.find(item=>item.id==='line-1');
  assert.deepEqual({x:line.x1,y:line.y1}, {x:80,y:40});

  engine.selectedIndex = engine.annotations.findIndex(item=>item.id==='frame-a');
  assert.equal(engine.deleteSelected(), true);
  line = engine.annotations.find(item=>item.id==='line-1');
  assert.equal(line.connections.start, null);
  assert.deepEqual(line.connections.end, {targetId:'frame-b',anchor:'w'});
  assert.equal(engine.annotations.some(item=>item.id==='frame-a'), false);
});
