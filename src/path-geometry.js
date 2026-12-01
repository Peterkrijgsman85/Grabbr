(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrPathGeometry = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function finite(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function linearPath(x1, y1, x2, y2) {
    const start = Object.freeze({ x:finite(x1), y:finite(y1) });
    const end = Object.freeze({ x:finite(x2), y:finite(y2) });
    return Object.freeze({ kind:'linear', start, end });
  }

  function pointAt(path, progress) {
    if (!path || path.kind !== 'linear') throw new TypeError('Alleen lineaire paden worden in 0.7.10 ondersteund.');
    const t = Math.max(0, Math.min(1, finite(progress)));
    return {
      x: path.start.x + (path.end.x - path.start.x) * t,
      y: path.start.y + (path.end.y - path.start.y) * t
    };
  }

  function vector(path) {
    if (!path || path.kind !== 'linear') throw new TypeError('Alleen lineaire paden worden in 0.7.10 ondersteund.');
    const dx = path.end.x - path.start.x;
    const dy = path.end.y - path.start.y;
    return { dx, dy, length:Math.hypot(dx, dy), angle:Math.atan2(dy, dx) };
  }

  return { linearPath, pointAt, vector };
});
