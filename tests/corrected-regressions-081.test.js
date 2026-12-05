'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const {registerApplicationMenu}=require('../src/application-menu.js');
const {createHelpUI}=require('../src/help-ui.js');
const {settingsWindowBounds,normalizeSettingsSection}=require('../src/settings-window.js');
const {createHistoryRevealHandler}=require('../src/history-reveal.js');
const HistoryMenu=require('../src/history-menu-controller.js');

function flatten(template){return template.flatMap(item=>[item,...flatten(item.submenu||[])]);}

test('Electron applicatiemenu wordt werkelijk geregistreerd en Help-callback werkt op macOS en Windows',()=>{
 for(const platform of ['darwin','win32']){
  const calls=[];let installed=null;
  const Menu={buildFromTemplate:template=>({template}),setApplicationMenu:menu=>{installed=menu;}};
  const result=registerApplicationMenu(Menu,platform,{openProject:()=>calls.push('project'),openSettings:()=>calls.push('settings'),openHelp:()=>calls.push('help'),quit:()=>calls.push('quit')});
  assert.equal(installed,result.menu);const help=flatten(result.template).find(item=>item.id==='help.open');assert.equal(help.label,'Help bij Grabbr…');assert.equal(help.accelerator,'F1');help.click();assert.deepEqual(calls,['help']);
 }
});

test('Help gebruikt dezelfde ruime Instellingen-windowroute en ongeldige secties vallen veilig terug',()=>{
 assert.deepEqual(settingsWindowBounds({width:1440,height:900}),{width:1040,height:820,minWidth:840,minHeight:680});
 assert.deepEqual(settingsWindowBounds({width:800,height:600}),{width:760,height:560,minWidth:760,minHeight:560});
 assert.equal(normalizeSettingsSection('help'),'help');assert.equal(normalizeSettingsSection('unknown'),'general');
});

test('preload Help-event en history-ID IPC werken als echte smalle renderercontracten',async()=>{
 const originalLoad=Module._load,listeners=new Map(),invocations=[];let exposed=null;
 const fakeElectron={contextBridge:{exposeInMainWorld:(_name,api)=>{exposed=api;}},ipcRenderer:{invoke:(...args)=>{invocations.push(args);return Promise.resolve({ok:true});},send(){},on:(name,listener)=>listeners.set(name,listener),removeListener:(name)=>listeners.delete(name)}};
 Module._load=function(request,parent,isMain){if(request==='electron')return fakeElectron;return originalLoad.call(this,request,parent,isMain);};
 try{delete require.cache[require.resolve('../preload.js')];require('../preload.js');}finally{Module._load=originalLoad;delete require.cache[require.resolve('../preload.js')];}
 let opened=0;const unsubscribe=exposed.onOpenHelp(()=>opened++);listeners.get('help:open')({},undefined);assert.equal(opened,1);unsubscribe();assert.equal(listeners.has('help:open'),false);
 await exposed.showHistory('history-123');assert.deepEqual(invocations.at(-1),['history:show','history-123']);assert.equal(Object.hasOwn(exposed,'showItemInFolder'),false);
});

test('zichtbare Help-knop opent de lokale renderer-Help en sluiten/backdrop herstellen focus',()=>{
 const element=hidden=>{const listeners={};const classes=new Set(hidden?['hidden']:[]);return{listeners,classList:{add:value=>classes.add(value),remove:value=>classes.delete(value),contains:value=>classes.has(value)},addEventListener:(name,fn)=>listeners[name]=fn,focus(){this.focused=(this.focused||0)+1}}};
 const modal=element(true),openButton=element(false),closeButton=element(false),firstTopic=element(false),ui=createHelpUI({modal,openButton,closeButton,initialFocus:firstTopic});assert.equal(ui.bind(),true);assert.equal(ui.bind(),false);openButton.listeners.click({target:openButton});assert.equal(ui.isOpen(),true);assert.equal(firstTopic.focused,1);closeButton.listeners.click({target:closeButton});assert.equal(ui.isOpen(),false);assert.equal(openButton.focused,1);ui.open();modal.listeners.click({target:{}});assert.equal(ui.isOpen(),true);modal.listeners.click({target:modal});assert.equal(ui.isOpen(),false);assert.equal(openButton.focused,2);
});

class FakeElement{
 constructor(tag,document){this.tag=tag;this.document=document;this.children=[];this.listeners={};this.style={};this.attributes={};this.className='';this.textContent='';this.parent=null;this.removed=false;}
 setAttribute(k,v){this.attributes[k]=v;} append(child){child.parent=this;this.children.push(child);} addEventListener(name,fn){this.listeners[name]=fn;} contains(target){for(let node=target;node;node=node.parent)if(node===this)return true;return false;} remove(){this.removed=true;if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);if(this.document.currentMenu===this)this.document.currentMenu=null;} querySelector(selector){return selector==='button'?this.children.find(child=>child.tag==='button')||null:null;} focus(){this.focused=true;} async click(){return this.listeners.click?.({target:this,preventDefault(){},stopPropagation(){}});}}
