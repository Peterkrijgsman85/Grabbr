const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {CaptureActionDispatcher}=require('../src/capture-action-dispatcher.js');

function fakeWindow({loading=false}={}){
  const calls=[];const webContents=new EventEmitter();webContents.id=71;webContents.isDestroyed=()=>false;webContents.isLoadingMainFrame=()=>loading;webContents.send=(channel,mode)=>calls.push(['send',channel,mode]);
  const win={webContents,isDestroyed:()=>false,show:()=>calls.push(['show']),focus:()=>calls.push(['focus'])};
  return{win,webContents,calls,setLoaded(){loading=false;webContents.emit('did-finish-load');}};
}

test('geladen venster krijgt de gekozen hotkeyactie en niet alleen focus',()=>{
  const dispatcher=new CaptureActionDispatcher(),target=fakeWindow();
  assert.equal(dispatcher.dispatch(target.win,'screen'),true);
  assert.deepEqual(target.calls,[['show'],['focus'],['send','capture:open','screen']]);
});

test('cold-start bewaart de laatst gekozen captureactie tot de renderer gereed is',()=>{
  const dispatcher=new CaptureActionDispatcher(),target=fakeWindow({loading:true});
  assert.equal(dispatcher.dispatch(target.win,'window'),true);
  assert.deepEqual(target.calls,[]);
  target.setLoaded();
  assert.deepEqual(target.calls,[['show'],['focus'],['send','capture:open','window']]);
});

test('cleanup raakt webContents van een al vernietigd BrowserWindow niet meer aan',()=>{
  const dispatcher=new CaptureActionDispatcher(),target=fakeWindow({loading:true});
  assert.equal(dispatcher.dispatch(target.win,'screen'),true);
  Object.defineProperty(target.win,'webContents',{get(){throw new TypeError('Object has been destroyed');}});
  assert.doesNotThrow(()=>dispatcher.clear(target.win));
  assert.equal(dispatcher.pending.size,0);
  assert.equal(dispatcher.waiting.size,0);
});