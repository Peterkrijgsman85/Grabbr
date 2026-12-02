(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrPathGeometry = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function finite(value, fallback = 0) { const number = Number(value); return Number.isFinite(number) ? number : fallback; }
  function point(value, fallback = { x: 0, y: 0 }) { return Object.freeze({ x: finite(value?.x, fallback.x), y: finite(value?.y, fallback.y) }); }
  function linearPath(x1, y1, x2, y2) { const start = point({ x: x1, y: y1 }); const end = point({ x: x2, y: y2 }); return Object.freeze({ kind: 'linear', start, end }); }
  function cubicPath(start, control1, control2, end) { return Object.freeze({ kind: 'cubic', start: point(start), control1: point(control1, point(start)), control2: point(control2, point(end)), end: point(end) }); }
  function assertPath(path) { if (!path || !['linear', 'cubic'].includes(path.kind) || !path.start || !path.end) throw new TypeError('Ongeldig padcontract.'); if (path.kind === 'cubic' && (!path.control1 || !path.control2)) throw new TypeError('Cubic Bézier-pad mist control points.'); return path; }
  function pointAt(path, progress) {
    assertPath(path); const t = Math.max(0, Math.min(1, finite(progress)));
    if (path.kind === 'linear') return { x: path.start.x + (path.end.x - path.start.x) * t, y: path.start.y + (path.end.y - path.start.y) * t };
    const mt = 1 - t, a = mt * mt * mt, b = 3 * mt * mt * t, c = 3 * mt * t * t, d = t * t * t;
    return { x: a * path.start.x + b * path.control1.x + c * path.control2.x + d * path.end.x, y: a * path.start.y + b * path.control1.y + c * path.control2.y + d * path.end.y };
  }
  function derivativeAt(path, progress) {
    assertPath(path); const t = Math.max(0, Math.min(1, finite(progress)));
    if (path.kind === 'linear') return { dx: path.end.x - path.start.x, dy: path.end.y - path.start.y };
    const mt = 1 - t;
    return { dx: 3 * mt * mt * (path.control1.x - path.start.x) + 6 * mt * t * (path.control2.x - path.control1.x) + 3 * t * t * (path.end.x - path.control2.x), dy: 3 * mt * mt * (path.control1.y - path.start.y) + 6 * mt * t * (path.control2.y - path.control1.y) + 3 * t * t * (path.end.y - path.control2.y) };
  }
  function tangentAt(path, progress) {
    let derivative = derivativeAt(path, progress), length = Math.hypot(derivative.dx, derivative.dy);
    if (length < 1e-9) { const t = Math.max(0, Math.min(1, finite(progress))); derivative = derivativeAt(path, t >= .5 ? Math.max(0, t - 1e-4) : Math.min(1, t + 1e-4)); length = Math.hypot(derivative.dx, derivative.dy); }
    return { dx: derivative.dx, dy: derivative.dy, length, angle: Math.atan2(derivative.dy, derivative.dx) };
  }
  function pathLength(path, segments = 48) {
    assertPath(path); if (path.kind === 'linear') return Math.hypot(path.end.x - path.start.x, path.end.y - path.start.y);
    const count = Math.max(8, Math.round(finite(segments, 48))); let total = 0, previous = path.start;
    for (let index = 1; index <= count; index++) { const current = pointAt(path, index / count); total += Math.hypot(current.x - previous.x, current.y - previous.y); previous = current; }
    return total;
  }
  function vector(path) { assertPath(path); const tangent = tangentAt(path, 1); return { dx: path.end.x - path.start.x, dy: path.end.y - path.start.y, length: pathLength(path), angle: tangent.angle }; }
  function distanceToSegment(pointValue, start, end) { const vx = end.x - start.x, vy = end.y - start.y, lengthSquared = vx * vx + vy * vy; const t = lengthSquared ? Math.max(0, Math.min(1, ((pointValue.x - start.x) * vx + (pointValue.y - start.y) * vy) / lengthSquared)) : 0; return Math.hypot(pointValue.x - (start.x + t * vx), pointValue.y - (start.y + t * vy)); }
  function distanceToPath(path, pointValue, segments = 56) {
    assertPath(path); if (path.kind === 'linear') return distanceToSegment(pointValue, path.start, path.end);
    const count = Math.max(16, Math.round(finite(segments, 56))); let best = Infinity, previous = path.start;
    for (let index = 1; index <= count; index++) { const current = pointAt(path, index / count); best = Math.min(best, distanceToSegment(pointValue, previous, current)); previous = current; }
    return best;
  }
  function cubicExtrema(a, b, c, d) {
    const qa = -a + 3 * b - 3 * c + d, qb = 2 * (a - 2 * b + c), qc = b - a, roots = [];
    if (Math.abs(qa) < 1e-12) { if (Math.abs(qb) > 1e-12) roots.push(-qc / qb); }
    else { const discriminant = qb * qb - 4 * qa * qc; if (discriminant >= 0) { const root = Math.sqrt(discriminant); roots.push((-qb + root) / (2 * qa), (-qb - root) / (2 * qa)); } }
    return roots.filter(t => t > 0 && t < 1);
  }
  function pathBounds(path) {
    assertPath(path); const samples = [path.start, path.end];
    if (path.kind === 'cubic') { const values = new Set([...cubicExtrema(path.start.x, path.control1.x, path.control2.x, path.end.x), ...cubicExtrema(path.start.y, path.control1.y, path.control2.y, path.end.y)]); for (const t of values) samples.push(pointAt(path, t)); }
    const xs = samples.map(value => value.x), ys = samples.map(value => value.y), left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    return { x: left, y: top, width: right - left, height: bottom - top };
  }
  return { linearPath, cubicPath, pointAt, derivativeAt, tangentAt, pathLength, vector, distanceToPath, pathBounds };
});