class FakeDocument{
 constructor(){this.listeners={};this.body=new FakeElement('body',this);this.currentMenu=null;} createElement(tag){return new FakeElement(tag,this);} querySelector(selector){return selector==='.history-menu'?this.currentMenu:null;} addEventListener(name,fn){this.listeners[name]=fn;} removeEventListener(name,fn){if(this.listeners[name]===fn)delete this.listeners[name];}}

test('carousel contextmenu houdt menu bij interne pointerdown open en voert daarna reveal-click echt uit',async()=>{
 const document=new FakeDocument(),calls=[],results=[];const item={id:'item-1'};
 const opened=HistoryMenu.openHistoryContextMenu({document,event:{clientX:950,clientY:730},item,platform:'darwin',viewport:{width:1000,height:760},actions:{open:()=>({ok:true}),reveal:id=>{calls.push(['reveal',id]);return{ok:true};},copy:()=>({ok:true}),remove:()=>({ok:true})},onResult:result=>results.push(result)});document.currentMenu=opened.menu;
 const revealButton=opened.menu.children.find(button=>button.textContent==='Toon in Finder');assert.ok(revealButton);document.listeners.pointerdown({target:revealButton});assert.equal(opened.menu.removed,false,'pointerdown op een menu-item mag het clickdoel niet verwijderen');await revealButton.click();assert.deepEqual(calls,[['reveal','item-1']]);assert.deepEqual(results,[{ok:true}]);assert.equal(opened.menu.removed,true);
});

test('carousel contextmenu sluit alleen bij pointerdown buiten het menu',()=>{const document=new FakeDocument(),item={id:'x'};const opened=HistoryMenu.openHistoryContextMenu({document,event:{clientX:20,clientY:20},item,platform:'win32',actions:{open(){},reveal(){},copy(){},remove(){}}});document.currentMenu=opened.menu;const outside=new FakeElement('div',document);document.listeners.pointerdown({target:outside});assert.equal(opened.menu.removed,true);assert.equal(opened.menu.children[1].textContent,'Tonen in Verkenner');});

for(const platform of ['darwin','win32'])test(`${platform}: history reveal kiest export en roept shell.showItemInFolder met exact het vertrouwde pad aan`,async()=>{
 const expected=platform==='win32'?'C:\\Users\\Peter\\Pictures\\Grabbr\\shot.png':'/Users/peter/Pictures/Grabbr/shot.png',shown=[];
 const item={id:'known',exportPath:expected,projectPath:platform==='win32'?'C:\\managed\\edit.grabbr':'/managed/edit.grabbr',sourcePath:platform==='win32'?'C:\\managed\\source.png':'/managed/source.png'};
 const historyStore={get:id=>id==='known'?item:null,availability:async()=>({export:true,project:true,source:true})};const fs={stat:async value=>{assert.equal(value,expected);return{isFile:()=>true};}};const shell={showItemInFolder:value=>shown.push(value)};
 const handler=createHistoryRevealHandler({historyStore,fs,shell,platform});assert.deepEqual(await handler('known'),{ok:true,kind:'export'});assert.deepEqual(shown,[expected]);assert.equal((await handler('/arbitrary/path')).ok,false);
});

test('history reveal valt gecontroleerd terug en geeft zichtbare stat/shell-fouten terug',async()=>{
 const item={id:'known',exportPath:'/gone.png',projectPath:'/managed/edit.grabbr',sourcePath:'/managed/source.png'},shown=[];
 let availability={export:false,project:true,source:true};const historyStore={get:()=>item,availability:async()=>availability};const shell={showItemInFolder:value=>shown.push(value)};
 let fs={stat:async()=>({isFile:()=>true})};let handler=createHistoryRevealHandler({historyStore,fs,shell,platform:'darwin'});assert.deepEqual(await handler('known'),{ok:true,kind:'project'});assert.deepEqual(shown,['/managed/edit.grabbr']);
 fs={stat:async()=>{throw new Error('ENOENT')}};handler=createHistoryRevealHandler({historyStore,fs,shell,platform:'darwin'});const missing=await handler('known');assert.equal(missing.ok,false);assert.match(missing.reason,/kon niet worden getoond: ENOENT/);
 availability={export:false,project:false,source:false};assert.match((await handler('known')).reason,/export, het project en de beheerde bron ontbreken/);
});
