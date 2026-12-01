(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrArrowStyle = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MODERN = 'modern';
  const CLASSIC = 'classic';

  function normalizeArrowStyle(value, legacyArrowHead = null) {
    if (value === CLASSIC || value === MODERN) return value;
    return legacyArrowHead === 'sharp' ? CLASSIC : MODERN;
  }

  function pointAlong(x1, y1, x2, y2, t) {
    return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t };
  }

  function arrowGeometry(x1, y1, x2, y2, width) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const length = Math.hypot(x2 - x1, y2 - y1);
    const safeWidth = Math.max(1, Number(width) || 1);
    return { angle, length, width: safeWidth, x1, y1, x2, y2 };
  }

  function classicGeometry(x1, y1, x2, y2, width) {
    const geometry = arrowGeometry(x1, y1, x2, y2, width);
    const headLength = Math.min(Math.max(16, geometry.width * 4), Math.max(16, geometry.length * .42));
    const spread = Math.PI / 4;
    return {
      ...geometry,
      headLength,
      spread,
      wing1: { x: x2 - headLength * Math.cos(geometry.angle - spread), y: y2 - headLength * Math.sin(geometry.angle - spread) },
      wing2: { x: x2 - headLength * Math.cos(geometry.angle + spread), y: y2 - headLength * Math.sin(geometry.angle + spread) }
    };
  }

  function modernGeometry(x1, y1, x2, y2, width, segmentCount = 16) {
    const geometry = arrowGeometry(x1, y1, x2, y2, width);
    const headLength = Math.min(Math.max(18, geometry.width * 4.25), Math.max(18, geometry.length * .4));
    const shaftEndT = 1;
    const segments = [];
    for (let index = 0; index < segmentCount; index++) {
      const fromT = shaftEndT * index / segmentCount;
      const toT = shaftEndT * (index + 1) / segmentCount;
      const middle = ((index + .5) / segmentCount) * 2 - 1;
      const widthFactor = .76 + .34 * Math.pow(Math.abs(middle), 1.55);
      segments.push({ from: pointAlong(x1, y1, x2, y2, fromT), to: pointAlong(x1, y1, x2, y2, toT), width: geometry.width * widthFactor });
    }
    const spread = Math.PI * .29;
    return {
      ...geometry,
      headLength,
      spread,
      segments,
      wing1: { x: x2 - headLength * Math.cos(geometry.angle - spread), y: y2 - headLength * Math.sin(geometry.angle - spread) },
      wing2: { x: x2 - headLength * Math.cos(geometry.angle + spread), y: y2 - headLength * Math.sin(geometry.angle + spread) }
    };
  }

  return { MODERN, CLASSIC, normalizeArrowStyle, classicGeometry, modernGeometry };
});