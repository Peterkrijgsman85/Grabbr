const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const model=require('../src/model.js');
const obscure=require('../src/obscure-render.js');
const coordinates=require('../src/coordinate-space.js');
const annotationIds=require('../src/annotation-ids.js');
const arrowStyle=require('../src/arrow-style.js');
const {encodeProject,decodeProject}=require('../src/project-format.js');

const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';

class EventTarget {
  constructor(){this.listeners=new Map();}
  addEventListener(name,handler){const list=this.listeners.get(name)||[];list.push(handler);this.listeners.set(name,list);}
  dispatchEvent(event){event.target=event.target||this;for(const handler of this.listeners.get(event.type)||[])handler(event);return !event.defaultPrevented;}
}

function recordingContext(){
  const calls=[];
  const target={calls,filter:'none',imageSmoothingEnabled:true,measureText:text=>({width:String(text).length*10})};
  return new Proxy(target,{get(object,key){
    if(key in object)return object[key];
    return (...args)=>{calls.push({name:String(key),args});};
  }});
}

class FakeCanvas extends EventTarget {
  constructor(width=100,height=60,context=recordingContext()){
    super();this.width=width;this.height=height;this.style={};this.context=context;this.captured=new Set();
  }
  getContext(){return this.context;}
  getBoundingClientRect(){return{left:0,top:0,width:100,height:60};}
  setPointerCapture(id){this.captured.add(id);}
  hasPointerCapture(id){return this.captured.has(id);}
  releasePointerCapture(id){this.captured.delete(id);}
  toDataURL(){return PNG;}
  toBlob(callback){callback({arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer});}
}

class FakeImage {
  constructor(){this.naturalWidth=200;this.naturalHeight=120;this.onload=null;this.onerror=null;this.decodeCalls=0;}
  set src(value){this._src=value;queueMicrotask(()=>this.onload?.());}
  get src(){return this._src;}
  async decode(){this.decodeCalls++;}
}

function pointer(type,x,y,id=1,buttons=1){return{type,button:0,buttons,pointerId:id,clientX:x,clientY:y,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){this.stopped=true;}};}

async function harness(){
  const windowTarget=new EventTarget();
  global.window=Object.assign(windowTarget,{GrabbrModel:model,GrabbrObscureRender:obscure,GrabbrCoordinateSpace:coordinates,GrabbrAnnotationIds:annotationIds,GrabbrArrowStyle:arrowStyle});
  global.Image=FakeImage;
  global.document={createElement:tag=>tag==='canvas'?new FakeCanvas():{}};
  delete require.cache[require.resolve('../src/canvas-engine.js')];
  require('../src/canvas-engine.js');
  const canvas=new FakeCanvas();
  const history=new model.History(50),diagnostics=[];let commits=0,notReady=0,imageReady=0;
  const engine=new window.CanvasEngine(canvas,{onCommit:()=>{commits++;history.push(engine.scene());},onNotReady:()=>{notReady++;},onImageReady:()=>{imageReady++;},onDiagnostic:(event,details)=>diagnostics.push({event,details})});
  return{engine,canvas,history,diagnostics,get commits(){return commits;},get notReady(){return notReady;},get imageReady(){return imageReady;},async load(name='Capture'){await engine.setDocument(PNG,name,{shadow:false,logicalWidth:100,logicalHeight:60,originalDataUrl:PNG});history.push(engine.scene());},drag(tool,a,b,id=1){engine.setTool(tool);canvas.dispatchEvent(pointer('pointerdown',a[0],a[1],id,1));canvas.dispatchEvent(pointer('pointermove',b[0],b[1],id,1));canvas.dispatchEvent(pointer('pointerup',b[0],b[1],id,0));}};
}

