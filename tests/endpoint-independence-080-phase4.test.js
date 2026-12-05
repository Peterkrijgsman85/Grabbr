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
const {encodeProject,decodeProject,SCHEMA_VERSION}=require('../src/project-format.js');

const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';
const frame=(id,x1,y1,x2,y2)=>({id,type:'rect',x1,y1,x2,y2,width:5,color:'#45d483'});

function connector(style='straight',type='arrow'){
  let item={id:'connector',type,x1:100,y1:60,x2:220,y2:190,width:7,color:'#765cff',arrowStyle:'modern',connections:{start:{targetId:'a',anchor:'e'},end:{targetId:'b',anchor:'w'}},connectionStyle:style};
  if(style==='curved'){
    item=Geometry.setConnectionStyle(item,'curved');
    item=Geometry.setControlPoint(item,'control1',{x:150,y:5});
    item=Geometry.setControlPoint(item,'control2',{x:170,y:245});
  }
  return item;
}
function scene(style='straight',type='arrow'){
  return[frame('a',20,20,100,100),frame('b',220,140,320,240),frame('c',20,160,100,240),frame('overlap-bottom',340,40,420,120),frame('overlap-top',340,40,420,120),connector(style,type)];
}

function harness(style='straight',type='arrow'){
  const handlers={},windowHandlers={},calls={arcs:[],beziers:[]};
  const ctx=new Proxy({measureText:text=>({width:String(text).length*10}),roundRect(){},ellipse(){},setLineDash(){},arc(x,y,r){calls.arcs.push({x,y,r});},bezierCurveTo(...args){calls.beziers.push(args);}}, {get:(target,key)=>key in target?target[key]:(()=>{})});
  global.window={GrabbrModel:Model,GrabbrObscureRender:Obscure,GrabbrCoordinateSpace:Coordinates,GrabbrAnnotationIds:Ids,GrabbrArrowStyle:ArrowStyle,GrabbrConnectionModel:Connections,GrabbrAnnotationTypes:Types,GrabbrConnectorGeometry:Geometry,GrabbrPathGeometry:Paths,addEventListener:(name,handler)=>{windowHandlers[name]=handler;}};
  delete require.cache[require.resolve('../src/canvas-engine.js')];require('../src/canvas-engine.js');
  const captured=new Set(),commits=[];
  const canvas={style:{},width:500,height:300,addEventListener:(name,handler)=>{handlers[name]=handler;},getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:500,height:300}),setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id),toDataURL:()=>PNG};
  const engine=new window.CanvasEngine(canvas,{onCommit:()=>commits.push(engine.scene())});
  engine.image={naturalWidth:500,naturalHeight:300};engine.sourceImage=engine.image;engine.imageReady=true;engine.space=Coordinates.createDocumentSpace(500,300);engine.baseDataUrl=PNG;engine.originalDataUrl=PNG;engine.shadow.enabled=false;engine.annotations=scene(style,type);engine.annotationIds=new Set(engine.annotations.map(item=>item.id));engine.selectedIndex=engine.annotations.findIndex(item=>item.id==='connector');engine.tool='select';
  const event=(x,y,id=1,buttons=1,altKey=false)=>({button:0,buttons,pointerId:id,clientX:x,clientY:y,altKey,preventDefault(){},stopImmediatePropagation(){}});
  return{engine,handlers,commits,event,calls};
}
function current(h){return h.engine.annotations.find(item=>item.id==='connector');}
function snapshot(item,endpoint){return Connections.endpointSnapshot(item,endpoint);}
function dragEndpoint(h,endpoint,x,y,id=1,altKey=false){const item=current(h),keys=Connections.ENDPOINT_KEYS[endpoint];h.handlers.pointerdown(h.event(item[keys.x],item[keys.y],id,1,altKey));assert.equal(h.engine.drag?.handle,endpoint);h.handlers.pointermove(h.event(x,y,id,1,altKey));h.handlers.pointerup(h.event(x,y,id,0,altKey));return current(h);}

test('immutable endpointmutatie deep-clonet en bewaart verbinding, positie en curvecontrol van de overzijde byte-voor-byte',()=>{
  for(const style of ['straight','curved','auto']){
    const original=connector(style),frozen=JSON.stringify(original),endBefore=snapshot(original,'end');
    const changed=Connections.mutateEndpoint(original,'start',{connection:{targetId:'c',anchor:'e'},point:{x:100,y:200}});
    assert.equal(JSON.stringify(original),frozen);
    assert.notEqual(changed,original);assert.notEqual(changed.connections,original.connections);
    assert.deepEqual(snapshot(changed,'end'),endBefore);
    assert.deepEqual(changed.connections.start,{targetId:'c',anchor:'e'});
    assert.deepEqual({x:changed.x1,y:changed.y1},{x:100,y:200});
  }
});

test('start opnieuw snappen commit alleen start terwijl eind gekoppeld, gepositioneerd en curvegebonden blijft',()=>{
  for(const style of ['straight','curved','auto'])for(const type of ['arrow','line']){
    const h=harness(style,type),before=current(h),endBefore=snapshot(before,'end');
    const after=dragEndpoint(h,'start',100,200,1);
    assert.deepEqual(after.connections.start,{targetId:'c',anchor:'e'});
    assert.deepEqual(snapshot(after,'end'),endBefore);
    assert.equal(h.commits.length,1);
  }
});

