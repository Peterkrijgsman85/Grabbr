'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Connections=require('../src/connection-model.js');
const Model=require('../src/model.js');
const Types=require('../src/annotation-types.js');
const Obscure=require('../src/obscure-render.js');
const Coordinates=require('../src/coordinate-space.js');
const Ids=require('../src/annotation-ids.js');
const ArrowStyle=require('../src/arrow-style.js');
const Geometry=require('../src/connector-geometry.js');
const Paths=require('../src/path-geometry.js');

const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';
const frame=(id='box',type='rect')=>({id,type,x1:200,y1:160,x2:600,y2:440,width:5,color:'#45d483'});

function outwardVector(target,anchor){
  if(anchor.normal)return anchor.normal;
  const center={x:(target.x1+target.x2)/2,y:(target.y1+target.y2)/2},dx=anchor.x-center.x,dy=anchor.y-center.y,length=Math.hypot(dx,dy)||1;
  return{x:dx/length,y:dy/length};
}

function harness({zoom=1,dpr=1,left=13,top=19}={}){
  const logicalWidth=1000,logicalHeight=760,rect={left,top,width:logicalWidth*zoom,height:logicalHeight*zoom};
  const handlers={},windowHandlers={},captured=new Set(),calls={arcs:[]};
  const ctx=new Proxy({measureText:t=>({width:String(t).length*10}),roundRect(){},ellipse(){},setLineDash(){},arc(x,y,r){calls.arcs.push({x,y,r});},bezierCurveTo(){}},{get:(o,k)=>k in o?o[k]:(()=>{})});
  global.window={devicePixelRatio:dpr,GrabbrModel:Model,GrabbrObscureRender:Obscure,GrabbrCoordinateSpace:Coordinates,GrabbrAnnotationIds:Ids,GrabbrArrowStyle:ArrowStyle,GrabbrConnectionModel:Connections,GrabbrAnnotationTypes:Types,GrabbrConnectorGeometry:Geometry,GrabbrPathGeometry:Paths,addEventListener:(n,h)=>windowHandlers[n]=h};
  delete require.cache[require.resolve('../src/canvas-engine.js')];require('../src/canvas-engine.js');
  const canvas={style:{},width:logicalWidth*dpr,height:logicalHeight*dpr,addEventListener:(n,h)=>handlers[n]=h,getContext:()=>ctx,getBoundingClientRect:()=>({...rect}),setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id),toDataURL:()=>PNG};
  const engine=new window.CanvasEngine(canvas,{});engine.image={naturalWidth:logicalWidth*dpr,naturalHeight:logicalHeight*dpr};engine.sourceImage=engine.image;engine.imageReady=true;engine.space=Coordinates.createDocumentSpace(engine.image.naturalWidth,engine.image.naturalHeight,{logicalWidth,logicalHeight});engine.baseDataUrl=PNG;engine.originalDataUrl=PNG;engine.shadow.enabled=false;
  const event=(x,y,id=1,buttons=1,altKey=false)=>({button:0,buttons,pointerId:id,clientX:rect.left+x*(rect.width/logicalWidth),clientY:rect.top+y*(rect.height/logicalHeight),altKey,preventDefault(){},stopImmediatePropagation(){}});
  return{engine,handlers,calls,event,zoom,dpr};
}

function moveDraftTo(h,type,point,id=1,altKey=false){
  h.engine.setTool(type);h.handlers.pointerdown(h.event(80,80,id,1,altKey));h.handlers.pointermove(h.event(point.x,point.y,id,1,altKey));return h.engine.draft;
}

test('alle acht kader- en ellipsankers gebruiken exact dezelfde 30/60 CSS-pixelmetriek',()=>{
  for(const type of ['rect','ellipse']){
    const target=frame(type,type);
    for(const zoom of [.3,.5,1,2])for(const anchor of Connections.anchorPoints(target)){
      const vector=outwardVector(target,anchor),at=(css)=>({x:anchor.x+vector.x*css/zoom,y:anchor.y+vector.y*css/zoom});
      for(const annotationType of ['arrow','line','step']){
        const edge=Connections.snapProbe([target],at(30),{screenScale:{x:zoom,y:zoom}});
        assert.equal(edge.candidate?.anchor,anchor.id,`${annotationType}/${type}/${anchor.id} @ ${zoom}`);assert.ok(Math.abs(edge.candidate.distance-30)<1e-8);
        const outside=Connections.snapProbe([target],at(30.01),{screenScale:{x:zoom,y:zoom}});assert.equal(outside.candidate,null);assert.equal(outside.nearby?.anchor,anchor.id);
        const feedbackEdge=Connections.snapProbe([target],at(60),{screenScale:{x:zoom,y:zoom}});assert.equal(feedbackEdge.candidate,null);assert.equal(feedbackEdge.nearby?.anchor,anchor.id);assert.ok(Math.abs(feedbackEdge.nearby.distance-60)<1e-8);
        assert.equal(Connections.snapProbe([target],at(60.01),{screenScale:{x:zoom,y:zoom}}).nearby,null);
      }
    }
  }
});

