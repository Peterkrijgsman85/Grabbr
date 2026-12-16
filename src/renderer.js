(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const canvas = $('#editorCanvas');
  const windowParameters = new URLSearchParams(window.location.search);
  const windowMode = windowParameters.get('mode') || 'home';
  const initialSettingsSection = windowParameters.get('section') || 'general';
  let history = new GrabbrModel.History(50);
  let zoom = 1;
  let sourceKind = 'window';
  let captureMode = 'window';
  let toastTimer = null;
  let appInfo = { platform: 'unknown', screenPermission: 'unknown', shortcuts: {} };
  let editingShortcuts = {};
  let editingStorage = { autoSave: true, directory: '' };
  let editingStartup = { openAtLogin: false, supported: true };
  let editingAnnotation = { afterCopy: 'copy' };
  let editingGeneral={},editingCapture={},editingEditor={};
  let internalAnnotationClipboard = null;
  let pasteOffset = 16;
  let currentHistoryId = null;
  let currentProjectPath = null;
  let selectedPersonalPresetIndex = null;
  let currentSelectionItem = null;
  let sceneLoading = windowMode === 'annotation';
  let pendingTool = null;
  let pendingSettingsPatch = {};
  let settingsSaveTimer = null;
  let settingsSaveQueue = Promise.resolve();
  let settingsSaveInFlight = 0;
  let settingsLastSaveError = null;
  const language=()=>GrabbrI18n.normalizeLanguage(appInfo.general?.resolvedLanguage||appInfo.general?.language);
  const t=(key,variables)=>GrabbrI18n.t(language(),key,variables);
  const ts=value=>GrabbrI18n.translateStatic(language(),value);
  const CAPTURE_MODES = Object.freeze({
    window:{label:'Venster vastleggen',icon:'../assets/menu/window.png'},
    region:{label:'Gebied vastleggen',icon:'../assets/menu/region.png'},
    screen:{label:'Scherm vastleggen',icon:'../assets/menu/screen.png'},
    ocr:{label:'OCR-tekst vastleggen',icon:'../assets/menu/ocr.png'}
  });
  let lastCaptureMode = 'region';
  const projectAutosave = new ProjectAutosaveQueue({delay:180,onError:error=>showToast(`Projectautosave mislukt: ${error.message}`,true)});
  const sceneReplacements = new GrabbrSceneReplacement.SceneReplacementQueue(
    payload => initializeAnnotation(payload),
    { onError: error => devDiagnostic('scene-load-failed', { reason:error?.message, windowMode }) }
  );

  const engine = new CanvasEngine(canvas, {
    onCommit: () => commitCurrentState(),
    onSelection: (selected, item) => updateSelectionUI(selected, item),
    onToolChange: tool => syncToolUI(tool),
    onImageReady: () => devDiagnostic('image-ready',{windowMode}),
    onNotReady: tool => {
      pendingTool=tool;
      $('#statusText').textContent='Screenshot wordt geladen… het gereedschap wordt zo geactiveerd';
    },
    onDiagnostic: (event, details) => devDiagnostic(event,details),
    onTextRequest: (_point, callback) => openTextDialog(callback),
    onTextEditRequest: item => openTextDialog(text=>engine.updateTextById(item.id,text)||true,item.text),
    onCropChange: valid => { $('#cropActions').classList.remove('hidden'); $('#applyCrop').disabled = !valid; },
    onBaseChanged: () => { applyZoom(); updateDocumentInfo(); showToast(t('screenshotCropped')); }
  });
  const persistence = new GrabbrPersistence.PersistenceCoordinator({
    hasDocument:()=>Boolean(engine.image),
    write:(trigger,preferredBasePath)=>writeEditableProject(trigger,preferredBasePath),
    scheduleTask:task=>projectAutosave.schedule(task),
    commitTask:task=>projectAutosave.commit(task),
    flushTask:()=>projectAutosave.flush()
  });
  const textDialog=new GrabbrTextDialog.TextDialogController({modal:$('#textModal'),input:$('#textInput'),submitButton:$('#addText'),errorOutput:$('#textError'),editor:canvas});
  async function init() {
    appInfo = await window.grabbr.getAppInfo();
    GrabbrI18n.applyDocument(document,language());
    document.documentElement.classList.add(`platform-${appInfo.platform}`);
    document.body.classList.add(`platform-${appInfo.platform}`);
    document.body.dataset.windowMode = windowMode;
    engine.configureDefaults(appInfo.editor||{});
    GrabbrUIComponents.enhanceAll(document);
    bindUI();
    initializeStandardColorSwatches();
    lastCaptureMode=normalizeCaptureMode(appInfo.general?.lastCaptureMode);
    renderCaptureSplitButton();
    renderCaptureMenuHotkeys();
    renderEmptyStateHotkeys();
    updateCopyButtonLabel();
    setNumericDisplay('stroke',appInfo.editor?.strokeWidth||7);setNumericDisplay('font',appInfo.editor?.fontSize||28);setNumericDisplay('step',appInfo.editor?.stepSize||44);setNumericDisplay('blur',appInfo.editor?.blurRadius||14);setNumericDisplay('pixel',appInfo.editor?.pixelBlockSize||12);
    renderPersonalColorPresets();
    syncInspectorControls();
    $('#arrowStyle').value=appInfo.editor?.arrowStyle==='classic'?'classic':'modern';
    $('#linePattern').value=GrabbrConnectorStyle.normalizeLinePattern(appInfo.editor?.linePattern);
    $('#arrowheads').value=GrabbrConnectorStyle.normalizeArrowheads(appInfo.editor?.arrowheads);
    $('#connectionStyle').value=GrabbrConnectorGeometry.normalizeConnectionStyle(appInfo.editor?.connectionStyle,'auto');
    GrabbrUIComponents.syncAll(document);
    updateHistoryUI();
    window.grabbr.onOpenCapture(mode => openCapture(mode));
    window.grabbr.onCaptureError(message => showToast(message, true));
    window.grabbr.onSettingsUpdated(settings => applySettingsSnapshot(settings));
    window.grabbr.onOpenSettings(payload=>openSettings(payload?.section));
    window.grabbr.onOpenHelp?.(()=>openHelp());
    window.grabbr.onReplaceAnnotation(payload=>{
      queueSceneReplacement(payload).catch(error=>{
        console.error(error);
        showToast(error.message||'De nieuwe screenshot kon niet worden geladen.',true);
      });
    });
    window.grabbr.onFlushAnnotation(async token=>{try{await persistence.flush();window.grabbr.completeAnnotationFlush(token,{ok:true});}catch(error){showToast(`Projectautosave mislukt: ${error.message}`,true);window.grabbr.completeAnnotationFlush(token,{ok:false,reason:error.message});}});
    const readyPayload=typeof window.grabbr.rendererReady==='function'?await window.grabbr.rendererReady():null;
    applyCarouselPreference(appInfo.general?.recentScreenshotsExpanded===true);
    await loadHistory();
    if (readyPayload || windowMode === 'annotation') {
      const payload = readyPayload || await window.grabbr.getInitialAnnotation();
      if (!payload) throw new Error('De screenshot voor dit annotatievenster ontbreekt.');
      await queueSceneReplacement(payload);
    }
    if(windowMode==='settings') openSettings(initialSettingsSection);
    if(windowMode==='help') openHelp();
    $('#statusText').textContent = `${t('ready')} · ${ts('Gebied').toLowerCase()} ${formatShortcut(appInfo.shortcuts.region)}`;
  }

  function bindUI() {
    $('#capturePrimary').addEventListener('click', () => openCapture(lastCaptureMode));
    $('#capturePrimary').addEventListener('keydown',event=>{if(event.altKey&&event.key==='ArrowDown'){event.preventDefault();openCaptureMenu(true);}});
    $('#captureMenuToggle').addEventListener('click',event=>{event.stopPropagation();toggleCaptureMenu();});
    $('#captureMenuToggle').addEventListener('keydown',handleCaptureToggleKeydown);
    $('#captureMenu').addEventListener('keydown',handleCaptureMenuKeydown);
    $$('#captureMenu [role="menuitem"]').forEach(item=>item.addEventListener('click',()=>chooseCaptureMode(item.dataset.captureMode)));
    document.addEventListener('pointerdown',event=>{if(!$('#captureSplit').contains(event.target))closeCaptureMenu();});
    $('#openImageBtn').addEventListener('click',openImage);
    $('#settingsBtn').addEventListener('click', openSettings);
    $('#helpBtn').addEventListener('click', openHelp);
    $('#closeSettings').addEventListener('click', closeSettings);
    $('#cancelSettings').addEventListener('click', closeSettings);
    $('#settingsModal').addEventListener('click', e => { if (e.target === $('#settingsModal')) closeSettings(); });
    $('#settingsForm').addEventListener('submit', saveSettings);
    $('#resetHotkeys').addEventListener('click', resetHotkeys);
    $('#chooseStorageDirectory').addEventListener('click', chooseStorageDirectory);
    $('#autoSaveEnabled').addEventListener('change', updateStorageControls);
    $$('.settings-nav button').forEach(button=>button.addEventListener('click',()=>showSettingsPanel(button.dataset.settingsTarget)));
    $('#outputFormat').addEventListener('change',updateOutputControls);
    $('#jpegQuality').addEventListener('input',e=>{$('#jpegQualityValue').textContent=`${e.target.value}%`;});
    $('#filenamePattern').addEventListener('input',updateFilenamePreview);
    $('#checkUpdatesNow').addEventListener('click',checkUpdatesNow);
    $('#downloadUpdate').addEventListener('click',()=>downloadUpdate('primary'));
    $('#downloadPortable').addEventListener('click',()=>downloadUpdate('portable'));
    $('#showDownloadedUpdate').addEventListener('click',showDownloadedUpdate);
    $('#openDownloadedUpdate').addEventListener('click',openDownloadedUpdate);
    $('#viewRelease').addEventListener('click',viewRelease);
    $('#viewGitHub').addEventListener('click',viewGitHub);
    $$('.hotkey-input').forEach(input => {
      input.addEventListener('focus', () => beginHotkeyRecording(input));
      input.addEventListener('click', () => beginHotkeyRecording(input));
      input.addEventListener('keydown', event => recordHotkey(event, input));
      input.addEventListener('blur', () => input.classList.remove('recording'));
    });
    $('#closeSourceModal').addEventListener('click', closeSourceModal);
    $('#sourceModal').addEventListener('click', e => { if (e.target === $('#sourceModal')) closeSourceModal(); });
    $$('.source-tabs button').forEach(button => button.addEventListener('click', () => {
      $$('.source-tabs button').forEach(b => b.classList.toggle('active', b === button));
      sourceKind = button.dataset.sourceKind;
      loadSources();
    }));
    $$('.tool').forEach(button => button.addEventListener('click', () => selectTool(button.dataset.tool)));
    $$('#standardColorPalette button').forEach(button => button.addEventListener('click', () => {selectedPersonalPresetIndex=null;setColor(button.dataset.color,button);renderPersonalColorPresets();}));
    $('#customColor').addEventListener('input', e => setColor(e.target.value, null));
    $('#saveColorPreset').addEventListener('click',savePersonalColorPreset);
    $('#deleteColorPreset').addEventListener('click',deletePersonalColorPreset);
    $('#strokeWidth').addEventListener('input', e => {
      const width = Number(e.target.value);
      setNumericDisplay('stroke',width);
      engine.setStyle({width}); engine.applySelectedProperties({ width }, false);
    });
    $('#strokeWidth').addEventListener('change', () => commitCurrentState());
    $('#fontSize').addEventListener('input', e => {
      const fontSize = Number(e.target.value);
      setNumericDisplay('font',fontSize);
      engine.setStyle({fontSize}); engine.applySelectedProperties({ fontSize }, false);
    });
    $('#fontSize').addEventListener('change', () => commitCurrentState());
    $('#stepSize').addEventListener('input',e=>{const stepSize=Number(e.target.value);setNumericDisplay('step',stepSize);engine.setStyle({stepSize});engine.applySelectedProperties({stepSize},false);});
    $('#stepSize').addEventListener('change',()=>commitCurrentState());
    $('#blurRadius').addEventListener('input',e=>applyObscureIntensity('blur',e.target.value,false));
    $('#blurRadius').addEventListener('change',()=>commitObscureIntensity('blur'));
    $('#pixelBlockSize').addEventListener('input',e=>applyObscureIntensity('pixelate',e.target.value,false));
    $('#pixelBlockSize').addEventListener('change',()=>commitObscureIntensity('pixelate'));
    $('#annotationShadow').addEventListener('change',e=>{const value=e.currentTarget.checked===true,item=engine.getSelectedAnnotation();if(GrabbrModel.supportsAnnotationShadow(item))engine.applySelectedProperties({annotationShadow:value},true);else engine.setStyle({annotationShadow:value});});
    $('#arrowStyle').addEventListener('change',e=>{engine.setStyle({arrowStyle:e.target.value});engine.applySelectedProperties({arrowStyle:e.target.value},true);});
    $('#linePattern').addEventListener('change',e=>{engine.setStyle({linePattern:e.target.value});engine.applySelectedProperties({linePattern:e.target.value},true);});
    $('#arrowheads').addEventListener('change',e=>{engine.setStyle({arrowheads:e.target.value});engine.applySelectedProperties({arrowheads:e.target.value},true);});
    $('#connectionStyle').addEventListener('change',e=>{engine.setStyle({connectionStyle:e.target.value});engine.applySelectedProperties({connectionStyle:e.target.value},true);});
    $('#resetAutomaticCurve').addEventListener('click',()=>{engine.setStyle({connectionStyle:'auto'});if(!engine.resetSelectedAutomaticCurve(true))$('#connectionStyle').value='auto';});
    bindManualNumeric('stroke',1,200,value=>{engine.setStyle({width:value});engine.applySelectedProperties({width:value},true);});
    bindManualNumeric('font',1,200,value=>{engine.setStyle({fontSize:value});engine.applySelectedProperties({fontSize:value},true);});
    bindManualNumeric('step',1,200,value=>{engine.setStyle({stepSize:value});engine.applySelectedProperties({stepSize:value},true);});
    bindManualNumeric('blur',2,40,value=>applyObscureIntensity('blur',value,true));
    bindManualNumeric('pixel',3,40,value=>applyObscureIntensity('pixelate',value,true));
    bindSettingsNumeric('defaultStroke',1,200);bindSettingsNumeric('defaultFont',1,200);bindSettingsNumeric('defaultStep',1,200);bindSettingsNumeric('defaultBlur',2,40);bindSettingsNumeric('defaultPixel',3,40);
    bindSettingsAutosave();
    $('#undoBtn').addEventListener('click', undo);
    $('#redoBtn').addEventListener('click', redo);
    $('#zoomIn').addEventListener('click', () => setZoom(zoom + .1));
    $('#zoomOut').addEventListener('click', () => setZoom(zoom - .1));
    $('#fitBtn').addEventListener('click', fitCanvas);
    $('#canvasViewport').addEventListener('wheel',handleZoomWheel,{passive:false});
    $('#copyBtn').addEventListener('click', copyImage);
    $('#saveBtn').addEventListener('click', saveImage);
    $('#deleteSelection').addEventListener('click', () => engine.deleteSelected());
    $('#editSelectedText').addEventListener('click',()=>{const item=engine.getSelectedAnnotation();if(item?.type==='text')openTextDialog(text=>engine.updateSelectedText(text)||true,item.text);});
    $('#cancelCrop').addEventListener('click', () => { engine.cancelCrop(); $('#cropActions').classList.add('hidden'); selectTool('select'); });
    $('#applyCrop').addEventListener('click', async () => { await engine.applyCrop(); $('#cropActions').classList.add('hidden'); selectTool('select'); });
    $('#textForm').addEventListener('submit', e => commitText(e));
    $('#cancelText').addEventListener('click', closeTextDialog);
    $('#textModal').addEventListener('click', e => { if (e.target === $('#textModal')) closeTextDialog(); });
    $('#toggleHistory').addEventListener('click',toggleHistory);
    window.addEventListener('keydown', handleKeys);
    window.addEventListener('resize', () => { if (engine.image && zoom < 1) fitCanvas(false); });
  }

  function normalizeCaptureMode(mode){return Object.prototype.hasOwnProperty.call(CAPTURE_MODES,mode)?mode:'region';}
  async function openImage(){
    try{
      const result=await window.grabbr.openImageDialog();
      if(result?.canceled)return;
      if(!result?.ok)throw new Error(result?.reason||'De afbeelding kon niet worden geopend.');
      if(windowMode==='home'&&!engine.image&&!result.reused)await window.grabbr.closeEmptyHome();
    }catch(error){showToast(error.message||'De afbeelding kon niet worden geopend.',true);}
  }
  function renderCaptureSplitButton(){const mode=normalizeCaptureMode(lastCaptureMode),definition=CAPTURE_MODES[mode],label=ts(definition.label);$('#capturePrimaryIcon').src=definition.icon;$('#capturePrimaryLabel').textContent=definition.label;$('#capturePrimaryLabel').textContent=label;$('#capturePrimary').setAttribute('aria-label',label);$('#capturePrimary').dataset.captureMode=mode;}
  function renderCaptureMenuHotkeys(){for(const output of $$('#captureMenu [data-hotkey]'))renderShortcutKeys(output,appInfo.shortcuts?.[output.dataset.hotkey]);}
  function renderEmptyStateHotkeys(){for(const key of ['window','region','screen','ocr'])renderShortcutKeys($(`#emptyHotkey${key[0].toUpperCase()}${key.slice(1)}`),appInfo.shortcuts?.[key]);}
  async function rememberCaptureMode(mode){mode=normalizeCaptureMode(mode);lastCaptureMode=mode;renderCaptureSplitButton();const result=await window.grabbr.updateLastCaptureMode(mode);if(!result?.ok)showToast(result?.reason||'Laatste captureactie kon niet worden opgeslagen.',true);return result;}
  async function chooseCaptureMode(mode){closeCaptureMenu();await openCapture(mode);}
  function captureMenuItems(){return $$('#captureMenu [role="menuitem"]');}
  function openCaptureMenu(focusFirst=false){$('#captureMenu').classList.remove('hidden');$('#captureMenuToggle').setAttribute('aria-expanded','true');if(focusFirst)captureMenuItems()[0]?.focus();}
  function closeCaptureMenu({restoreFocus=false}={}){$('#captureMenu').classList.add('hidden');$('#captureMenuToggle').setAttribute('aria-expanded','false');if(restoreFocus)$('#captureMenuToggle').focus();}
  function toggleCaptureMenu(){if($('#captureMenu').classList.contains('hidden'))openCaptureMenu(true);else closeCaptureMenu({restoreFocus:true});}
  function handleCaptureToggleKeydown(event){if(['ArrowDown','Enter',' '].includes(event.key)){event.preventDefault();openCaptureMenu(true);}else if(event.key==='ArrowUp'){event.preventDefault();openCaptureMenu();captureMenuItems().at(-1)?.focus();}else if(event.key==='Escape')closeCaptureMenu();}
  function handleCaptureMenuKeydown(event){const items=captureMenuItems(),index=items.indexOf(document.activeElement);if(event.key==='Escape'){event.preventDefault();closeCaptureMenu({restoreFocus:true});return;}if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();const delta=event.key==='ArrowDown'?1:-1;items[(index+delta+items.length)%items.length]?.focus();return;}if(event.key==='Home'){event.preventDefault();items[0]?.focus();return;}if(event.key==='End'){event.preventDefault();items.at(-1)?.focus();return;}if((event.key==='Enter'||event.key===' ')&&index>=0){event.preventDefault();items[index].click();}}

  function selectTool(tool) {
    return activateTool(tool,false);
  }
  function activateTool(tool,force=false) {
    if(!CanvasEngine.supportsTool(tool))return false;
    syncToolUI(tool);
    if(!force&&(sceneLoading||!engine.isReady())){
      pendingTool=tool;
      $('#statusText').textContent='Screenshot wordt geladen… het gereedschap wordt zo geactiveerd';
      devDiagnostic('tool-queued',{tool,windowMode});
      return false;
    }
    pendingTool=null;
    return engine.setTool(tool);
  }
  function syncToolUI(tool) {
    $$('.tool').forEach(button => button.classList.toggle('active', button.dataset.tool === tool));
    $('#cropActions').classList.toggle('hidden', tool !== 'crop');
    if (tool === 'crop') $('#applyCrop').disabled = true;
    $('#statusText').textContent = toolHelp(tool);
    syncInspectorControls();
  }
  function updateCopyButtonLabel(){const action=appInfo.annotation?.afterCopy||appInfo.general?.afterCopy||'copy',fallbackLabel=action==='close'?'Kopiëren en sluiten':action==='minimize'?'Kopiëren en minimaliseren':'Kopiëren',label=ts(fallbackLabel),button=$('#copyBtn');button.innerHTML=GrabbrUIComponents.icon(action)||GrabbrUIComponents.icon('copy');button.title=`${label} (${appInfo.platform==='darwin'?'⌘':'Ctrl'}+C)`;button.setAttribute('aria-label',label);button.dataset.action=action;}

  function setNumericDisplay(prefix,value){
    const sliderIds={stroke:'strokeWidth',font:'fontSize',step:'stepSize',blur:'blurRadius',pixel:'pixelBlockSize'};
    const slider=$(`#${sliderIds[prefix]}`);
    const output=$(`#${prefix}Output`);
    const numeric=Math.round(Number(value));
    slider.value=GrabbrNumericValues.sliderPosition(numeric,Number(slider.min),Number(slider.max));
    output.textContent=`${numeric} px`; output.dataset.value=String(numeric);
    GrabbrUIComponents.syncSlider(slider);
  }
  function bindManualNumeric(prefix,min,max,apply){
    const button=$(`#${prefix}Output`),input=$(`#${prefix}Manual`);
    button.addEventListener('click',()=>{input.value=button.dataset.value||parseInt(button.textContent,10);button.classList.add('hidden');input.classList.remove('hidden');input.focus();input.select();});
    input.addEventListener('keydown',event=>{
      if(event.key==='Escape'){input.classList.add('hidden');button.classList.remove('hidden');return;}
      if(event.key==='Enter'){event.preventDefault();const value=GrabbrNumericValues.normalizeManualValue(input.value,min,max);if(value===null)return;setNumericDisplay(prefix,value);apply(value);input.classList.add('hidden');button.classList.remove('hidden');}
    });
    input.addEventListener('blur',()=>{input.classList.add('hidden');button.classList.remove('hidden');});
  }
  function bindSettingsNumeric(prefix,min,max){
    const sliderIds={defaultStroke:'defaultStrokeWidth',defaultFont:'defaultFontSize',defaultStep:'defaultStepSize',defaultBlur:'defaultBlurRadius',defaultPixel:'defaultPixelBlockSize'};
    const slider=$(`#${sliderIds[prefix]}`); const button=$(`#${prefix}Value`),input=$(`#${prefix}Manual`);
    const show=value=>{const n=Math.round(Number(value));slider.value=GrabbrNumericValues.sliderPosition(n,Number(slider.min),Number(slider.max));button.textContent=`${n} px`;button.dataset.value=n;};
    slider.addEventListener('input',()=>show(slider.value));button.addEventListener('click',()=>{input.value=button.dataset.value;button.classList.add('hidden');input.classList.remove('hidden');input.focus();input.select();});
    input.addEventListener('keydown',e=>{if(e.key==='Escape'){input.classList.add('hidden');button.classList.remove('hidden');}if(e.key==='Enter'){e.preventDefault();const v=GrabbrNumericValues.normalizeManualValue(input.value,min,max);if(v!==null){show(v);slider.dispatchEvent(new Event('input',{bubbles:true}));}input.classList.add('hidden');button.classList.remove('hidden');}});input.addEventListener('blur',()=>{input.classList.add('hidden');button.classList.remove('hidden');});
    slider._showValue=show;
  }

  function mergeSettingsPatch(target,patch){
    const merged={...target};
    for(const [section,values] of Object.entries(patch||{}))merged[section]={...(merged[section]||{}),...(values||{})};
    return merged;
  }
  function setSettingsSaveStatus(message,error=false){
    const output=$('#settingsSaveStatus');if(!output)return;
    output.textContent=ts(message);output.classList.toggle('error',error);
  }
  function scheduleSettingsPatch(patch,delay=0){
    pendingSettingsPatch=mergeSettingsPatch(pendingSettingsPatch,patch);settingsLastSaveError=null;setSettingsSaveStatus('Opslaan…');
    if(settingsSaveTimer)clearTimeout(settingsSaveTimer);
    settingsSaveTimer=setTimeout(()=>{settingsSaveTimer=null;flushSettingsAutosave();},delay);
  }
  async function flushSettingsAutosave(){
    if(settingsSaveTimer){clearTimeout(settingsSaveTimer);settingsSaveTimer=null;}
    if(!Object.keys(pendingSettingsPatch).length)return settingsSaveQueue;
    const patch=pendingSettingsPatch;pendingSettingsPatch={};settingsSaveInFlight+=1;
    settingsSaveQueue=settingsSaveQueue.catch(()=>{}).then(async()=>{
      const result=await window.grabbr.updateSettingsPatch(patch);
      if(!result?.ok)throw new Error(result?.reason||'Instellingen konden niet worden opgeslagen.');
      appInfo={...appInfo,...result};settingsLastSaveError=null;GrabbrI18n.applyDocument(document,language());setSettingsSaveStatus('Opgeslagen');
      if(!settingsHavePendingChanges()&&!$('#settingsModal').classList.contains('hidden'))syncSettingsFormFromAppInfo();
      return result;
    }).catch(error=>{
      settingsLastSaveError=error;showSettingsError(error.message||'Instellingen konden niet worden opgeslagen.');setSettingsSaveStatus('Opslaan mislukt',true);
      return {ok:false,reason:error.message};
    }).finally(()=>{settingsSaveInFlight=Math.max(0,settingsSaveInFlight-1);if(!settingsHavePendingChanges()&&!$('#settingsModal').classList.contains('hidden'))syncSettingsFormFromAppInfo();});
    return settingsSaveQueue;
  }
  function bindSettingsAutosave(){
    const on=(id,event,patch,delay=0)=>$(id).addEventListener(event,()=>scheduleSettingsPatch(patch(),delay));
    on('#language','change',()=>({general:{language:$('#language').value}}));
    on('#startupEnabled','change',()=>({general:{startup:$('#startupEnabled').checked}}));
    on('#afterCopy','change',()=>({general:{afterCopy:$('#afterCopy').value}}));
    on('#autoCopyCapture','change',()=>({general:{autoCopyCapture:$('#autoCopyCapture').checked}}));
    on('#newScreenshotInNewWindow','change',()=>({general:{newScreenshotInNewWindow:$('#newScreenshotInNewWindow').checked}}));
    on('#hideGrabbrDuringCapture','change',()=>({general:{hideGrabbrDuringCapture:$('#hideGrabbrDuringCapture').checked}}));
    on('#captureShadowEnabled','change',()=>({capture:{windowShadow:$('#captureShadowEnabled').checked}}));
    on('#autoSaveEnabled','change',()=>({storage:{autoSave:$('#autoSaveEnabled').checked}}));
    on('#filenamePattern','input',()=>({storage:{filenamePattern:$('#filenamePattern').value}}),350);
    on('#outputFormat','change',()=>({storage:{format:$('#outputFormat').value}}));
    on('#jpegQuality','input',()=>({storage:{jpegQuality:Number($('#jpegQuality').value)}}),180);
    const numeric={defaultStrokeWidth:['strokeWidth','defaultStrokeValue'],defaultFontSize:['fontSize','defaultFontValue'],defaultStepSize:['stepSize','defaultStepValue'],defaultBlurRadius:['blurRadius','defaultBlurValue'],defaultPixelBlockSize:['pixelBlockSize','defaultPixelValue']};
    for(const [id,[field,valueId]] of Object.entries(numeric))on(`#${id}`,'input',()=>({editor:{[field]:Number($(`#${valueId}`).dataset.value)}}),180);
    on('#defaultAnnotationShadow','change',()=>({editor:{annotationShadow:$('#defaultAnnotationShadow').checked}}));
    on('#defaultArrowStyle','change',()=>({editor:{arrowStyle:$('#defaultArrowStyle').value}}));
    on('#defaultLinePattern','change',()=>({editor:{linePattern:$('#defaultLinePattern').value}}));
    on('#defaultArrowheads','change',()=>({editor:{arrowheads:$('#defaultArrowheads').value}}));
    on('#defaultConnectionStyle','change',()=>({editor:{connectionStyle:$('#defaultConnectionStyle').value}}));
    on('#snappingEnabled','change',()=>({editor:{snapping:$('#snappingEnabled').checked}}));
    on('#automaticUpdateCheck','change',()=>({updates:{automatic:$('#automaticUpdateCheck').checked}}));
  }

  function obscureProperty(type){return type==='blur'?'blurRadius':'pixelBlockSize';}
  function obscurePrefix(type){return type==='blur'?'blur':'pixel';}
  function applyObscureIntensity(type,value,commit){
    const normalized=GrabbrObscureRender.normalizeObscureIntensity(type,value),property=obscureProperty(type);
    setNumericDisplay(obscurePrefix(type),normalized);engine.setStyle({[property]:normalized});
    const selected=engine.getSelectedAnnotation();if(selected?.type===type)engine.applySelectedProperties({[property]:normalized},commit);
    return normalized;
  }
  function commitObscureIntensity(type){if(engine.getSelectedAnnotation()?.type===type)commitCurrentState();}
  function syncObscureIntensityUI(){setNumericDisplay('blur',engine.getObscureIntensity('blur'));setNumericDisplay('pixel',engine.getObscureIntensity('pixelate'));}

  function setColor(color, button) {
    engine.setStyle({ color });
    if(GrabbrModel.supportsColor(engine.getSelectedAnnotation()))engine.applySelectedProperties({ color }, true);
    $$('[data-color]').forEach(b => b.classList.toggle('active', b === button));
    $('#customColor').value = color;
  }

  function personalColorPresets(){return GrabbrColorPresets.normalizePersonalPresets(appInfo.editor?.colorPresets);}
  function initializeStandardColorSwatches(){for(const button of $$('#standardColorPalette [data-color]'))button.style.setProperty('--swatch-color',button.dataset.color);}
  function showColorPresetError(message=''){$('#colorPresetError').textContent=message;$('#colorPresetError').classList.toggle('hidden',!message);}
  function renderPersonalColorPresets(){
    const presets=personalColorPresets();if(selectedPersonalPresetIndex!==null&&selectedPersonalPresetIndex>=presets.length)selectedPersonalPresetIndex=null;
    const palette=$('#personalColorPalette');palette.innerHTML='';
    presets.forEach((color,index)=>{const button=document.createElement('button');button.type='button';button.className='personal-preset';button.dataset.color=color;button.style.setProperty('--swatch-color',color);button.setAttribute('aria-label',`Persoonlijke kleur ${index+1}`);button.title='Klik om toe te passen';button.classList.toggle('active',index===selectedPersonalPresetIndex);button.addEventListener('click',()=>{selectedPersonalPresetIndex=index;setColor(color,button);renderPersonalColorPresets();});palette.append(button);});
    $('#personalColorCount').textContent=`${presets.length}/${GrabbrColorPresets.MAX_PERSONAL_PRESETS}`;
    $('#saveColorPreset').textContent=selectedPersonalPresetIndex===null?'＋':'✓';$('#saveColorPreset').title=selectedPersonalPresetIndex===null?'Persoonlijke kleur toevoegen':'Geselecteerde persoonlijke kleur wijzigen';$('#saveColorPreset').setAttribute('aria-label',$('#saveColorPreset').title);
    $('#deleteColorPreset').disabled=selectedPersonalPresetIndex===null;showColorPresetError();
  }
  async function persistPersonalColorPresets(presets){const result=await window.grabbr.updateColorPresets(presets);if(!result?.ok)throw new Error(result?.reason||'Kleurpresets konden niet worden opgeslagen.');appInfo.editor={...(appInfo.editor||{}),colorPresets:result.colorPresets};return result.colorPresets;}
  async function savePersonalColorPreset(){
    const current=personalColorPresets(),color=$('#customColor').value;const operation=selectedPersonalPresetIndex===null?GrabbrColorPresets.addPersonalPreset(current,color):GrabbrColorPresets.updatePersonalPreset(current,selectedPersonalPresetIndex,color);
    if(!operation.ok){showColorPresetError(operation.reason);return;}
    try{await persistPersonalColorPresets(operation.presets);selectedPersonalPresetIndex=operation.index;renderPersonalColorPresets();}catch(error){showColorPresetError(error.message);}
  }
  async function deletePersonalColorPreset(){
    const operation=GrabbrColorPresets.removePersonalPreset(personalColorPresets(),selectedPersonalPresetIndex);if(!operation.ok){showColorPresetError(operation.reason);return;}
    try{await persistPersonalColorPresets(operation.presets);selectedPersonalPresetIndex=null;renderPersonalColorPresets();}catch(error){showColorPresetError(error.message);}
  }

  async function openCapture(mode) {
    mode=normalizeCaptureMode(mode);
    await rememberCaptureMode(mode);
    if(mode==='ocr'){await startOcrCapture();return;}
    if (mode === 'region') {
      try {
        $('#statusText').textContent = 'Sleep in de fullscreen overlay om een gebied te kiezen';
        await window.grabbr.startRegionCapture();
      } catch (error) {
        showToast(error.message || 'Gebiedsselectie kon niet worden gestart.', true);
      }
      return;
    }
    captureMode = mode;
    sourceKind = mode === 'window' ? 'window' : 'screen';
    $$('.source-tabs button').forEach(button => button.classList.toggle('active', button.dataset.sourceKind === sourceKind));
    $('#sourceTitle').textContent = mode === 'window' ? 'Kies een venster' : 'Kies een scherm';
    $('#sourceSubtitle').textContent = 'Selecteer de bron die je wilt vastleggen.';
    $('#sourceModal').classList.remove('hidden');
    $('#permissionWarning').classList.toggle('hidden', !(appInfo.platform === 'darwin' && appInfo.screenPermission !== 'granted'));
    await loadSources();
  }

  async function startOcrCapture(){
    $('#statusText').textContent='Selecteer een gebied om tekst lokaal te herkennen';
    const result=await window.grabbr.startOcrCapture();
    if(!result?.ok)showToast(result?.reason||'OCR-gebiedsselectie kon niet worden gestart.',true);
  }

  function closeSourceModal() { $('#sourceModal').classList.add('hidden'); }

  async function loadSources() {
    const grid = $('#sourceGrid');
    grid.innerHTML = '';
    $('#sourceLoading').classList.remove('hidden');
    try {
      const sources = await window.grabbr.listSources(sourceKind);
      $('#sourceLoading').classList.add('hidden');
      if (!sources.length) {
        grid.innerHTML = '<p class="empty-grid">Geen beschikbare bronnen gevonden. Controleer de schermopnametoestemming.</p>';
        return;
      }
      for (const source of sources) {
        const button = document.createElement('button');
        button.className = 'source-item';
        button.title = source.name;
        const thumb = document.createElement('div'); thumb.className = 'source-thumb';
        const image = document.createElement('img'); image.src = source.image; image.alt = '';
        thumb.append(image);
        const name = document.createElement('div'); name.className = 'source-name';
        if (source.icon) { const icon = document.createElement('img'); icon.src = source.icon; icon.alt = ''; name.append(icon); }
        const label = document.createElement('span'); label.textContent = source.name; name.append(label);
        button.append(thumb, name);
        button.addEventListener('click', () => chooseSource(source, button));
        grid.append(button);
      }
    } catch (error) {
      $('#sourceLoading').classList.add('hidden');
      grid.innerHTML = '';
      showToast(error.message || 'Bronnen konden niet worden opgehaald.', true);
    }
  }

  async function chooseSource(source, button) {
    button.disabled = true;
    button.querySelector('.source-name span:last-child').textContent = 'Vastleggen…';
    try {
      await window.grabbr.hideGrabbrWindows();
      const captured = await captureFullResolution(source);
      closeSourceModal();
      const result = await window.grabbr.openAnnotation({
        dataUrl:captured.dataUrl,
        name: source.name,
        shadow: sourceKind === 'window' && appInfo.capture?.windowShadow !== false,
        autoSaveBaseName: source.name,
         captureType: sourceKind,
        coordinateSpace:{bitmapWidth:captured.width,bitmapHeight:captured.height,logicalWidth:captured.width/(source.scaleFactor||window.devicePixelRatio||1),logicalHeight:captured.height/(source.scaleFactor||window.devicePixelRatio||1)}
      });
      if (!result?.ok) throw new Error(result?.reason || 'Het annotatievenster kon niet worden geopend.');
      showToast('Nieuw annotatievenster geopend');
       if(windowMode==='home'&&!engine.image&&!result.reused) await window.grabbr.closeEmptyHome();
    } catch (error) {
      button.disabled = false;
      button.querySelector('.source-name span:last-child').textContent = source.name;
      showToast(error.message || 'Vastleggen is mislukt.', true);
    } finally {
      await window.grabbr.restoreGrabbrWindows().catch(()=>{});
    }
  }

  async function initializeAnnotation(payload) {
    sceneLoading=true;
    engine.setInteractionEnabled(false);
    devDiagnostic('scene-load-start',{windowMode,historyMode:payload.historyMode||'none',hasScene:Boolean(payload.scene)});
    captureMode = payload.shadow ? 'window' : 'screen';
    sourceKind = payload.shadow ? 'window' : 'screen';
    await engine.setDocument(payload.dataUrl,payload.name||'Grabbr screenshot',{shadow:payload.shadow===true,coordinateSpace:payload.coordinateSpace,originalDataUrl:payload.originalDataUrl||payload.dataUrl});
    const idMigration=payload.scene?await engine.restoreScene(payload.scene):null;
    currentProjectPath=payload.projectPath||null;
    currentHistoryId=payload.historyId||null;
    document.title = `Grabbr — ${engine.name}`;
    syncShadowUI();
    $('#emptyState').classList.add('hidden');
    $('#canvasViewport').classList.remove('hidden');
    $('#copyBtn').disabled = false;
    $('#saveBtn').disabled = false;
    resetHistory();
    fitCanvas();
    updateDocumentInfo();
    sceneLoading=false;
    engine.setInteractionEnabled(true);
    const nextTool=pendingTool||'select';
    pendingTool=null;
    activateTool(nextTool,true);
    if(payload.historyMode==='new'){
      const historyItem=await window.grabbr.registerHistory({dataUrl:engine.originalDataUrl||payload.dataUrl,previewDataUrl:payload.previewDataUrl||payload.dataUrl,name:payload.name||'Screenshot',captureType:payload.captureType||(payload.shadow?'window':'screen'),capturedAt:payload.capturedAt,projectPath:payload.projectPath||null,metadata:{coordinateSpace:payload.coordinateSpace||null}});
      currentHistoryId=historyItem?.id||null;
    }
    if(payload.autoCopyResult?.ok)showToast('Originele screenshot automatisch gekopieerd');
    else if(payload.autoCopyResult&&!payload.autoCopyResult.ok)showToast(payload.autoCopyResult.error||'Automatisch kopiëren naar het klembord is mislukt.',true);
    await window.grabbr.updateAnnotationContext({historyId:currentHistoryId,projectPath:currentProjectPath});
    const migration=payload.idMigration?.changed?payload.idMigration:idMigration;if(migration?.changed)showToast(`${migration.migrated.length} legacy annotatie-ID${migration.migrated.length===1?'':'s'} veilig hersteld.`);
    await loadHistory();
    const autoSaved = payload.skipAutoSave ? null : await autoSaveCapture(payload.autoSaveBaseName || payload.name || 'Screenshot');
    if (autoSaved === true) showToast('Screenshot automatisch opgeslagen');
  }
  function queueSceneReplacement(payload){return sceneReplacements.enqueue(payload);}

  async function captureFullResolution(source) {
    let stream;
    if (sourceKind === 'window') {
      try {
        // desktopCapturer window snapshots are cursor-free at source. This is the
        // primary window pipeline on both macOS and Windows; no pixel cleanup is used.
        const dataUrl=await window.grabbr.getSourceImage(source.id,'window');const img=await imageSize(dataUrl);return{dataUrl,...img};
      } catch (error) {
        console.warn('Cursorvrije windowsnapshot niet beschikbaar; beveiligde streamfallback wordt geprobeerd.', error);
      }
    }
    try {
      await window.grabbr.prepareCapture(source.id, sourceKind);
      stream = await navigator.mediaDevices.getDisplayMedia(GrabbrCapturePolicy.mediaConstraints(sourceKind));
      const track = stream.getVideoTracks()[0];
      if (sourceKind === 'window' && track) {
        try { await track.applyConstraints({ cursor: 'never' }); }
        catch (error) { console.warn('Het platform accepteerde de aanvullende cursorconstraint niet.', error); }
        if (!GrabbrCapturePolicy.cursorPolicySatisfied('window', track.getSettings?.() || {})) {
          throw new Error('Het platform kon een cursorvrije windowstream niet garanderen.');
        }
      }
      const video = document.createElement('video');
      video.srcObject = stream; video.muted = true;
      await video.play();
      await new Promise(resolve => {
        if (video.videoWidth) resolve();
        else video.addEventListener('loadedmetadata', resolve, { once: true });
      });
      await new Promise(resolve => {
        if (typeof video.requestVideoFrameCallback === 'function') video.requestVideoFrameCallback(() => resolve());
        else setTimeout(resolve, 180);
      });
      if (!video.videoWidth || !video.videoHeight) throw new Error('Geen videoframe ontvangen.');
      const output = document.createElement('canvas'); output.width = video.videoWidth; output.height = video.videoHeight;
      output.getContext('2d').drawImage(video, 0, 0);
      return {dataUrl:output.toDataURL('image/png'),width:output.width,height:output.height};
    } catch (error) {
      console.warn('Videocapture niet beschikbaar; hoge-resolutiebron wordt gebruikt.', error);
      try {const dataUrl=await window.grabbr.getSourceImage(source.id,sourceKind);const img=await imageSize(dataUrl);return{dataUrl,...img};}
      catch { if(source.image){const img=await imageSize(source.image);return{dataUrl:source.image,...img};} throw error; }
    } finally {
      stream?.getTracks().forEach(track => track.stop());
    }
  }

  function imageSize(dataUrl){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve({width:image.naturalWidth,height:image.naturalHeight});image.onerror=()=>reject(new Error('Captureafmetingen konden niet worden gelezen.'));image.src=dataUrl;});}

  function resetHistory() {
    history = new GrabbrModel.History(50);
    history.push(engine.scene());
    updateHistoryUI();
  }

  function commitCurrentState() {
    history.push(engine.scene());
    updateHistoryUI(); applyZoom(); updateDocumentInfo();
    scheduleProjectAutosave();
  }

  async function undo() {
    const scene = history.undo();
    if (!scene) return;
    await engine.restoreScene(scene);
    syncShadowUI(); updateHistoryUI(); applyZoom(); updateDocumentInfo();
    scheduleProjectAutosave();
  }

  async function redo() {
    const scene = history.redo();
    if (!scene) return;
    await engine.restoreScene(scene);
    syncShadowUI(); updateHistoryUI(); applyZoom(); updateDocumentInfo();
    scheduleProjectAutosave();
  }
  function updateHistoryUI() { $('#undoBtn').disabled = !history.canUndo(); $('#redoBtn').disabled = !history.canRedo(); }

  function syncShadowUI() {
    // Capture shadow is configured globally under Settings > Vastleggen.
  }

  function updateSelectionUI(selected, item) { currentSelectionItem=selected&&item?item:null;syncInspectorControls(); }

  function setPropertyControl(rowId,enabled){
    const row=$(`#${rowId}`);row.classList.toggle('hidden',!enabled);row.setAttribute('aria-hidden',String(!enabled));
    GrabbrUIComponents.setPropertyVisible(row,enabled);
  }

  function syncInspectorControls(){
    const item=currentSelectionItem,context=item||(['arrow','line'].includes(engine.tool)?{type:'connector'}:{type:engine.tool}),profile={...GrabbrModel.propertyProfile(context),linePattern:GrabbrModel.supportsLinePattern(context),arrowheads:GrabbrModel.supportsArrowheads(context),arrowStyle:GrabbrModel.supportsArrowHead(context)},style=engine.styleSnapshot();
    $('#selectionPanel').classList.toggle('hidden',!item);
    $('#editSelectedText').classList.toggle('hidden',item?.type!=='text');
    setPropertyControl('colorControlRow',profile.color);setPropertyControl('strokeControlRow',profile.strokeWidth);setPropertyControl('fontControlRow',profile.fontSize);setPropertyControl('stepControlRow',profile.stepSize);setPropertyControl('blurIntensityRow',profile.blurRadius);setPropertyControl('pixelIntensityRow',profile.pixelBlockSize);setPropertyControl('linePatternRow',profile.linePattern);setPropertyControl('arrowheadsRow',profile.arrowheads);setPropertyControl('arrowStyleRow',profile.arrowStyle);setPropertyControl('connectionStyleRow',profile.connectionStyle);setPropertyControl('annotationShadowRow',profile.annotationShadow);
    if(profile.color){const color=item?.color||style.color;$('#customColor').value=color;$$('[data-color]').forEach(button=>button.classList.toggle('active',button.dataset.color.toLowerCase()===color.toLowerCase()));$('#deleteColorPreset').disabled=selectedPersonalPresetIndex===null;}
    if(profile.strokeWidth)setNumericDisplay('stroke',item?.width||style.width);
    if(profile.fontSize)setNumericDisplay('font',item?.fontSize||style.fontSize);
    if(profile.stepSize)setNumericDisplay('step',item?Math.round((item.radius||22)*2):style.stepSize);
    if(profile.blurRadius)setNumericDisplay('blur',item?.blurRadius||style.blurRadius);
    if(profile.pixelBlockSize)setNumericDisplay('pixel',item?.pixelBlockSize||style.pixelBlockSize);
    if(profile.arrowStyle)$('#arrowStyle').value=GrabbrArrowStyle.normalizeArrowStyle(item?.arrowStyle||style.arrowStyle,item?.arrowHead);
    if(profile.linePattern)$('#linePattern').value=GrabbrConnectorStyle.normalizeLinePattern(item?.linePattern||style.linePattern);
    if(profile.arrowheads)$('#arrowheads').value=GrabbrConnectorStyle.normalizeArrowheads(item?.arrowheads||(engine.tool==='line'?'none':style.arrowheads),item?.type);
    if(profile.connectionStyle){const connectionStyle=GrabbrConnectorGeometry.normalizeConnectionStyle(item?.connectionStyle||style.connectionStyle,'auto');$('#connectionStyle').value=connectionStyle;$('#resetAutomaticCurve').disabled=!item||connectionStyle==='auto';}
    if(profile.annotationShadow)$('#annotationShadow').checked=item?item.annotationShadow===true:style.annotationShadow===true;
    GrabbrUIComponents.syncAll(document);
  }

  function setZoom(value) {
    zoom = GrabbrZoomInput.clampZoom(value);
    applyZoom();
  }

  function handleZoomWheel(event){
    if(!engine.image||!GrabbrZoomInput.shouldHandleWheel(appInfo.platform,event))return;
    event.preventDefault();
    const next=GrabbrZoomInput.zoomFromWheel(zoom,event);
    if(next===zoom)return;
    const viewport=$('#canvasViewport'),before=canvas.getBoundingClientRect(),previous=zoom;
    zoom=next;applyZoom();
    const after=canvas.getBoundingClientRect();
    const delta=GrabbrZoomInput.pointerScrollDelta({x:event.clientX,y:event.clientY},before,after,previous,zoom);
    viewport.scrollLeft+=delta.x;viewport.scrollTop+=delta.y;
  }

  function applyZoom() {
    if (!engine.image) return;
    const display=engine.displayDimensions(zoom);
    canvas.style.width=`${Math.round(display.width)}px`;
    canvas.style.height=`${Math.round(display.height)}px`;
    $('#zoomLabel').textContent = `${Math.round(zoom * 100)}%`;
    engine.render();
  }

  function fitCanvas(changeOnly = true) {
    if (!engine.image) return;
    const viewport = $('#canvasViewport');
    const availableWidth = Math.max(200, viewport.clientWidth - 120);
    const availableHeight = Math.max(200, viewport.clientHeight - 120);
    const base=engine.displayDimensions(1);
    const next=Math.min(1,availableWidth/base.width,availableHeight/base.height);
    if (changeOnly || next < zoom) zoom = Math.max(.1, Math.floor(next * 100) / 100);
    applyZoom();
  }

  async function copyImage() {
    if (!engine.image) {
      showToast('Er is geen screenshot om te kopiëren.', true);
      return false;
    }
    const button = $('#copyBtn');
    button.disabled = true;
    const originalTitle = button.title;
    button.title = 'Kopiëren…';button.setAttribute('aria-busy','true');
    try {
      const pngBytes = await engine.exportPngBytes();
      const result = await window.grabbr.writePngToClipboard(pngBytes);
      if (!result?.ok) throw new Error(result?.error || 'Het systeemklembord heeft de afbeelding niet geaccepteerd.');
      showToast(`Afbeelding gekopieerd (${result.width} × ${result.height} px)`);
      await persistEditableProject('copy');
      if (result.afterCopy === 'close') {
        const closed = await window.grabbr.closeSelf();
        if (!closed?.ok) throw new Error(closed?.reason || 'De afbeelding is gekopieerd, maar het annotatievenster kon niet worden gesloten.');
      }
      if(result.afterCopy==='minimize'){
        const minimized=await window.grabbr.minimizeSelf();if(!minimized?.ok)throw new Error(minimized?.reason||'Het annotatievenster kon niet worden geminimaliseerd.');
      }
      return true;
    } catch (error) {
      showToast(error.message || 'Kopiëren naar het systeemklembord is mislukt.', true);
      return false;
    } finally {
      if (document.body.isConnected) {
        button.title = originalTitle;button.removeAttribute('aria-busy');
        button.disabled = !engine.image;
      }
    }
  }

  async function saveImage() {
    const format = appInfo.storage?.format||'png';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const result = await window.grabbr.saveImage({ dataUrl: engine.exportDataUrl(format,(appInfo.storage?.jpegQuality||90)/100), suggestedName: `${engine.name}-${stamp}.${format === 'jpeg' ? 'jpg' : 'png'}`, format });
    if (!result.canceled) { if(currentHistoryId)await window.grabbr.updateHistory(currentHistoryId,{exportPath:result.filePath});await persistEditableProject('save',result.filePath);await loadHistory();showToast(`Opgeslagen als ${result.filePath.split(/[\\/]/).pop()}`); }
  }

  async function autoSaveCapture(baseName) {
    if (!appInfo.storage?.autoSave) return null;
    try {
      const format=appInfo.storage?.format||'png';
      const result = await window.grabbr.autoSaveImage({ dataUrl: engine.exportDataUrl(format,(appInfo.storage?.jpegQuality||90)/100), baseName,format });
      if (result.saved) {
        appInfo.lastAutoSavedPath = result.filePath;
        if(currentHistoryId)await window.grabbr.updateHistory(currentHistoryId,{exportPath:result.filePath});
        $('#statusText').textContent = `Automatisch opgeslagen · ${result.filePath.split(/[\\/]/).pop()}`;
        return true;
      }
      return null;
    } catch (error) {
      showToast(`Automatisch opslaan mislukt: ${error.message}`, true);
      return false;
    }
  }

  async function writeEditableProject(trigger,preferredBasePath=null){
    if(!engine.image)return null;
    const scene=engine.scene();
    const result=await window.grabbr.saveProject({scene,sourceDataUrl:engine.originalDataUrl||engine.baseDataUrl,currentDataUrl:engine.baseDataUrl,previewDataUrl:engine.exportDataUrl('png'),name:engine.name,historyId:currentHistoryId,existingProjectPath:currentProjectPath,preferredBasePath,trigger});
    if(result?.saved){currentProjectPath=result.projectPath;if(currentHistoryId)await window.grabbr.updateHistory(currentHistoryId,{projectPath:result.projectPath});await window.grabbr.updateAnnotationContext({historyId:currentHistoryId,projectPath:currentProjectPath});}
    else if(result?.reason&&!['no-annotations','irrelevant-trigger'].includes(result.reason))throw new Error(result.reason);
    return result;
  }
  function scheduleProjectAutosave(){return persistence.schedule('autosave');}
  function persistEditableProject(trigger,preferredBasePath=null){return persistence.commit(trigger,preferredBasePath);}

  async function loadHistory(){
    const items=await window.grabbr.listHistory();$('#historyCount').textContent=String(items.length);const carousel=$('#historyCarousel');carousel.innerHTML='';
    if(!items.length){carousel.innerHTML='<p class="history-empty">Nog geen screenshots in de lokale geschiedenis.</p>';return;}
    for(const item of items){const button=document.createElement('button');button.type='button';button.className=`history-card${item.available&&(item.available.source||item.available.project)?'':' missing'}`;const image=document.createElement('img');if(item.previewDataUrl)image.src=item.previewDataUrl;image.alt='';const title=document.createElement('strong');title.textContent=item.name;const meta=document.createElement('small');meta.textContent=`${formatHistoryDate(item.capturedAt)} · ${item.captureType}`;button.append(image,title,meta);button.addEventListener('click',()=>openHistoryItem(item));button.addEventListener('contextmenu',event=>{event.preventDefault();showHistoryMenu(event,item);});carousel.append(button);}
  }
  async function openHistoryItem(item){
    try{await persistence.flush();}catch(error){showToast(`Actuele projectstatus kon niet worden opgeslagen: ${error.message}`,true);return{ok:false,reason:error.message};}
    if(currentHistoryId&&item.id===currentHistoryId){showToast('Dit screenshot is al geopend; de actuele bewerkbare status blijft behouden.');return{ok:true,noOp:true};}
    const result=await window.grabbr.openHistory(item.id);if(!result?.ok)showToast(result?.reason||'Screenshot kon niet worden geopend.',true);return result;
  }
  function applyCarouselPreference(expanded){const section=$('#recentScreenshots');section.classList.toggle('collapsed',!expanded);$('#toggleHistory').setAttribute('aria-expanded',String(expanded));$('#toggleHistory').firstChild.textContent=`${expanded?'▾':'▴'} ${t('recentScreenshots')} `;}
  async function toggleHistory(){const expanded=$('#recentScreenshots').classList.contains('collapsed');applyCarouselPreference(expanded);const result=await window.grabbr.updateRecentScreenshotsExpanded(expanded);if(!result?.ok)showToast('Carouselvoorkeur kon niet worden opgeslagen.',true);setTimeout(()=>fitCanvas(false),180);}
  function formatHistoryDate(value){const date=new Date(value);return Number.isNaN(date.getTime())?t('unknown'):new Intl.DateTimeFormat(language()==='en'?'en-GB':'nl-NL',{dateStyle:'short',timeStyle:'short'}).format(date);}
  function showHistoryMenu(event,item){return GrabbrHistoryMenu.openHistoryContextMenu({document,event,item,platform:appInfo.platform,language:language(),viewport:{width:innerWidth,height:innerHeight},actions:{open:openHistoryItem,reveal:id=>window.grabbr.showHistory(id),copy:id=>window.grabbr.copyHistory(id),remove:async id=>{const result=await window.grabbr.deleteHistory(id);await loadHistory();return result;}},onResult:result=>{if(result?.ok===false)showToast(result.reason||t('actionFailed'),true);}});}

  function openTextDialog(callback, initialText='') {
    textDialog.open(callback,initialText);
  }

  function commitText(event) { return textDialog.submit(event); }
  function closeTextDialog() { textDialog.close(); }

  function settingsHavePendingChanges(){return settingsSaveInFlight>0||Boolean(settingsSaveTimer)||Object.keys(pendingSettingsPatch).length>0;}
  function syncSettingsFormFromAppInfo(){
    editingShortcuts = { ...appInfo.shortcuts };
    editingStorage = { ...(appInfo.storage || { autoSave: true, directory: '' }) };
    editingStartup = { ...(appInfo.startup || { openAtLogin: false, supported: true }) };
    editingAnnotation = { ...(appInfo.annotation || { afterCopy: 'copy' }) };
    editingGeneral={...(appInfo.general||{})};editingCapture={...(appInfo.capture||{})};editingEditor={...(appInfo.editor||{})};
    populateShortcutInputs();
    populateStorageSettings();
    populateStartupSettings();
    populateAnnotationSettings();
    populateGrabbrSettings();
  }
  function applySettingsSnapshot(settings){
    appInfo = { ...appInfo, ...settings };
    GrabbrI18n.applyDocument(document,language());
    engine.configureDefaults(appInfo.editor||{});syncObscureIntensityUI();renderPersonalColorPresets();syncInspectorControls();
    lastCaptureMode=normalizeCaptureMode(appInfo.general?.lastCaptureMode);renderCaptureSplitButton();renderCaptureMenuHotkeys();renderEmptyStateHotkeys();updateCopyButtonLabel();
    applyCarouselPreference(appInfo.general?.recentScreenshotsExpanded===true);renderUpdateStatus();
    if(!$('#settingsModal').classList.contains('hidden')&&!settingsHavePendingChanges())syncSettingsFormFromAppInfo();
  }
  function openSettings(section='general') {
    syncSettingsFormFromAppInfo();
    $('#settingsError').classList.add('hidden');
    setSettingsSaveStatus('Wijzigingen worden automatisch opgeslagen.');
    $('#settingsModal').classList.remove('hidden');
    showSettingsPanel(section);
  }

  async function closeSettings() {
    await flushSettingsAutosave();
    if(settingsLastSaveError)return;
    $$('.hotkey-input').forEach(input => input.classList.remove('recording'));
    if(windowMode==='settings') { window.grabbr.hideWindow(); return; }
    $('#settingsModal').classList.add('hidden');
  }
  function openHelp(){openSettings('help');return true;}

  function populateShortcutInputs() {
    $('#hotkeyWindow').value = formatShortcut(editingShortcuts.window);
    $('#hotkeyRegion').value = formatShortcut(editingShortcuts.region);
    $('#hotkeyScreen').value = formatShortcut(editingShortcuts.screen);
    $('#hotkeyOcr').value = formatShortcut(editingShortcuts.ocr);
    $('#hotkeyWindow').dataset.accelerator = editingShortcuts.window || '';
    $('#hotkeyRegion').dataset.accelerator = editingShortcuts.region || '';
    $('#hotkeyScreen').dataset.accelerator = editingShortcuts.screen || '';
    $('#hotkeyOcr').dataset.accelerator = editingShortcuts.ocr || '';
  }

  function populateStorageSettings() {
    $('#autoSaveEnabled').checked = editingStorage.autoSave !== false;
    $('#storageDirectory').value = editingStorage.directory || '';
    updateStorageControls();
  }

  function populateStartupSettings() {
    $('#startupEnabled').checked = editingStartup.openAtLogin === true;
    $('#startupEnabled').disabled = editingStartup.supported === false;
  }

  function populateAnnotationSettings() {
    $('#afterCopy').value=editingAnnotation.afterCopy||'copy';
  }

  function populateGrabbrSettings(){
    $('#language').value=editingGeneral.language||'system';
    $('#autoCopyCapture').checked=editingGeneral.autoCopyCapture===true;
    $('#hideGrabbrDuringCapture').checked=editingGeneral.hideGrabbrDuringCapture!==false;
    $('#newScreenshotInNewWindow').checked=editingGeneral.newScreenshotInNewWindow!==false;
    $('#captureShadowEnabled').checked=editingCapture.windowShadow!==false;
    $('#filenamePattern').value=editingStorage.filenamePattern||'Grabbr-{date}-{time}-{type}';
    $('#outputFormat').value=editingStorage.format==='jpeg'?'jpeg':'png';$('#jpegQuality').value=editingStorage.jpegQuality||90;$('#jpegQualityValue').textContent=`${$('#jpegQuality').value}%`;
    $('#defaultStrokeWidth')._showValue?.(editingEditor.strokeWidth||7);$('#defaultFontSize')._showValue?.(editingEditor.fontSize||28);$('#defaultStepSize')._showValue?.(editingEditor.stepSize||44);$('#defaultBlurRadius')._showValue?.(editingEditor.blurRadius||14);$('#defaultPixelBlockSize')._showValue?.(editingEditor.pixelBlockSize||12);$('#defaultAnnotationShadow').checked=editingEditor.annotationShadow===true;
    $('#defaultArrowStyle').value=editingEditor.arrowStyle==='classic'?'classic':'modern';
    $('#defaultLinePattern').value=GrabbrConnectorStyle.normalizeLinePattern(editingEditor.linePattern);
    $('#defaultArrowheads').value=GrabbrConnectorStyle.normalizeArrowheads(editingEditor.arrowheads);
    $('#defaultConnectionStyle').value=GrabbrConnectorGeometry.normalizeConnectionStyle(editingEditor.connectionStyle,'auto');
    $('#snappingEnabled').checked=editingEditor.snapping!==false;
    $('#automaticUpdateCheck').checked=appInfo.updates?.automatic!==false;
    const version=appInfo.version||'';$('#currentVersion').textContent=version;$('#aboutVersion').textContent=version;
    $('#aboutPlatform').textContent=formatPlatform(appInfo.platform);$('#aboutArchitecture').textContent=formatArchitecture(appInfo.architecture);
    $('#viewGitHub').classList.toggle('hidden',!appInfo.githubRepository);renderUpdateStatus();
    updateOutputControls();updateFilenamePreview();
    GrabbrUIComponents.syncAll(document);
  }
  function showSettingsPanel(name){const available=new Set($$('.settings-panel').map(panel=>panel.dataset.settingsPanel));const selected=available.has(name)?name:'general';$$('.settings-nav button').forEach(button=>{const active=button.dataset.settingsTarget===selected;button.classList.toggle('active',active);button.setAttribute('aria-current',active?'page':'false');});$$('.settings-panel').forEach(panel=>panel.classList.toggle('active',panel.dataset.settingsPanel===selected));const content=$('.settings-content');if(content)content.scrollTop=0;return selected;}
  function updateOutputControls(){$('#jpegQualityRow').classList.toggle('hidden',$('#outputFormat').value!=='jpeg');updateFilenamePreview();}
  function updateFilenamePreview(){const format=$('#outputFormat').value;$('#filenamePreview').textContent=GrabbrFilenamePattern.filenameFromPattern($('#filenamePattern').value,{date:new Date(2026,10,27,9,30,15),type:'Venster',counter:1,format});}
  function renderUpdateStatus(){const status=appInfo.updateStatus||{state:'idle',message:'Nog niet gecontroleerd.'},downloads=status.downloads,download=status.downloadStatus||{};$('#updateStatus').textContent=status.downloadError?`${status.message} Direct downloaden niet beschikbaar: ${status.downloadError}`:status.message||'';$('#updateStatus').className=`update-status ${status.state||'idle'}`;$('#viewRelease').classList.toggle('hidden',status.state!=='available'||!status.url);const supported=status.state==='available'&&downloads?.primary;$('#downloadUpdate').classList.toggle('hidden',!supported);$('#downloadUpdate').textContent=appInfo.platform==='darwin'?'Download voor macOS':appInfo.platform==='win32'?'Download voor Windows':'Download voor dit platform';$('#downloadPortable').classList.toggle('hidden',!(status.state==='available'&&downloads?.portable));$('#macDownloadNote').classList.toggle('hidden',!(supported&&appInfo.platform==='darwin'));const completed=download.state==='completed',active=['preparing','starting','downloading','verifying'].includes(download.state),progress=$('#updateDownloadProgress');$('#showDownloadedUpdate').classList.toggle('hidden',!completed);$('#openDownloadedUpdate').classList.toggle('hidden',!completed);$('#updateDownloadStatus').classList.toggle('hidden',!download.state);$('#updateDownloadStatus').textContent=download.state==='downloading'?`Downloaden… ${download.percent===null?'':`${download.percent}%`}`:download.state==='verifying'?'Download cryptografisch verifiëren…':download.message||download.state||'';progress.classList.toggle('hidden',!active);if(active&&Number.isFinite(download.percent)&&download.state==='downloading')progress.value=download.percent;else progress.removeAttribute('value');}
  async function checkUpdatesNow(){const button=$('#checkUpdatesNow');button.disabled=true;try{const status=await window.grabbr.checkUpdatesNow();appInfo.updateStatus=status;renderUpdateStatus();}catch(error){appInfo.updateStatus={state:'error',message:`Updatecontrole mislukt: ${error.message}`};renderUpdateStatus();}finally{button.disabled=false;}}
  async function viewRelease(){const url=appInfo.updateStatus?.url;if(!url)return;const result=await window.grabbr.openRelease(url);if(!result?.ok)showToast(result?.reason||'Releasepagina kon niet worden geopend.',true);}
  async function downloadUpdate(assetKey){const buttons=[$('#downloadUpdate'),$('#downloadPortable')];buttons.forEach(button=>{button.disabled=true;});appInfo.updateStatus={...appInfo.updateStatus,downloadStatus:{state:'preparing',message:'Download voorbereiden…',percent:0}};renderUpdateStatus();try{const result=await window.grabbr.downloadUpdate(assetKey);if(!result?.ok&&!result?.canceled)showToast(result?.reason||'Download mislukt.',true);}catch(error){showToast(`Download mislukt: ${error.message}`,true);}finally{buttons.forEach(button=>{button.disabled=false;});}}
  async function showDownloadedUpdate(){const result=await window.grabbr.showDownloadedUpdate();if(!result?.ok)showToast(result?.reason||'Bestand kon niet worden getoond.',true);}
  async function openDownloadedUpdate(){const result=await window.grabbr.openDownloadedUpdate();if(!result?.ok)showToast(result?.reason||'Bestand kon niet worden geopend.',true);}
  async function viewGitHub(){const result=await window.grabbr.openGitHub();if(!result?.ok)showToast(result?.reason||'GitHub kon niet worden geopend.',true);}
  function formatPlatform(platform){return platform==='darwin'?'macOS':platform==='win32'?'Windows':platform==='linux'?'Linux':String(platform||'Onbekend');}
  function formatArchitecture(architecture){return architecture==='x64'?'x64':architecture==='arm64'?'arm64':String(architecture||'Onbekend');}

  function updateStorageControls() {
    const enabled = $('#autoSaveEnabled').checked;
    $('#storageDirectory').classList.toggle('disabled', !enabled);
  }

  async function chooseStorageDirectory() {
    try {
      const result = await window.grabbr.chooseStorageDirectory();
      if (!result.canceled) {
        editingStorage.directory = result.directory;
        $('#storageDirectory').value = result.directory;
        scheduleSettingsPatch({storage:{directory:result.directory}});
      }
    } catch (error) {
      showSettingsError(error.message || 'De mapkiezer kon niet worden geopend.');
    }
  }

  function beginHotkeyRecording(input) {
    $$('.hotkey-input').forEach(field => field.classList.toggle('recording', field === input));
    input.value = 'Druk een toetsencombinatie…';
    input.select();
  }

  function recordHotkey(event, input) {
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      input.value = formatShortcut(input.dataset.accelerator);
      input.blur();
      return;
    }
    const accelerator = GrabbrHotkeys.eventToAccelerator(event, appInfo.platform === 'darwin');
    if (!accelerator) return;
    const action = input.id === 'hotkeyWindow' ? 'window' : input.id === 'hotkeyRegion' ? 'region' : input.id === 'hotkeyScreen' ? 'screen' : 'ocr';
    editingShortcuts[action] = accelerator;
    input.dataset.accelerator = accelerator;
    input.value = formatShortcut(accelerator);
    input.blur();
    scheduleSettingsPatch({shortcuts:{...editingShortcuts}});
  }

  async function saveSettings(event) {
    event.preventDefault();
    await closeSettings();
  }

  async function resetHotkeys() {
    try {
      const result = await window.grabbr.resetShortcuts();
      if (!result.ok) {
        showSettingsError(result.reason || 'De standaardsneltoetsen konden niet worden hersteld.');
        return;
      }
      appInfo.shortcuts = result.shortcuts;
      editingShortcuts = { ...result.shortcuts };
      populateShortcutInputs();
      $('#settingsError').classList.add('hidden');
      $('#statusText').textContent = `${t('ready')} · ${ts('Gebied').toLowerCase()} ${formatShortcut(appInfo.shortcuts.region)}`;
      showToast(t('defaultShortcutsRestored'));
    } catch (error) {
      showSettingsError(error.message || 'De standaardsneltoetsen konden niet worden hersteld.');
    }
  }

  function showSettingsError(message) {
    $('#settingsError').textContent = GrabbrI18n.translateRuntime(language(),message);
    $('#settingsError').classList.remove('hidden');
  }

  function handleKeys(event) {
    if (event.defaultPrevented) return;
    if (!$('#settingsModal').classList.contains('hidden')) {
      if (event.key === 'F1') { event.preventDefault(); showSettingsPanel('help'); return; }
      if (event.key === 'Escape' && !event.target.classList.contains('hotkey-input')) closeSettings();
      return;
    }
    if (!$('#textModal').classList.contains('hidden')) {
      if (event.key === 'Escape') closeTextDialog();
      return;
    }
    const targetIsTextInput = event.target.matches('input,textarea,select,[contenteditable="true"]');
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (targetIsTextInput) return;
    if (event.key === 'F1') { event.preventDefault(); openHelp(); return; }
    if (mod && key === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); return; }
    if (mod && key === 'y') {
      const isSupportedRedo = appInfo.platform === 'darwin' ? event.metaKey : event.ctrlKey;
      if (isSupportedRedo) { event.preventDefault(); redo(); return; }
    }
    if (mod && key === 'c' && engine.image) {
      event.preventDefault();
      const selected = engine.copySelectedAnnotation();
      if (selected) {
        internalAnnotationClipboard = selected;
        pasteOffset = 16;
        showToast(t('annotationCopied'));
      } else {
        copyImage();
      }
      return;
    }
    if (mod && key === 'v' && internalAnnotationClipboard) {
      event.preventDefault();
      if (engine.pasteAnnotation(internalAnnotationClipboard, pasteOffset)) {
        pasteOffset = Math.min(128, pasteOffset + 16);
        showToast(t('annotationPasted'));
      }
      return;
    }
    if (mod && key === 's' && engine.image) { event.preventDefault(); saveImage(); return; }
    if (event.key === 'Escape') {
      if (!$('#sourceModal').classList.contains('hidden')) closeSourceModal();
      else { engine.cancelCrop(); $('#cropActions').classList.add('hidden'); selectTool('select'); }
      return;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && engine.selectedIndex >= 0) { event.preventDefault(); engine.deleteSelected(); return; }
    if (mod || event.altKey) return;
    const keyMap = { v:'select', a:'arrow', r:'rect', e:'ellipse', l:'line', p:'pen', t:'text', s:'step', b:'blur', x:'pixelate', d:'redact', c:'crop' };
    const tool = keyMap[event.key.toLowerCase()]; if (tool) selectTool(tool);
  }

  function updateDocumentInfo() {
    const dimensions = engine.dimensions();
    $('#documentInfo').textContent = dimensions ? `${dimensions.width} × ${dimensions.height} px · ${engine.annotations.length} annotatie${engine.annotations.length === 1 ? '' : 's'}` : '';
  }

  function showToast(message, error = false) {
    const toast = $('#toast');
    toast.textContent = GrabbrI18n.translateRuntime(language(),message); toast.classList.remove('hidden', 'error'); toast.classList.toggle('error', error);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.add('hidden'), 3200);
  }

  function devDiagnostic(event,details={}){
    if(appInfo.development!==true)return;
    const safe={tool:details.tool,behavior:details.behavior,ready:details.ready,reason:details.reason,committed:details.committed,interaction:details.interaction,annotationCount:details.annotationCount,windowMode:details.windowMode,historyMode:details.historyMode,hasScene:details.hasScene,loadVersion:details.loadVersion,bitmapWidth:details.bitmapWidth,bitmapHeight:details.bitmapHeight};
    console.debug(`[Grabbr editor] ${event}`,Object.fromEntries(Object.entries(safe).filter(([,value])=>value!==undefined)));
  }

  function shortcutTokens(value){const parts=String(value||'').split('+').filter(Boolean),modifiers=new Set(['CommandOrControl','Command','Control','Alt','Option','Shift','Super']);if(appInfo.platform==='darwin')return parts.map(part=>({label:({CommandOrControl:'⌘',Command:'⌘',Control:'⌃',Alt:'⌥',Option:'⌥',Shift:'⇧',Super:'⌘'}[part]||part),modifier:modifiers.has(part)}));return parts.map(part=>({label:({CommandOrControl:'Ctrl',Command:'Ctrl',Control:'Ctrl',Super:'Win',Option:'Alt'}[part]||part),modifier:modifiers.has(part)}));}
  function formatShortcut(value){const tokens=shortcutTokens(value);return tokens.map(token=>token.label).join(appInfo.platform==='darwin'?'':' + ');}
  function renderShortcutKeys(output,value){if(!output)return;const tokens=shortcutTokens(value);output.replaceChildren();tokens.forEach((token,index)=>{if(index>0&&appInfo.platform!=='darwin'){const separator=document.createElement('span');separator.className='shortcut-separator';separator.setAttribute('aria-hidden','true');separator.textContent='+';output.append(separator);}const key=document.createElement('span');key.className=`shortcut-key${token.modifier?' shortcut-modifier':''}`;key.textContent=token.label;output.append(key);});output.setAttribute('aria-label',formatShortcut(value));}
  function toolHelp(tool) {
    return t(`tool_${tool}`) || t('ready');
  }

  init().catch(error => { console.error(error); showToast(t('startupFailed'), true); });
})();