test('cold start blokkeert niet stil, decodeert de eerste capture en commit blur exact eenmaal',async()=>{
  const h=await harness();h.engine.setTool('blur');h.canvas.dispatchEvent(pointer('pointerdown',10,10,1,1));
  assert.equal(h.notReady,1);assert.equal(h.engine.annotations.length,0);
  await h.load('Eerste capture');assert.equal(h.engine.isReady(),true);assert.equal(h.imageReady,1);
  h.drag('blur',[10,12],[60,42],2);
  assert.equal(h.engine.annotations.length,1);assert.equal(h.engine.annotations[0].type,'blur');assert.equal(h.commits,1);assert.equal(h.engine.tool,'blur');
  assert.equal(h.diagnostics.filter(entry=>entry.event==='effect-commit').length,1);
});

test('HiDPI blur en pixelate gebruiken logische clipbestemming en originele backing per render',async()=>{
  const h=await harness();await h.load();
  h.drag('blur',[10,10],[40,30],3);h.drag('pixelate',[60,20],[95,50],4);
  assert.deepEqual(h.engine.annotations.map(item=>item.type),['blur','pixelate']);assert.equal(h.commits,2);
  const rectCalls=h.canvas.context.calls.filter(call=>call.name==='rect');
  assert.ok(rectCalls.some(call=>call.args[0]===10&&call.args[1]===10&&call.args[2]===30&&call.args[3]===20));
  assert.ok(rectCalls.some(call=>call.args[0]===60&&call.args[1]===20&&call.args[2]===35&&call.args[3]===30));
  const sourceDraws=h.canvas.context.calls.filter(call=>call.name==='drawImage'&&call.args[0]===h.engine.image);
  assert.ok(sourceDraws.length>=2,'effecten moeten uit de decode-ready bronafbeelding samplen');
});

test('tweede capture en window reuse resetten backing en interaction state zonder tool-regressie',async()=>{
  const h=await harness();await h.load('Eerste');h.drag('blur',[5,5],[30,25],5);assert.equal(h.engine.annotations.length,1);
  await h.engine.setDocument(PNG,'Tweede',{shadow:false,logicalWidth:100,logicalHeight:60,originalDataUrl:PNG});
  assert.equal(h.engine.annotations.length,0);assert.equal(h.engine.drag,null);assert.equal(h.engine.draft,null);assert.equal(h.engine.isReady(),true);
  h.drag('pixelate',[20,15],[70,45],6);assert.equal(h.engine.annotations.length,1);assert.equal(h.engine.annotations[0].type,'pixelate');assert.equal(h.engine.tool,'pixelate');
});

test('twee regio’s, hover, expliciete resize en select-move leveren één commit per betekenisvolle actie',async()=>{
  const h=await harness();await h.load();h.drag('blur',[8,8],[35,28],7);h.drag('blur',[35,28],[70,50],8);
  assert.equal(h.engine.annotations.length,2);assert.equal(h.commits,2,'de tweede drag op een oude handle moet een nieuwe regio maken');
  const beforeHover=JSON.stringify(h.engine.annotations);h.canvas.dispatchEvent(pointer('pointermove',50,40,99,0));assert.equal(JSON.stringify(h.engine.annotations),beforeHover);
  h.engine.setTool('select');const selected=h.engine.annotations[1];h.canvas.dispatchEvent(pointer('pointerdown',selected.x2,selected.y2,9,1));h.canvas.dispatchEvent(pointer('pointermove',95,55,9,1));h.canvas.dispatchEvent(pointer('pointerup',95,55,9,0));assert.equal(h.commits,3);assert.equal(h.engine.annotations.length,2);
  const beforeMove=JSON.stringify(h.engine.annotations[1]);h.canvas.dispatchEvent(pointer('pointerdown',55,40,10,1));h.canvas.dispatchEvent(pointer('pointermove',60,44,10,1));h.canvas.dispatchEvent(pointer('pointerup',60,44,10,0));assert.equal(h.commits,4);assert.notEqual(JSON.stringify(h.engine.annotations[1]),beforeMove);
});

