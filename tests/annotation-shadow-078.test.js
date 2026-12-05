const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const model=require('../src/model.js');
const obscure=require('../src/obscure-render.js');
const coordinates=require('../src/coordinate-space.js');
const annotationIds=require('../src/annotation-ids.js');
const arrowStyle=require('../src/arrow-style.js');
const {encodeProject,decodeProject,normalizeAnnotationShadows}=require('../src/project-format.js');

const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';

function recordingContext(){
  const strokes=[],fills=[],stack=[];
  const ctx={shadowColor:'transparent',shadowBlur:0,shadowOffsetX:0,shadowOffsetY:0,lineWidth:1,strokeStyle:'#000',fillStyle:'#000',filter:'none',imageSmoothingEnabled:true,strokes,fills,
    save(){stack.push({shadowColor:this.shadowColor,shadowBlur:this.shadowBlur,shadowOffsetX:this.shadowOffsetX,shadowOffsetY:this.shadowOffsetY,lineWidth:this.lineWidth,strokeStyle:this.strokeStyle,fillStyle:this.fillStyle});},
    restore(){Object.assign(this,stack.pop()||{});},
    stroke(){strokes.push({shadowColor:this.shadowColor,shadowBlur:this.shadowBlur,shadowOffsetX:this.shadowOffsetX,shadowOffsetY:this.shadowOffsetY,lineWidth:this.lineWidth});},
    fill(){fills.push({shadowColor:this.shadowColor,shadowBlur:this.shadowBlur,shadowOffsetX:this.shadowOffsetX,shadowOffsetY:this.shadowOffsetY});},
    measureText:text=>({width:String(text).length*10}),setTransform(){},clearRect(){},drawImage(){},beginPath(){},moveTo(){},lineTo(){},roundRect(){},ellipse(){},arc(){},fillText(){},setLineDash(){},strokeRect(){},fillRect(){},rect(){},clip(){},quadraticCurveTo(){}};
  return ctx;
}

function harness(){
  const handlers={},windowHandlers={};
  global.window={GrabbrModel:model,GrabbrObscureRender:obscure,GrabbrCoordinateSpace:coordinates,GrabbrAnnotationIds:annotationIds,GrabbrArrowStyle:arrowStyle,addEventListener:(name,handler)=>windowHandlers[name]=handler};
  const ctx=recordingContext();
  const canvas={width:100,height:100,style:{},exportSnapshot:null,addEventListener:(name,handler)=>handlers[name]=handler,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture(){},hasPointerCapture:()=>false,releasePointerCapture(){},toDataURL(){this.exportSnapshot=ctx.strokes.slice();return PNG;},toBlob(callback){this.exportSnapshot=ctx.strokes.slice();callback({arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer});}};
  global.document={createElement:()=>({width:0,height:0,getContext:()=>recordingContext(),toDataURL:()=>PNG})};
  delete require.cache[require.resolve('../src/canvas-engine.js')];require('../src/canvas-engine.js');
  const selections=[];let commits=0;
  const engine=new window.CanvasEngine(canvas,{onSelection:(selected,item)=>selections.push({selected,item}),onCommit:()=>commits++});
  engine.image={naturalWidth:100,naturalHeight:100};engine.sourceImage=engine.image;engine.imageReady=true;engine.space=coordinates.createDocumentSpace(100,100);engine.baseDataUrl=PNG;engine.originalDataUrl=PNG;engine.shadow.enabled=false;
  const event=(x,y,id=1,buttons=1)=>({button:0,buttons,pointerId:id,clientX:x,clientY:y,preventDefault(){},stopImmediatePropagation(){}});
  const drag=(tool,id=1)=>{engine.setTool(tool);handlers.pointerdown(event(10,10,id,1));handlers.pointermove(event(70,65,id,1));handlers.pointerup(event(70,65,id,0));return engine.annotations.at(-1);};
  return{engine,canvas,ctx,handlers,selections,event,drag,get commits(){return commits;}};
}

function annotationStrokes(ctx){return ctx.strokes.filter(call=>call.lineWidth>1);}

test('nieuwe annotaties volgen de standaard zonder omkering voor UIT en AAN',()=>{
  const h=harness();
  const without=h.drag('rect',1);assert.equal(without.annotationShadow,false);
  h.engine.selectedIndex=-1;h.engine.configureDefaults({annotationShadow:true});
  const withShadow=h.drag('arrow',2);assert.equal(withShadow.annotationShadow,true);
  h.engine.selectedIndex=-1;h.engine.configureDefaults({annotationShadow:false});
  const withoutAgain=h.drag('ellipse',3);assert.equal(withoutAgain.annotationShadow,false);
});

