(function (root, factory) {
  const pathGeometry = typeof module === 'object' && module.exports
    ? require('./path-geometry.js')
    : root.GrabbrPathGeometry;
  const api = factory(pathGeometry);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrArrowStyle = api;
})(typeof self !== 'undefined' ? self : this, function (pathGeometry) {
  'use strict';

  const MODERN = 'modern';
  const CLASSIC = 'classic';

  function normalizeArrowStyle(value, legacyArrowHead = null) {
    if (value === CLASSIC || value === MODERN) return value;
    return legacyArrowHead === 'sharp' ? CLASSIC : MODERN;
  }

  function arrowPathGeometry(path, width) {
    const { angle, length } = pathGeometry.vector(path);
    const safeWidth = Math.max(1, Number(width) || 1);
    return { angle, length, width: safeWidth, x1:path.start.x, y1:path.start.y, x2:path.end.x, y2:path.end.y, path };
  }

  function arrowGeometry(x1, y1, x2, y2, width) {
    return arrowPathGeometry(pathGeometry.linearPath(x1, y1, x2, y2), width);
  }

  function classicGeometry(x1, y1, x2, y2, width) {
    return classicPathGeometry(pathGeometry.linearPath(x1, y1, x2, y2), width);
  }

  function classicPathGeometry(path, width) {
    const geometry = arrowPathGeometry(path, width);
    const headLength = Math.min(Math.max(16, geometry.width * 4), Math.max(16, geometry.length * .42));
    const spread = Math.PI / 4;
    return {
      ...geometry,
      headLength,
      spread,
      wing1: { x: geometry.x2 - headLength * Math.cos(geometry.angle - spread), y: geometry.y2 - headLength * Math.sin(geometry.angle - spread) },
      wing2: { x: geometry.x2 - headLength * Math.cos(geometry.angle + spread), y: geometry.y2 - headLength * Math.sin(geometry.angle + spread) }
    };
  }

  function modernGeometry(x1, y1, x2, y2, width, segmentCount = 16) {
    return modernPathGeometry(pathGeometry.linearPath(x1, y1, x2, y2), width, segmentCount);
  }

  function modernPathGeometry(path, width, segmentCount = 24) {
    const geometry = arrowPathGeometry(path, width);
    const headLength = Math.min(Math.max(18, geometry.width * 4.25), Math.max(18, geometry.length * .4));
    const shaftEndT = 1;
    const segments = [];
    for (let index = 0; index < segmentCount; index++) {
      const fromT = shaftEndT * index / segmentCount;
      const toT = shaftEndT * (index + 1) / segmentCount;
      const middle = ((index + .5) / segmentCount) * 2 - 1;
      const widthFactor = .76 + .34 * Math.pow(Math.abs(middle), 1.55);
      segments.push({ from: pathGeometry.pointAt(geometry.path, fromT), to: pathGeometry.pointAt(geometry.path, toT), width: geometry.width * widthFactor });
    }
    const spread = Math.PI * .29;
    return {
      ...geometry,
      headLength,
      spread,
      segments,
      wing1: { x: geometry.x2 - headLength * Math.cos(geometry.angle - spread), y: geometry.y2 - headLength * Math.sin(geometry.angle - spread) },
      wing2: { x: geometry.x2 - headLength * Math.cos(geometry.angle + spread), y: geometry.y2 - headLength * Math.sin(geometry.angle + spread) }
    };
  }

  return { MODERN, CLASSIC, normalizeArrowStyle, arrowPathGeometry, classicGeometry, classicPathGeometry, modernGeometry, modernPathGeometry };
});