test('undo redo autosave roundtrip en project reopen behouden bewerkbare obscure-regio’s',async()=>{
  const h=await harness();await h.load('Project');h.drag('blur',[8,8],[38,28],11);h.drag('pixelate',[48,12],[88,45],12);
  const undone=h.history.undo();await h.engine.restoreScene(undone);assert.deepEqual(h.engine.annotations.map(item=>item.type),['blur']);
  const redone=h.history.redo();await h.engine.restoreScene(redone);assert.deepEqual(h.engine.annotations.map(item=>item.type),['blur','pixelate']);
  const bytes=encodeProject({scene:h.engine.scene(),sourceDataUrl:PNG,currentDataUrl:PNG,previewDataUrl:PNG,name:'Obscure project'});const reopened=decodeProject(bytes);
  const h2=await harness();await h2.engine.setDocument(reopened.currentDataUrl,'Heropend',{shadow:false,logicalWidth:100,logicalHeight:60,originalDataUrl:reopened.sourceDataUrl});await h2.engine.restoreScene(reopened.scene);
  assert.deepEqual(h2.engine.annotations.map(item=>item.type),['blur','pixelate']);h2.drag('blur',[12,35],[36,55],13);assert.deepEqual(h2.engine.annotations.map(item=>item.type),['blur','pixelate','blur']);
});

test('renderer queue, toolregistry en veilige diagnostiek zijn aan de echte toolbarflow gekoppeld',()=>{
  const root=path.join(__dirname,'..');const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');const main=fs.readFileSync(path.join(root,'main.js'),'utf8');
  assert.match(renderer,/\$\$\('\.tool'\)\.forEach\(button => button\.addEventListener\('click', \(\) => selectTool\(button\.dataset\.tool\)\)\)/);
  assert.match(renderer,/sceneLoading\|\|!engine\.isReady\(\)/);assert.match(renderer,/pendingTool=tool/);assert.match(renderer,/activateTool\(nextTool,true\)/);
  assert.match(renderer,/CanvasEngine\.supportsTool\(tool\)/);assert.match(main,/development: !app\.isPackaged \|\| process\.argv\.includes\('--dev'\)/);
  assert.doesNotMatch(renderer,/console\.debug\([^\n]*(dataUrl|originalDataUrl|sourceDataUrl)/);
});


test('bevestigde Step 1-2-3-resize-4 en arrow/rectangle repeat blijven intact',async()=>{
  const h=await harness();await h.load();h.engine.setStyle({stepSize:12});h.engine.setTool('step');
  for(const [x,y,id] of [[15,12,21],[48,12,22],[82,12,23]]){h.canvas.dispatchEvent(pointer('pointerdown',x,y,id,1));h.canvas.dispatchEvent(pointer('pointerup',x,y,id,0));}
  assert.deepEqual(h.engine.annotations.map(item=>item.number),[1,2,3]);
  const third=h.engine.annotations[2],handleX=third.x+third.radius,handleY=third.y+third.radius;
  h.canvas.dispatchEvent(pointer('pointerdown',handleX,handleY,24,1));h.canvas.dispatchEvent(pointer('pointermove',handleX+5,handleY+5,24,1));h.canvas.dispatchEvent(pointer('pointerup',handleX+5,handleY+5,24,0));
  h.canvas.dispatchEvent(pointer('pointerdown',82,50,25,1));h.canvas.dispatchEvent(pointer('pointerup',82,50,25,0));
  assert.deepEqual(h.engine.annotations.filter(item=>item.type==='step').map(item=>item.number),[1,2,3,4]);
  h.drag('arrow',[5,35],[28,55],26);h.drag('arrow',[36,35],[58,55],27);h.drag('rect',[5,5],[24,24],28);h.drag('rect',[35,5],[58,25],29);
  assert.equal(h.engine.annotations.filter(item=>item.type==='arrow').length,2);assert.equal(h.engine.annotations.filter(item=>item.type==='rect').length,2);
});
