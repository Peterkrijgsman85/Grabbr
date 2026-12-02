const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const renderer=fs.readFileSync(path.join(__dirname,'..','src/renderer.js'),'utf8');

test('Recente screenshots worden tijdens init geladen, vóór een eerste nieuwe screenshot',()=>{
  const init=renderer.slice(renderer.indexOf('async function init()'),renderer.indexOf('function bindUI'));
  assert.match(init,/await loadHistory\(\)/);
  assert.ok(init.indexOf('await loadHistory()')<init.indexOf("if (readyPayload || windowMode === 'annotation')"));
});