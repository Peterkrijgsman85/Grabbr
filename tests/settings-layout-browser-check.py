#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
try:
    from playwright.sync_api import sync_playwright
except Exception:
    sys.exit(77)

root=Path(sys.argv[1]).resolve(); html=root/'src'/'index.html'; version=json.loads((root/'package.json').read_text())['version']
exe=next((p for p in [os.environ.get('GRABBR_TEST_CHROMIUM'),'/opt/pw-browsers/chromium-1228/chrome-linux64/chrome'] if p and Path(p).is_file()),None)
if not exe: sys.exit(77)

mock="""
window.grabbr={
 getAppInfo:async()=>({platform:'darwin',architecture:'arm64',version:'__PACKAGE_VERSION__',screenPermission:'granted',development:false,githubRepository:'',shortcuts:{window:'Command+Shift+2',region:'Command+Shift+3',screen:'Command+Shift+4',ocr:'Command+Shift+5'},general:{lastCaptureMode:'region',recentScreenshotsExpanded:false,newScreenshotInNewWindow:true,hideGrabbrDuringCapture:true},capture:{shadow:true},editor:{strokeWidth:7,fontSize:28,stepSize:44,blurRadius:14,pixelBlockSize:12,annotationShadow:false,arrowStyle:'modern',connectionStyle:'straight',snapping:true,colorPresets:[]},storage:{autoSave:true,directory:'/tmp',filenamePattern:'Grabbr-{date}-{time}',outputFormat:'png',jpegQuality:90},startup:{openAtLogin:false,supported:true},annotation:{afterCopy:'copy'},updates:{automatic:true},updateStatus:{state:'idle'},recent:{}}),
 rendererReady:async()=>null,listHistory:async()=>[],onOpenCapture:()=>{},onCaptureError:()=>{},onSettingsUpdated:()=>{},onOpenSettings:()=>{},onOpenHelp:()=>{},onReplaceAnnotation:()=>{},onFlushAnnotation:()=>{},updateAnnotationContext:async()=>({ok:true}),saveProject:async()=>({saved:false}),hideWindow:async()=>true
};
""".replace('__PACKAGE_VERSION__',version)

