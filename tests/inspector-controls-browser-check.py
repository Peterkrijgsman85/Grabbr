#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
try:
    from playwright.sync_api import sync_playwright
except Exception:
    sys.exit(77)
root=Path(sys.argv[1]).resolve();html=root/'src'/'index.html'
exe=next((p for p in [os.environ.get('GRABBR_TEST_CHROMIUM'),'/opt/pw-browsers/chromium-1228/chrome-linux64/chrome'] if p and Path(p).is_file()),None)
if not exe:sys.exit(77)
png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg=='
mock=f"""
window.grabbr={{
 getAppInfo:async()=>({{platform:'linux',screenPermission:'granted',development:false,shortcuts:{{window:'Control+Shift+2',region:'Control+Shift+3',screen:'Control+Shift+4',ocr:'Control+Shift+5'}},general:{{language:'nl',lastCaptureMode:'region',recentScreenshotsExpanded:false,newScreenshotInNewWindow:true}},editor:{{strokeWidth:7,fontSize:28,stepSize:44,blurRadius:14,pixelBlockSize:12,annotationShadow:false,linePattern:'solid',arrowheads:'end',arrowStyle:'modern',colorPresets:['#123456']}},storage:{{autoSave:false,directory:''}},annotation:{{afterCopy:'copy'}},updates:{{automatic:true}},updateStatus:{{state:'idle'}},recent:{{}}}}),
 getInitialAnnotation:async()=>({{dataUrl:'{png}',originalDataUrl:'{png}',name:'Inspector',shadow:false,skipAutoSave:true,historyMode:'none',coordinateSpace:{{logicalWidth:240,logicalHeight:150}}}}),listHistory:async()=>[],updateAnnotationContext:async()=>({{ok:true}}),saveProject:async()=>({{saved:false,reason:'no-annotations'}}),
 onOpenCapture:()=>{{}},onCaptureError:()=>{{}},onSettingsUpdated:()=>{{}},onOpenSettings:()=>{{}},onReplaceAnnotation:()=>{{}},onFlushAnnotation:()=>{{}},updateColorPresets:async p=>({{ok:true,colorPresets:p}})
}};
"""
rows={'color':'colorControlRow','strokeWidth':'strokeControlRow','fontSize':'fontControlRow','stepSize':'stepControlRow','blurRadius':'blurIntensityRow','pixelBlockSize':'pixelIntensityRow','linePattern':'linePatternRow','arrowheads':'arrowheadsRow','arrowStyle':'arrowStyleRow','connectionStyle':'connectionStyleRow','annotationShadow':'annotationShadowRow'}
expected={
 'select':[], 'arrow':['color','strokeWidth','linePattern','arrowheads','arrowStyle','connectionStyle','annotationShadow'],'line':['color','strokeWidth','linePattern','arrowheads','arrowStyle','connectionStyle','annotationShadow'],'rect':['color','strokeWidth','annotationShadow'],'ellipse':['color','strokeWidth','annotationShadow'],'pen':['color','strokeWidth'],'text':['color','fontSize','annotationShadow'],'step':['color','stepSize','annotationShadow'],'blur':['blurRadius'],'pixelate':['pixelBlockSize'],'redact':[],'crop':[]}

def snapshot(page):
 return page.evaluate("""rows=>Object.fromEntries(Object.entries(rows).map(([key,id])=>{const row=document.getElementById(id),controls=[...row.querySelectorAll('input,button,select,textarea')];return[key,{visible:!row.classList.contains('hidden')&&getComputedStyle(row).display!=='none',ariaHidden:row.getAttribute('aria-hidden'),allDisabled:controls.length>0&&controls.every(control=>control.disabled),primaryDisabled:controls.filter(c=>!['deleteColorPreset','resetAutomaticCurve'].includes(c.id)).some(control=>control.disabled)}]}))""",rows)

def assert_profile(profile,name):
 for key,state in profile.items():
  enabled=key in expected[name]
  if state['visible']!=enabled:raise AssertionError(f"{name} {key} visible={state['visible']} expected={enabled}")
  if enabled and state['primaryDisabled']:raise AssertionError(f"{name} {key} relevant primary control disabled")
  if not enabled and not state['allDisabled']:raise AssertionError(f"{name} {key} hidden controls not all disabled")
  if state['ariaHidden']!=str(not enabled).lower():raise AssertionError(f"{name} {key} aria-hidden mismatch")

def draw(page,tool,index):
 page.locator(f'[data-tool="{tool}"]').click();canvas=page.locator('#editorCanvas');box=canvas.bounding_box();
 x1=box['x']+35+(index%3)*45;y1=box['y']+30+(index%2)*45;x2=min(box['x']+box['width']-20,x1+55);y2=min(box['y']+box['height']-20,y1+35)
 if tool=='text':
  page.mouse.click(x1,y1);page.locator('#textInput').fill('Tekst');page.locator('#addText').click();page.wait_for_timeout(250);
  if page.locator('#textModal').is_visible():raise AssertionError('Tekstdialoog bleef open: '+page.locator('#textError').inner_text()+' | '+ ' | '.join(errors))
 elif tool=='step':page.mouse.click(x1,y1)
 else:
  page.mouse.move(x1,y1);page.mouse.down();page.mouse.move(x2,y2,steps=4);page.mouse.up()
 return snapshot(page)

with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=exe,headless=True,args=['--no-sandbox','--disable-gpu']);page=browser.new_page(viewport={'width':1400,'height':900},color_scheme='dark');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda message:errors.append(message.text) if message.type=='error' else None);page.add_init_script(mock);page.goto(html.as_uri()+'?mode=annotation',wait_until='load');page.locator('#canvasViewport').wait_for(state='visible')
 active={};selected={}
 for tool in expected:
  page.locator(f'[data-tool="{tool}"]').click();active[tool]=snapshot(page);assert_profile(active[tool],tool)
 drawables=['arrow','line','rect','ellipse','pen','text','step','blur','pixelate','redact']
 for i,tool in enumerate(drawables):
  selected[tool]=draw(page,tool,i);assert_profile(selected[tool],tool);page.keyboard.press('Delete')
 # Tool switching must drop prior selected-object properties and show new tool defaults.
 draw(page,'arrow',20);page.locator('[data-tool="blur"]').click();switched=snapshot(page);assert_profile(switched,'blur')
 # A project/history reopen starts with no selected object and select-tool profile.
 page.reload(wait_until='load');page.locator('#canvasViewport').wait_for(state='visible');reopened=snapshot(page);assert_profile(reopened,'select')
 if errors:raise AssertionError('; '.join(errors))
 print(json.dumps({'active':active,'selected':selected,'switched':switched,'reopened':reopened}))
 browser.close()
