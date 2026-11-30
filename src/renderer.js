(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const canvas = $('#editorCanvas');
  const windowMode = new URLSearchParams(window.location.search).get('mode') || 'home';
  let history = new GrabbrModel.History(50);
  let zoom = 1;
  let sourceKind = 'window';
  let captureMode = 'window';
  let pendingTextCallback = null;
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
  let sceneSwitchChain = Promise.resolve();
  let sceneLoading = windowMode === 'annotation';
  let pendingTool = null;
  const CAPTURE_MODES = Object.freeze({
    window:{label:'Venster vastleggen',icon:'../assets/menu/window.png'},
    region:{label:'Gebied vastleggen',icon:'../assets/menu/region.png'},
    screen:{label:'Scherm vastleggen',icon:'../assets/menu/screen.png'},
    ocr:{label:'OCR-tekst vastleggen',icon:'../assets/menu/ocr.png'}
  });
  let lastCaptureMode = 'region';
  const projectAutosave = new ProjectAutosaveQueue({delay:180,onError:error=>showToast(`Projectautosave mislukt: ${error.message}`,true)});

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
    onCropChange: valid => { $('#cropActions').classList.remove('hidden'); $('#applyCrop').disabled = !valid; },
    onBaseChanged: () => { applyZoom(); updateDocumentInfo(); showToast('Screenshot bijgesneden'); }
  });

  async function init() {
    appInfo = await window.grabbr.getAppInfo();
    document.documentElement.classList.add(`platform-${appInfo.platform}`);
    document.body.classList.add(`platform-${appInfo.platform}`);
    document.body.dataset.windowMode = windowMode;
    engine.configureDefaults(appInfo.editor||{});
    bindUI();
    lastCaptureMode=normalizeCaptureMode(appInfo.general?.lastCaptureMode);
    renderCaptureSplitButton();
    renderCaptureMenuHotkeys();
    updateCopyButtonLabel();
    setNumericDisplay('stroke',appInfo.editor?.strokeWidth||7);setNumericDisplay('font',appInfo.editor?.fontSize||28);setNumericDisplay('step',appInfo.editor?.stepSize||44);
    $('#arrowHead').value=appInfo.editor?.arrowHead==='sharp'?'sharp':'round';
    updateHistoryUI();
    window.grabbr.onOpenCapture(mode => openCapture(mode));
    window.grabbr.onCaptureError(message => showToast(message, true));
    window.grabbr.onSettingsUpdated(settings => { appInfo = { ...appInfo, ...settings }; engine.configureDefaults(appInfo.editor||{});lastCaptureMode=normalizeCaptureMode(appInfo.general?.lastCaptureMode);renderCaptureSplitButton();renderCaptureMenuHotkeys();updateCopyButtonLabel();applyCarouselPreference(appInfo.general?.recentScreenshotsExpanded===true);renderUpdateStatus(); });
    window.grabbr.onOpenSettings(()=>openSettings());
    window.grabbr.onReplaceAnnotation(payload=>queueSceneReplacement(payload));
    window.grabbr.onFlushAnnotation(async token=>{try{await projectAutosave.flush();window.grabbr.completeAnnotationFlush(token,{ok:true});}catch(error){showToast(`Projectautosave mislukt: ${error.message}`,true);window.grabbr.completeAnnotationFlush(token,{ok:false,reason:error.message});}});
    applyCarouselPreference(appInfo.general?.recentScreenshotsExpanded===true);
    if (windowMode === 'annotation') {
      const payload = await window.grabbr.getInitialAnnotation();
      if (!payload) throw new Error('De screenshot voor dit annotatievenster ontbreekt.');
      await queueSceneReplacement(payload);
    }
    if(windowMode==='settings') openSettings();
    $('#statusText').textContent = `Klaar · gebied ${formatShortcut(appInfo.shortcuts.region)}`;
  }

  function bindUI() {
    $('#capturePrimary').addEventListener('click', () => openCapture(lastCaptureMode));
    $('#capturePrimary').addEventListener('keydown',event=>{if(event.altKey&&event.key==='ArrowDown'){event.preventDefault();openCaptureMenu(true);}});
    $('#captureMenuToggle').addEventListener('click',event=>{event.stopPropagation();toggleCaptureMenu();});
    $('#captureMenuToggle').addEventListener('keydown',handleCaptureToggleKeydown);
    $('#captureMenu').addEventListener('keydown',handleCaptureMenuKeydown);
    $$('#captureMenu [role="menuitem"]').forEach(item=>item.addEventListener('click',()=>chooseCaptureMode(item.dataset.captureMode)));
    document.addEventListener('pointerdown',event=>{if(!$('#captureSplit').contains(event.target))closeCaptureMenu();});
    $('#emptyWindow').addEventListener('click', () => openCapture('window'));
    $('#emptyRegion').addEventListener('click', () => openCapture('region'));
    $('#openProject').addEventListener('click', async()=>{const result=await window.grabbr.openProjectDialog();if(result&&!result.ok&&!result.canceled)showToast(result.reason||'Project kon niet worden geopend.',true);});
    $('#settingsBtn').addEventListener('click', openSettings);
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
    $$('#colorPalette button').forEach(button => button.addEventListener('click', () => setColor(button.dataset.color, button)));
    $('#customColor').addEventListener('input', e => setColor(e.target.value, null));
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
    $('#annotationShadow').addEventListener('change',e=>engine.applySelectedProperties({annotationShadow:e.target.checked},true));
    $('#arrowHead').addEventListener('change',e=>{engine.setStyle({arrowHead:e.target.value});engine.applySelectedProperties({arrowHead:e.target.value},true);});
    bindManualNumeric('stroke',1,200,value=>{engine.setStyle({width:value});engine.applySelectedProperties({width:value},true);});
    bindManualNumeric('font',1,200,value=>{engine.setStyle({fontSize:value});engine.applySelectedProperties({fontSize:value},true);});
    bindManualNumeric('step',1,200,value=>{engine.setStyle({stepSize:value});engine.applySelectedProperties({stepSize:value},true);});
    bindSettingsNumeric('defaultStroke',1,200);bindSettingsNumeric('defaultFont',1,200);bindSettingsNumeric('defaultStep',1,200);
    $('#undoBtn').addEventListener('click', undo);
    $('#redoBtn').addEventListener('click', redo);
    $('#zoomIn').addEventListener('click', () => setZoom(zoom + .1));
    $('#zoomOut').addEventListener('click', () => setZoom(zoom - .1));
    $('#fitBtn').addEventListener('click', fitCanvas);
    $('#copyBtn').addEventListener('click', copyImage);
    $('#saveBtn').addEventListener('click', saveImage);
    $('#deleteSelection').addEventListener('click', () => engine.deleteSelected());
    $('#editSelectedText').addEventListener('click',()=>{const item=engine.getSelectedAnnotation();if(item?.type==='text')openTextDialog(text=>engine.updateSelectedText(text),item.text);});
    $('#cancelCrop').addEventListener('click', () => { engine.cancelCrop(); $('#cropActions').classList.add('hidden'); selectTool('select'); });
    $('#applyCrop').addEventListener('click', async () => { await engine.applyCrop(); $('#cropActions').classList.add('hidden'); selectTool('select'); });
    $('#textForm').addEventListener('submit', e => { e.preventDefault(); commitText(); });
    $('#cancelText').addEventListener('click', closeTextDialog);
    $('#textModal').addEventListener('click', e => { if (e.target === $('#textModal')) closeTextDialog(); });
    $('#toggleHistory').addEventListener('click',toggleHistory);
    window.addEventListener('keydown', handleKeys);
    window.addEventListener('resize', () => { if (engine.image && zoom < 1) fitCanvas(false); });
  }

  function normalizeCaptureMode(mode){return Object.prototype.hasOwnProperty.call(CAPTURE_MODES,mode)?mode:'region';}
  function renderCaptureSplitButton(){const mode=normalizeCaptureMode(lastCaptureMode),definition=CAPTURE_MODES[mode];$('#capturePrimaryIcon').src=definition.icon;$('#capturePrimaryLabel').textContent=definition.label;$('#capturePrimary').setAttribute('aria-label',definition.label);$('#capturePrimary').dataset.captureMode=mode;}
  function renderCaptureMenuHotkeys(){for(const output of $$('#captureMenu [data-hotkey]'))output.textContent=formatShortcut(appInfo.shortcuts?.[output.dataset.hotkey]);}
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
  }
  function updateCopyButtonLabel(){const action=appInfo.annotation?.afterCopy||appInfo.general?.afterCopy||'copy';$('#copyBtn').textContent=action==='close'?'Kopiëren en sluiten':action==='minimize'?'Kopiëren en minimaliseren':'Kopiëren';}

  function setNumericDisplay(prefix,value){
    const slider=$(`#${prefix==='stroke'?'strokeWidth':prefix==='font'?'fontSize':'stepSize'}`);
    const output=$(`#${prefix}Output`);
    const numeric=Math.round(Number(value));
    slider.value=GrabbrNumericValues.sliderPosition(numeric,Number(slider.min),Number(slider.max));
    output.textContent=`${numeric} px`; output.dataset.value=String(numeric);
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
    const slider=$(`#${prefix}Width`)||$(`#${prefix}Size`); const button=$(`#${prefix}Value`),input=$(`#${prefix}Manual`);
    const show=value=>{const n=Math.round(Number(value));slider.value=GrabbrNumericValues.sliderPosition(n,Number(slider.min),Number(slider.max));button.textContent=`${n} px`;button.dataset.value=n;};
    slider.addEventListener('input',()=>show(slider.value));button.addEventListener('click',()=>{input.value=button.dataset.value;button.classList.add('hidden');input.classList.remove('hidden');input.focus();input.select();});
    input.addEventListener('keydown',e=>{if(e.key==='Escape'){input.classList.add('hidden');button.classList.remove('hidden');}if(e.key==='Enter'){e.preventDefault();const v=GrabbrNumericValues.normalizeManualValue(input.value,min,max);if(v!==null)show(v);input.classList.add('hidden');button.classList.remove('hidden');}});input.addEventListener('blur',()=>{input.classList.add('hidden');button.classList.remove('hidden');});
    slider._showValue=show;
  }

  function setColor(color, button) {
    engine.setStyle({ color });
    engine.applySelectedProperties({ color }, true);
    $$('#colorPalette button').forEach(b => b.classList.toggle('active', b === button));
    $('#customColor').value = color;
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
      if(windowMode==='home'&&!engine.image) await window.grabbr.closeEmptyHome();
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
    await window.grabbr.updateAnnotationContext({historyId:currentHistoryId,projectPath:currentProjectPath});
    const migration=payload.idMigration?.changed?payload.idMigration:idMigration;if(migration?.changed)showToast(`${migration.migrated.length} legacy annotatie-ID${migration.migrated.length===1?'':'s'} veilig hersteld.`);
    await loadHistory();
    const autoSaved = payload.skipAutoSave ? null : await autoSaveCapture(payload.autoSaveBaseName || payload.name || 'Screenshot');
    if (autoSaved === true) showToast('Screenshot automatisch opgeslagen');
  }
  function queueSceneReplacement(payload){sceneSwitchChain=sceneSwitchChain.then(()=>initializeAnnotation(payload));return sceneSwitchChain;}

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

  function updateSelectionUI(selected, item) {
    $('#selectionPanel').classList.toggle('hidden', !selected);
    if (!selected || !item) {
      $('#strokeWidth').disabled = false;
      $('#fontSize').disabled = false;
      $('#stepSize').disabled = false;
      $('#annotationShadowRow').classList.add('hidden');
      $('#editSelectedText').classList.add('hidden');
      $('#arrowHeadRow').classList.remove('hidden');
      return;
    }
    const supportsWidth = GrabbrModel.supportsStrokeWidth(item);
    const supportsFont = GrabbrModel.supportsFontSize(item);
    $('#strokeWidth').disabled = !supportsWidth;
    $('#fontSize').disabled = !supportsFont;
    $('#stepSize').disabled = item.type!=='step';
    if (supportsWidth) {
      setNumericDisplay('stroke',item.width || 5);
    }
    if (supportsFont) {
      setNumericDisplay('font',item.fontSize || 28);
    }
    if(item.type==='step') setNumericDisplay('step',Math.round((item.radius||22)*2));
    const supportsShadow=GrabbrModel.supportsAnnotationShadow(item);
    $('#annotationShadowRow').classList.toggle('hidden',!supportsShadow);
    $('#annotationShadow').checked=supportsShadow&&item.annotationShadow===true;
    $('#editSelectedText').classList.toggle('hidden',item.type!=='text');
    $('#arrowHeadRow').classList.toggle('hidden',!GrabbrModel.supportsArrowHead(item));
    if(GrabbrModel.supportsArrowHead(item))$('#arrowHead').value=item.arrowHead==='sharp'?'sharp':'round';
    if (item.color) {
      $('#customColor').value = item.color;
      $$('#colorPalette button').forEach(button => button.classList.toggle('active', button.dataset.color.toLowerCase() === item.color.toLowerCase()));
    }
  }

  function setZoom(value) {
    zoom = Math.max(.1, Math.min(3, Math.round(value * 10) / 10));
    applyZoom();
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
    const originalLabel = button.textContent;
    button.textContent = 'Kopiëren…';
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
        button.textContent = originalLabel;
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
  function scheduleProjectAutosave(){if(!engine.image)return false;return projectAutosave.schedule(()=>writeEditableProject('autosave'));}
  function persistEditableProject(trigger,preferredBasePath=null){return projectAutosave.commit(()=>writeEditableProject(trigger,preferredBasePath));}

  async function loadHistory(){
    const items=await window.grabbr.listHistory();$('#historyCount').textContent=String(items.length);const carousel=$('#historyCarousel');carousel.innerHTML='';
    if(!items.length){carousel.innerHTML='<p class="history-empty">Nog geen screenshots in de lokale geschiedenis.</p>';return;}
    for(const item of items){const button=document.createElement('button');button.type='button';button.className=`history-card${item.available&&(item.available.source||item.available.project)?'':' missing'}`;const image=document.createElement('img');if(item.previewDataUrl)image.src=item.previewDataUrl;image.alt='';const title=document.createElement('strong');title.textContent=item.name;const meta=document.createElement('small');meta.textContent=`${formatHistoryDate(item.capturedAt)} · ${item.captureType}`;button.append(image,title,meta);button.addEventListener('click',()=>openHistoryItem(item));button.addEventListener('contextmenu',event=>{event.preventDefault();showHistoryMenu(event,item);});carousel.append(button);}
  }
  async function openHistoryItem(item){
    try{await projectAutosave.flush();}catch(error){showToast(`Actuele projectstatus kon niet worden opgeslagen: ${error.message}`,true);return{ok:false,reason:error.message};}
    if(currentHistoryId&&item.id===currentHistoryId){showToast('Dit screenshot is al geopend; de actuele bewerkbare status blijft behouden.');return{ok:true,noOp:true};}
    const result=await window.grabbr.openHistory(item.id);if(!result?.ok)showToast(result?.reason||'Screenshot kon niet worden geopend.',true);return result;
  }
  function applyCarouselPreference(expanded){const section=$('#recentScreenshots');section.classList.toggle('collapsed',!expanded);$('#toggleHistory').setAttribute('aria-expanded',String(expanded));$('#toggleHistory').firstChild.textContent=expanded?'▾ Recente screenshots ':'▴ Recente screenshots ';}
  async function toggleHistory(){const expanded=$('#recentScreenshots').classList.contains('collapsed');applyCarouselPreference(expanded);const result=await window.grabbr.updateRecentScreenshotsExpanded(expanded);if(!result?.ok)showToast('Carouselvoorkeur kon niet worden opgeslagen.',true);setTimeout(()=>fitCanvas(false),180);}
  function formatHistoryDate(value){const date=new Date(value);return Number.isNaN(date.getTime())?'Onbekend':new Intl.DateTimeFormat('nl-NL',{dateStyle:'short',timeStyle:'short'}).format(date);}
  function showHistoryMenu(event,item){document.querySelector('.history-menu')?.remove();const menu=document.createElement('div');menu.className='history-menu';menu.style.left=`${Math.min(innerWidth-195,event.clientX)}px`;menu.style.top=`${Math.min(innerHeight-180,event.clientY)}px`;const actions=[['Openen',()=>openHistoryItem(item)],['Tonen in Finder/Verkenner',()=>window.grabbr.showHistory(item.id)],['Kopiëren',()=>window.grabbr.copyHistory(item.id)],['Verwijderen uit geschiedenis',async()=>{await window.grabbr.deleteHistory(item.id);await loadHistory();}]];for(const[label,action]of actions){const button=document.createElement('button');button.type='button';button.textContent=label;button.addEventListener('click',async()=>{menu.remove();const result=await action();if(result?.ok===false)showToast(result.reason||'Actie kon niet worden uitgevoerd.',true);});menu.append(button);}document.body.append(menu);setTimeout(()=>document.addEventListener('pointerdown',()=>menu.remove(),{once:true}),0);}

  function openTextDialog(callback, initialText='') {
    pendingTextCallback = callback;
    $('#textInput').value = initialText;
    $('#textModal').classList.remove('hidden');
    setTimeout(() => $('#textInput').focus(), 20);
  }

  function commitText() { const text = $('#textInput').value; pendingTextCallback?.(text); pendingTextCallback = null; $('#textModal').classList.add('hidden'); }
  function closeTextDialog() { pendingTextCallback = null; $('#textModal').classList.add('hidden'); }

  function openSettings() {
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
    $('#settingsError').classList.add('hidden');
    $('#settingsModal').classList.remove('hidden');
  }

  function closeSettings() {
    $$('.hotkey-input').forEach(input => input.classList.remove('recording'));
    $('#settingsModal').classList.add('hidden');
  }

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
    $('#hideGrabbrDuringCapture').checked=editingGeneral.hideGrabbrDuringCapture!==false;
    $('#newScreenshotInNewWindow').checked=editingGeneral.newScreenshotInNewWindow!==false;
    $('#captureShadowEnabled').checked=editingCapture.windowShadow!==false;
    $('#filenamePattern').value=editingStorage.filenamePattern||'Grabbr-{date}-{time}-{type}';
    $('#outputFormat').value=editingStorage.format==='jpeg'?'jpeg':'png';$('#jpegQuality').value=editingStorage.jpegQuality||90;$('#jpegQualityValue').textContent=`${$('#jpegQuality').value}%`;
    $('#defaultStrokeWidth')._showValue?.(editingEditor.strokeWidth||7);$('#defaultFontSize')._showValue?.(editingEditor.fontSize||28);$('#defaultStepSize')._showValue?.(editingEditor.stepSize||44);$('#defaultAnnotationShadow').checked=editingEditor.annotationShadow===true;
    $('#defaultArrowHead').value=editingEditor.arrowHead==='sharp'?'sharp':'round';
    $('#automaticUpdateCheck').checked=appInfo.updates?.automatic!==false;
    const version=appInfo.version||'';$('#currentVersion').textContent=version;$('#aboutVersion').textContent=version;
    $('#aboutPlatform').textContent=formatPlatform(appInfo.platform);$('#aboutArchitecture').textContent=formatArchitecture(appInfo.architecture);
    $('#viewGitHub').classList.toggle('hidden',!appInfo.githubRepository);renderUpdateStatus();
    updateOutputControls();updateFilenamePreview();showSettingsPanel('general');
  }
  function showSettingsPanel(name){$$('.settings-nav button').forEach(b=>b.classList.toggle('active',b.dataset.settingsTarget===name));$$('.settings-panel').forEach(p=>p.classList.toggle('active',p.dataset.settingsPanel===name));}
  function updateOutputControls(){$('#jpegQualityRow').classList.toggle('hidden',$('#outputFormat').value!=='jpeg');updateFilenamePreview();}
  function updateFilenamePreview(){const format=$('#outputFormat').value;$('#filenamePreview').textContent=GrabbrFilenamePattern.filenameFromPattern($('#filenamePattern').value,{date:new Date(2026,10,27,9,30,15),type:'Venster',counter:1,format});}
  function renderUpdateStatus(){const status=appInfo.updateStatus||{state:'idle',message:'Nog niet gecontroleerd.'},downloads=status.downloads,download=status.downloadStatus||{};$('#updateStatus').textContent=status.downloadError?`${status.message} Direct downloaden niet beschikbaar: ${status.downloadError}`:status.message||'';$('#updateStatus').className=`update-status ${status.state||'idle'}`;$('#viewRelease').classList.toggle('hidden',status.state!=='available'||!status.url);const supported=status.state==='available'&&downloads?.primary;$('#downloadUpdate').classList.toggle('hidden',!supported);$('#downloadUpdate').textContent=appInfo.platform==='darwin'?'Download voor macOS':appInfo.platform==='win32'?'Download voor Windows':'Download voor dit platform';$('#downloadPortable').classList.toggle('hidden',!(status.state==='available'&&downloads?.portable));$('#macDownloadNote').classList.toggle('hidden',!(supported&&appInfo.platform==='darwin'));const completed=download.state==='completed';$('#showDownloadedUpdate').classList.toggle('hidden',!completed);$('#openDownloadedUpdate').classList.toggle('hidden',!completed);$('#updateDownloadStatus').classList.toggle('hidden',!download.state);$('#updateDownloadStatus').textContent=download.state==='downloading'?`Downloaden… ${download.percent===null?'':`${download.percent}%`}`:download.message||download.state||'';}
  async function checkUpdatesNow(){const button=$('#checkUpdatesNow');button.disabled=true;try{const status=await window.grabbr.checkUpdatesNow();appInfo.updateStatus=status;renderUpdateStatus();}catch(error){appInfo.updateStatus={state:'error',message:`Updatecontrole mislukt: ${error.message}`};renderUpdateStatus();}finally{button.disabled=false;}}
  async function viewRelease(){const url=appInfo.updateStatus?.url;if(!url)return;const result=await window.grabbr.openRelease(url);if(!result?.ok)showToast(result?.reason||'Releasepagina kon niet worden geopend.',true);}
  async function downloadUpdate(assetKey){const button=assetKey==='portable'?$('#downloadPortable'):$('#downloadUpdate');button.disabled=true;try{const result=await window.grabbr.downloadUpdate(assetKey);if(!result?.ok&&!result?.canceled)showToast(result?.reason||'Download mislukt.',true);}catch(error){showToast(`Download mislukt: ${error.message}`,true);}finally{button.disabled=false;}}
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
  }

  async function saveSettings(event) {
    event.preventDefault();
    const payload={
      shortcuts:{...editingShortcuts},
      general:{startup:$('#startupEnabled').checked,afterCopy:$('#afterCopy').value,hideGrabbrDuringCapture:$('#hideGrabbrDuringCapture').checked,recentScreenshotsExpanded:appInfo.general?.recentScreenshotsExpanded===true,newScreenshotInNewWindow:$('#newScreenshotInNewWindow').checked,lastCaptureMode},
      capture:{windowShadow:$('#captureShadowEnabled').checked},
      storage:{autoSave:$('#autoSaveEnabled').checked,directory:$('#storageDirectory').value,filenamePattern:$('#filenamePattern').value,format:$('#outputFormat').value,jpegQuality:Number($('#jpegQuality').value)},
      editor:{strokeWidth:Number($('#defaultStrokeValue').dataset.value),fontSize:Number($('#defaultFontValue').dataset.value),stepSize:Number($('#defaultStepValue').dataset.value),annotationShadow:$('#defaultAnnotationShadow').checked,arrowHead:$('#defaultArrowHead').value},
      updates:{automatic:$('#automaticUpdateCheck').checked,lastCheckedAt:appInfo.updates?.lastCheckedAt||null,includePrereleases:false},
      recent:appInfo.recent||{}
    };
    try{
      const result=await window.grabbr.updateAllSettings(payload);
      if(!result.ok){showSettingsError(result.reason||'Instellingen konden niet worden opgeslagen.');return;}
      appInfo={...appInfo,...result};engine.configureDefaults(appInfo.editor||{});updateCopyButtonLabel();closeSettings();showToast('Instellingen opgeslagen');
    }catch(error){showSettingsError(error.message||'Instellingen konden niet worden opgeslagen.');}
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
      $('#statusText').textContent = `Klaar · gebied ${formatShortcut(appInfo.shortcuts.region)}`;
      showToast('Standaardsneltoetsen hersteld');
    } catch (error) {
      showSettingsError(error.message || 'De standaardsneltoetsen konden niet worden hersteld.');
    }
  }

  function showSettingsError(message) {
    $('#settingsError').textContent = message;
    $('#settingsError').classList.remove('hidden');
  }

  function handleKeys(event) {
    if (event.defaultPrevented) return;
    if (!$('#settingsModal').classList.contains('hidden')) {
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
        showToast('Annotatie gekopieerd');
      } else {
        copyImage();
      }
      return;
    }
    if (mod && key === 'v' && internalAnnotationClipboard) {
      event.preventDefault();
      if (engine.pasteAnnotation(internalAnnotationClipboard, pasteOffset)) {
        pasteOffset = Math.min(96, pasteOffset + 8);
        showToast('Annotatie geplakt');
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
    toast.textContent = message; toast.classList.remove('hidden', 'error'); toast.classList.toggle('error', error);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.add('hidden'), 3200);
  }

  function devDiagnostic(event,details={}){
    if(appInfo.development!==true)return;
    const safe={tool:details.tool,behavior:details.behavior,ready:details.ready,reason:details.reason,committed:details.committed,interaction:details.interaction,annotationCount:details.annotationCount,windowMode:details.windowMode,historyMode:details.historyMode,hasScene:details.hasScene,loadVersion:details.loadVersion,bitmapWidth:details.bitmapWidth,bitmapHeight:details.bitmapHeight};
    console.debug(`[Grabbr editor] ${event}`,Object.fromEntries(Object.entries(safe).filter(([,value])=>value!==undefined)));
  }

  function formatShortcut(value) { return (value || '').replace('CommandOrControl', navigator.platform.includes('Mac') ? '⌘' : 'Ctrl').replaceAll('+', ' + '); }
  function toolHelp(tool) {
    return ({ select:'Klik op een annotatie om deze te verplaatsen', arrow:'Sleep om een pijl te tekenen', rect:'Sleep om een kader te tekenen', ellipse:'Sleep om een ellips te tekenen', line:'Sleep om een lijn te tekenen', pen:'Sleep om vrij te tekenen', text:'Klik op de screenshot om tekst toe te voegen', step:'Klik om een automatisch stapnummer te plaatsen', blur:'Sleep over informatie die je wilt vervagen', pixelate:'Sleep over informatie die je wilt pixeleren', redact:'Sleep om informatie permanent af te dekken', crop:'Sleep om een uitsnede te maken' })[tool] || 'Klaar';
  }

  init().catch(error => { console.error(error); showToast('Grabbr kon niet volledig starten.', true); });
})();
