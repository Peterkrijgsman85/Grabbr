'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Connections = require('../src/connection-model.js');
const Model = require('../src/model.js');
const Types = require('../src/annotation-types.js');
const Obscure = require('../src/obscure-render.js');
const Coordinates = require('../src/coordinate-space.js');
const Ids = require('../src/annotation-ids.js');
const ArrowStyle = require('../src/arrow-style.js');
const { migrateSettings, DEFAULT_SETTINGS } = require('../src/settings-schema.js');

const root = path.join(__dirname, '..');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';

function frame(id, x1, y1, x2, y2, extra = {}) {
  return { id, type: 'rect', x1, y1, x2, y2, color: '#45d483', width: 4, ...extra };
}

function harness() {
  const handlers = {};
  const windowHandlers = {};
  const calls = { arcs: [], fills: [], strokes: [] };
  const ctx = new Proxy({
    measureText: text => ({ width: String(text).length * 10 }),
    roundRect() {}, ellipse() {}, setLineDash() {},
    arc(x, y, radius) { calls.arcs.push({ x, y, radius }); },
    fill() { calls.fills.push(this.fillStyle); },
    stroke() { calls.strokes.push(this.strokeStyle); }
  }, { get: (target, key) => key in target ? target[key] : (() => {}) });
  global.window = {
    GrabbrModel: Model,
    GrabbrObscureRender: Obscure,
    GrabbrCoordinateSpace: Coordinates,
    GrabbrAnnotationIds: Ids,
    GrabbrArrowStyle: ArrowStyle,
    GrabbrConnectionModel: Connections,
    GrabbrAnnotationTypes: Types,
    addEventListener: (name, handler) => { windowHandlers[name] = handler; }
  };
  delete require.cache[require.resolve('../src/canvas-engine.js')];
  require('../src/canvas-engine.js');
  const captured = new Set();
  const canvas = {
    style: {}, width: 400, height: 300,
    addEventListener: (name, handler) => { handlers[name] = handler; },
    getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
    setPointerCapture: id => captured.add(id),
    hasPointerCapture: id => captured.has(id),
    releasePointerCapture: id => captured.delete(id)
  };
  const commits = [];
  const engine = new window.CanvasEngine(canvas, { onCommit: () => commits.push(engine.scene()) });
  engine.image = { naturalWidth: 400, naturalHeight: 300 };
  engine.sourceImage = engine.image;
  engine.imageReady = true;
  engine.space = Coordinates.createDocumentSpace(400, 300);
  engine.baseDataUrl = PNG;
  engine.originalDataUrl = PNG;
  engine.shadow.enabled = false;
  const event = (x, y, id = 1, buttons = 1, altKey = false) => ({ button: 0, buttons, pointerId: id, clientX: x, clientY: y, altKey, preventDefault() {}, stopImmediatePropagation() {} });
  return { engine, handlers, windowHandlers, calls, commits, event };
}

test('standaard snapafstand is 30 pixels en alleen zichtbare kaders zijn geschikt', () => {
  assert.equal(Connections.SNAP_DISTANCE, 30);
  const annotations = [
    frame('visible', 20, 20, 120, 100),
    frame('hidden', 200, 20, 300, 100, { hidden: true }),
    { id: 'ellipse', type: 'ellipse', x1: 20, y1: 150, x2: 120, y2: 230 }
  ];
  assert.deepEqual(Connections.snapCandidate(annotations, { x: 62, y: 20 }), { targetId: 'visible', anchor: 'n', x: 70, y: 20, distance: 8 });
  assert.equal(Connections.snapCandidate(annotations, { x: 70, y: 50 }).distance, 30);
  assert.equal(Connections.snapCandidate(annotations, { x: 70, y: 50.01 }), null);
  assert.equal(Connections.snapCandidate(annotations, { x: 250, y: 20 }), null);
  const ellipseCandidate=Connections.snapCandidate(annotations,{x:70,y:150});
  assert.deepEqual(ellipseCandidate,{targetId:'ellipse',anchor:'n',x:70,y:150,distance:0,targetType:'ellipse',normal:{x:0,y:-1}});
});

