const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..');

let cachedMatrix=null,cachedSkip=false;
function browserMatrix(t){if(cachedSkip){t.skip('Een echte Chromium/Playwright-renderer is niet beschikbaar.');return null;}if(cachedMatrix)return cachedMatrix;const run=spawnSync('python3',[path.join(__dirname,'inspector-controls-browser-check.py'),root],{encoding:'utf8',env:{...process.env},maxBuffer:5*1024*1024});if(run.status===77){cachedSkip=true;t.skip('Een echte Chromium/Playwright-renderer is niet beschikbaar.');return null;}assert.equal(run.status,0,run.stderr||run.stdout);cachedMatrix=JSON.parse(run.stdout);return cachedMatrix;}
const visibleKeys=profile=>Object.entries(profile).filter(([,state])=>state.visible).map(([key])=>key).sort();

test('echte renderer toont per actieve tekentool uitsluitend relevante default-controls',t=>{const result=browserMatrix(t);if(!result)return;const expected={select:[],arrow:['annotationShadow','arrowStyle','arrowheads','color','connectionStyle','linePattern','strokeWidth'],line:['annotationShadow','arrowStyle','arrowheads','color','connectionStyle','linePattern','strokeWidth'],rect:['annotationShadow','color','strokeWidth'],ellipse:['annotationShadow','color','strokeWidth'],pen:['color','strokeWidth'],text:['annotationShadow','color','fontSize'],step:['annotationShadow','color','stepSize'],blur:['blurRadius'],pixelate:['pixelBlockSize'],redact:[],crop:[]};for(const[type,keys]of Object.entries(expected))assert.deepEqual(visibleKeys(result.active[type]),keys.sort(),type);});

test('echte renderer toont per geselecteerd annotatietype uitsluitend relevante properties en disabled hidden controls',t=>{const result=browserMatrix(t);if(!result)return;for(const[type,profile]of Object.entries(result.selected)){for(const[key,state]of Object.entries(profile)){assert.equal(state.visible,!state.allDisabled,`${type}/${key}`);assert.equal(state.ariaHidden,String(!state.visible),`${type}/${key} aria`);}}assert.deepEqual(visibleKeys(result.selected.arrow),['annotationShadow','arrowStyle','arrowheads','color','connectionStyle','linePattern','strokeWidth']);assert.deepEqual(visibleKeys(result.selected.blur),['blurRadius']);assert.deepEqual(visibleKeys(result.selected.pixelate),['pixelBlockSize']);});

test('toolwisseling verwijdert geselecteerde pijlproperties en reopen laat geen stale controls achter',t=>{const result=browserMatrix(t);if(!result)return;assert.deepEqual(visibleKeys(result.switched),['blurRadius']);assert.deepEqual(visibleKeys(result.reopened),[]);});
