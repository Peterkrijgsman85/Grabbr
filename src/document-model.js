(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GrabbrDocumentModel = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  class DocumentModel {
    constructor() {
      this._annotations = [];
      this._annotationIds = new Set();
      this._selectedIndex = -1;
    }

    get annotations() { return this._annotations; }
    set annotations(value) { this._annotations = Array.isArray(value) ? value : []; }

    get annotationIds() { return this._annotationIds; }
    set annotationIds(value) { this._annotationIds = value instanceof Set ? value : new Set(value || []); }

    get selectedIndex() { return this._selectedIndex; }
    set selectedIndex(value) {
      const index = Number.isInteger(value) ? value : -1;
      this._selectedIndex = index >= 0 && index < this._annotations.length ? index : -1;
    }

    selected() {
      return this._selectedIndex >= 0 ? this._annotations[this._selectedIndex] || null : null;
    }

    replaceAnnotations(annotations, selectedId = null) {
      this._annotations = Array.isArray(annotations) ? annotations : [];
      this._annotationIds = new Set(this._annotations.map(item => item?.id).filter(Boolean));
      this._selectedIndex = selectedId ? this._annotations.findIndex(item => item.id === selectedId) : -1;
      return this._annotations;
    }

    append(annotation) {
      if (!annotation || !annotation.id || this._annotationIds.has(annotation.id)) return false;
      this._annotations.push(annotation);
      this._annotationIds.add(annotation.id);
      this._selectedIndex = this._annotations.length - 1;
      return true;
    }

    clearSelection() { this._selectedIndex = -1; }
  }

  return { DocumentModel };
});
