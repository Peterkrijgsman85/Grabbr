'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Model=require('../src/model.js');
const Obscure=require('../src/obscure-render.js');
const Coordinates=require('../src/coordinate-space.js');
const Ids=require('../src/annotation-ids.js');
const ArrowStyle=require('../src/arrow-style.js');
const Connections=require('../src/connection-model.js');
const Types=require('../src/annotation-types.js');
const Geometry=require('../src/connector-geometry.js');
const Paths=require('../src/path-geometry.js');
const {InteractionEngine}=require('../src/interaction-engine.js');
const {DocumentModel}=require('../src/document-model.js');
const {PersistenceCoordinator}=require('../src/persistence-coordinator.js');
const {ProjectAutosaveQueue}=require('../src/project-autosave-queue.js');
const UI=require('../src/ui-components.js');
const {encodeProject,decodeProject}=require('../src/project-format.js');
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';

function harness(){
  const handlers={},windowHandlers={},captured=new Set(),commits=[];
  const ctx=new Proxy({measureText:t=>({width:String(t).length*10}),roundRect(){},ellipse(){},setLineDash(){},arc(){},bezierCurveTo(){}},{get:(target,key)=>key in target?target[key]:(()=>{})});
  global.window={GrabbrModel:Model,GrabbrObscureRender:Obscure,GrabbrCoordinateSpace:Coordinates,GrabbrAnnotationIds:Ids,GrabbrArrowStyle:ArrowStyle,GrabbrConnectionModel:Connections,GrabbrAnnotationTypes:Types,GrabbrConnectorGeometry:Geometry,GrabbrPathGeometry:Paths,GrabbrDocumentModel:require('../src/document-model.js'),GrabbrInteractionEngine:require('../src/interaction-engine.js'),GrabbrCanvasRenderer:require('../src/canvas-renderer.js'),addEventListener:(name,handler)=>windowHandlers[name]=handler};
  global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx,toDataURL:()=>PNG})};
  delete require.cache[require.resolve('../src/canvas-engine.js')];require('../src/canvas-engine.js');
  const canvas={width:400,height:300,style:{},addEventListener:(name,handler)=>handlers[name]=handler,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:400,height:300}),setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id),toDataURL:()=>PNG};
  const engine=new window.CanvasEngine(canvas,{onCommit:()=>commits.push(engine.scene())});
  engine.image={naturalWidth:400,naturalHeight:300};engine.sourceImage=engine.image;engine.imageReady=true;engine.space=Coordinates.createDocumentSpace(400,300);engine.baseDataUrl=PNG;engine.originalDataUrl=PNG;engine.shadow.enabled=false;
  const event=(x,y,id=1,buttons=1,altKey=false)=>({button:0,buttons,pointerId:id,clientX:x,clientY:y,altKey,preventDefault(){},stopImmediatePropagation(){}});
  return{engine,handlers,windowHandlers,captured,commits,event};
}
function drag(h,from,to,id=1){h.handlers.pointerdown(h.event(from.x,from.y,id,1));h.handlers.pointermove(h.event(to.x,to.y,id,1));h.handlers.pointerup(h.event(to.x,to.y,id,0));}
function frame(id,x1,y1,x2,y2){return{id,type:'rect',x1,y1,x2,y2,color:'#45d483',width:5};}


test('interaction engine staat exact één actieve sessie toe en eindigt atomisch idle',()=>{
  const transitions=[],interactions=new InteractionEngine({onTransition:(event,state)=>transitions.push([event,state.phase,state.kind])});
  interactions.start('draw',{pointerId:4,point:{x:1,y:2}});
  assert.equal(interactions.active,true);
  assert.throws(()=>interactions.start('move',{pointerId:5}),/nog actief/);
  assert.equal(interactions.update({pointerId:99,point:{x:9,y:9}}),false);
  assert.equal(interactions.update({pointerId:4,point:{x:3,y:4}}),true);
  assert.equal(interactions.complete({pointerId:4}),true);
  assert.deepEqual(interactions.snapshot(),{phase:'idle',interactionId:1,pointerId:null,kind:null,point:null});
  assert.deepEqual(transitions.map(item=>item[0]),['start','update','complete']);
});

test('documentmodel bezit annotaties, IDs en selectie als één consistente grens',()=>{
  const documentModel=new DocumentModel(),items=[frame('a',10,10,50,50),frame('b',70,70,110,110)];
  documentModel.replaceAnnotations(items,'b');
  assert.equal(documentModel.selected().id,'b');
  assert.deepEqual([...documentModel.annotationIds],['a','b']);
  assert.equal(documentModel.append({...items[0],id:'c'}),true);
  assert.equal(documentModel.append({...items[0],id:'c'}),false);
  assert.equal(documentModel.selected().id,'c');
});

