const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const pathModule = require('node:path');
const { linearPath, pointAt, vector } = require('../src/path-geometry.js');
const { modernGeometry, classicGeometry } = require('../src/arrow-style.js');

test('lineair padcontract centraliseert eindpunten, vector en interpolatie', () => {
  const path = linearPath(10, 20, 110, 70);
  assert.deepEqual(path, { kind:'linear', start:{ x:10, y:20 }, end:{ x:110, y:70 } });
  assert.deepEqual(pointAt(path, 0.5), { x:60, y:45 });
  assert.equal(vector(path).length, Math.hypot(100, 50));
  assert.deepEqual(pointAt(path, -1), path.start);
  assert.deepEqual(pointAt(path, 2), path.end);
});

test('browser laadt het padcontract vóór de bestaande pijlmodule', () => {
  const html = fs.readFileSync(pathModule.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  assert.ok(html.indexOf('path-geometry.js') < html.indexOf('arrow-style.js'));
});

test('bestaande pijlen blijven lineair en behouden hun publieke geometrie', () => {
  for (const geometry of [classicGeometry(0, 0, 200, 20, 6), modernGeometry(0, 0, 200, 20, 6)]) {
    assert.equal(geometry.path.kind, 'linear');
    assert.deepEqual(geometry.path.start, { x:0, y:0 });
    assert.deepEqual(geometry.path.end, { x:200, y:20 });
    assert.ok(geometry.headLength > 0);
    assert.ok(Number.isFinite(geometry.wing1.x));
  }
});

test('0.7.10 activeert bewust geen Bézier-controlpoints', () => {
  const path = linearPath(0, 0, 10, 10);
  assert.equal('control1' in path, false);
  assert.equal('control2' in path, false);
  assert.throws(() => pointAt({ kind:'bezier' }, 0.5), /Alleen lineaire paden/);
});
