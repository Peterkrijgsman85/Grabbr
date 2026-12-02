'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Model=require('../src/model.js');
const Obscure=require('../src/obscure-render.js');
const Coordinates=require('../src/coordinate-space.js');
const Ids=require('../src/annotation-ids.js');
const ArrowStyle=require('../src/arrow-style.js');
const Connections=require('../src/connection-model.js');
const Types=require('../src/annotation-types.js');
const Geometry=require('../src/connector-geometry.js');
const Paths=require('../src/path-geometry.js');
const {encodeProject,decodeProject}=require('../src/project-format.js');
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';
const frame=(id,x1,y1,x2,y2)=>({id,type:'rect',x1,y1,x2,y2,width:5,color:'#45d483'});
function connector(style='straight',type='arrow'){
  let item={id:'connector',type,x1:100,y1:60,x2:220,y2:190,width:7,color:'#765cff',arrowStyle:'modern',connections:{start:{targetId:'a',anchor:'e'},end:{targetId:'b',anchor:'w'}},connectionStyle:style};
  if(style==='curved'){item=Geometry.setConnectionStyle(item,'curved');item=Geometry.setControlPoint(item,'control1',{x:150,y:8});item=Geometry.setControlPoint(item,'control2',{x:170,y:246});}
  return item;
}
function harness(style='straight',type='arrow'){
  const handlers={},windowHandlers={},captured=new Set(),commits=[];
  const ctx=new Proxy({measureText:text=>({width:String(text).length*10}),roundRect(){},ellipse(){},setLineDash(){},arc(){},bezierCurveTo(){}},{get:(target,key)=>key in target?target[key]:(()=>{})});
  global.window={GrabbrModel:Model,GrabbrObscureRender:Obscure,GrabbrCoordinateSpace:Coordinates,GrabbrAnnotationIds:Ids,GrabbrArrowStyle:ArrowStyle,GrabbrConnectionModel:Connections,GrabbrAnnotationTypes:Types,GrabbrConnectorGeometry:Geometry,GrabbrPathGeometry:Paths,addEventListener:(name,handler)=>{windowHandlers[name]=handler;}};
  delete require.cache[require.resolve('../src/canvas-engine.js')];require('../src/canvas-engine.js');
  const canvas={style:{},width:500,height:300,addEventListener:(name,handler)=>{handlers[name]=handler;},getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:500,height:300}),setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id),toDataURL:()=>PNG};
  const engine=new window.CanvasEngine(canvas,{onCommit:()=>commits.push(engine.scene())});
  engine.image={naturalWidth:500,naturalHeight:300};engine.sourceImage=engine.image;engine.imageReady=true;engine.space=Coordinates.createDocumentSpace(500,300);engine.baseDataUrl=PNG;engine.originalDataUrl=PNG;engine.shadow.enabled=false;
  engine.annotations=[frame('a',20,20,100,100),frame('b',220,140,320,240),frame('c',20,160,100,240),connector(style,type)];engine.annotationIds=new Set(engine.annotations.map(item=>item.id));engine.selectedIndex=3;engine.tool='select';
  const event=(x,y,id=1,buttons=1,altKey=false)=>({button:0,buttons,pointerId:id,clientX:x,clientY:y,altKey,preventDefault(){},stopImmediatePropagation(){}});
  return{engine,handlers,windowHandlers,captured,commits,event};
}
const byId=(h,id)=>h.engine.annotations.find(item=>item.id===id);
function dragEndpoint(h,endpoint,x,y,id=1){const item=byId(h,'connector'),keys=Connections.ENDPOINT_KEYS[endpoint];h.handlers.pointerdown(h.event(item[keys.x],item[keys.y],id,1));h.handlers.pointermove(h.event(x,y,id,1));h.handlers.pointerup(h.event(x,y,id,0));return byId(h,'connector');}
function assertIdle(h){assert.equal(h.engine.drag,null);assert.equal(h.engine.draft,null);assert.equal(h.engine.activePointerId,null);assert.equal(h.engine.activeHandle,null);assert.equal(h.engine.drawingStart,null);assert.equal(h.engine.lastInteractionPoint,null);assert.equal(h.engine.snapPreview,null);}
function dragFrameDirectly(h,frameId,from,to,id=1,{delayedLostCapture=false}={}){
  h.handlers.pointerdown(h.event(from.x,from.y,id,1));
  assert.equal(h.engine.getSelectedAnnotation()?.id,frameId);
  assert.equal(h.engine.drag?.annotationId,frameId);
  assert.equal(h.engine.draft,null);assert.equal(h.engine.snapPreview,null);assert.equal(h.engine.activeHandle,null);
  if(delayedLostCapture){h.handlers.lostpointercapture({pointerId:id,buttons:0});assert.equal(h.engine.drag?.annotationId,frameId);}
  h.handlers.pointermove(h.event(to.x,to.y,id,1));h.handlers.pointerup(h.event(to.x,to.y,id,0));assertIdle(h);
}

for(const style of ['straight','curved','auto'])for(const type of ['arrow','line'])test(`${type} ${style}: start resnap -> direct eindkaderdrag houdt eindpunt gekoppeld`,()=>{
  const h=harness(style,type);
  const resnapped=dragEndpoint(h,'start',100,200,1);assert.deepEqual(resnapped.connections.start,{targetId:'c',anchor:'e'});assertIdle(h);assert.equal(h.commits.length,1);
  dragFrameDirectly(h,'b',{x:270,y:190},{x:300,y:210},1,{delayedLostCapture:true});
  const target=byId(h,'b'),item=byId(h,'connector');assert.deepEqual({x1:target.x1,y1:target.y1,x2:target.x2,y2:target.y2},{x1:250,y1:160,x2:350,y2:260});
  assert.deepEqual(item.connections,{start:{targetId:'c',anchor:'e'},end:{targetId:'b',anchor:'w'}});assert.deepEqual({x1:item.x1,y1:item.y1,x2:item.x2,y2:item.y2},{x1:100,y1:200,x2:250,y2:210});assert.equal(h.commits.length,2);
});

