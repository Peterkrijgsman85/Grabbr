const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const model=require('../src/model.js');
const obscure=require('../src/obscure-render.js');
const coordinates=require('../src/coordinate-space.js');
const annotationIds=require('../src/annotation-ids.js');
const arrowStyle=require('../src/arrow-style.js');
const {TextDialogController}=require('../src/text-dialog-controller.js');
const root=path.join(__dirname,'..');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const PNG='data:image/png;base64,AA==';

class ClassList{constructor(...names){this.names=new Set(names);}add(name){this.names.add(name);}remove(name){this.names.delete(name);}contains(name){return this.names.has(name);}}
function element(classes=[]){return{classList:new ClassList(...classes),value:'',textContent:'',disabled:false,focusCount:0,focus(){this.focusCount++;},select(){}};}

function controllerHarness(callback=()=>true){const modal=element(['hidden']),input=element(),submitButton=element(),errorOutput=element(['hidden']),editor=element();const controller=new TextDialogController({modal,input,submitButton,errorOutput,editor,focusDelay:0});controller.open(callback);return{controller,modal,input,submitButton,errorOutput,editor};}

function integrationHarness(){
  const handlers={};global.window={GrabbrModel:model,GrabbrObscureRender:obscure,GrabbrCoordinateSpace:coordinates,GrabbrAnnotationIds:annotationIds,GrabbrArrowStyle:arrowStyle,addEventListener(){}};
  const ctx=new Proxy({measureText:text=>({width:String(text).length*10})},{get:(o,k)=>k in o?o[k]:(()=>{})});
  const canvas={style:{},width:100,height:100,focusCount:0,focus(){this.focusCount++;},addEventListener:(name,handler)=>handlers[name]=handler,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture(){},hasPointerCapture:()=>false,releasePointerCapture(){}};
  global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx,toDataURL:()=>PNG})};delete require.cache[require.resolve('../src/canvas-engine.js')];require('../src/canvas-engine.js');
  const modal=element(['hidden']),input=element(),submitButton=element(),errorOutput=element(['hidden']);let controller;let commits=0,autosaves=0;const history=new model.History(10);
  const engine=new window.CanvasEngine(canvas,{onTextRequest:(_point,callback)=>controller.open(callback),onCommit:()=>{commits++;autosaves++;history.push(engine.scene());}});engine.image={naturalWidth:100,naturalHeight:100};engine.sourceImage=engine.image;engine.imageReady=true;engine.space=coordinates.createDocumentSpace(100,100);engine.baseDataUrl=PNG;engine.originalDataUrl=PNG;engine.shadow.enabled=false;history.push(engine.scene());
  controller=new TextDialogController({modal,input,submitButton,errorOutput,editor:canvas,focusDelay:0});engine.setTool('text');
  const click=(x,y,id)=>handlers.pointerdown({button:0,buttons:1,pointerId:id,clientX:x,clientY:y,preventDefault(){},stopImmediatePropagation(){}});
  return{engine,controller,modal,input,submitButton,errorOutput,canvas,history,click,get commits(){return commits;},get autosaves(){return autosaves;}};
}

test('renderer bindt form-submit aan de single-submit controller en bevat foutmelding',()=>{assert.match(renderer,/textDialog\.submit\(event\)/);assert.match(renderer,/textDialog\.open\(callback,initialText\)/);assert.match(html,/id="textError"[^>]*role="alert"/);assert.match(html,/type="submit"[^>]*id="addText"/);});

test('succesvolle Toevoegen-submit commit exact één annotatie, autosave en undo-stap, sluit en focust editor',async()=>{
  const h=integrationHarness();h.click(20,30,1);assert.equal(h.modal.classList.contains('hidden'),false);h.input.value='Eén tekst';
  const result=await h.controller.submit({preventDefault(){},stopPropagation(){}});assert.equal(result.ok,true);assert.equal(h.engine.annotations.length,1);assert.equal(h.engine.annotations[0].text,'Eén tekst');assert.equal(h.commits,1);assert.equal(h.autosaves,1);assert.equal(h.history.canUndo(),true);assert.equal(h.modal.classList.contains('hidden'),true);assert.equal(h.canvas.focusCount,1);
});

test('click en Enter tijdens dezelfde submit kunnen nooit dubbel committen',async()=>{
  let release,calls=0;const pending=new Promise(resolve=>release=resolve);const h=controllerHarness(async()=>{calls++;await pending;return true;});h.input.value='Eenmalig';
  const click=h.controller.submit({preventDefault(){},stopPropagation(){}});const enter=await h.controller.submit({preventDefault(){},stopPropagation(){}});assert.equal(enter.ignored,true);assert.equal(calls,1);release();assert.equal((await click).ok,true);assert.equal(calls,1);
});

test('foutpad houdt dialoog open, toont melding en laat opnieuw proberen toe',async()=>{
  let attempts=0;const h=controllerHarness(()=>{attempts++;throw new Error('Opslaan mislukt');});h.input.value='Tekst';const result=await h.controller.submit();assert.equal(result.ok,false);assert.equal(attempts,1);assert.equal(h.modal.classList.contains('hidden'),false);assert.equal(h.errorOutput.classList.contains('hidden'),false);assert.equal(h.errorOutput.textContent,'Opslaan mislukt');assert.ok(h.input.focusCount>=1);
});

test('lege invoer commit niet en blijft met duidelijke melding open',async()=>{let calls=0;const h=controllerHarness(()=>{calls++;});h.input.value='   ';const result=await h.controller.submit();assert.equal(result.reason,'empty');assert.equal(calls,0);assert.equal(h.modal.classList.contains('hidden'),false);assert.match(h.errorOutput.textContent,/Voer eerst tekst in/);});

test('Tekst-tool blijft actief en kan na sluiten opnieuw exact één tekst toevoegen',async()=>{
  const h=integrationHarness();h.click(10,10,1);h.input.value='Eerste';await h.controller.submit();assert.equal(h.engine.tool,'text');h.click(60,60,2);assert.equal(h.modal.classList.contains('hidden'),false);h.input.value='Tweede';await h.controller.submit();assert.deepEqual(h.engine.annotations.map(item=>item.text),['Eerste','Tweede']);assert.equal(h.commits,2);assert.equal(h.autosaves,2);
});
