(function (root, factory) {
  const paths = typeof module === 'object' && module.exports
    ? require('./path-geometry.js')
    : root.GrabbrPathGeometry;
  const styles = typeof module === 'object' && module.exports
    ? require('./connector-style.js')
    : root.GrabbrConnectorStyle;
  const api = factory(paths, styles);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrConnectorGeometry = api;
})(typeof self !== 'undefined' ? self : this, function (Paths, Styles) {
  'use strict';

  const CONNECTION_STYLES = Object.freeze(['straight', 'curved', 'auto']);
  const CONTROL_IDS = Object.freeze(['control1', 'control2']);
  const EPSILON = 1e-9;
  const clone = value => JSON.parse(JSON.stringify(value));
  const finite = value => Number.isFinite(Number(value));
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function isConnector(value) {
    return Styles.isConnector(value);
  }

  function normalizeConnectionStyle(value, fallback = 'straight') {
    return CONNECTION_STYLES.includes(value) ? value : (CONNECTION_STYLES.includes(fallback) ? fallback : 'straight');
  }

  function endpoint(item, id) {
    if (!item || (id !== 'start' && id !== 'end')) return null;
    const x = Number(id === 'start' ? item.x1 : item.x2);
    const y = Number(id === 'start' ? item.y1 : item.y2);
    return finite(x) && finite(y) ? { x, y } : null;
  }

  function anchorNormal(anchor, toward = null) {
    const cardinal = { n:{x:0,y:-1}, e:{x:1,y:0}, s:{x:0,y:1}, w:{x:-1,y:0} };
    if (cardinal[anchor]) return cardinal[anchor];
    const choices = ({ ne:['n','e'], se:['s','e'], sw:['s','w'], nw:['n','w'] })[anchor];
    if (!choices) return null;
    const vector = toward && finite(toward.x) && finite(toward.y) ? toward : {x:1,y:0};
    return choices.map(id=>cardinal[id]).sort((a,b)=>(b.x*vector.x+b.y*vector.y)-(a.x*vector.x+a.y*vector.y))[0];
  }

  function connectionNormal(connection, toward = null) {
    if(connection?.targetType==='ellipse'&&connection.normal&&finite(connection.normal.x)&&finite(connection.normal.y)){
      const length=Math.hypot(Number(connection.normal.x),Number(connection.normal.y));
      if(length>EPSILON)return{x:Number(connection.normal.x)/length,y:Number(connection.normal.y)/length};
    }
    return anchorNormal(connection?.anchor,toward);
  }

  function normalizeOffset(value) {
    if (!value || !finite(value.dx) || !finite(value.dy)) return null;
    return { dx: Number(value.dx), dy: Number(value.dy) };
  }

  function offsetsFromControls(item, controls) {
    const start = endpoint(item, 'start'), end = endpoint(item, 'end');
    if (!start || !end || !controls?.control1 || !controls?.control2) return null;
    return {
      control1: { dx: controls.control1.x - start.x, dy: controls.control1.y - start.y },
      control2: { dx: controls.control2.x - end.x, dy: controls.control2.y - end.y }
    };
  }

  function defaultCurvedControls(item) {
    const start = endpoint(item, 'start'), end = endpoint(item, 'end');
    if (!start || !end) return null;
    const dx = end.x - start.x, dy = end.y - start.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    const bend = clamp(length * 0.22, 24, 90);
    const normal = { x: -dy / length, y: dx / length };
    return {
      kind: 'c',
      control1: { x: start.x + dx / 3 + normal.x * bend, y: start.y + dy / 3 + normal.y * bend },
      control2: { x: start.x + dx * 2 / 3 + normal.x * bend, y: start.y + dy * 2 / 3 + normal.y * bend }
    };
  }

  function dominantFallback(start, end) {
    const dx = end.x - start.x, dy = end.y - start.y;
    if (Math.abs(dx) >= Math.abs(dy)) {
      return {
        control1: { x: start.x + dx * 0.38, y: start.y },
        control2: { x: end.x - dx * 0.38, y: end.y },
        kind: Math.abs(dy) > Math.max(24, Math.abs(dx) * 0.28) ? 's' : 'c'
      };
    }
    return {
      control1: { x: start.x, y: start.y + dy * 0.38 },
      control2: { x: end.x, y: end.y - dy * 0.38 },
      kind: Math.abs(dx) > Math.max(24, Math.abs(dy) * 0.28) ? 's' : 'c'
    };
  }

  function automaticControls(item) {
    const start = endpoint(item, 'start'), end = endpoint(item, 'end');
    if (!start || !end) return null;
    const dx = end.x - start.x, dy = end.y - start.y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    const maximum = Math.max(20, Math.min(112, distance * .58));
    const extension = clamp(distance * 0.32, 20, maximum);
    const startNormal = connectionNormal(item.connections?.start,{x:dx,y:dy});
    const endNormal = connectionNormal(item.connections?.end,{x:-dx,y:-dy});
    if (!startNormal && !endNormal) return dominantFallback(start, end);

    const chord = { x: dx / distance, y: dy / distance };
    const fromDirection = startNormal || chord;
    const toOutward = endNormal || { x: -chord.x, y: -chord.y };
    const control1 = { x: start.x + fromDirection.x * extension, y: start.y + fromDirection.y * extension };
    const control2 = { x: end.x + toOutward.x * extension, y: end.y + toOutward.y * extension };
    const dot = fromDirection.x * toOutward.x + fromDirection.y * toOutward.y;
    const cross = fromDirection.x * toOutward.y - fromDirection.y * toOutward.x;
    return { control1, control2, kind: dot < -0.35 || Math.abs(cross) > 0.7 ? 's' : 'c' };
  }

  function manualControls(item) {
    const start = endpoint(item, 'start'), end = endpoint(item, 'end');
    const first = normalizeOffset(item?.curve?.control1), second = normalizeOffset(item?.curve?.control2);
    if (!start || !end || !first || !second) return null;
    return {
      kind: 'manual',
      control1: { x: start.x + first.dx, y: start.y + first.dy },
      control2: { x: end.x + second.dx, y: end.y + second.dy }
    };
  }

  function controlsFor(item) {
    const style = normalizeConnectionStyle(item?.connectionStyle, 'straight');
    if (style === 'straight') return null;
    if (style === 'auto') return automaticControls(item);
    return manualControls(item) || defaultCurvedControls(item);
  }

  function pathForConnector(item) {
    const start = endpoint(item, 'start') || { x: 0, y: 0 };
    const end = endpoint(item, 'end') || start;
    const controls = controlsFor(item);
    return controls
      ? Paths.cubicPath(start, controls.control1, controls.control2, end)
      : Paths.linearPath(start.x, start.y, end.x, end.y);
  }

  function normalizeConnector(item, options = {}) {
    const next = Styles.normalizeConnector(clone(item), options);
    if (!isConnector(next)) {
      delete next.connectionStyle;
      delete next.curve;
      return next;
    }
    const fallback = options.legacyDefault || 'straight';
    next.connectionStyle = normalizeConnectionStyle(next.connectionStyle, fallback);
    if (next.connectionStyle === 'curved') {
      let controls = manualControls(next);
      if (!controls) controls = defaultCurvedControls(next);
      const offsets = offsetsFromControls(next, controls);
      if (offsets) next.curve = offsets;
      else delete next.curve;
    } else {
      delete next.curve;
    }
    return next;
  }

  function setConnectionStyle(item, style) {
    if (!isConnector(item)) return clone(item);
    const next = clone(item);
    const normalized = normalizeConnectionStyle(style, 'straight');
    if (normalized === 'curved') {
      const current = controlsFor(next) || defaultCurvedControls(next);
      next.connectionStyle = 'curved';
      const offsets = offsetsFromControls(next, current);
      if (offsets) next.curve = offsets;
    } else {
      next.connectionStyle = normalized;
      delete next.curve;
    }
    return normalizeConnector(next, { legacyDefault: normalized });
  }

  function resetAutomatic(item) {
    return setConnectionStyle(item, 'auto');
  }

  function setControlPoint(item, controlId, point) {
    if (!isConnector(item) || !CONTROL_IDS.includes(controlId) || !point || !finite(point.x) || !finite(point.y)) return clone(item);
    const next = clone(item);
    const controls = controlsFor(next) || defaultCurvedControls(next);
    if (!controls) return next;
    controls[controlId] = { x: Number(point.x), y: Number(point.y) };
    next.connectionStyle = 'curved';
    next.curve = offsetsFromControls(next, controls);
    return normalizeConnector(next, { legacyDefault: 'curved' });
  }

  function grabPoints(item) {
    const controls = controlsFor(item);
    if (!controls) return [];
    return CONTROL_IDS.map(id => ({ id, x: controls[id].x, y: controls[id].y, cursor: 'move', automatic: normalizeConnectionStyle(item.connectionStyle) === 'auto' }));
  }

  function assertConnector(item) {
    if (!isConnector(item)) {
      if (Object.prototype.hasOwnProperty.call(item || {}, 'connectionStyle') || Object.prototype.hasOwnProperty.call(item || {}, 'curve')) throw new Error('Alleen pijlen en lijnen mogen curvegegevens bevatten.');
      return true;
    }
    if (!CONNECTION_STYLES.includes(item.connectionStyle)) throw new Error('Ongeldige verbindingsstijl.');
    if (item.connectionStyle === 'curved') {
      if (!normalizeOffset(item.curve?.control1) || !normalizeOffset(item.curve?.control2)) throw new Error('Gebogen connector mist geldige grab points.');
    } else if (Object.prototype.hasOwnProperty.call(item, 'curve')) {
      throw new Error('Rechte en automatische connectoren bewaren geen handmatige curvepunten.');
    }
    const path = pathForConnector(item);
    if (!path || !endpoint(item, 'start') || !endpoint(item, 'end')) throw new Error('Connectorgeometrie is ongeldig.');
    return true;
  }

  function geometryChanged(before, after) {
    return JSON.stringify({ connectionStyle: before?.connectionStyle, curve: before?.curve }) !== JSON.stringify({ connectionStyle: after?.connectionStyle, curve: after?.curve });
  }

  return {
    CONNECTION_STYLES,
    CONTROL_IDS,
    isConnector,
    normalizeConnectionStyle,
    anchorNormal,
    connectionNormal,
    defaultCurvedControls,
    automaticControls,
    controlsFor,
    pathForConnector,
    normalizeConnector,
    setConnectionStyle,
    resetAutomatic,
    setControlPoint,
    grabPoints,
    assertConnector,
    geometryChanged,
    EPSILON
  };
});
