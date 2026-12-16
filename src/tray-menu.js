'use strict';
function displayAccelerator(platform, accelerator='') {
  if(platform==='darwin') return accelerator.replace('CommandOrControl','Command');
  return accelerator.replace('CommandOrControl','Control').replace('Command','Control');
}
function buildTrayTemplate(platform, actions, options={}) {
  if (!['darwin','win32','linux'].includes(platform)) throw new TypeError('Onbekend platform voor traymenu.');
  const shortcuts=options.shortcuts||{},icons=options.icons||{};
  const text=typeof options.t==='function'?options.t:key=>({menu_captureWindow:'Venster vastleggen',menu_captureRegion:'Gebied vastleggen',menu_captureScreen:'Scherm vastleggen',menu_captureOcr:'OCR-tekst vastleggen',menu_openImage:'Afbeelding openen…',menu_openLast:'Laatste screenshot openen',menu_settings:'Instellingen',menu_helpGrabbr:'Help bij Grabbr…',menu_openGrabbr:'Grabbr openen',menu_quit:'Afsluiten'}[key]||key);
  const capture=(label,click,key,icon)=>({label,click,icon,accelerator:displayAccelerator(platform,shortcuts[key]),registerAccelerator:false});
  return [
    capture(text('menu_captureWindow'),actions.captureWindow,'window',icons.window),
    capture(text('menu_captureRegion'),actions.captureRegion,'region',icons.region),
    capture(text('menu_captureScreen'),actions.captureScreen,'screen',icons.screen),
    capture(text('menu_captureOcr'),actions.captureOcr,'ocr',icons.ocr),
    {type:'separator'},
    {label:text('menu_openImage'),click:actions.openImage},
    {label:text('menu_openLast'),click:actions.openLastScreenshot},
    {label:text('menu_settings'),click:actions.openSettings,icon:icons.settings},
    {label:text('menu_helpGrabbr'),click:actions.openHelp},
    {type:'separator'},
    {label:text('menu_openGrabbr'),click:actions.openApp,icon:icons.grabbr},
    {label:text('menu_quit'),click:actions.quit}
  ];
}
module.exports={buildTrayTemplate,displayAccelerator};