test('overlappende kaders kiezen bij gelijke afstand voorspelbaar het bovenste kader', () => {
  const annotations = [frame('bottom', 10, 10, 110, 90), frame('top', 10, 10, 110, 90)];
  assert.deepEqual(Connections.snapCandidate(annotations, { x: 60, y: 10 }), { targetId: 'top', anchor: 'n', x: 60, y: 10, distance: 0 });
  assert.deepEqual(Connections.snapCandidate(annotations, { x: 60, y: 10 }, { excludeId: 'top' }), { targetId: 'bottom', anchor: 'n', x: 60, y: 10, distance: 0 });
});

test('candidate zet het eindpunt exact vast en behoudt de andere verbinding', () => {
  const line = { id: 'line', type: 'line', x1: 1, y1: 2, x2: 3, y2: 4, connections: { start: { targetId: 'old', anchor: 'e' }, end: null } };
  const snapped = Connections.applyEndpointCandidate(line, 'end', { targetId: 'new', anchor: 'w', x: 80, y: 60 });
  assert.deepEqual(snapped.connections, { start: { targetId: 'old', anchor: 'e' }, end: { targetId: 'new', anchor: 'w' } });
  assert.deepEqual({ x2: snapped.x2, y2: snapped.y2 }, { x2: 80, y2: 60 });
  const free = Connections.applyEndpointCandidate(snapped, 'end', null);
  assert.equal(free.connections.end, null);
  assert.deepEqual({ x2: free.x2, y2: free.y2 }, { x2: 80, y2: 60 });
});

test('nieuwe lijn snapt begin en einde, toont contextankers tijdens drag en commit exact eenmaal', () => {
  const h = harness();
  h.engine.annotations = [frame('frame-a', 40, 40, 140, 120)];
  h.engine.annotationIds = new Set(['frame-a']);
  h.engine.setTool('line');
  h.handlers.pointerdown(h.event(94, 43, 1, 1));
  assert.deepEqual(h.engine.draft.connections.start, { targetId: 'frame-a', anchor: 'n' });
  assert.deepEqual({ x1: h.engine.draft.x1, y1: h.engine.draft.y1 }, { x1: 90, y1: 40 });
  h.handlers.pointermove(h.event(143, 82, 1, 1));
  assert.deepEqual(h.engine.snapPreview, { targetId: 'frame-a', anchor: 'e', x: 140, y: 80, distance: Math.hypot(3, 2), mode:'connector', snapped:true });
  assert.equal(h.calls.arcs.length >= 8, true);
  h.handlers.pointerup(h.event(143, 82, 1, 0));
  const line = h.engine.annotations.find(item => item.type === 'line');
  assert.deepEqual(line.connections, { start: { targetId: 'frame-a', anchor: 'n' }, end: { targetId: 'frame-a', anchor: 'e' } });
  assert.deepEqual({ x1: line.x1, y1: line.y1, x2: line.x2, y2: line.y2 }, { x1: 90, y1: 40, x2: 140, y2: 80 });
  assert.equal(h.engine.snapPreview, null);
  assert.equal(h.commits.length, 1);
});

