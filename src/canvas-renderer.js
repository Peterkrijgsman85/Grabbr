(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GrabbrCanvasRenderer = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  class CanvasRenderer {
    render(engine, forExport = false) {
      if (!engine?.isReady()) return false;
      engine.resizeCanvas();
      const ctx = engine.ctx;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, engine.canvas.width, engine.canvas.height);
      ctx.setTransform(engine.space.scaleX, 0, 0, engine.space.scaleY, engine.margin * engine.space.scaleX, engine.margin * engine.space.scaleY);
      if (engine.shadow.enabled) {
        ctx.shadowColor = 'rgba(0,0,0,.35)';
        ctx.shadowBlur = 32;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 14;
      }
      ctx.drawImage(engine.image, 0, 0, engine.space.logicalWidth, engine.space.logicalHeight);
      ctx.shadowColor = 'transparent';
      for (const item of engine.orderedAnnotations()) engine.drawAnnotation(item, ctx);
      if (engine.draft) engine.drawAnnotation(engine.draft, ctx);
      if (!forExport) {
        const selected = engine.getSelectedAnnotation();
        if (selected) engine.drawSelection(selected, ctx);
        if (engine.snapPreview) engine.drawSnapAnchors(engine.snapPreview, ctx);
        if (engine.cropRect) engine.drawCropOverlay(engine.cropRect, ctx);
      }
      ctx.restore();
      return true;
    }
  }

  return { CanvasRenderer };
});