test('geselecteerde annotatie schakelt exact false en true en meldt dezelfde UI-waarde',()=>{
  const h=harness(),item=h.drag('rect');
  assert.equal(h.engine.applySelectedProperties({annotationShadow:true},true),true);
  assert.equal(item.annotationShadow,true);assert.equal(h.selections.at(-1).item.annotationShadow,true);
  assert.equal(h.engine.applySelectedProperties({annotationShadow:false},true),true);
  assert.equal(item.annotationShadow,false);assert.equal(h.selections.at(-1).item.annotationShadow,false);
});

test('render en PNG-export tekenen alleen schaduw wanneer annotationShadow true is',()=>{
  const h=harness();
  h.engine.annotations=[{id:'off',type:'rect',x1:10,y1:10,x2:70,y2:65,color:'#765cff',width:7,annotationShadow:false}];
  h.ctx.strokes.length=0;h.engine.exportDataUrl('png');
  const off=annotationStrokes({strokes:h.canvas.exportSnapshot});assert.ok(off.length);assert.ok(off.every(call=>call.shadowColor==='transparent'&&call.shadowBlur===0&&call.shadowOffsetX===0&&call.shadowOffsetY===0));
  h.engine.annotations[0].annotationShadow=true;h.ctx.strokes.length=0;h.engine.exportDataUrl('png');
  const on=annotationStrokes({strokes:h.canvas.exportSnapshot});assert.ok(on.some(call=>call.shadowColor==='rgba(0,0,0,.32)'&&call.shadowBlur>0&&call.shadowOffsetX===2&&call.shadowOffsetY===3));
});

test('Modern en ellips hebben geen impliciete decoratieve schaduw wanneer checkbox UIT staat',()=>{
  const h=harness();
  for(const item of [{id:'a',type:'arrow',x1:5,y1:5,x2:90,y2:70,color:'#765cff',width:8,arrowStyle:'modern',annotationShadow:false},{id:'e',type:'ellipse',x1:10,y1:10,x2:70,y2:65,color:'#765cff',width:7,annotationShadow:false}]){
    h.ctx.strokes.length=0;h.engine.drawAnnotation(item,h.ctx);assert.ok(h.ctx.strokes.length);assert.ok(h.ctx.strokes.every(call=>call.shadowColor==='transparent'&&call.shadowBlur===0));
  }
});

test('projectroundtrip bewaart beide waarden en migreert ontbrekende legacywaarde naar UIT',()=>{
  const annotations=[{id:'off',type:'rect',x1:1,y1:1,x2:8,y2:8,annotationShadow:false},{id:'on',type:'arrow',x1:1,y1:1,x2:9,y2:9,annotationShadow:true},{id:'legacy',type:'ellipse',x1:2,y1:2,x2:7,y2:7}];
  const scene={coordinateVersion:2,coordinateSpace:{bitmapWidth:10,bitmapHeight:10,logicalWidth:10,logicalHeight:10,scaleX:1,scaleY:1},annotations,shadow:{enabled:false}};
  const decoded=decodeProject(encodeProject({scene,sourceDataUrl:PNG,currentDataUrl:PNG,name:'Schaduw'}));
  assert.deepEqual(decoded.scene.annotations.map(item=>item.annotationShadow),[false,true,false]);
  assert.deepEqual(normalizeAnnotationShadows([{id:'x',type:'blur',annotationShadow:true}]),[{id:'x',type:'blur',blurRadius:14}]);
});

test('undo en redo behouden selectie en melden steeds de werkelijke schaduwwaarde aan de UI',async()=>{
  const h=harness(),item=h.drag('rect');const history=new model.History(10);history.push(h.engine.scene());
  h.engine.applySelectedProperties({annotationShadow:true},false);history.push(h.engine.scene());
  const undone=history.undo();await h.engine.restoreScene(undone);assert.equal(h.engine.getSelectedAnnotation().id,item.id);assert.equal(h.engine.getSelectedAnnotation().annotationShadow,false);assert.equal(h.selections.at(-1).item.annotationShadow,false);
  const redone=history.redo();await h.engine.restoreScene(redone);assert.equal(h.engine.getSelectedAnnotation().annotationShadow,true);assert.equal(h.selections.at(-1).item.annotationShadow,true);
});

test('renderer koppelt checkbox checked rechtstreeks aan annotationShadow zonder negatie',()=>{
  const renderer=fs.readFileSync(path.join(__dirname,'..','src/renderer.js'),'utf8');
  assert.match(renderer,/value=e\.currentTarget\.checked===true/);
  assert.match(renderer,/applySelectedProperties\(\{annotationShadow:value\},true\)/);
  assert.match(renderer,/\.checked=item\?item\.annotationShadow===true:style\.annotationShadow===true/);
  assert.doesNotMatch(renderer,/annotationShadow:!|\.checked=!item\.annotationShadow/);
});