const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const main=fs.readFileSync(path.join(__dirname,'..','main.js'),'utf8');

test('OCR verbergt altijd ieder zichtbaar Grabbr-venster ongeacht de algemene instelling',()=>{
  const body=main.slice(main.indexOf('async function beginRegionCapture'),main.indexOf('function closeAllOverlays'));
  assert.match(body,/const mustHideGrabbr=action==='ocr'\|\|general\.hideGrabbrDuringCapture/);
  assert.match(body,/\[mainWindow,settingsWindow,\.\.\.annotationWindows\.values\(\)\]/);
  assert.match(body,/hiddenWindows\.push\(win\);win\.hide\(\)/);
});

test('macOS activate-event kan tijdens OCR/gebiedsoverlay geen Grabbr-venster terug tonen',()=>{
  const body=main.slice(main.indexOf('function handleAppActivate'),main.indexOf('function activeGrabbrWindow'));
  assert.match(body,/regionContext \|\| overlayWindows\.size/);
});