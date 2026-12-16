(function () {
  'use strict';

  const M = window.GrabbrModel;
  const O = window.GrabbrObscureRender;
  const S = window.GrabbrCoordinateSpace;
  const I = window.GrabbrAnnotationIds;
  const A = window.GrabbrArrowStyle;
  const P = window.GrabbrPathGeometry || (typeof require === 'function' ? require('./path-geometry.js') : null);
  const CS = window.GrabbrConnectorStyle || (typeof require === 'function' ? require('./connector-style.js') : null);
  const G = window.GrabbrConnectorGeometry || (typeof require === 'function' ? require('./connector-geometry.js') : null);
  const C = window.GrabbrConnectionModel || (typeof require === 'function' ? require('./connection-model.js') : null);
  const T = window.GrabbrAnnotationTypes || (typeof require === 'function' ? require('./annotation-types.js') : null);
  const D = window.GrabbrDocumentModel || (typeof require === 'function' ? require('./document-model.js') : null);
  const X = window.GrabbrInteractionEngine || (typeof require === 'function' ? require('./interaction-engine.js') : null);
  const R = window.GrabbrCanvasRenderer || (typeof require === 'function' ? require('./canvas-renderer.js') : null);
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const DRAG_DRAW_TOOLS = new Set(T.dragCompletionTypes());
  const OBSCURE_TOOLS = new Set(['blur','pixelate']);
  const LOWER_LAYER_TYPES = new Set(['blur','pixelate','redact']);
  const UPPER_LAYER_TYPES = new Set(['text','step']);
  const MIN_DRAG_DISTANCE = 4;

  class CanvasEngine {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { willReadFrequently: true });
      this.callbacks = callbacks;
      this.image = null;
      this.sourceImage = null;
      this.imageReady = null;
      this.documentLoadVersion = 0;
      this.interactionEnabled = true;
      this.space = null;
      this.baseDataUrl = null;
      this.name = 'Grabbr';
      this.document = new D.DocumentModel();
      Object.defineProperties(this, {
        annotations: { enumerable: true, get: () => this.document.annotations, set: value => { this.document.annotations = value; } },
        annotationIds: { enumerable: true, get: () => this.document.annotationIds, set: value => { this.document.annotationIds = value; } },
        selectedIndex: { enumerable: true, get: () => this.document.selectedIndex, set: value => { this.document.selectedIndex = value; } }
      });
      this.annotations = [];
      this.annotationIds = new Set();
      this.selectedIndex = -1;
      this.tool = 'select';
      this.style = { color: '#765cff', width: 7, fontSize: 28, stepSize: 44, blurRadius: O.normalizeObscureIntensity('blur'), pixelBlockSize: O.normalizeObscureIntensity('pixelate'), annotationShadow: false, linePattern:'solid', arrowheads:'end', arrowStyle: 'modern', connectionStyle: 'auto' };
      this.snappingEnabled = true;
      this.snapPreview = null;
      this.shadow = { enabled: true };
      this.margin = 0;
      this.draft = null;
      this.cropRect = null;
      this.drag = null;
      this.activePointerId = null;
      this.activeHandle = null;
      this.drawingStart = null;
      this.lastInteractionPoint = null;
      this.suppressCompatClickUntil = 0;
      this.interactionSequence = 0;
      this.interactions = new X.InteractionEngine({onTransition:(event,state)=>this.callbacks.onDiagnostic?.('interaction-state',{event,phase:state.phase,kind:state.kind,interactionId:state.interactionId,pointerId:state.pointerId})});
      this.renderer = new R.CanvasRenderer();
      this.stepCounter = 1;
      this.bindEvents();
    }

    bindEvents() {
      this.canvas.addEventListener('pointerdown', e => this.pointerDown(e));
      this.canvas.addEventListener('pointermove', e => this.pointerMove(e));
      this.canvas.addEventListener('pointerup', e => this.pointerUp(e));
      this.canvas.addEventListener('pointercancel', e => this.pointerCancel(e));
      this.canvas.addEventListener('lostpointercapture', e => this.lostPointerCapture(e));
      this.canvas.addEventListener('click', e => this.consumeCompatibilityClick(e), true);
      this.canvas.addEventListener('dblclick', e => this.doubleClick(e));
      window.addEventListener('pointerup', e => this.pointerUp(e), true);
      window.addEventListener('pointercancel', e => this.pointerCancel(e), true);
      window.addEventListener('mouseup', e => this.mouseUpFallback(e), true);
      this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    }

    async setDocument(dataUrl, name = 'Grabbr', options = {}) {
      const loadVersion=++this.documentLoadVersion;
      this.imageReady=false;
      this.image=null;
      this.sourceImage=null;
       this.draft=null;this.drag=null;this.cropRect=null;this.interactions.handoff('document-load');this.resetInteractionState();
      this.callbacks.onDiagnostic?.('image-load-start',{loadVersion});
      const nextImage=await this.decodeImage(dataUrl);
      if(loadVersion!==this.documentLoadVersion)return false;
      this.baseDataUrl = dataUrl;
      this.originalDataUrl = options.originalDataUrl || dataUrl;
      this.name = name.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Grabbr';
      this.annotations = [];
      this.annotationIds = new Set();
      this.selectedIndex = -1;
      this.cropRect = null;
      this.draft = null;
      this.drag = null;
       this.interactions.handoff('document-reset');this.resetInteractionState();
      this.stepCounter = 1;
      if (typeof options.shadow === 'boolean') this.shadow.enabled = options.shadow;
      this.image=nextImage;
      this.sourceImage=nextImage;
      this.space=S.createDocumentSpace(this.image.naturalWidth,this.image.naturalHeight,options.coordinateSpace||options);
      this.imageReady=true;
      this.callbacks.onDiagnostic?.('image-ready',{loadVersion,bitmapWidth:this.image.naturalWidth,bitmapHeight:this.image.naturalHeight});
      this.callbacks.onImageReady?.();
      this.render();
      return true;
    }

    decodeImage(dataUrl) {
      return new Promise((resolve, reject) => {
        const image=new Image();let settled=false;
        image.onload=async()=>{
          if(settled)return;
          try { if(typeof image.decode==='function')await image.decode();settled=true;resolve(image); }
          catch { settled=true;reject(new Error('De vastgelegde afbeelding kon niet volledig worden gedecodeerd.')); }
        };
        image.onerror=()=>{if(!settled){settled=true;reject(new Error('De vastgelegde afbeelding kon niet worden geopend.'));}};
        image.src=dataUrl;
      });
    }

    loadBaseImage(dataUrl) {
      this.imageReady=false;
      return this.decodeImage(dataUrl).then(image=>{this.image=image;this.sourceImage=image;this.imageReady=true;this.callbacks.onImageReady?.();});
    }

    isReady(){return Boolean(this.imageReady!==false&&this.image&&this.space);}
    setInteractionEnabled(enabled){this.interactionEnabled=Boolean(enabled);this.callbacks.onDiagnostic?.('interaction-readiness',{ready:this.interactionEnabled,imageReady:this.isReady()});}
    static supportsTool(tool){return T.supportsTool(tool);}
    static toolBehavior(tool){return T.toolBehavior(tool);}

    getMargin() {
      if (!this.shadow.enabled) return 0;
      return 70;
    }

    displayDimensions(zoom=1){return S.displaySize(this.space,this.getMargin(),zoom);}

    setTool(tool) {
      if(!CanvasEngine.supportsTool(tool))return false;
      const changed=this.tool!==tool;
      if(changed&&(this.drag||this.interactions.active))this.cancelActiveInteraction('tool-change');
      this.tool = tool;
      if(changed&&this.selectedIndex>=0){this.selectedIndex=-1;this.notifySelection();}
      this.draft = null;
      this.snapPreview = null;
      if (tool !== 'crop') this.cropRect = null;
      this.canvas.style.cursor = tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair';
      this.callbacks.onDiagnostic?.('tool-activation',{tool,behavior:CanvasEngine.toolBehavior(tool),ready:this.isReady()});
      this.callbacks.onToolChange?.(tool);
      this.render();
      return true;
    }

    setStyle(next) { Object.assign(this.style, next); }
    configureDefaults(next={}) {
      if (Number.isFinite(next.strokeWidth)) this.style.width=next.strokeWidth;
      if (Number.isFinite(next.fontSize)) this.style.fontSize=next.fontSize;
      if (Number.isFinite(next.stepSize)) this.style.stepSize=next.stepSize;
      this.style.blurRadius=O.normalizeObscureIntensity('blur',next.blurRadius??this.style.blurRadius);
      this.style.pixelBlockSize=O.normalizeObscureIntensity('pixelate',next.pixelBlockSize??this.style.pixelBlockSize);
      if (typeof next.annotationShadow==='boolean') this.style.annotationShadow=next.annotationShadow===true;
      this.style.linePattern=CS.normalizeLinePattern(next.linePattern??this.style.linePattern);
      this.style.arrowheads=CS.normalizeArrowheads(next.arrowheads??this.style.arrowheads);
      this.style.arrowStyle=A.normalizeArrowStyle(next.arrowStyle,next.arrowHead);
      this.style.connectionStyle=G.normalizeConnectionStyle(next.connectionStyle,'auto');
      if (typeof next.snapping==='boolean') this.snappingEnabled=next.snapping;
    }
    setShadowEnabled(enabled, commit = true) {
      if (this.shadow.enabled === Boolean(enabled)) return false;
      this.shadow.enabled = Boolean(enabled);
      this.render();
      if (commit) this.callbacks.onCommit?.();
      return true;
    }

    getSelectedAnnotation() {
      return this.selectedIndex >= 0 ? this.annotations[this.selectedIndex] || null : null;
    }

    styleSnapshot(){return M.deepClone(this.style);}

    getObscureIntensity(type) {
      const item=this.getSelectedAnnotation(),property=O.intensityDefinition(type).property;
      return O.normalizeObscureIntensity(type,item?.type===type?item[property]:this.style[property]);
    }

    notifySelection() {
      const item = this.getSelectedAnnotation();
      this.callbacks.onSelection?.(Boolean(item), item ? M.deepClone(item) : null);
    }

    applySelectedProperties(next, commit = true) {
      const item = this.getSelectedAnnotation();
      if (!item) return false;
      let changed = false;
      if (next.color && M.supportsColor(item) && item.color !== next.color) { item.color = next.color; changed = true; }
      if (Number.isFinite(next.width) && M.supportsStrokeWidth(item) && item.width !== next.width) { item.width = next.width; changed = true; }
      if (Number.isFinite(next.fontSize) && M.supportsFontSize(item) && item.fontSize !== next.fontSize) { item.fontSize = next.fontSize; item.width = 0; changed = true; }
      if (Number.isFinite(next.stepSize) && item.type==='step') {
        const radius=Math.max(.5,next.stepSize/2);
        if(item.radius!==radius){ item.radius=radius; item.fontSize=Math.max(1,radius*1.15); changed=true; }
      }
      if (Number.isFinite(Number(next.blurRadius)) && item.type==='blur') { const value=O.normalizeObscureIntensity('blur',next.blurRadius);if(item.blurRadius!==value){item.blurRadius=value;changed=true;} }
      if (Number.isFinite(Number(next.pixelBlockSize)) && item.type==='pixelate') { const value=O.normalizeObscureIntensity('pixelate',next.pixelBlockSize);if(item.pixelBlockSize!==value){item.pixelBlockSize=value;changed=true;} }
      if (typeof next.annotationShadow==='boolean' && M.supportsAnnotationShadow(item)) { const enabled=next.annotationShadow===true;if(item.annotationShadow!==enabled){item.annotationShadow=enabled;changed=true;} }
      if (CS.LINE_PATTERNS.includes(next.linePattern) && M.supportsLinePattern(item) && item.linePattern!==next.linePattern) { item.linePattern=next.linePattern;changed=true; }
      if (CS.ARROWHEADS.includes(next.arrowheads) && M.supportsArrowheads(item) && item.arrowheads!==next.arrowheads) { item.arrowheads=next.arrowheads;changed=true; }
      if ((next.arrowStyle==='modern'||next.arrowStyle==='classic') && M.supportsArrowHead(item) && A.normalizeArrowStyle(item.arrowStyle,item.arrowHead)!==next.arrowStyle) { item.arrowStyle=next.arrowStyle; delete item.arrowHead; changed=true; }
      if (G.CONNECTION_STYLES.includes(next.connectionStyle) && M.supportsConnectionStyle(item) && G.normalizeConnectionStyle(item.connectionStyle)!==next.connectionStyle) {
        this.annotations[this.selectedIndex]=G.setConnectionStyle(item,next.connectionStyle);changed=true;
      }
      if (!changed) return false;
      this.render(); this.notifySelection();
      if (commit) this.callbacks.onCommit?.();
      return true;
    }

    resetSelectedAutomaticCurve(commit=true) {
      const item=this.getSelectedAnnotation();
      if(!G.isConnector(item))return false;
      const reset=G.resetAutomatic(item);
      if(JSON.stringify(reset)===JSON.stringify(item))return false;
      this.annotations[this.selectedIndex]=reset;
      this.render();this.notifySelection();if(commit)this.callbacks.onCommit?.();return true;
    }

    updateSelectedText(text) {
      const item=this.getSelectedAnnotation();
      const value=String(text||'').trim();
      if(item?.type!=='text'||!value||item.text===value)return false;
      item.text=value;item.width=0;this.render();this.notifySelection();this.callbacks.onCommit?.();return true;
    }
    updateTextById(id,text){const index=this.annotations.findIndex(item=>item.id===id&&item.type==='text'),value=String(text||'').trim();if(index<0||!value||this.annotations[index].text===value)return false;this.annotations[index].text=value;this.annotations[index].width=0;this.selectedIndex=index;this.render();this.notifySelection();this.callbacks.onCommit?.();return true;}

    copySelectedAnnotation() {
      const item = this.getSelectedAnnotation();
      return item ? M.deepClone(item) : null;
    }

    pasteAnnotation(item, offset = 16) {
      if (!item) return false;
      let duplicate = M.duplicateAnnotation(item, offset, offset, this.newAnnotationId());
      if(C.isConnector(duplicate))duplicate=C.detachAllFromAnnotation(duplicate);
      if(C.isStep(duplicate))duplicate=C.detachStepFromAnnotation(duplicate);
      this.annotations.push(duplicate);
      this.annotationIds.add(duplicate.id);
      this.selectedIndex = this.annotations.length - 1;
      this.reconcileConnections(duplicate.id);
      this.render(); this.notifySelection(); this.callbacks.onCommit?.();
      return true;
    }

    scene() {
      this.reconcileConnections(this.getSelectedAnnotation()?.id || null);
      return { coordinateVersion:2,coordinateSpace:M.deepClone(this.space),baseDataUrl: this.baseDataUrl, originalDataUrl:this.originalDataUrl, documentDimensions:{width:this.space.logicalWidth,height:this.space.logicalHeight}, annotations: M.deepClone(this.annotations), shadow: { enabled: this.shadow.enabled }, stepCounter: this.stepCounter };
    }

    async restoreScene(scene) {
      scene=S.normalizeLegacyScene(scene,this.space);
      const selectedId=this.getSelectedAnnotation()?.id||null;
      let nextImage=this.sourceImage||this.image;
      if (scene.baseDataUrl && scene.baseDataUrl !== this.baseDataUrl) {
        this.imageReady=false;
        nextImage=await this.decodeImage(scene.baseDataUrl);
      }
      if (scene.originalDataUrl) this.originalDataUrl=scene.originalDataUrl;
      if (scene.coordinateSpace) this.space=M.deepClone(scene.coordinateSpace);
      const normalized=I.normalizeAnnotations(scene.annotations||[],{seed:this.sceneIdSeed(scene),repairDuplicates:true});
      const migratedAnnotations=normalized.annotations.map(item=>{let migrated={...item};if(CS.isConnector(migrated))migrated=CS.normalizeConnector(migrated,{legacyDefault:'straight'});if(M.supportsAnnotationShadow(migrated))migrated.annotationShadow=migrated.annotationShadow===true;else delete migrated.annotationShadow;if(migrated.type==='blur')migrated.blurRadius=O.normalizeObscureIntensity('blur',migrated.blurRadius);if(migrated.type==='pixelate')migrated.pixelBlockSize=O.normalizeObscureIntensity('pixelate',migrated.pixelBlockSize);return migrated;});
      const connectionMigration=C.normalizeAnnotations(migratedAnnotations),nextAnnotations=connectionMigration.annotations,nextIds=normalized.ids;
      if(scene.baseDataUrl)this.baseDataUrl=scene.baseDataUrl;this.image=nextImage;this.sourceImage=nextImage;this.imageReady=Boolean(nextImage);
      this.annotations = nextAnnotations;
      this.annotationIds = nextIds;
      this.shadow = { enabled: scene.shadow?.enabled === true };
      this.stepCounter = this.nextStepNumber(nextAnnotations,scene.stepCounter);
      this.selectedIndex = selectedId ? nextAnnotations.findIndex(item=>item.id===selectedId) : -1;
       this.draft=null;this.drag=null;this.cropRect=null;this.interactions.handoff('scene-restore');this.resetInteractionState();
      this.render();
      this.notifySelection();
      this.lastConnectionMigration=connectionMigration.report;
      return normalized.report;
    }

    dimensions() { return this.image ? { width: this.space.logicalWidth, height: this.space.logicalHeight,bitmapWidth:this.image.naturalWidth,bitmapHeight:this.image.naturalHeight } : null; }

    resizeCanvas() {
      if (!this.isReady()) return;
      this.margin = this.getMargin();
      const width = Math.ceil(this.space.bitmapWidth + this.margin * this.space.scaleX * 2);
      const height = Math.ceil(this.space.bitmapHeight + this.margin * this.space.scaleY * 2);
      if (this.canvas.width !== width || this.canvas.height !== height) {
        this.canvas.width = width;
        this.canvas.height = height;
      }
    }

    render(forExport = false) {
      return this.renderer.render(this, forExport);
    }

    docPoint(event) {
      const rect = this.canvas.getBoundingClientRect();
      return S.clientToLogical({x:event.clientX,y:event.clientY},rect,this.space,this.margin);
    }

    boundedPoint(point) {
      return { x: clamp(point.x, 0, this.space.logicalWidth), y: clamp(point.y, 0, this.space.logicalHeight) };
    }

    visualScale() {
      const scale=this.screenScale();
      return scale.x>0?1/scale.x:1;
    }
    screenScale(){
      const rect=this.canvas.getBoundingClientRect(),totalWidth=this.space.logicalWidth+this.margin*2,totalHeight=this.space.logicalHeight+this.margin*2;
      return{x:rect.width>0&&totalWidth>0?rect.width/totalWidth:1,y:rect.height>0&&totalHeight>0?rect.height/totalHeight:1};
    }
    annotationLayer(item){return LOWER_LAYER_TYPES.has(item?.type)?0:UPPER_LAYER_TYPES.has(item?.type)?2:1;}
    orderedAnnotations(){return this.annotations.map((item,index)=>({item,index,layer:this.annotationLayer(item)})).sort((a,b)=>a.layer-b.layer||a.index-b.index).map(entry=>entry.item);}
    topHit(point,padding=10,predicate=null){return this.annotations.map((item,index)=>({item,index,layer:this.annotationLayer(item)})).filter(entry=>(!predicate||predicate(entry.item))&&M.hitTest(entry.item,point,padding)).sort((a,b)=>b.layer-a.layer||b.index-a.index)[0]||null;}
    handleHitRadius(){return clamp(10*this.visualScale(),8,28);}

    baseItem(type, p) {
      if(type==='arrow'||type==='line') return CS.create(type,{id:this.newAnnotationId(),x1:p.x,y1:p.y,x2:p.x,y2:p.y,color:this.style.color,width:this.style.width,fontSize:this.style.fontSize,annotationShadow:this.style.annotationShadow===true,linePattern:this.style.linePattern,arrowheads:type==='arrow'?this.style.arrowheads:'none',arrowStyle:A.normalizeArrowStyle(this.style.arrowStyle),connections:{start:null,end:null},connectionStyle:G.normalizeConnectionStyle(this.style.connectionStyle,'auto')});
      return { id: this.newAnnotationId(), type, x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: this.style.color, width: this.style.width, fontSize: this.style.fontSize, annotationShadow: M.supportsAnnotationShadow({type}) && this.style.annotationShadow===true,...(type==='blur'?{blurRadius:O.normalizeObscureIntensity('blur',this.style.blurRadius)}:{}),...(type==='pixelate'?{pixelBlockSize:O.normalizeObscureIntensity('pixelate',this.style.pixelBlockSize)}:{}) };
    }
    newAnnotationId(){return I.createUniqueId(this.annotationIds);}
    sceneIdSeed(scene={}){return `${this.name}|${scene.coordinateSpace?.logicalWidth||this.space?.logicalWidth||0}x${scene.coordinateSpace?.logicalHeight||this.space?.logicalHeight||0}`;}
    nextStepNumber(annotations=this.annotations,savedCounter=null){const highest=(annotations||[]).filter(item=>item?.type==='step'&&Number.isInteger(item.number)&&item.number>0).reduce((max,item)=>Math.max(max,item.number),0);const saved=Number.isInteger(savedCounter)&&savedCounter>0?savedCounter:1;return Math.max(highest+1,saved);}
    reconcileConnections(selectedId=this.getSelectedAnnotation()?.id||null){const normalized=C.normalizeAnnotations(this.annotations);this.annotations=normalized.annotations;this.selectedIndex=selectedId?this.annotations.findIndex(item=>item.id===selectedId):-1;return normalized.report;}
    anchorPointsFor(annotationId){return C.anchorPoints(this.annotations.find(item=>item.id===annotationId));}
    connectionFor(connectorId,endpoint){return C.connectionAt(this.annotations.find(item=>item.id===connectorId),endpoint);}
    connectEndpoint(connectorId,endpoint,targetId,anchor,commit=true){const result=C.connectEndpoint(this.annotations,connectorId,endpoint,targetId,anchor);if(!result.changed)return false;this.annotations=result.annotations;this.selectedIndex=this.annotations.findIndex(item=>item.id===connectorId);this.render();this.notifySelection();if(commit)this.callbacks.onCommit?.();return true;}
    disconnectEndpoint(connectorId,endpoint,commit=true){const result=C.disconnectEndpoint(this.annotations,connectorId,endpoint);if(!result.changed)return false;this.annotations=result.annotations;this.selectedIndex=this.annotations.findIndex(item=>item.id===connectorId);this.render();this.notifySelection();if(commit)this.callbacks.onCommit?.();return true;}
    reconnectEndpoint(connectorId,endpoint,targetId,anchor,commit=true){return this.connectEndpoint(connectorId,endpoint,targetId,anchor,commit);}
    snappingAllowed(event){return this.snappingEnabled&&event?.altKey!==true;}
    snapCandidateFor(point,event,excludeId=null,distance=C.SNAP_DISTANCE){return this.snappingAllowed(event)?C.snapCandidate(this.annotations,point,{distance,excludeId,screenScale:this.screenScale()}):null;}
    snapProbeFor(point,event,excludeId=null){return this.snappingAllowed(event)?C.snapProbe(this.annotations,point,{excludeId,screenScale:this.screenScale()}):{candidate:null,nearby:null};}
    previewForSnap(probe,mode){const{candidate,nearby}=probe;return candidate?{...candidate,mode,snapped:true}:nearby?{...nearby,anchor:null,nearestAnchor:nearby.anchor,mode,snapped:false}:null;}
    applyEndpointSnap(item,endpoint,point,event){
      const probe=this.snapProbeFor(point,event,item.id),candidate=probe.candidate;
      this.snapPreview=this.previewForSnap(probe,'connector');
      return C.mutateEndpoint(item,endpoint,{point:candidate?{x:candidate.x,y:candidate.y}:point,connection:candidate});
    }
    applyStepSnap(item,point,event){
      if(!this.snappingAllowed(event)){this.snapPreview=null;return C.applyStepCandidate(item,point,null);}
      const probe=this.snapProbeFor(point,event,item.id),candidate=probe.candidate;
      this.snapPreview=this.previewForSnap(probe,'step');
      return C.applyStepCandidate(item,point,candidate);
    }
    selectionHandles(item){return [...M.resizeHandles(item),...(G.isConnector(item)?G.grabPoints(item):[])];}
    hitSelectionHandle(item,point,radius=this.handleHitRadius()){return this.selectionHandles(item).find(handle=>Math.hypot(point.x-handle.x,point.y-handle.y)<=radius)||null;}
    interactionIndex(drag=this.drag){return drag?.annotationId?this.annotations.findIndex(item=>item.id===drag.annotationId):this.selectedIndex;}
    prepareForPointerDown(event){
      if(this.drag){
        const stalePointerId=this.activePointerId??this.drag.pointerId;
        this.finishInteraction({pointerId:stalePointerId},{useLastPoint:true});
      }
      if(this.interactions.active)this.interactions.handoff('pointer-handoff');
      this.draft=null;this.snapPreview=null;this.activeHandle=null;this.drawingStart=null;this.lastInteractionPoint=null;this.activePointerId=null;
      const selectedId=this.getSelectedAnnotation()?.id||null;
      if(this.tool==='select')this.reconcileConnections(selectedId);
      this.callbacks.onDiagnostic?.('interaction-handoff-idle',{pointerId:event?.pointerId,selectedId});
    }

    pointerDown(event) {
      if(!this.isReady()||!this.interactionEnabled){
        const reason=this.isReady()?'scene-loading':'image-not-ready';
        this.callbacks.onDiagnostic?.('pointer-start-blocked',{tool:this.tool,reason});
        this.callbacks.onNotReady?.(this.tool);
        return;
      }
      if (event.button !== 0) return;
      this.prepareForPointerDown(event);
      const point = this.boundedPoint(this.docPoint(event));
      const interactionId=++this.interactionSequence;
      this.activePointerId=event.pointerId;
      this.drawingStart=point;
      this.lastInteractionPoint=point;
      this.callbacks.onDiagnostic?.('pointer-start',{tool:this.tool,pointerId:event.pointerId,behavior:CanvasEngine.toolBehavior(this.tool)});
      if(this.tool==='text'){
        const existing=this.topHit(point,8,item=>item.type==='text');
        if(existing){this.selectedIndex=existing.index;this.notifySelection();this.resetInteractionState();this.callbacks.onTextEditRequest?.(M.deepClone(existing.item));this.render();return;}
      }
      const selected = this.annotations[this.selectedIndex];
      const selectedHandle = selected ? this.hitSelectionHandle(selected, point, this.handleHitRadius()) : null;
      if (selectedHandle && (this.tool==='select'||!OBSCURE_TOOLS.has(this.tool))) {
        try { this.canvas.setPointerCapture(event.pointerId); } catch { /* window-level release fallback remains active */ }
        this.activeHandle=selectedHandle.id;
         this.drag={action:'resize',handle:selectedHandle.id,start:point,original:M.deepClone(selected),annotationId:selected.id,interactionId,pointerId:event.pointerId,...(C.isConnector(selected)&&C.validEndpoint(selectedHandle.id)?{endpoint:selectedHandle.id,oppositeSnapshot:C.endpointSnapshot(selected,C.OPPOSITE_ENDPOINT[selectedHandle.id])}:{})};
         this.interactions.start('resize',{pointerId:event.pointerId,point,interactionId});
        this.canvas.style.cursor=selectedHandle.cursor;this.render();return;
      }
      if(this.tool==='step'&&selected?.type==='step'&&M.hitTest(selected,point,this.tool==='step'?2:8)){
        try{this.canvas.setPointerCapture(event.pointerId);}catch{}
         this.drag={action:'move',start:point,original:M.deepClone(selected),annotationId:selected.id,interactionId,pointerId:event.pointerId};
         this.interactions.start('move',{pointerId:event.pointerId,point,interactionId});
        this.canvas.style.cursor='move';this.render();return;
      }
      if(this.tool==='step'){
        const existing=[...this.annotations].map((item,index)=>({item,index})).reverse().find(entry=>entry.item.type==='step'&&M.hitTest(entry.item,point,4));
         if(existing){try{this.canvas.setPointerCapture(event.pointerId);}catch{}this.selectedIndex=existing.index;this.drag={action:'move',start:point,original:M.deepClone(existing.item),annotationId:existing.item.id,interactionId,pointerId:event.pointerId};this.interactions.start('move',{pointerId:event.pointerId,point,interactionId});this.canvas.style.cursor='move';this.notifySelection();this.render();return;}
      }
      if (this.tool === 'select') {
        const found = this.topHit(point,10);
        if(found)try { this.canvas.setPointerCapture(event.pointerId); } catch { /* window-level release fallback remains active */ }
        this.selectedIndex = found ? found.index : -1;
         this.drag = found ? { action: 'move', start: point, original: M.deepClone(found.item), annotationId:found.item.id, interactionId, pointerId:event.pointerId } : null;
         if(found)this.interactions.start('move',{pointerId:event.pointerId,point,interactionId});
        if(!found)this.resetInteractionState();
        this.notifySelection();
        this.render();
        return;
      }
      if (this.tool === 'text') {
        this.callbacks.onTextRequest?.(point, text => {
          const value=String(text||'').trim();if(!value)return false;
          const previousSelection=this.selectedIndex;
          const item={ id: this.newAnnotationId(), type: 'text', x: point.x, y: point.y, text:value, color: this.style.color, fontSize: this.style.fontSize, width: 0, annotationShadow:this.style.annotationShadow===true };
          this.annotations.push(item);this.annotationIds.add(item.id);this.selectedIndex=this.annotations.length-1;
          try{this.render();this.notifySelection();this.callbacks.onCommit?.();return true;}
          catch(error){this.annotations.pop();this.annotationIds.delete(item.id);this.selectedIndex=previousSelection;this.render();this.notifySelection();throw error;}
        });
        this.resetInteractionState();
        return;
      }
      if (this.tool === 'step') {
        const radius=Math.max(.5,this.style.stepSize/2);
        const number=this.nextStepNumber(this.annotations,this.stepCounter);
        const item={ id: this.newAnnotationId(), type: 'step', x: point.x, y: point.y, number, radius, color: this.style.color, fontSize: Math.max(1,radius*1.15), annotationShadow:this.style.annotationShadow===true, anchorConnection:null };
        try { this.canvas.setPointerCapture(event.pointerId); } catch { /* window-level release fallback remains active */ }
        this.draft=this.applyStepSnap(item,point,event);
        this.drag={action:'place-step',start:point,interactionId,pointerId:event.pointerId};
         this.interactions.start('place-step',{pointerId:event.pointerId,point,interactionId});
        this.render();
        return;
      }
      try { this.canvas.setPointerCapture(event.pointerId); } catch { /* window-level release fallback remains active */ }
      if (this.tool === 'pen') this.draft = { id: this.newAnnotationId(), type: 'pen', points: [point], color: this.style.color, width: this.style.width };
      else {
        this.draft = this.baseItem(this.tool, point);
        if(C.isConnector(this.draft))this.draft=this.applyEndpointSnap(this.draft,'start',point,event);
      }
      this.drag = { start: point, interactionId, pointerId:event.pointerId };
       this.interactions.start(this.tool==='crop'?'crop':'draw',{pointerId:event.pointerId,point,interactionId});
      this.render();
    }

    pointerMove(event) {
      if (!this.isReady()) return;
      const point = this.boundedPoint(this.docPoint(event));
      if (!this.drag) {
        const selected=this.annotations[this.selectedIndex];
        const handle=selected?this.hitSelectionHandle(selected,point,this.handleHitRadius()):null;
        this.canvas.style.cursor=handle?.cursor||(this.tool==='select'&&selected&&M.hitTest(selected,point,8)?'move':this.tool==='select'?'default':this.tool==='text'?'text':'crosshair');
        return;
      }
      if (event.pointerId!==undefined&&this.activePointerId!==null&&event.pointerId!==this.activePointerId) return;
      if (event.buttons===0) { this.finishInteraction(event,{useLastPoint:true}); return; }
       this.interactions.update({pointerId:event.pointerId,point});
      this.lastInteractionPoint=point;
      const activeIndex=this.interactionIndex();
      if (activeIndex >= 0 && this.drag.original && (this.drag.action==='resize'||this.drag.action==='move')) {
        if (this.drag.action === 'resize') {
          const endpointResize=C.isConnector(this.drag.original)&&C.validEndpoint(this.drag.handle);
          let resized=G.CONTROL_IDS.includes(this.drag.handle)?G.setControlPoint(this.drag.original,this.drag.handle,point):endpointResize?this.applyEndpointSnap(this.drag.original,this.drag.handle,point,event):M.resizeAnnotation(this.drag.original, this.drag.handle, point, 10);
          if(!endpointResize)this.snapPreview=null;
          this.annotations[activeIndex] = resized;
          if(this.drag.endpoint)C.assertEndpointPreserved(this.drag.original,resized,C.OPPOSITE_ENDPOINT[this.drag.endpoint]);
          else this.reconcileConnections(this.annotations[activeIndex]?.id || null);
          this.notifySelection();
        } else {
          const dx = point.x - this.drag.start.x, dy = point.y - this.drag.start.y;
          const original=C.isConnector(this.drag.original)?C.detachAllFromAnnotation(this.drag.original):C.isStep(this.drag.original)?C.detachStepFromAnnotation(this.drag.original):this.drag.original;
          const translated=M.translateAnnotation(original, dx, dy);
          this.annotations[activeIndex] = C.isStep(translated)?this.applyStepSnap(translated,{x:translated.x,y:translated.y},event):translated;
          if(!C.isStep(translated))this.snapPreview=null;
          this.reconcileConnections(this.annotations[activeIndex]?.id || null);
        }
      } else if (this.draft?.type === 'pen') {
        const last = this.draft.points[this.draft.points.length - 1];
        if (Math.hypot(point.x - last.x, point.y - last.y) > 1.5) this.draft.points.push(point);
      } else if (this.draft?.type==='step') {
        this.draft=this.applyStepSnap(this.draft,point,event);
      } else if (this.draft) {
        this.draft.x2 = point.x; this.draft.y2 = point.y;
        if(C.isConnector(this.draft))this.draft=this.applyEndpointSnap(this.draft,'end',point,event);
        else this.snapPreview=null;
        if (this.tool === 'crop') this.cropRect = M.normalizeRect(this.drag.start, point);
      }
      this.render();
    }

    pointerUp(event) {
      this.finishInteraction(event);
    }

    finishInteraction(event,options={}) {
      if (!this.drag) return false;
      const pointerId=event?.pointerId;
      if (this.activePointerId!==null&&pointerId!==undefined&&pointerId!==this.activePointerId) return false;
      const drag=this.drag,tool=this.tool,selectedIndex=this.interactionIndex(drag);let draft=this.draft;
      let finalPoint=this.lastInteractionPoint;
      if(!options.useLastPoint&&Number.isFinite(event?.clientX)&&Number.isFinite(event?.clientY))finalPoint=this.boundedPoint(this.docPoint(event));
      if(draft&&DRAG_DRAW_TOOLS.has(draft.type)&&finalPoint){
        draft.x2=finalPoint.x;draft.y2=finalPoint.y;
        if(C.isConnector(draft)){draft=this.applyEndpointSnap(draft,'end',finalPoint,event);this.draft=draft;}
      }
      if(draft?.type==='step'&&finalPoint){draft=this.applyStepSnap(draft,finalPoint,event);this.draft=draft;}
      if(drag.original&&drag.action==='move'&&selectedIndex>=0&&C.isStep(drag.original)&&finalPoint){
        const detached=C.detachStepFromAnnotation(drag.original),dx=finalPoint.x-drag.start.x,dy=finalPoint.y-drag.start.y,translated=M.translateAnnotation(detached,dx,dy);
        this.annotations[selectedIndex]=this.applyStepSnap(translated,{x:translated.x,y:translated.y},event);
      }
      if(drag.original&&drag.action==='resize'&&selectedIndex>=0&&finalPoint){
        if(C.isConnector(drag.original)&&C.validEndpoint(drag.handle)){
          this.annotations[selectedIndex]=this.applyEndpointSnap(drag.original,drag.handle,finalPoint,event);
          C.assertEndpointPreserved(drag.original,this.annotations[selectedIndex],C.OPPOSITE_ENDPOINT[drag.handle]);
        }
      }
      // Clear every interaction flag before callbacks/rendering can trigger another event.
       this.interactions.complete({pointerId});
       this.draft=null;this.drag=null;this.resetInteractionState();this.suppressCompatClickUntil=Date.now()+350;
      try { if (this.canvas.hasPointerCapture(pointerId)) this.canvas.releasePointerCapture(pointerId); } catch {}

      let committed=false,selectionChanged=false;
      if(drag.original&&(drag.action==='resize'||drag.action==='move')){
        committed=selectedIndex>=0&&drag.original&&JSON.stringify(drag.original)!==JSON.stringify(this.annotations[selectedIndex]);
      }else if(tool==='crop'){
        const rect=this.cropRect;this.callbacks.onCropChange?.(Boolean(rect&&rect.width>=4&&rect.height>=4));
      }else if(draft){
        const bounds=M.annotationBounds(draft),distance=draft.type==='pen'?0:Math.hypot((draft.x2||0)-(draft.x1||0),(draft.y2||0)-(draft.y1||0));
        const valid=draft.type==='pen'?draft.points.length>1:DRAG_DRAW_TOOLS.has(draft.type)?distance>=MIN_DRAG_DISTANCE:bounds.width+bounds.height>=5;
        if(valid){this.annotations.push(draft);this.annotationIds.add(draft.id);this.selectedIndex=this.annotations.length-1;if(draft.type==='step')this.stepCounter=Math.max(this.stepCounter,draft.number+1);committed=true;selectionChanged=true;}
      }
      if(this.tool==='select')this.canvas.style.cursor='default';
      this.render();
      if(selectionChanged||(committed&&drag.original&&drag.action==='resize'))this.notifySelection();
      if(committed)this.callbacks.onCommit?.();
      this.callbacks.onDiagnostic?.('pointer-end',{tool,committed,interaction:drag.action||'draw'});
      if(committed&&OBSCURE_TOOLS.has(draft?.type))this.callbacks.onDiagnostic?.('effect-commit',{tool:draft.type,annotationCount:this.annotations.length});
      return committed;
    }

    resetInteractionState(){this.activePointerId=null;this.activeHandle=null;this.drawingStart=null;this.lastInteractionPoint=null;this.snapPreview=null;}
     cancelActiveInteraction(reason='cancel'){
       const pointerId=this.activePointerId;
       try { if(pointerId!==null&&this.canvas.hasPointerCapture(pointerId))this.canvas.releasePointerCapture(pointerId); } catch {}
       this.interactions.cancel(reason,{pointerId,force:true});
       this.draft=null;this.drag=null;this.snapPreview=null;this.resetInteractionState();
       if(this.tool==='crop')this.cropRect=null;
       return true;
     }
    lostPointerCapture(event){
      if(!this.drag||event?.pointerId!==this.activePointerId)return;
      if(event?.buttons===0)return;
      this.finishInteraction(event,{useLastPoint:true});
    }
    mouseUpFallback(event){if(this.drag&&event.buttons===0)this.finishInteraction(event,{useLastPoint:true});}
    consumeCompatibilityClick(event){if(Date.now()<=this.suppressCompatClickUntil){event.preventDefault();event.stopImmediatePropagation?.();}}
    doubleClick(event){if(this.tool!=='select'||!this.isReady())return;const point=this.boundedPoint(this.docPoint(event)),found=this.topHit(point,8,item=>item.type==='text');if(!found)return;event.preventDefault?.();this.selectedIndex=found.index;this.notifySelection();this.callbacks.onTextEditRequest?.(M.deepClone(found.item));this.render();}

    pointerCancel(event) {
      if (!this.drag) return;
      if (this.drag.pointerId!==undefined&&event.pointerId!==undefined&&this.drag.pointerId!==event.pointerId) return;
      try { if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId); } catch {}
       this.cancelActiveInteraction('pointer-cancel');this.suppressCompatClickUntil=Date.now()+350;
      this.callbacks.onCropChange?.(false);this.render();
    }

    deleteSelected() {
      if (this.selectedIndex < 0) return false;
      const selected=this.annotations[this.selectedIndex];
      const result=C.removeAnnotation(this.annotations,selected.id);
      this.annotations=result.annotations;
      this.annotationIds=new Set(this.annotations.map(item=>item.id));
      this.selectedIndex = -1;
      this.notifySelection();
      this.callbacks.onCommit?.();
      this.render();
      return true;
    }

    cancelCrop() {
      if(this.drag||this.interactions.active)this.cancelActiveInteraction('crop-cancel');
      this.cropRect = null; this.draft = null; this.drag = null;
      this.callbacks.onCropChange?.(false);
      this.render();
    }

    async applyCrop() {
      if (!this.cropRect || this.cropRect.width < 4 || this.cropRect.height < 4) return false;
      const r = {
        x: clamp(this.cropRect.x, 0, this.space.logicalWidth - 1),
        y: clamp(this.cropRect.y, 0, this.space.logicalHeight - 1),
        width: clamp(this.cropRect.width, 1, this.space.logicalWidth - this.cropRect.x),
        height: clamp(this.cropRect.height, 1, this.space.logicalHeight - this.cropRect.y)
      };
      const source=S.logicalRectToBitmap(r,this.space);
      const temp = document.createElement('canvas');
      temp.width=Math.round(source.width);temp.height=Math.round(source.height);
      temp.getContext('2d').drawImage(this.image,source.x,source.y,source.width,source.height,0,0,temp.width,temp.height);
      this.baseDataUrl = temp.toDataURL('image/png');
      await this.loadBaseImage(this.baseDataUrl);
      this.space=S.createDocumentSpace(this.image.naturalWidth,this.image.naturalHeight,{logicalWidth:r.width,logicalHeight:r.height});
      this.annotations = this.annotations
        .filter(item => {
          const b = M.annotationBounds(item);
          return b.x + b.width >= r.x && b.y + b.height >= r.y && b.x <= r.x + r.width && b.y <= r.y + r.height;
        })
        .map(item => M.translateAnnotation(item, -r.x, -r.y));
      this.reconcileConnections(null);
      this.annotationIds=new Set(this.annotations.map(item=>item.id));
      this.cropRect = null; this.draft = null; this.selectedIndex = -1;
      this.callbacks.onCropChange?.(false);
      this.callbacks.onBaseChanged?.();
      this.render();
      this.notifySelection();
      this.callbacks.onCommit?.();
      return true;
    }

    drawAnnotation(item, ctx) {
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = item.color || '#ff3b5c';
      ctx.fillStyle = item.color || '#ff3b5c';
      ctx.lineWidth = item.width || 5;
      const ox = 0, oy = 0;
      const x1 = (item.x1 ?? 0) + ox, y1 = (item.y1 ?? 0) + oy, x2 = (item.x2 ?? 0) + ox, y2 = (item.y2 ?? 0) + oy;
      const annotationShadow=M.supportsAnnotationShadow(item)&&item.annotationShadow===true;
      ctx.shadowColor=annotationShadow?'rgba(0,0,0,.32)':'transparent';
      ctx.shadowBlur=annotationShadow?Math.max(4,(item.width||item.fontSize||6)*.8):0;
      ctx.shadowOffsetX=annotationShadow?2:0;ctx.shadowOffsetY=annotationShadow?3:0;
      if (item.type === 'pen') {
        if (item.points.length > 1) {
          ctx.beginPath(); ctx.moveTo(item.points[0].x + ox, item.points[0].y + oy);
          for (let i = 1; i < item.points.length; i++) ctx.lineTo(item.points[i].x + ox, item.points[i].y + oy);
          ctx.stroke();
        }
      } else if (CS.isConnector(item)) {
        const path=G.pathForConnector(item);
        this.drawConnector(ctx,path,item);
      } else if (item.type === 'rect' || item.type === 'ellipse') {
        const r = M.normalizeRect({ x: x1, y: y1 }, { x: x2, y: y2 });
        ctx.beginPath();
        if (item.type === 'rect') ctx.roundRect(r.x, r.y, r.width, r.height, Math.min(10, r.width / 5, r.height / 5));
        else ctx.ellipse(r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (item.type === 'text') {
        ctx.font = `600 ${item.fontSize}px Inter, -apple-system, sans-serif`;
        ctx.textBaseline = 'alphabetic';
        const lines = item.text.split('\n');
        const lineHeight = item.fontSize * 1.2;
        item.width = Math.max(...lines.map(line => ctx.measureText(line).width));
        lines.forEach((line, index) => ctx.fillText(line, item.x + ox, item.y + oy + index * lineHeight));
      } else if (item.type === 'step') {
        const x = item.x + ox, y = item.y + oy, r = item.radius || 16;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = this.contrastColor(item.color);
        ctx.font = `700 ${Math.round(r * 1.15)}px Inter, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(item.number), x, y + .5);
      } else if (item.type === 'redact') {
        const r = M.normalizeRect({ x: x1, y: y1 }, { x: x2, y: y2 });
        ctx.fillStyle = '#111217'; ctx.fillRect(r.x, r.y, r.width, r.height);
      } else if (item.type === 'blur' || item.type === 'pixelate') {
        const r = M.normalizeRect({ x: x1, y: y1 }, { x: x2, y: y2 });
        this.drawObscure(item, r, ctx);
      }
      ctx.restore();
    }

    drawObscure(item, rect, ctx) {
      const type=item.type,intensity=type==='blur'?item.blurRadius:item.pixelBlockSize;
      const bitmapRect=S.logicalRectToBitmap(rect,this.space);
      const plan = O.obscureRenderPlan(type, bitmapRect, 0, { width: this.image.naturalWidth, height: this.image.naturalHeight },intensity);
      if (!plan) return;
      const destination={x:plan.destination.x/this.space.scaleX,y:plan.destination.y/this.space.scaleY,width:plan.destination.width/this.space.scaleX,height:plan.destination.height/this.space.scaleY};
      ctx.save();
      ctx.beginPath();
      ctx.rect(destination.x,destination.y,destination.width,destination.height);
      ctx.clip();
      if (type === 'blur') {
        const source = document.createElement('canvas');
        source.width = plan.expandedSource.width;
        source.height = plan.expandedSource.height;
        source.getContext('2d').drawImage(
          this.image,
          plan.expandedSource.x, plan.expandedSource.y, plan.expandedSource.width, plan.expandedSource.height,
          0, 0, source.width, source.height
        );
        const filtered = document.createElement('canvas');
        filtered.width = source.width; filtered.height = source.height;
        const filteredContext = filtered.getContext('2d');
        filteredContext.filter = `blur(${plan.blurRadius}px)`;
        filteredContext.drawImage(source, 0, 0);
        filteredContext.filter = 'none';
        ctx.drawImage(
          filtered,
          plan.cropInExpanded.x, plan.cropInExpanded.y, plan.cropInExpanded.width, plan.cropInExpanded.height,
          destination.x,destination.y,destination.width,destination.height
        );
      } else {
        const small = document.createElement('canvas');
        small.width = plan.sampleSize.width; small.height = plan.sampleSize.height;
        small.getContext('2d').drawImage(
          this.image,
          plan.source.x, plan.source.y, plan.source.width, plan.source.height,
          0, 0, small.width, small.height
        );
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(small,0,0,small.width,small.height,destination.x,destination.y,destination.width,destination.height);
        ctx.imageSmoothingEnabled = true;
      }
      ctx.restore();
    }

    contrastColor(hex) {
      const clean = (hex || '#ffffff').replace('#', '');
      const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
      const n = parseInt(full, 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
      return (r * 299 + g * 587 + b * 114) / 1000 > 155 ? '#111217' : '#ffffff';
    }

    tracePath(ctx,path){ctx.moveTo(path.start.x,path.start.y);if(path.kind==='cubic'&&typeof ctx.bezierCurveTo==='function')ctx.bezierCurveTo(path.control1.x,path.control1.y,path.control2.x,path.control2.y,path.end.x,path.end.y);else if(path.kind==='cubic'){for(let i=1;i<=24;i++){const point=P.pointAt(path,i/24);ctx.lineTo(point.x,point.y);}}else ctx.lineTo(path.end.x,path.end.y);}

    reversePath(path){return path.kind==='cubic'?P.cubicPath(path.end,path.control2,path.control1,path.start):P.linearPath(path.end.x,path.end.y,path.start.x,path.start.y);}

    drawConnector(ctx,path,item){
      if(P.pathLength(path)<1)return;
      const width=item.width||5,pattern=CS.normalizeLinePattern(item.linePattern),heads=CS.normalizeArrowheads(item.arrowheads,item.type),style=A.normalizeArrowStyle(item.arrowStyle,item.arrowHead);
      const snappedStart=CS.hasStartArrow(heads)&&Boolean(item.connections?.start),snappedEnd=CS.hasEndArrow(heads)&&Boolean(item.connections?.end);
      ctx.save();ctx.setLineDash(CS.canvasDash(pattern,width));ctx.lineCap=(snappedStart||snappedEnd)?'butt':'round';ctx.beginPath();this.tracePath(ctx,path);ctx.stroke();ctx.setLineDash([]);
      if((snappedStart||snappedEnd)&&!snappedStart&&!CS.hasStartArrow(heads)){ctx.beginPath();ctx.ellipse(path.start.x,path.start.y,width/2,width/2,0,0,Math.PI*2);ctx.fill();}
      if((snappedStart||snappedEnd)&&!snappedEnd&&!CS.hasEndArrow(heads)){ctx.beginPath();ctx.ellipse(path.end.x,path.end.y,width/2,width/2,0,0,Math.PI*2);ctx.fill();}
      if(CS.hasStartArrow(heads)){let headPath=this.reversePath(path);if(snappedStart)headPath=A.insetPathEnd(headPath,A.snappedTipInset(width,style));this.drawArrowHead(ctx,headPath,width,style);}
      if(CS.hasEndArrow(heads)){let headPath=path;if(snappedEnd)headPath=A.insetPathEnd(headPath,A.snappedTipInset(width,style));this.drawArrowHead(ctx,headPath,width,style);}
      ctx.restore();
    }

    drawArrowHead(ctx,path,width,arrowStyle='modern'){
      const geometry=A.normalizeArrowStyle(arrowStyle)==='classic'?A.classicPathGeometry(path,width):A.modernPathGeometry(path,width);
      ctx.save();ctx.setLineDash([]);ctx.lineWidth=A.normalizeArrowStyle(arrowStyle)==='classic'?geometry.width:Math.max(3,geometry.width*1.08);ctx.lineCap=A.normalizeArrowStyle(arrowStyle)==='classic'?'butt':'round';ctx.lineJoin=A.normalizeArrowStyle(arrowStyle)==='classic'?'miter':'round';ctx.beginPath();ctx.moveTo(geometry.wing1.x,geometry.wing1.y);ctx.lineTo(geometry.x2,geometry.y2);ctx.lineTo(geometry.wing2.x,geometry.wing2.y);ctx.stroke();ctx.restore();
    }

    drawArrow(ctx, path, width, arrowStyle = 'modern') {
      if (P.pathLength(path) < 1) return;
      if (A.normalizeArrowStyle(arrowStyle) === 'classic') this.drawClassicArrow(ctx,path,width);
      else this.drawModernArrow(ctx,path,width);
    }

    drawClassicArrow(ctx, path, width) {
      const geometry=A.classicPathGeometry(path,width);
      ctx.save();
      ctx.lineWidth=geometry.width;
      ctx.lineCap='butt';
      ctx.lineJoin='miter';
      ctx.miterLimit=8;
      ctx.beginPath();this.tracePath(ctx,path);ctx.stroke();
      ctx.beginPath();ctx.moveTo(geometry.wing1.x,geometry.wing1.y);ctx.lineTo(geometry.x2,geometry.y2);ctx.lineTo(geometry.wing2.x,geometry.wing2.y);ctx.stroke();
      ctx.restore();
    }

    drawModernArrow(ctx, path, width) {
      const geometry=A.modernPathGeometry(path,width);
      ctx.save();
      ctx.lineCap='round';
      ctx.lineJoin='round';
      for(const segment of geometry.segments){
        ctx.lineWidth=Math.max(2.5,segment.width);
        ctx.beginPath();ctx.moveTo(segment.from.x,segment.from.y);ctx.lineTo(segment.to.x,segment.to.y);ctx.stroke();
      }
      ctx.lineWidth=Math.max(3,geometry.width*1.08);
      ctx.beginPath();ctx.moveTo(geometry.wing1.x,geometry.wing1.y);ctx.lineTo(geometry.x2,geometry.y2);ctx.lineTo(geometry.wing2.x,geometry.wing2.y);ctx.stroke();
      ctx.restore();
    }

    drawSelection(item, ctx) {
      const scale = this.visualScale();
      const b = M.annotationBounds(item), p = 7 * scale;
      const handles = this.selectionHandles(item);
      ctx.save(); ctx.setLineDash([5 * scale, 4 * scale]); ctx.lineWidth = 1.25 * scale; ctx.strokeStyle = '#8d79ff';
      if (CS.isConnector(item)) {
        const path=G.pathForConnector(item);
        ctx.beginPath();this.tracePath(ctx,path);ctx.stroke();
        if(path.kind==='cubic'){
          ctx.setLineDash([3*scale,4*scale]);ctx.strokeStyle='rgba(141,121,255,.58)';
          ctx.beginPath();ctx.moveTo(path.start.x,path.start.y);ctx.lineTo(path.control1.x,path.control1.y);ctx.moveTo(path.end.x,path.end.y);ctx.lineTo(path.control2.x,path.control2.y);ctx.stroke();
        }
      } else {
        ctx.strokeRect(b.x-p,b.y-p,Math.max(1,b.width+p*2),Math.max(1,b.height+p*2));
      }
      ctx.setLineDash([]);
      if (handles.length) {
        handles.forEach(handle => {
          ctx.beginPath();
          const control=G.CONTROL_IDS.includes(handle.id),radius=(control?5.5:6)*scale;
          ctx.arc(handle.x,handle.y,radius,0,Math.PI*2);
          ctx.fillStyle = control?(handle.automatic?'#d9d2ff':'#ffffff'):'#ffffff'; ctx.fill();
          ctx.lineWidth = 2 * scale; ctx.strokeStyle = control?'#9d8cff':'#765cff'; ctx.stroke();
        });
      } else {
        ctx.fillStyle = '#fff';
        [[b.x-p,b.y-p],[b.x+b.width+p,b.y-p],[b.x-p,b.y+b.height+p],[b.x+b.width+p,b.y+b.height+p]].forEach(([x,y])=>{ctx.beginPath();ctx.arc(x,y,3.5*scale,0,Math.PI*2);ctx.fill();});
      }
      ctx.restore();
    }

    drawSnapAnchors(preview,ctx){
      const target=this.annotations.find(item=>item.id===preview.targetId);
      if(!target)return;
      const scale=this.visualScale();
      ctx.save();ctx.shadowColor='rgba(0,0,0,.32)';ctx.shadowBlur=4*scale;
      for(const anchor of C.anchorPoints(target)){
        const active=anchor.id===preview.anchor;
        const nearest=!active&&preview.nearestAnchor===anchor.id;
        if(active){ctx.beginPath();ctx.arc(anchor.x,anchor.y,10*scale,0,Math.PI*2);ctx.fillStyle='rgba(118,92,255,.18)';ctx.fill();}
        ctx.beginPath();ctx.arc(anchor.x,anchor.y,(active?6:3.5)*scale,0,Math.PI*2);
        ctx.fillStyle=active?'#765cff':nearest?'rgba(205,198,255,.94)':'rgba(255,255,255,.88)';ctx.fill();
        ctx.lineWidth=(active?2.4:nearest?1.8:1.35)*scale;ctx.strokeStyle=active?'#ffffff':'#765cff';ctx.stroke();
      }
      ctx.restore();
    }

    drawCropOverlay(rect, ctx) {
      const r = {x:rect.x,y:rect.y,width:rect.width,height:rect.height};
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath();
      ctx.rect(0,0,this.space.logicalWidth,this.space.logicalHeight);
      ctx.rect(r.x, r.y, r.width, r.height); ctx.fill('evenodd');
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.setLineDash([7,5]); ctx.strokeRect(r.x, r.y, r.width, r.height);
      ctx.setLineDash([]); ctx.fillStyle = 'rgba(15,17,23,.85)';
      const label = `${Math.round(r.width)} × ${Math.round(r.height)}`; ctx.font = '12px sans-serif';
      const tw=ctx.measureText(label).width+14;ctx.fillRect(r.x,Math.max(0,r.y-25),tw,21);ctx.fillStyle='#fff';ctx.fillText(label,r.x+7,Math.max(14,r.y-10));
      ctx.restore();
    }

    exportDataUrl(format = 'png', quality = .92) {
      this.render(true);
      let outputCanvas = this.canvas;
      if (format === 'jpeg') {
        const flat = document.createElement('canvas'); flat.width = this.canvas.width; flat.height = this.canvas.height;
        const fctx = flat.getContext('2d'); fctx.fillStyle = '#fff'; fctx.fillRect(0, 0, flat.width, flat.height); fctx.drawImage(this.canvas, 0, 0); outputCanvas = flat;
      }
      const data = outputCanvas.toDataURL(format === 'jpeg' ? 'image/jpeg' : 'image/png', quality);
      this.render(false);
      return data;
    }

    async exportPngBytes() {
      if (!this.image) throw new Error('Er is geen screenshot om te kopiëren.');
      this.render(true);
      try {
        const blob = await new Promise((resolve, reject) => {
          this.canvas.toBlob(result => result ? resolve(result) : reject(new Error('De geannoteerde screenshot kon niet als PNG worden gerenderd.')), 'image/png');
        });
        const buffer = await blob.arrayBuffer();
        if (!buffer.byteLength) throw new Error('De gerenderde PNG is leeg.');
        return new Uint8Array(buffer);
      } finally {
        this.render(false);
      }
    }
  }

  window.CanvasEngine = CanvasEngine;
})();
