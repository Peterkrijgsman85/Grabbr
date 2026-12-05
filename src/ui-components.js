(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GrabbrUIComponents = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  const ICONS = Object.freeze({
    copy: '<svg class="topbar-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="10.5" height="10.5" rx="2"/><path d="M15.5 8V6.5A2.5 2.5 0 0 0 13 4H6.5A2.5 2.5 0 0 0 4 6.5V13a2.5 2.5 0 0 0 2.5 2.5H8"/></svg>',
    close: '<svg class="topbar-icon topbar-icon-with-badge" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M14 7V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h1"/><circle class="icon-badge" cx="18" cy="18" r="4.25"/><path class="icon-badge-mark" d="m16.5 16.5 3 3m0-3-3 3"/></svg>',
    minimize: '<svg class="topbar-icon topbar-icon-with-badge" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M14 7V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h1"/><circle class="icon-badge" cx="18" cy="18" r="4.25"/><path class="icon-badge-mark" d="M16 18h4"/></svg>',
    save: '<svg class="topbar-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10m0 0 3.5-3.5M12 14l-3.5-3.5"/><path d="M5 15.5v2A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5v-2"/></svg>'
  });

  function icon(name) { return ICONS[name] || ''; }

  function enhanceAll(documentRef = root?.document) {
    if (!documentRef) return { buttons: 0, dropdowns: 0, sliders: 0, dialogs: 0, toggles: 0, propertyPanels: 0 };
    const buttons = [...documentRef.querySelectorAll('button')];
    buttons.forEach(button => button.classList.add('grabbr-button'));
    const sliders = [...documentRef.querySelectorAll('input[type="range"]')];
    sliders.forEach(slider => {
      slider.classList.add('grabbr-slider');
      const sync = () => syncSlider(slider);
      slider.addEventListener('input', sync);
      sync();
    });
    const dialogs = [...documentRef.querySelectorAll('[role="dialog"]')];
    dialogs.forEach(dialog => dialog.classList.add('grabbr-dialog'));
    const toggles = [...documentRef.querySelectorAll('input[type="checkbox"]')];
    toggles.forEach(toggle => toggle.classList.add('grabbr-toggle'));
    const propertyPanels = [...documentRef.querySelectorAll('.property-control')];
    propertyPanels.forEach(panel => panel.classList.add('grabbr-property-panel'));
    const selects = [...documentRef.querySelectorAll('select')];
    root?.GrabbrDropdown?.enhanceAll(documentRef);
    return { buttons: buttons.length, dropdowns: selects.length, sliders: sliders.length, dialogs: dialogs.length, toggles: toggles.length, propertyPanels: propertyPanels.length };
  }

  function syncAll(documentRef = root?.document) {
    root?.GrabbrDropdown?.syncAll();
    if (documentRef) [...documentRef.querySelectorAll('input[type="range"]')].forEach(syncSlider);
  }

  function syncSlider(slider) {
    if (!slider) return;
    const min = Number(slider.min || 0), max = Number(slider.max || 100), value = Number(slider.value || min);
    const progress = max > min ? ((value - min) / (max - min)) * 100 : 0;
    slider.style?.setProperty?.('--grabbr-range-progress', `${Math.max(0, Math.min(100, progress))}%`);
    slider.setAttribute?.('aria-valuetext', String(value));
  }

  function setPropertyVisible(panel, visible) {
    if (!panel) return false;
    panel.classList.toggle('hidden', !visible);
    panel.setAttribute('aria-hidden', String(!visible));
    for (const control of panel.querySelectorAll('input,button,select,textarea')) control.disabled = !visible;
    return true;
  }

  return { ICONS, icon, enhanceAll, syncAll, syncSlider, setPropertyVisible };
});