test('Option/Alt en de editorinstelling schakelen snapping tijdelijk respectievelijk blijvend uit', () => {
  const h = harness();
  h.engine.annotations = [frame('frame-a', 40, 40, 140, 120)];
  h.engine.annotationIds = new Set(['frame-a']);
  h.engine.setTool('arrow');
  h.handlers.pointerdown(h.event(94, 43, 1, 1, true));
  h.handlers.pointermove(h.event(143, 82, 1, 1, true));
  h.handlers.pointerup(h.event(143, 82, 1, 0, true));
  let arrow = h.engine.annotations.find(item => item.type === 'arrow');
  assert.deepEqual(arrow.connections, { start: null, end: null });
  assert.deepEqual({ x1: arrow.x1, y1: arrow.y1, x2: arrow.x2, y2: arrow.y2 }, { x1: 94, y1: 43, x2: 143, y2: 82 });

  h.engine.configureDefaults({ snapping: false });
  h.engine.selectedIndex = -1;
  h.handlers.pointerdown(h.event(90, 40, 2, 1));
  h.handlers.pointermove(h.event(140, 80, 2, 1));
  h.handlers.pointerup(h.event(140, 80, 2, 0));
  arrow = h.engine.annotations.at(-1);
  assert.deepEqual(arrow.connections, { start: null, end: null });
  assert.equal(h.engine.snapPreview, null);
});

test('endpoint buiten de snapzone maakt los en kan daarna aan ander kader opnieuw verbinden', () => {
  const h = harness();
  h.engine.annotations = [
    frame('a', 20, 20, 100, 100),
    frame('b', 220, 140, 320, 240),
    { id: 'line', type: 'line', x1: 100, y1: 60, x2: 220, y2: 190, width: 5, color: '#fff', connections: { start: { targetId: 'a', anchor: 'e' }, end: { targetId: 'b', anchor: 'w' } } }
  ];
  h.engine.annotationIds = new Set(h.engine.annotations.map(item => item.id));
  h.engine.selectedIndex = 2;
  h.engine.setTool('select');

  h.handlers.pointerdown(h.event(100, 60, 1, 1));
  h.handlers.pointermove(h.event(160, 30, 1, 1));
  h.handlers.pointerup(h.event(160, 30, 1, 0));
  let line = h.engine.annotations.find(item => item.id === 'line');
  assert.equal(line.connections.start, null);
  assert.deepEqual({ x: line.x1, y: line.y1 }, { x: 160, y: 30 });
  assert.deepEqual(line.connections.end, { targetId: 'b', anchor: 'w' });

  h.handlers.pointerdown(h.event(160, 30, 2, 1));
  h.handlers.pointermove(h.event(270, 137, 2, 1));
  h.handlers.pointerup(h.event(270, 137, 2, 0));
  line = h.engine.annotations.find(item => item.id === 'line');
  assert.deepEqual(line.connections.start, { targetId: 'b', anchor: 'n' });
  assert.deepEqual({ x: line.x1, y: line.y1 }, { x: 270, y: 140 });
});

test('ankerfeedback wordt niet in export getekend', () => {
  const h = harness();
  h.engine.annotations = [frame('a', 40, 40, 140, 120)];
  h.engine.snapPreview = { targetId: 'a', anchor: 'n', x: 90, y: 40, distance: 0 };
  let feedbackCalls = 0;
  const original = h.engine.drawSnapAnchors.bind(h.engine);
  h.engine.drawSnapAnchors = (...args) => { feedbackCalls++; return original(...args); };
  h.engine.render(false);
  assert.equal(feedbackCalls, 1);
  h.engine.render(true);
  assert.equal(feedbackCalls, 1);
});

test('snapping-instelling migreert standaard AAN en DOM/renderer bewaren beide waarden', () => {
  assert.equal(DEFAULT_SETTINGS.editor.snapping, true);
  assert.equal(migrateSettings({}).editor.snapping, true);
  assert.equal(migrateSettings({ editor: { snapping: false } }).editor.snapping, false);
  const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
  const renderer = fs.readFileSync(path.join(root, 'src/renderer.js'), 'utf8');
  assert.match(html, /id="snappingEnabled" type="checkbox" checked/);
  assert.match(html, /Option \(macOS\) of Alt \(Windows\)/);
  assert.match(renderer, /\.checked=editingEditor\.snapping!==false/);
  assert.match(renderer, /snapping:\$\('#snappingEnabled'\)\.checked/);
});