for(const style of ['straight','curved','auto'])for(const type of ['arrow','line'])test(`${type} ${style}: eind resnap -> direct startkaderdrag houdt startpunt gekoppeld`,()=>{
  const h=harness(style,type);const resnapped=dragEndpoint(h,'end',100,200,2);assert.deepEqual(resnapped.connections.end,{targetId:'c',anchor:'e'});assertIdle(h);
  dragFrameDirectly(h,'a',{x:60,y:60},{x:80,y:80},2,{delayedLostCapture:true});
  const item=byId(h,'connector');assert.deepEqual(item.connections,{start:{targetId:'a',anchor:'e'},end:{targetId:'c',anchor:'e'}});assert.deepEqual({x1:item.x1,y1:item.y1,x2:item.x2,y2:item.y2},{x1:120,y1:80,x2:100,y2:200});assert.equal(h.commits.length,2);
});

test('handoff is atomisch: nieuwe pointerdown finaliseert een eventueel stale connectorinteraction vóór kaderselectie',()=>{
  const h=harness('auto','arrow'),item=byId(h,'connector');
  h.handlers.pointerdown(h.event(item.x1,item.y1,7,1));h.handlers.pointermove(h.event(100,200,7,1));
  assert.equal(h.engine.drag?.annotationId,'connector');
  h.handlers.pointerdown(h.event(270,190,8,1));
  assert.equal(h.commits.length,1);assert.equal(h.engine.getSelectedAnnotation()?.id,'b');assert.equal(h.engine.drag?.annotationId,'b');assert.equal(h.engine.activePointerId,8);assert.equal(h.engine.snapPreview,null);
  h.handlers.pointermove(h.event(290,205,8,1));h.handlers.pointerup(h.event(290,205,8,0));assertIdle(h);assert.equal(h.commits.length,2);
  assert.deepEqual(byId(h,'connector').connections,{start:{targetId:'c',anchor:'e'},end:{targetId:'b',anchor:'w'}});
});

for(const style of ['straight','curved','auto'])for(const type of ['arrow','line'])test(`${type} ${style}: na endpointresnap volgt geselecteerd eindkader ook bij resize`,()=>{
  const h=harness(style,type);dragEndpoint(h,'start',100,200,10);assertIdle(h);
  // Eerste atomische handoff selecteert het kader zonder geometriewijziging.
  dragFrameDirectly(h,'b',{x:270,y:190},{x:270,y:190},11);assert.equal(h.commits.length,1);
  const before=byId(h,'connector'),startBefore=Connections.endpointSnapshot(before,'start');
  h.handlers.pointerdown(h.event(320,240,12,1));assert.equal(h.engine.drag?.handle,'se');h.handlers.pointermove(h.event(350,270,12,1));h.handlers.pointerup(h.event(350,270,12,0));
  const target=byId(h,'b'),item=byId(h,'connector');assert.deepEqual({x2:target.x2,y2:target.y2},{x2:350,y2:270});assert.deepEqual(item.connections.end,{targetId:'b',anchor:'w'});assert.deepEqual({x2:item.x2,y2:item.y2},{x2:220,y2:205});assert.deepEqual(Connections.endpointSnapshot(item,'start'),startBefore);assertIdle(h);assert.equal(h.commits.length,2);
});

test('selection-handoff blijft behouden in Undo/Redo, autosavesnapshot en schema-3-roundtrip',()=>{
  const h=harness('curved','arrow'),history=new Model.History(20);history.push(h.engine.scene());
  dragEndpoint(h,'start',100,200,20);history.push(h.engine.scene());dragFrameDirectly(h,'b',{x:270,y:190},{x:300,y:210},20,{delayedLostCapture:true});const moved=h.engine.scene();history.push(moved);
  const undone=history.undo(),redone=history.redo();assert.deepEqual(redone.annotations,moved.annotations);assert.notDeepEqual(undone.annotations,moved.annotations);
  const autosave=JSON.parse(JSON.stringify(moved)),decoded=decodeProject(encodeProject({scene:autosave,sourceDataUrl:PNG,currentDataUrl:PNG,name:'Selection handoff'}));
  const saved=autosave.annotations.find(item=>item.id==='connector'),reopened=decoded.scene.annotations.find(item=>item.id==='connector');assert.deepEqual(reopened.connections,saved.connections);assert.deepEqual(reopened.curve,saved.curve);assert.deepEqual({x2:reopened.x2,y2:reopened.y2},{x2:250,y2:210});
});

test('DOM/renderer-contract behoudt pointerevents en commit/autosave per handoffactie',()=>{
  const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..');const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8'),renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8'),engine=fs.readFileSync(path.join(root,'src/canvas-engine.js'),'utf8');
  assert.match(html,/id="editorCanvas"/);assert.match(renderer,/onCommit: \(\) => commitCurrentState\(\)/);assert.match(renderer,/scheduleProjectAutosave\(\)/);assert.match(engine,/prepareForPointerDown/);assert.match(engine,/interactionIndex/);assert.match(engine,/interaction-handoff-idle/);assert.match(engine,/event\?\.buttons===0/);
});
