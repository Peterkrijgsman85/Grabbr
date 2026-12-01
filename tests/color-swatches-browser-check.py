#!/usr/bin/env python3
import json
import os
import sys
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except Exception:
    sys.exit(77)

root = Path(sys.argv[1]).resolve()
html = root / "src" / "index.html"
browser_candidates = [
    os.environ.get("GRABBR_TEST_CHROMIUM"),
    "/opt/pw-browsers/chromium-1228/chrome-linux64/chrome",
]
executable = next((value for value in browser_candidates if value and Path(value).is_file()), None)
if not executable:
    sys.exit(77)

mock = """
window.grabbr = {
  getAppInfo: async () => ({
    platform: 'linux', screenPermission: 'granted', development: false,
    shortcuts: {window:'Control+Shift+2',region:'Control+Shift+3',screen:'Control+Shift+4',ocr:'Control+Shift+5'},
    general: {lastCaptureMode:'region',recentScreenshotsExpanded:false,newScreenshotInNewWindow:true},
    editor: {strokeWidth:7,fontSize:28,stepSize:44,blurRadius:14,pixelBlockSize:12,annotationShadow:false,arrowStyle:'modern',colorPresets:['#123456']},
    storage: {autoSave:false,directory:''}, annotation:{afterCopy:'copy'}, updates:{automatic:true}, updateStatus:{state:'idle'}, recent:{}
  }),
  listHistory: async () => [],
  onOpenCapture: () => {}, onCaptureError: () => {}, onSettingsUpdated: () => {}, onOpenSettings: () => {},
  onReplaceAnnotation: () => {}, onFlushAnnotation: () => {},
  updateColorPresets: async presets => ({ok:true,colorPresets:presets})
};
"""

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=executable, headless=True, args=["--no-sandbox", "--disable-gpu"])
    page = browser.new_page(viewport={"width": 1200, "height": 800}, color_scheme="dark")
    page.add_init_script(mock)
    page.goto(html.as_uri(), wait_until="load")
    page.wait_for_function("document.querySelectorAll('#standardColorPalette button').length === 5")
    page.wait_for_function("document.querySelectorAll('#personalColorPalette button').length === 1")
    result = page.evaluate("""
      () => {
        const info = button => {
          const style = getComputedStyle(button);
          return {
            color: button.dataset.color,
            backgroundColor: style.backgroundColor,
            backgroundImage: style.backgroundImage,
            borderColor: style.borderColor,
            boxShadow: style.boxShadow,
            active: button.classList.contains('active'),
            customProperty: style.getPropertyValue('--swatch-color').trim(),
            width: style.width,
            height: style.height
          };
        };
        const standard = [...document.querySelectorAll('#standardColorPalette button')].map(info);
        const personal = [...document.querySelectorAll('#personalColorPalette button')].map(info);
        const active = document.querySelector('#standardColorPalette button.active');
        const darkActive = info(active);
        const plus = document.querySelector('#saveColorPreset');
        const minus = document.querySelector('#deleteColorPreset');
        return {standard, personal, darkActive, plus:info(plus), minus:info(minus)};
      }
    """)
    light_page = browser.new_page(viewport={"width": 1200, "height": 800}, color_scheme="light")
    light_page.add_init_script(mock)
    light_page.goto(html.as_uri(), wait_until="load")
    light_page.wait_for_function("document.querySelectorAll('#standardColorPalette button').length === 5")
    result["lightActive"] = light_page.evaluate("""
      () => {
        const button=document.querySelector('#standardColorPalette button.active'),style=getComputedStyle(button);
        return {borderColor:style.borderColor,boxShadow:style.boxShadow};
      }
    """)
    light_page.close()
    browser.close()
print(json.dumps(result))
