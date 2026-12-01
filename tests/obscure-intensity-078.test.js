const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const model=require('../src/model.js');
const obscure=require('../src/obscure-render.js');
const coordinates=require('../src/coordinate-space.js');
const annotationIds=require('../src/annotation-ids.js');
const arrowStyle=require('../src/arrow-style.js');
const {migrateSettings}=require('../src/settings-schema.js');
const {encodeProject,decodeProject}=require('../src/project-format.js');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
const engineSource=fs.readFileSync(path.join(root,'src/canvas-engine.js'),'utf8');
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';

function harness(){
  const handlers={};
  global.window={GrabbrModel:model,GrabbrObscureRender:obscure,GrabbrCoordinateSpace:coordinates,GrabbrAnnotationIds:annotationIds,GrabbrArrowStyle:arrowStyle,addEventListener(){}};
  const ctx=new Proxy({measureText:()=>({width:10}),filter:'none',imageSmoothingEnabled:true},{get:(o,k)=>k in o?o[k]:(()=>{})});
  const canvas={style:{},width:200,height:120,addEventListener:(name,handler)=>handlers[name]=handler,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:200,height:120}),setPointerCapture(){},hasPointerCapture:()=>false,releasePointerCapture(){}};
  global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx,toDataURL:()=>PNG})};
  delete require.cache[require.resolve('../src/canvas-engine.js')];require('../src/canvas-engine.js');
  let commits=0;const engine=new window.CanvasEngine(canvas,{onCommit:()=>commits++});engine.image={naturalWidth:200,naturalHeight:120};engine.sourceImage=engine.image;engine.imageReady=true;engine.space=coordinates.createDocumentSpace(200,120);engine.baseDataUrl=PNG;engine.originalDataUrl=PNG;engine.shadow.enabled=false;
  const event=(x,y,id=1,buttons=1)=>({button:0,buttons,pointerId:id,clientX:x,clientY:y,preventDefault(){},stopImmediatePropagation(){}});
  const drag=(tool,id)=>{engine.setTool(tool);handlers.pointerdown(event(10,10,id,1));handlers.pointermove(event(90,70,id,1));handlers.pointerup(event(90,70,id,0));return engine.annotations.at(-1);};
  return{engine,drag,get commits(){return commits;}};
}

test('beide eigenschappenpanelen hebben eigen bereik, zichtbare px-waarde en handmatige invoer',()=>{
  assert.match(html,/id="blurRadius"[^>]*min="2"[^>]*max="40"[^>]*value="14"/);
  assert.match(html,/id="blurOutput"[^>]*numeric-value/);assert.match(html,/id="blurManual"[^>]*min="2"[^>]*max="40"/);
  assert.match(html,/id="pixelBlockSize"[^>]*min="3"[^>]*max="40"[^>]*value="12"/);
  assert.match(html,/id="pixelOutput"[^>]*numeric-value/);assert.match(html,/id="pixelManual"[^>]*min="3"[^>]*max="40"/);
  assert.match(renderer,/applyObscureIntensity\('blur'/);assert.match(renderer,/applyObscureIntensity\('pixelate'/);
});

test('defaults en grenzen normaliseren afzonderlijk en migreren oude instellingen',()=>{
  assert.equal(obscure.normalizeObscureIntensity('blur'),14);assert.equal(obscure.normalizeObscureIntensity('pixelate'),12);
  assert.equal(obscure.normalizeObscureIntensity('blur',-50),2);assert.equal(obscure.normalizeObscureIntensity('blur',90),40);
  assert.equal(obscure.normalizeObscureIntensity('pixelate',1),3);assert.equal(obscure.normalizeObscureIntensity('pixelate',99),40);
  const defaults=migrateSettings({}).editor;assert.equal(defaults.blurRadius,14);assert.equal(defaults.pixelBlockSize,12);
  const bounded=migrateSettings({editor:{blurRadius:100,pixelBlockSize:-2}}).editor;assert.equal(bounded.blurRadius,40);assert.equal(bounded.pixelBlockSize,3);
});

test('nieuw tekenen en geselecteerde property-editing gebruiken de eigen intensiteit en committen',()=>{
  const h=harness();h.engine.configureDefaults({blurRadius:22,pixelBlockSize:17});
  const blur=h.drag('blur',1),pixel=h.drag('pixelate',2);assert.equal(blur.blurRadius,22);assert.equal(pixel.pixelBlockSize,17);
  h.engine.selectedIndex=0;assert.equal(h.engine.applySelectedProperties({blurRadius:31},true),true);assert.equal(blur.blurRadius,31);
  h.engine.selectedIndex=1;assert.equal(h.engine.applySelectedProperties({pixelBlockSize:25},true),true);assert.equal(pixel.pixelBlockSize,25);
  assert.equal(h.commits,4);
});

test('renderplan gebruikt exacte intensiteit met originele bron- en bestemmingsafmetingen zonder uitrekking',()=>{
  const rect={x:100,y:60,width:240,height:120},image={width:1200,height:800};
  const blur=obscure.obscureRenderPlan('blur',rect,0,image,33);assert.equal(blur.blurRadius,33);assert.deepEqual(blur.source,blur.destination);assert.equal(blur.cropInExpanded.width,blur.source.width);assert.equal(blur.cropInExpanded.height,blur.source.height);
  const pixel=obscure.obscureRenderPlan('pixelate',rect,0,image,20);assert.equal(pixel.blockSize,20);assert.deepEqual(pixel.source,pixel.destination);assert.deepEqual(pixel.sampleSize,{width:12,height:6});
  const body=engineSource.slice(engineSource.indexOf('drawObscure(item, rect, ctx)'),engineSource.indexOf('contrastColor(hex)'));assert.match(body,/drawImage\(\s*this\.image,/);assert.match(body,/plan\.destination\.width/);assert.doesNotMatch(body,/getImageData|drawImage\(this\.canvas/);
});

test('.grabbr roundtrip bewaart waarden en migreert ontbrekende legacywaarden naar defaults',()=>{
  const scene={coordinateVersion:2,coordinateSpace:{bitmapWidth:100,bitmapHeight:80,logicalWidth:100,logicalHeight:80,scaleX:1,scaleY:1},annotations:[{id:'b',type:'blur',x1:1,y1:2,x2:30,y2:20,blurRadius:27},{id:'p',type:'pixelate',x1:4,y1:5,x2:20,y2:22,pixelBlockSize:19},{id:'legacy-b',type:'blur',x1:2,y1:2,x2:8,y2:8},{id:'legacy-p',type:'pixelate',x1:3,y1:3,x2:9,y2:9}],shadow:{enabled:false}};
  const decoded=decodeProject(encodeProject({scene,sourceDataUrl:PNG,currentDataUrl:PNG,name:'Intensiteit'}));
  assert.deepEqual(decoded.scene.annotations.map(item=>item.blurRadius??item.pixelBlockSize),[27,19,14,12]);
});

test('undo en redo behouden afzonderlijke intensiteitswijzigingen',async()=>{
  const h=harness(),blur=h.drag('blur',1);const history=new model.History(10);history.push(h.engine.scene());h.engine.selectedIndex=0;h.engine.applySelectedProperties({blurRadius:36},false);history.push(h.engine.scene());
  await h.engine.restoreScene(history.undo());assert.equal(h.engine.annotations[0].blurRadius,14);
  await h.engine.restoreScene(history.redo());assert.equal(h.engine.annotations[0].blurRadius,36);
  assert.equal(blur.type,'blur');
});
