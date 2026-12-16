(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrZoomInput = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MIN_ZOOM = 0.1;
  const MAX_ZOOM = 3;

  function clampZoom(value) {
    const numeric = Number(value);
    const safe = Number.isFinite(numeric) ? numeric : 1;
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(safe * 1000) / 1000));
  }

  function shouldHandleWheel(platform, event = {}) {
    if (!Number.isFinite(Number(event.deltaY)) || Number(event.deltaY) === 0) return false;
    if (platform === 'darwin') return event.metaKey === true || event.ctrlKey === true;
    if (platform === 'win32') return event.ctrlKey === true;
    return event.ctrlKey === true || event.metaKey === true;
  }

  function wheelDeltaPixels(event = {}) {
    const unit = Number(event.deltaMode) === 1 ? 16 : Number(event.deltaMode) === 2 ? 240 : 1;
    return Math.max(-600, Math.min(600, Number(event.deltaY) * unit));
  }

  function zoomFromWheel(current, event = {}) {
    const factor = Math.exp(-wheelDeltaPixels(event) * 0.0018);
    return clampZoom(Number(current) * factor);
  }

  function pointerScrollDelta(clientPoint, beforeRect, afterRect, oldZoom, newZoom) {
    const previous = Math.max(MIN_ZOOM, Number(oldZoom) || 1);
    const next = Math.max(MIN_ZOOM, Number(newZoom) || 1);
    const localX = (Number(clientPoint.x) - Number(beforeRect.left)) / previous;
    const localY = (Number(clientPoint.y) - Number(beforeRect.top)) / previous;
    return {
      x: Number(afterRect.left) + localX * next - Number(clientPoint.x),
      y: Number(afterRect.top) + localY * next - Number(clientPoint.y)
    };
  }

  return { MIN_ZOOM, MAX_ZOOM, clampZoom, shouldHandleWheel, wheelDeltaPixels, zoomFromWheel, pointerScrollDelta };
});