test('eind opnieuw snappen commit alleen eind terwijl start gekoppeld, gepositioneerd en curvegebonden blijft',()=>{
  for(const style of ['straight','curved','auto']){
    const h=harness(style),before=current(h),startBefore=snapshot(before,'start');
    const after=dragEndpoint(h,'end',380,40,2);
    assert.deepEqual(after.connections.end,{targetId:'overlap-top',anchor:'n'});
    assert.deepEqual(snapshot(after,'start'),startBefore);
    assert.equal(h.commits.length,1);
  }
});

test('losmaken en Option/Alt-bypass muteren exact één uiteinde',()=>{
  const startHarness=harness('curved'),endBefore=snapshot(current(startHarness),'end');
  let item=dragEndpoint(startHarness,'start',160,25,3);
  assert.equal(item.connections.start,null);assert.deepEqual(snapshot(item,'end'),endBefore);
  const endHarness=harness('auto'),startBefore=snapshot(current(endHarness),'start');
  item=dragEndpoint(endHarness,'end',225,190,4,true);
  assert.equal(item.connections.end,null);assert.deepEqual(snapshot(item,'start'),startBefore);
});

test('herhaald heen-en-weer snappen blijft endpoint-geïsoleerd en kiest bij overlap voorspelbaar het bovenste kader',()=>{
  const h=harness('auto');
  for(let round=0;round<4;round++){
    const endBefore=snapshot(current(h),'end');
    let item=dragEndpoint(h,'start',round%2?100:380,round%2?200:40,10+round*2);
    assert.deepEqual(snapshot(item,'end'),endBefore);
    if(round%2===0)assert.equal(item.connections.start.targetId,'overlap-top');
    const startBefore=snapshot(item,'start');
    item=dragEndpoint(h,'end',round%2?420:60,round%2?80:160,11+round*2);
    assert.deepEqual(snapshot(item,'start'),startBefore);
    if(round%2===1)assert.equal(item.connections.end.targetId,'overlap-top');
  }
  assert.equal(h.commits.length,8);
});

test('vrije en gekoppelde control points wijzigen nooit start- of eindverbinding',()=>{
  for(const linked of [false,true]){
    let item=connector('curved');if(!linked)item={...item,connections:{start:null,end:null}};
    const connections=JSON.parse(JSON.stringify(item.connections));
    item=Geometry.setControlPoint(item,'control1',{x:145,y:-20});
    assert.deepEqual(item.connections,connections);
    item=Geometry.setControlPoint(item,'control2',{x:175,y:270});
    assert.deepEqual(item.connections,connections);
  }
});

test('undo/redo bewaart beide verbindingen rond een geïsoleerde start- en eindresnap',()=>{
  const history=new Model.History(20),h=harness('curved');history.push(h.engine.scene());
  dragEndpoint(h,'start',100,200,31);const afterStart=h.engine.scene();history.push(afterStart);
  dragEndpoint(h,'end',380,40,32);const afterEnd=h.engine.scene();history.push(afterEnd);
  assert.deepEqual(history.undo().annotations,afterStart.annotations);assert.deepEqual(history.redo().annotations,afterEnd.annotations);
  const undoConnector=afterStart.annotations.find(item=>item.id==='connector');assert.deepEqual(undoConnector.connections,{start:{targetId:'c',anchor:'e'},end:{targetId:'b',anchor:'w'}});
});

test('schema-3 roundtrip, autosavesnapshot en history reopen behouden twee onafhankelijke verbindingen',async()=>{
  const h=harness('curved');dragEndpoint(h,'start',100,200,41);dragEndpoint(h,'end',380,40,42);
  const autosave=JSON.parse(JSON.stringify(h.engine.scene())),before=autosave.annotations.find(item=>item.id==='connector');
  const decoded=decodeProject(encodeProject({scene:autosave,sourceDataUrl:PNG,currentDataUrl:PNG,name:'Endpoint isolation'}));
  assert.equal(SCHEMA_VERSION,3);const reopened=decoded.scene.annotations.find(item=>item.id==='connector');assert.deepEqual(reopened.connections,before.connections);assert.deepEqual(reopened.curve,before.curve);
  const reopenedHarness=harness('straight');await reopenedHarness.engine.restoreScene(decoded.scene);const restored=current(reopenedHarness);assert.deepEqual(restored.connections,before.connections);assert.deepEqual(restored.curve,before.curve);
});

test('graph copy/paste remapt beide interne verbindingen en bewaart handmatige curve zonder gedeelde objecten',()=>{
  const source=scene('curved').filter(item=>['a','b','connector'].includes(item.id));
  const copied=Connections.duplicateAnnotations(source,{dx:16,dy:16,idFactory:item=>`${item.id}-copy`});
  const item=copied.annotations.find(value=>value.id==='connector-copy');
  assert.deepEqual(item.connections,{start:{targetId:'a-copy',anchor:'e'},end:{targetId:'b-copy',anchor:'w'}});
  assert.deepEqual(item.curve,source.find(value=>value.id==='connector').curve);
  item.connections.start.targetId='changed';assert.equal(source.find(value=>value.id==='connector').connections.start.targetId,'a');
});
