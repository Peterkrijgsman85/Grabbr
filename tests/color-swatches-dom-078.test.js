const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {spawnSync}=require('node:child_process');

const root=path.join(__dirname,'..');
const expected=new Map([
  ['#ff3b5c','rgb(255, 59, 92)'],
  ['#ffb020','rgb(255, 176, 32)'],
  ['#45d483','rgb(69, 212, 131)'],
  ['#35a7ff','rgb(53, 167, 255)'],
  ['#765cff','rgb(118, 92, 255)']
]);

function realBrowserResult(t){
  const run=spawnSync('python3',[path.join(__dirname,'color-swatches-browser-check.py'),root],{encoding:'utf8',env:{...process.env}});
  if(run.status===77){t.skip('Een echte Chromium/Playwright-renderer is in deze lokale omgeving niet beschikbaar.');return null;}
  assert.equal(run.status,0,run.stderr||run.stdout);return JSON.parse(run.stdout);
}

test('echte renderer geeft alle vijf standaard swatches een zichtbare volledige achtergrond',t=>{
  const result=realBrowserResult(t);if(!result)return;
  assert.equal(result.standard.length,5);
  for(const swatch of result.standard){assert.equal(swatch.backgroundColor,expected.get(swatch.color),swatch.color);assert.equal(swatch.backgroundImage,'none');assert.equal(swatch.customProperty,swatch.color);assert.notEqual(swatch.backgroundColor,'rgba(0, 0, 0, 0)');}
});

test('echte renderer vult persoonlijke preset via dezelfde CSSOM-route en markeert paars actief',t=>{
  const result=realBrowserResult(t);if(!result)return;
  assert.equal(result.personal.length,1);assert.equal(result.personal[0].color,'#123456');assert.equal(result.personal[0].backgroundColor,'rgb(18, 52, 86)');assert.equal(result.personal[0].backgroundImage,'none');
  const purple=result.standard.find(swatch=>swatch.color==='#765cff');assert.equal(purple.active,true);assert.notEqual(purple.boxShadow,'none');assert.notEqual(purple.borderColor,'rgba(0, 0, 0, 0)');
  assert.equal(result.darkActive.borderColor,'rgb(255, 255, 255)');
  assert.equal(result.lightActive.borderColor,'rgb(17, 19, 26)');
});

test('echte renderer houdt plus en min compact en gelijk uitgelijnd',t=>{
  const result=realBrowserResult(t);if(!result)return;
  assert.equal(result.plus.width,'28px');assert.equal(result.plus.height,'28px');assert.equal(result.minus.width,'28px');assert.equal(result.minus.height,'28px');
});