test('pijl, lijn en stap snappen bij 30 maar niet 30,01 CSS-pixels op zoom, Retina en Windows scaling',()=>{
  for(const zoom of [.3,.5,1,2])for(const dpr of [1,2,1.25,1.5])for(const type of ['arrow','line','step']){
    const h=harness({zoom,dpr}),target=frame();h.engine.annotations=[target];h.engine.annotationIds=new Set([target.id]);
    const anchor=Connections.anchorPoint(target,'e'),edge={x:anchor.x+30/zoom,y:anchor.y},outside={x:anchor.x+30.01/zoom,y:anchor.y};
    let draft=moveDraftTo(h,type,edge,1);
    if(type==='step'){assert.equal(draft.anchorConnection?.anchor,'e');assert.deepEqual({x:draft.x,y:draft.y},{x:anchor.x,y:anchor.y});}
    else{assert.equal(draft.connections.end?.anchor,'e');assert.deepEqual({x:draft.x2,y:draft.y2},{x:anchor.x,y:anchor.y});}
    h.handlers.pointermove(h.event(outside.x,outside.y,1,1));draft=h.engine.draft;
    if(type==='step')assert.equal(draft.anchorConnection,null);else assert.equal(draft.connections.end,null);
    assert.equal(h.engine.snapPreview?.snapped,false,`${type} zoom ${zoom} DPR/scaling ${dpr}`);
    h.handlers.pointerup(h.event(outside.x,outside.y,1,0));
  }
});

test('connector- en stepfeedback verschijnen vanaf 60 CSS-pixels en actieve highlight deelt de snapmetriek',()=>{
  for(const type of ['arrow','line','step']){
    const h=harness({zoom:.3,dpr:2}),target=frame();h.engine.annotations=[target];h.engine.annotationIds=new Set([target.id]);const anchor=Connections.anchorPoint(target,'e');
    moveDraftTo(h,type,{x:anchor.x+60/.3,y:anchor.y},1);assert.equal(h.engine.snapPreview?.targetId,'box');assert.equal(h.engine.snapPreview?.anchor,null);assert.equal(h.engine.snapPreview?.nearestAnchor,'e');assert.equal(h.engine.snapPreview?.snapped,false);assert.ok(h.calls.arcs.length>=8);
    h.handlers.pointermove(h.event(anchor.x+30/.3,anchor.y,1,1));assert.equal(h.engine.snapPreview?.anchor,'e');assert.equal(h.engine.snapPreview?.snapped,true);assert.ok(Math.abs(h.engine.snapPreview.distance-30)<1e-8);
    h.handlers.pointermove(h.event(anchor.x+60.01/.3,anchor.y,1,1));assert.equal(h.engine.snapPreview,null);
    h.handlers.pointerup(h.event(anchor.x+60.01/.3,anchor.y,1,0));
  }
});

test('excentrisch vastgepakte stap meet vanaf werkelijk badge-middelpunt; Alt omzeilt alle drie tools',()=>{
  const h=harness({zoom:.3,dpr:1.5}),target=frame(),badge={id:'step',type:'step',x:780,y:650,number:1,radius:52,color:'#765cff',fontSize:60,anchorConnection:null};h.engine.annotations=[target,badge];h.engine.annotationIds=new Set(['box','step']);h.engine.selectedIndex=1;h.engine.setTool('select');
  const anchor=Connections.anchorPoint(target,'e'),grabOffset=45;h.handlers.pointerdown(h.event(badge.x+grabOffset,badge.y,1,1));h.handlers.pointermove(h.event(anchor.x+grabOffset+30/.3,anchor.y,1,1));assert.equal(h.engine.annotations[1].anchorConnection?.anchor,'e');assert.deepEqual({x:h.engine.annotations[1].x,y:h.engine.annotations[1].y},{x:anchor.x,y:anchor.y});h.handlers.pointerup(h.event(anchor.x+grabOffset+30/.3,anchor.y,1,0));
  for(const type of ['arrow','line','step']){h.engine.selectedIndex=-1;const draft=moveDraftTo(h,type,{x:anchor.x,y:anchor.y},10, true);if(type==='step')assert.equal(draft.anchorConnection,null);else assert.equal(draft.connections.end,null);assert.equal(h.engine.snapPreview,null);h.handlers.pointerup(h.event(anchor.x,anchor.y,10,0,true));}
});