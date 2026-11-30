'use strict';

function captureSize(displays) {
  return {
    width: Math.min(8192, Math.max(1, ...displays.map(display => Math.round(display.bounds.width * (display.scaleFactor || 1))))),
    height: Math.min(8192, Math.max(1, ...displays.map(display => Math.round(display.bounds.height * (display.scaleFactor || 1)))))
  };
}
function planDisplayOverlays(displays, sources) {
  return displays.map(display => {
    const source = sources.find(item => String(item.display_id) === String(display.id));
    if (!source) return null;
    return {
      displayId: String(display.id),
      bounds: { ...display.bounds },
      scaleFactor: display.scaleFactor || 1,
      source
    };
  }).filter(Boolean);
}
function selectionCoordinateSpace(rect, bitmapSize, logicalSize) {
  const scaleX = bitmapSize.width / logicalSize.width;
  const scaleY = bitmapSize.height / logicalSize.height;
  return {
    bitmapWidth: Math.max(1, Math.round(rect.width * scaleX)),
    bitmapHeight: Math.max(1, Math.round(rect.height * scaleY)),
    logicalWidth: rect.width,
    logicalHeight: rect.height,
    scaleFactorX: scaleX,
    scaleFactorY: scaleY
  };
}
module.exports = { captureSize, planDisplayOverlays, selectionCoordinateSpace };