def metrics(page):
    return page.evaluate("""()=>{const card=document.querySelector('.settings-card'),content=document.querySelector('.settings-content'),layout=document.querySelector('.settings-layout'),active=document.querySelector('.settings-nav button.active');const r=card.getBoundingClientRect();return{innerWidth,innerHeight,htmlScroll:document.documentElement.scrollHeight,bodyScroll:document.body.scrollHeight,card:{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height},contentClient:content.clientHeight,contentScroll:content.scrollHeight,layoutColumns:getComputedStyle(layout).gridTemplateColumns,active:active?.dataset.settingsTarget}}""")

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=exe,headless=True,args=['--no-sandbox','--disable-gpu'])
    page=browser.new_page(viewport={'width':1040,'height':820},color_scheme='dark')
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.add_init_script(mock)
    page.goto(html.as_uri()+'?mode=settings&section=general',wait_until='load');page.locator('#settingsModal').wait_for(state='visible')
    normal=metrics(page)
    if normal['htmlScroll']!=normal['innerHeight'] or normal['bodyScroll']!=normal['innerHeight']:raise AssertionError(f"outer scrollbar at normal size: {normal}")
    if normal['card']['right']>1040 or normal['card']['bottom']>820:raise AssertionError(f"settings card outside normal viewport: {normal}")
    if normal['contentScroll']>normal['contentClient']+1:raise AssertionError(f"general section has unnecessary scrollbar: {normal}")
    if normal['active']!='general':raise AssertionError(f"wrong initial section: {normal}")
    page.locator('[data-settings-target="help"]').click();help_state=metrics(page)
    if help_state['active']!='help':raise AssertionError('Help did not activate inside Settings')
    page.locator('.settings-content').evaluate('(el)=>el.scrollTop=el.scrollHeight')
    last_visible=page.locator('.settings-help-topics section').last.evaluate("el=>{const c=document.querySelector('.settings-content').getBoundingClientRect(),r=el.getBoundingClientRect();return r.bottom<=c.bottom+1&&r.top>=c.top-1}")
    if not last_visible:raise AssertionError('Last Help topic is not reachable after internal scrolling')
    page.set_viewport_size({'width':760,'height':560});page.wait_for_timeout(100);small=metrics(page)
    if small['htmlScroll']!=small['innerHeight'] or small['bodyScroll']!=small['innerHeight']:raise AssertionError(f"outer scrollbar at small size: {small}")
    if small['card']['right']>760 or small['card']['bottom']>560:raise AssertionError(f"settings card outside small viewport: {small}")
    if ' ' in small['layoutColumns'].strip():raise AssertionError(f"small layout did not collapse to one column: {small}")
    page2=browser.new_page(viewport={'width':1280,'height':800},color_scheme='dark');page2.add_init_script(mock);page2.goto(html.as_uri()+'?mode=home',wait_until='load');page2.locator('#emptyHotkeyWindow .shortcut-key').first.wait_for(state='visible')
    mac_hotkeys=page2.evaluate("""()=>{const cap=document.querySelector('#emptyHotkeyWindow'),keys=[...cap.querySelectorAll('.shortcut-key')],rects=keys.map(k=>k.getBoundingClientRect()),styles=keys.map(k=>getComputedStyle(k));return{labels:keys.map(k=>k.textContent),capHeight:cap.getBoundingClientRect().height,heights:rects.map(r=>r.height),centers:rects.map(r=>r.top+r.height/2),fontSizes:styles.map(s=>s.fontSize),lineHeights:styles.map(s=>s.lineHeight)}}""")
    if mac_hotkeys['labels']!=['⌘','⇧','2'] or len(set(mac_hotkeys['heights']))!=1 or len(set(mac_hotkeys['fontSizes']))!=1 or max(mac_hotkeys['centers'])-min(mac_hotkeys['centers'])>.1:raise AssertionError(f"macOS hotkey caps are not equal and centered: {mac_hotkeys}")
    page2.keyboard.press('F1');page2.locator('[data-settings-panel="help"].active').wait_for(state='visible');f1_active=page2.locator('.settings-nav button.active').get_attribute('data-settings-target')
    if f1_active!='help':raise AssertionError('F1 did not open Settings > Help')
    page3=browser.new_page(viewport={'width':1280,'height':800},color_scheme='dark');page3.add_init_script(mock.replace("platform:'darwin'","platform:'win32'"));page3.goto(html.as_uri()+'?mode=home',wait_until='load');page3.locator('#emptyHotkeyWindow .shortcut-key').first.wait_for(state='visible')
    windows_hotkeys=page3.evaluate("""()=>{const cap=document.querySelector('#emptyHotkeyWindow'),keys=[...cap.querySelectorAll('.shortcut-key')],rects=keys.map(k=>k.getBoundingClientRect()),styles=keys.map(k=>getComputedStyle(k));return{labels:keys.map(k=>k.textContent),separators:[...cap.querySelectorAll('.shortcut-separator')].map(s=>s.textContent),capHeight:cap.getBoundingClientRect().height,heights:rects.map(r=>r.height),centers:rects.map(r=>r.top+r.height/2),fontSizes:styles.map(s=>s.fontSize)}}""")
    if windows_hotkeys['labels']!=['Ctrl','Shift','2'] or windows_hotkeys['separators']!=['+','+'] or len(set(windows_hotkeys['heights']))!=1 or len(set(windows_hotkeys['fontSizes']))!=1 or max(windows_hotkeys['centers'])-min(windows_hotkeys['centers'])>.1:raise AssertionError(f"Windows hotkey caps are not equal and centered: {windows_hotkeys}")
    if errors:raise AssertionError('; '.join(errors))
    print(json.dumps({'normal':normal,'help':help_state,'small':small,'f1':f1_active,'macHotkeys':mac_hotkeys,'windowsHotkeys':windows_hotkeys}))
    browser.close()
