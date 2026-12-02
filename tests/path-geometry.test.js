const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const pathModule = require('node:path');
const { linearPath, cubicPath, pointAt, tangentAt, vector, distanceToPath, pathBounds } = require('../src/path-geometry.js');
const { modernGeometry, classicGeometry, modernPathGeometry, classicPathGeometry } = require('../src/arrow-style.js');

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

test('cubic Bézier-pad ondersteunt interpolatie, bounds, hit-testing en eindtangent', () => {
  const path = cubicPath({x:0,y:0},{x:50,y:100},{x:150,y:-100},{x:200,y:0});
  assert.deepEqual(pointAt(path,0),{x:0,y:0});
  assert.deepEqual(pointAt(path,1),{x:200,y:0});
  assert.ok(pathBounds(path).height>0);
  assert.ok(distanceToPath(path,pointAt(path,.5))<1e-6);
  assert.ok(Math.abs(tangentAt(path,1).angle-Math.atan2(100,50))<1e-9);
  for(const geometry of [classicPathGeometry(path,6),modernPathGeometry(path,6)]){
    assert.equal(geometry.path.kind,'cubic');
    assert.equal(geometry.angle,tangentAt(path,1).angle);
    assert.ok(Number.isFinite(geometry.wing1.x));
  }
});
