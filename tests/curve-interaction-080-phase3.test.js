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

function harness(cssWidth=400){
  const handlers={},windowHandlers={},calls={arcs:[],beziers:[],lines:[]};
  const ctx=new Proxy({
    measureText:text=>({width:String(text).length*10}),roundRect(){},ellipse(){},setLineDash(){},
    arc(x,y,r){calls.arcs.push({x,y,r});},bezierCurveTo(...args){calls.beziers.push(args);},lineTo(x,y){calls.lines.push({x,y});}
  },{get:(target,key)=>key in target?target[key]:(()=>{})});
  global.window={GrabbrModel:Model,GrabbrObscureRender:Obscure,GrabbrCoordinateSpace:Coordinates,GrabbrAnnotationIds:Ids,GrabbrArrowStyle:ArrowStyle,GrabbrConnectionModel:Connections,GrabbrAnnotationTypes:Types,GrabbrConnectorGeometry:Geometry,GrabbrPathGeometry:Paths,addEventListener:(name,handler)=>{windowHandlers[name]=handler;}};
  delete require.cache[require.resolve('../src/canvas-engine.js')];require('../src/canvas-engine.js');
  const captured=new Set();
  const canvas={style:{},width:400,height:300,addEventListener:(name,handler)=>{handlers[name]=handler;},getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:cssWidth,height:300*cssWidth/400}),setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id),toDataURL:()=> 'data:image/png;base64,AA=='};
  let commits=0;const engine=new window.CanvasEngine(canvas,{onCommit:()=>{commits++;}});
  engine.image={naturalWidth:400,naturalHeight:300};engine.sourceImage=engine.image;engine.imageReady=true;engine.space=Coordinates.createDocumentSpace(400,300);engine.shadow.enabled=false;
  const event=(x,y,id=1,buttons=1)=>({button:0,buttons,pointerId:id,clientX:x*cssWidth/400,clientY:y*cssWidth/400,preventDefault(){},stopImmediatePropagation(){}});
  return{engine,handlers,calls,event,commits:()=>commits};
}

function automaticLine(){return{id:'line',type:'line',x1:40,y1:60,x2:300,y2:180,width:7,color:'#765cff',connections:{start:null,end:null},connectionStyle:'auto'};}

test('een zichtbaar automatisch grab point is versleepbaar en commit exact één handmatige curve',()=>{
  const h=harness();h.engine.annotations=[automaticLine()];h.engine.annotationIds=new Set(['line']);h.engine.selectedIndex=0;h.engine.tool='select';h.engine.render();
  const control=Geometry.grabPoints(h.engine.annotations[0])[0];
  h.handlers.pointerdown(h.event(control.x,control.y));
  h.handlers.pointermove(h.event(control.x+35,control.y-25));
  h.handlers.pointerup(h.event(control.x+35,control.y-25,1,0));
  const item=h.engine.annotations[0],moved=Geometry.grabPoints(item)[0];
  assert.equal(item.connectionStyle,'curved');
  assert.ok(item.curve);
  assert.deepEqual({x:moved.x,y:moved.y},{x:control.x+35,y:control.y-25});
  assert.equal(h.commits(),1);
});

test('curvehandles blijven bij 50% en 200% canvaszoom in documentruimte raakbaar',()=>{
  for(const cssWidth of [200,800]){
    const h=harness(cssWidth);h.engine.annotations=[Geometry.setConnectionStyle(automaticLine(),'curved')];h.engine.annotationIds=new Set(['line']);h.engine.selectedIndex=0;h.engine.tool='select';
    const control=Geometry.grabPoints(h.engine.annotations[0])[1];
    h.handlers.pointerdown(h.event(control.x,control.y));
    assert.equal(h.engine.drag?.handle,'control2');
    h.handlers.pointerup(h.event(control.x,control.y,1,0));
  }
});

test('curve-selectie volgt de bocht en editorhandles verdwijnen volledig uit export-render',()=>{
  const h=harness();let item=Geometry.setConnectionStyle(automaticLine(),'curved');item=Geometry.setControlPoint(item,'control1',{x:70,y:240});item=Geometry.setControlPoint(item,'control2',{x:250,y:260});h.engine.annotations=[item];h.engine.annotationIds=new Set(['line']);h.engine.selectedIndex=-1;h.engine.tool='select';
  const onCurve=Paths.pointAt(Geometry.pathForConnector(item),.5);h.handlers.pointerdown(h.event(onCurve.x,onCurve.y));assert.equal(h.engine.selectedIndex,0);h.handlers.pointerup(h.event(onCurve.x,onCurve.y,1,0));
  h.calls.arcs.length=0;h.engine.render(true);assert.equal(h.calls.arcs.length,0);
  h.engine.render(false);assert.ok(h.calls.arcs.length>=4);
  assert.ok(h.calls.beziers.length>0);
});
