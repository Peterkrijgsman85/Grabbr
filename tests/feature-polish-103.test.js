'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const main=fs.readFileSync(path.join(root,'main.js'),'utf8');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const {migrateSettings}=require('../src/settings-schema.js');
const {mergeSettingsPatch}=require('../src/settings-patch.js');
const Arrow=require('../src/arrow-style.js');
const Paths=require('../src/path-geometry.js');
const Zoom=require('../src/zoom-input.js');
const {WINDOWS_OCR_POWERSHELL}=require('../src/native-ocr.js');

test('gesnapte klassieke en moderne pijlpunt gebruiken alleen een visuele inset en laten het modelanker ongemoeid',()=>{
  const source=Paths.linearPath(0,0,100,0);
  const classicInset=Arrow.snappedTipInset(8,'classic');
  const modernInset=Arrow.snappedTipInset(8,'modern');
  const classic=Arrow.insetPathEnd(source,classicInset);
  const modern=Arrow.insetPathEnd(source,modernInset);
  assert.equal(source.end.x,100);
  assert.ok(Math.abs((classic.end.x+classicInset)-100)<1e-9);
  assert.ok(Math.abs((modern.end.x+modernInset)-100)<1e-9);
  assert.match(renderer+fs.readFileSync(path.join(root,'src/canvas-engine.js'),'utf8'),/connections\?\.end[\s\S]*snappedTipInset/);
});

test('gebogen gesnapte pijl behoudt richting terwijl alleen painted endpoint en laatste control point opschuiven',()=>{
  const path=Paths.cubicPath({x:0,y:0},{x:25,y:0},{x:75,y:100},{x:100,y:100});
  const inset=Arrow.insetPathEnd(path,6);
  assert.equal(inset.kind,'cubic');
  assert.equal(inset.end.y,100);
  assert.equal(inset.control2.y,100);
  assert.ok(inset.end.x<100&&inset.control2.x<75);
});

test('automatisch screenshotklembord staat standaard uit en geldt uitsluitend voor capture-intent',()=>{
  assert.equal(migrateSettings({}).general.autoCopyCapture,false);
  assert.equal(migrateSettings({general:{autoCopyCapture:true}}).general.autoCopyCapture,true);
  const current=migrateSettings({general:{autoCopyCapture:true}});
  assert.equal(mergeSettingsPatch(current,{general:{language:'en'}}).general.autoCopyCapture,true);
  assert.match(html,/id="autoCopyCapture"/);
  assert.match(main,/general\.autoCopyCapture===true&&normalized\.openIntent===OPEN_INTENTS\.CAPTURE/);
  assert.match(main,/normalized\.originalDataUrl\|\|normalized\.dataUrl/);
  assert.match(main,/afterCopy:'copy'/);
});

test('Ctrl+C-contract blijft selectie intern, geen selectie samengestelde PNG en tekstinvoer ongemoeid',()=>{
  assert.match(renderer,/const targetIsTextInput[\s\S]*if \(targetIsTextInput\) return/);
  assert.match(renderer,/engine\.copySelectedAnnotation\(\)/);
  assert.match(renderer,/internalAnnotationClipboard = selected/);
  assert.match(renderer,/else \{\s*copyImage\(\)/);
});

test('Windows OCR decodeert expliciet naar ondersteund BGRA8 en de praktijktest verifieert herkenning plus externe clipboardreadback',()=>{
  assert.match(WINDOWS_OCR_POWERSHELL,/InMemoryRandomAccessStream\]::new\(\)/);
  assert.match(WINDOWS_OCR_POWERSHELL,/BitmapPixelFormat\]::Bgra8/);
  assert.match(WINDOWS_OCR_POWERSHELL,/BitmapAlphaMode\]::Premultiplied/);
  assert.match(WINDOWS_OCR_POWERSHELL,/MaxImageDimension/);
  const practical=fs.readFileSync(path.join(root,'scripts/windows-ocr-practical-test.js'),'utf8');
  assert.match(practical,/recognizeTextFromPng/);
  assert.match(practical,/writeTextToSystemClipboard/);
  assert.match(practical,/readClipboardExternally/);
});

test('wheel/pinch zoom gebruikt platformspecifieke modifiers en houdt het aanwijspunt stabiel',()=>{
  assert.equal(Zoom.shouldHandleWheel('win32',{ctrlKey:true,deltaY:-100}),true);
  assert.equal(Zoom.shouldHandleWheel('win32',{metaKey:true,deltaY:-100}),false);
  assert.equal(Zoom.shouldHandleWheel('darwin',{metaKey:true,deltaY:-100}),true);
  assert.equal(Zoom.shouldHandleWheel('darwin',{ctrlKey:true,deltaY:-5}),true); // Chromium pinch
  assert.equal(Zoom.shouldHandleWheel('darwin',{deltaY:-100}),false);
  const next=Zoom.zoomFromWheel(1,{deltaY:-100,deltaMode:0});
  assert.ok(next>1&&next<=Zoom.MAX_ZOOM);
  const delta=Zoom.pointerScrollDelta({x:300,y:200},{left:100,top:50},{left:80,top:40},1,2);
  assert.deepEqual(delta,{x:180,y:140});
  assert.match(renderer,/addEventListener\('wheel',handleZoomWheel,\{passive:false\}\)/);
  assert.match(renderer,/viewport\.scrollLeft\+=delta\.x;viewport\.scrollTop\+=delta\.y/);
});