test('drawing, selecteren, slepen en resizen gebruiken opeenvolgende exclusieve pointerinteracties',()=>{
  const h=harness();h.engine.setTool('rect');
  h.handlers.pointerdown(h.event(20,20,1,1));assert.equal(h.engine.interactions.snapshot().kind,'draw');
  h.handlers.pointermove(h.event(100,80,1,1));h.handlers.pointerup(h.event(100,80,1,0));assert.equal(h.engine.interactions.active,false);
  h.engine.setTool('select');h.handlers.pointerdown(h.event(60,50,2,1));assert.equal(h.engine.interactions.snapshot().kind,'move');h.handlers.pointermove(h.event(80,70,2,1));h.handlers.pointerup(h.event(80,70,2,0));
  h.handlers.pointerdown(h.event(120,100,3,1));assert.equal(h.engine.interactions.snapshot().kind,'resize');h.handlers.pointermove(h.event(150,130,3,1));h.handlers.pointerup(h.event(150,130,3,0));
  assert.deepEqual({x1:h.engine.annotations[0].x1,y1:h.engine.annotations[0].y1,x2:h.engine.annotations[0].x2,y2:h.engine.annotations[0].y2},{x1:40,y1:40,x2:150,y2:130});
  assert.equal(h.commits.length,3);assert.equal(h.engine.interactions.active,false);
});

test('pointerhandoff voltooit de oude draw voordat een nieuwe interactie start',()=>{
  const h=harness();h.engine.setTool('line');h.handlers.pointerdown(h.event(10,10,10,1));h.handlers.pointermove(h.event(80,60,10,1));
  h.handlers.pointerdown(h.event(150,120,11,1));
  assert.equal(h.engine.annotations.length,1);assert.equal(h.engine.interactions.snapshot().pointerId,11);assert.equal(h.engine.interactions.snapshot().kind,'draw');
  h.handlers.pointermove(h.event(210,170,11,1));h.handlers.pointerup(h.event(210,170,11,0));
  assert.equal(h.engine.annotations.length,2);assert.equal(h.engine.interactions.active,false);
});

test('crop annuleren ruimt draft, pointercapture en interaction state atomisch op',()=>{
  const h=harness();h.engine.setTool('crop');h.handlers.pointerdown(h.event(20,20,12,1));h.handlers.pointermove(h.event(120,100,12,1));
  assert.equal(h.engine.interactions.snapshot().kind,'crop');assert.ok(h.engine.cropRect);h.engine.cancelCrop();
  assert.equal(h.engine.interactions.active,false);assert.equal(h.engine.drag,null);assert.equal(h.engine.draft,null);assert.equal(h.engine.cropRect,null);assert.equal(h.captured.has(12),false);
});

test('connector snapt, detacht en resnapt zonder het andere eindpunt los te maken',()=>{
  const h=harness(),a=frame('a',20,20,100,100),b=frame('b',220,140,320,240),c=frame('c',20,160,100,240),connector={id:'line',type:'line',x1:100,y1:60,x2:220,y2:190,color:'#765cff',width:7,connections:{start:{targetId:'a',anchor:'e'},end:{targetId:'b',anchor:'w'}},connectionStyle:'straight'};
  h.engine.annotations=[a,b,c,connector];h.engine.annotationIds=new Set(['a','b','c','line']);h.engine.selectedIndex=3;h.engine.setTool('select');
  drag(h,{x:100,y:60},{x:165,y:120},1);let current=h.engine.annotations.find(item=>item.id==='line');assert.equal(current.connections.start,null);assert.deepEqual(current.connections.end,{targetId:'b',anchor:'w'});
  drag(h,{x:165,y:120},{x:100,y:200},2);current=h.engine.annotations.find(item=>item.id==='line');assert.deepEqual(current.connections.start,{targetId:'c',anchor:'e'});assert.deepEqual(current.connections.end,{targetId:'b',anchor:'w'});
});

