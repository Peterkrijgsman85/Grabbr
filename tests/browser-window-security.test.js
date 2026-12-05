const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { isTrustedLocalUrl, installBrowserWindowSecurity } = require('../src/browser-window-security.js');

const allowedRoot = path.join(__dirname, '..', 'src');

test('alleen lokale bestanden binnen expliciet toegestane appmappen zijn vertrouwd', () => {
  const inside = new URL(`file://${path.join(allowedRoot, 'index.html')}`).href;
  const outside = new URL(`file://${path.join(__dirname, 'fixture.html')}`).href;
  assert.equal(isTrustedLocalUrl(inside, [allowedRoot]), true);
  assert.equal(isTrustedLocalUrl(`${inside}?mode=settings#about`, [allowedRoot]), true);
  assert.equal(isTrustedLocalUrl(outside, [allowedRoot]), false);
  assert.equal(isTrustedLocalUrl('https://github.com/Peterkrijgsman85/Grabbr', [allowedRoot]), false);
  assert.equal(isTrustedLocalUrl('javascript:alert(1)', [allowedRoot]), false);
});

test('ieder BrowserWindow blokkeert popups, externe navigatie en redirects', () => {
  const listeners = new Map();
  let openHandler;
  const win = { webContents:{
    setWindowOpenHandler(handler){ openHandler = handler; },
    on(name, handler){ listeners.set(name, handler); }
  }};
  const blocked = [];
  installBrowserWindowSecurity(win, { allowedRoots:[allowedRoot], onBlocked:event => blocked.push(event) });
  assert.deepEqual(openHandler({ url:'https://example.com' }), { action:'deny' });
  for (const name of ['will-navigate','will-redirect']) {
    let prevented = false;
    listeners.get(name)({ preventDefault(){ prevented = true; } }, 'https://example.com');
    assert.equal(prevented, true, `${name} moet externe content blokkeren`);
  }
  let localPrevented = false;
  listeners.get('will-navigate')({ preventDefault(){ localPrevented = true; } }, new URL(`file://${path.join(allowedRoot, 'index.html')}`).href);
  assert.equal(localPrevented, false);
  assert.deepEqual(blocked.map(item => item.kind), ['window-open','navigation','redirect']);
});
