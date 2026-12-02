const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'src/styles.css'),'utf8');
const renderer=fs.readFileSync(path.join(root,'src/renderer.js'),'utf8');

const standard=html.slice(html.indexOf('id="standardColorPalette"'),html.indexOf('</div></div>',html.indexOf('id="standardColorPalette"')));

test('alle vijf standaardbolletjes krijgen expliciet hun volledige vulkleur',()=>{
  for(const color of ['#ff3b5c','#ffb020','#45d483','#35a7ff','#765cff']){assert.match(standard,new RegExp(`data-color="${color}"`));assert.ok(css.includes(`#standardColorPalette button[data-color="${color}"]{--swatch-color:${color}}`));}
  assert.doesNotMatch(standard,/style="/);
  assert.match(css,/background-color:var\(--swatch-color\)!important/);
  assert.match(css,/background-image:none!important/);
  assert.match(renderer,/initializeStandardColorSwatches\(\)/);
  assert.match(renderer,/button\.style\.setProperty\('--swatch-color',button\.dataset\.color\)/);
  assert.match(renderer,/style\.setProperty\('--swatch-color',color\)/);
});

test('actieve en focusindicatie hebben contrasttokens voor dark en light themes',()=>{
  assert.match(css,/--swatch-active-ring:#fff/);assert.match(css,/:root\[data-theme="light"\]/);assert.match(css,/@media\(prefers-color-scheme:light\)/);assert.match(css,/--swatch-active-ring:#11131a/);
  assert.match(css,/\.compact-palette button\.active\{[^}]*border-color:var\(--swatch-active-ring\)[^}]*box-shadow:/);
  assert.match(css,/\.compact-palette button:focus-visible\{[^}]*outline:2px solid var\(--swatch-focus-ring\)/);
  assert.match(standard,/data-color="#765cff"[^>]*class="active"/);
});

test('plus en min zijn compacte uitgelijnde 28px controls en blijven toegankelijk',()=>{
  assert.match(css,/\.color-preset-editor #customColor,\.color-preset-editor button\{width:28px;height:28px;min-width:28px;flex:0 0 28px\}/);
  assert.match(css,/\.color-preset-editor button\{[^}]*place-items:center[^}]*padding:0[^}]*font-size:15px/);
  assert.match(html,/id="saveColorPreset"[^>]*aria-label="Persoonlijke kleur toevoegen"/);
  assert.match(html,/id="deleteColorPreset"[^>]*aria-label="Geselecteerde persoonlijke kleur verwijderen"/);
  assert.match(renderer,/setAttribute\('aria-label',\$\('#saveColorPreset'\)\.title\)/);
});

test('twee kleurgroepen blijven rustig en responsief zonder presetgedrag te wijzigen',()=>{
  assert.match(css,/\.color-groups\{display:grid;gap:9px;min-width:0\}/);
  assert.match(css,/\.color-preset-editor\{display:flex;flex-wrap:wrap;gap:6px;align-items:center\}/);
  assert.match(css,/\.compact-palette\{min-height:24px;gap:7px;align-items:center\}/);
  assert.match(html,/Standaard/);assert.match(html,/Persoonlijk/);
  assert.doesNotMatch(css,/grid-template-columns:32px 1fr 1fr/);
});
