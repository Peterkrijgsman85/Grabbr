(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrConnectorStyle = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CONNECTOR_TYPE = 'connector';
  const LEGACY_TYPES = Object.freeze(['arrow', 'line']);
  const LINE_PATTERNS = Object.freeze(['solid', 'dashed', 'dotted']);
  const ARROWHEADS = Object.freeze(['none', 'start', 'end', 'both']);
  const HEAD_STYLES = Object.freeze(['classic', 'modern']);
  const ROUTING_STYLES = Object.freeze(['straight', 'curved', 'auto']);
  const TOOL_PRESETS = Object.freeze({
    line: Object.freeze({ arrowheads: 'none' }),
    arrow: Object.freeze({ arrowheads: 'end' })
  });

  function isConnector(value) {
    const type = typeof value === 'string' ? value : value?.type;
    return type === CONNECTOR_TYPE || LEGACY_TYPES.includes(type);
  }
  function normalizeEnum(value, values, fallback) { return values.includes(value) ? value : fallback; }
  function normalizeLinePattern(value) { return normalizeEnum(value, LINE_PATTERNS, 'solid'); }
  function normalizeArrowheads(value, legacyType = null) {
    if (ARROWHEADS.includes(value)) return value;
    return legacyType === 'arrow' ? 'end' : 'none';
  }
  function normalizeHeadStyle(value, legacyArrowHead = null) {
    if (HEAD_STYLES.includes(value)) return value;
    return legacyArrowHead === 'sharp' ? 'classic' : 'modern';
  }
  function normalizeRouting(value, fallback = 'straight') { return normalizeEnum(value, ROUTING_STYLES, fallback); }
  function presetForTool(tool) { return TOOL_PRESETS[tool] || TOOL_PRESETS.line; }
  function hasStartArrow(value) { return value === 'start' || value === 'both'; }
  function hasEndArrow(value) { return value === 'end' || value === 'both'; }
  function canvasDash(pattern, width = 1) {
    const safeWidth = Math.max(1, Number(width) || 1);
    if (normalizeLinePattern(pattern) === 'dashed') return [safeWidth * 3.2, safeWidth * 2.2];
    if (normalizeLinePattern(pattern) === 'dotted') return [Math.max(1, safeWidth * .12), safeWidth * 1.8];
    return [];
  }
  function normalizeConnector(item, options = {}) {
    const source = item && typeof item === 'object' ? JSON.parse(JSON.stringify(item)) : item;
    if (!isConnector(source)) return source;
    const legacyType = source.type;
    if (!LEGACY_TYPES.includes(source.type)) source.type = CONNECTOR_TYPE;
    source.connectorModel = 1;
    source.linePattern = normalizeLinePattern(source.linePattern);
    source.arrowheads = normalizeArrowheads(source.arrowheads, legacyType);
    source.arrowStyle = normalizeHeadStyle(source.arrowStyle, source.arrowHead);
    source.connectionStyle = normalizeRouting(source.connectionStyle, options.legacyDefault || 'straight');
    delete source.arrowHead;
    return source;
  }
  function create(tool, values = {}) {
    const preset = presetForTool(tool);
    return normalizeConnector({ ...values, type: LEGACY_TYPES.includes(tool) ? tool : CONNECTOR_TYPE, linePattern: values.linePattern || 'solid', arrowheads: values.arrowheads || preset.arrowheads, arrowStyle: values.arrowStyle || 'modern', connectionStyle: values.connectionStyle || 'auto' }, { legacyDefault: 'auto' });
  }

  return {
    CONNECTOR_TYPE,
    LEGACY_TYPES,
    LINE_PATTERNS,
    ARROWHEADS,
    HEAD_STYLES,
    ROUTING_STYLES,
    TOOL_PRESETS,
    isConnector,
    normalizeLinePattern,
    normalizeArrowheads,
    normalizeHeadStyle,
    normalizeRouting,
    normalizeConnector,
    presetForTool,
    hasStartArrow,
    hasEndArrow,
    canvasDash,
    create
  };
});
