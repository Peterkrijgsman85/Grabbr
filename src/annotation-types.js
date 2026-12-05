(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrAnnotationTypes = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const definitions = {
    connector: { toolInteraction:'drag', coordinateKind:'endpoints', hitMode:'segment', resizeMode:'endpoints', properties:['color','strokeWidth','linePattern','arrowheads','arrowStyle','connectionStyle','annotationShadow'] },
    arrow: { toolInteraction:'drag', coordinateKind:'endpoints', hitMode:'segment', resizeMode:'endpoints', properties:['color','strokeWidth','linePattern','arrowheads','arrowStyle','connectionStyle','annotationShadow'] },
    line: { toolInteraction:'drag', coordinateKind:'endpoints', hitMode:'segment', resizeMode:'endpoints', properties:['color','strokeWidth','linePattern','arrowheads','connectionStyle','annotationShadow'] },
    rect: { toolInteraction:'drag', coordinateKind:'endpoints', hitMode:'bounds', resizeMode:'box', properties:['color','strokeWidth','annotationShadow'] },
    ellipse: { toolInteraction:'drag', coordinateKind:'endpoints', hitMode:'bounds', resizeMode:'box', properties:['color','strokeWidth','annotationShadow'] },
    pen: { toolInteraction:'drag', coordinateKind:'points', hitMode:'bounds', resizeMode:'none', properties:['color','strokeWidth'] },
    text: { toolInteraction:'atomic', coordinateKind:'point', hitMode:'bounds', resizeMode:'corners', properties:['color','fontSize','annotationShadow'] },
    step: { toolInteraction:'atomic', coordinateKind:'point', hitMode:'radial', resizeMode:'corners', properties:['color','stepSize','annotationShadow'] },
    blur: { toolInteraction:'drag', coordinateKind:'endpoints', hitMode:'bounds', resizeMode:'box', properties:['blurRadius'] },
    pixelate: { toolInteraction:'drag', coordinateKind:'endpoints', hitMode:'bounds', resizeMode:'box', properties:['pixelBlockSize'] },
    redact: { toolInteraction:'drag', coordinateKind:'endpoints', hitMode:'bounds', resizeMode:'none', properties:[] }
  };

  for (const [type, definition] of Object.entries(definitions)) {
    definitions[type] = Object.freeze({ ...definition, type, properties:Object.freeze([...definition.properties]) });
  }
  const ANNOTATION_TYPES = Object.freeze(definitions);
  const TOOL_BEHAVIORS = Object.freeze({
    select:'selection', crop:'drag',
    ...Object.fromEntries(Object.entries(ANNOTATION_TYPES).filter(([type])=>type!=='connector').map(([type, definition]) => [type, definition.toolInteraction]))
  });
  const PROPERTY_NAMES = Object.freeze(['color','strokeWidth','fontSize','stepSize','blurRadius','pixelBlockSize','arrowStyle','connectionStyle','annotationShadow']);
  const DRAG_COMPLETION_TYPES = Object.freeze(['rect','arrow','line','ellipse','blur','pixelate','redact','crop']);

  function typeOf(value) { return typeof value === 'string' ? value : value?.type; }
  function typeDefinition(value) { return ANNOTATION_TYPES[typeOf(value)] || null; }
  function supportsProperty(value, property) { return Boolean(typeDefinition(value)?.properties.includes(property)); }
  function coordinateKind(value) { return typeDefinition(value)?.coordinateKind || null; }
  function resizeMode(value) { return typeDefinition(value)?.resizeMode || 'none'; }
  function hitMode(value) { return typeDefinition(value)?.hitMode || 'bounds'; }
  function supportsTool(tool) { return Object.prototype.hasOwnProperty.call(TOOL_BEHAVIORS, tool); }
  function toolBehavior(tool) { return TOOL_BEHAVIORS[tool] || null; }
  function dragCompletionTypes() { return [...DRAG_COMPLETION_TYPES]; }
  function endpointDescriptors(value) {
    if (resizeMode(value) !== 'endpoints') return [];
    return [
      { id:'start', xKey:'x1', yKey:'y1', x:value.x1, y:value.y1 },
      { id:'end', xKey:'x2', yKey:'y2', x:value.x2, y:value.y2 }
    ];
  }

  return {
    ANNOTATION_TYPES,
    TOOL_BEHAVIORS,
    PROPERTY_NAMES,
    typeDefinition,
    supportsProperty,
    coordinateKind,
    resizeMode,
    hitMode,
    supportsTool,
    toolBehavior,
    dragCompletionTypes,
    endpointDescriptors
  };
});