test('curvegrabpoint wordt via resize-interactie een handmatige Bézier-curve',()=>{
  const h=harness();let connector={id:'curve',type:'arrow',x1:40,y1:60,x2:300,y2:180,color:'#765cff',width:7,connections:{start:null,end:null},connectionStyle:'auto',arrowStyle:'modern'};
  h.engine.annotations=[connector];h.engine.annotationIds=new Set(['curve']);h.engine.selectedIndex=0;h.engine.setTool('select');const control=Geometry.grabPoints(connector)[0];
  drag(h,{x:control.x,y:control.y},{x:control.x+30,y:control.y-25},3);connector=h.engine.annotations[0];
  assert.equal(connector.connectionStyle,'curved');assert.ok(connector.curve);assert.equal(h.engine.interactions.active,false);
});

test('stap placement, detach en resnap doorlopen dezelfde exclusieve state machine',()=>{
  const h=harness(),target=frame('box',40,40,140,120);h.engine.annotations=[target];h.engine.annotationIds=new Set(['box']);h.engine.setTool('step');
  drag(h,{x:250,y:220},{x:139,y:80},4);let badge=h.engine.annotations.at(-1);assert.equal(badge.anchorConnection.anchor,'e');assert.equal(badge.number,1);
  h.engine.setTool('select');drag(h,{x:140,y:80},{x:210,y:210},5);badge=h.engine.annotations.at(-1);assert.equal(badge.anchorConnection,null);
  drag(h,{x:210,y:210},{x:90,y:41},6);badge=h.engine.annotations.at(-1);assert.equal(badge.anchorConnection.anchor,'n');assert.equal(h.engine.interactions.active,false);
});

test('history en projectroundtrip bewaren resultaat van werkelijke interacties',()=>{
  const h=harness(),history=new Model.History(20);history.push(h.engine.scene());h.engine.setTool('ellipse');drag(h,{x:30,y:40},{x:150,y:130},7);history.push(h.engine.scene());h.engine.setTool('step');drag(h,{x:80,y:80},{x:80,y:80},8);history.push(h.engine.scene());
  const beforeUndo=h.engine.scene(),undo=history.undo(),redo=history.redo();assert.equal(undo.annotations.length,1);assert.deepEqual(redo.annotations,beforeUndo.annotations);
  const decoded=decodeProject(encodeProject({scene:redo,sourceDataUrl:PNG,currentDataUrl:PNG,previewDataUrl:PNG,name:'Onderhoudsroundtrip'}));assert.deepEqual(decoded.scene.annotations,redo.annotations);assert.equal(decoded.scene.stepCounter,redo.stepCounter);
});

test('persistencecoördinator gebruikt de bestaande queue voor autosave, commit en flush',async()=>{
  const queue=new ProjectAutosaveQueue({delay:0}),writes=[],coordinator=new PersistenceCoordinator({hasDocument:()=>true,write:async(trigger,path)=>{writes.push([trigger,path]);return trigger;},scheduleTask:task=>queue.schedule(task),commitTask:task=>queue.commit(task),flushTask:()=>queue.flush()});
  assert.equal(coordinator.schedule(),true);await coordinator.flush();await coordinator.commit('save','/tmp/example.png');
  assert.deepEqual(writes,[['autosave',undefined],['save','/tmp/example.png']]);
});

test('centrale UI-laag levert iconen en propertypaneltoegankelijkheid',()=>{
  const classes=new Set(),controls=[{disabled:false},{disabled:false}],panel={classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name)},setAttribute:(name,value)=>{panel[name]=value;},querySelectorAll:()=>controls};
  assert.match(UI.icon('copy'),/<svg/);assert.match(UI.icon('save'),/<svg/);UI.setPropertyVisible(panel,false);assert.equal(panel['aria-hidden'],'true');assert.ok(controls.every(control=>control.disabled));UI.setPropertyVisible(panel,true);assert.equal(panel['aria-hidden'],'false');assert.ok(controls.every(control=>!control.disabled));
});

test('onderhoudsmodules zijn vóór CanvasEngine en renderer geladen en architectuur is gedocumenteerd',()=>{
  const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'src/index.html'),'utf8'),architecture=fs.readFileSync(path.join(root,'ARCHITECTURE.md'),'utf8');
  for(const file of ['document-model.js','interaction-engine.js','canvas-renderer.js'])assert.ok(html.indexOf(file)<html.indexOf('canvas-engine.js'));
  const rendererEntry=html.indexOf('<script src="renderer.js"');
  for(const file of ['persistence-coordinator.js','ui-components.js'])assert.ok(html.indexOf(file)<rendererEntry);
  for(const boundary of ['DocumentModel','InteractionEngine','CanvasRenderer','PersistenceCoordinator','ui-components.js'])assert.match(architecture,new RegExp(boundary));
});
