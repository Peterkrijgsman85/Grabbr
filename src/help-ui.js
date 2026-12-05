(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrHelpUI = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function createHelpUI({ modal, openButton, closeButton, initialFocus } = {}) {
    if (!modal || !openButton || !closeButton) throw new TypeError('Help UI-elementen ontbreken.');
    let bound = false;
    const open = () => { modal.classList.remove('hidden'); (initialFocus || closeButton).focus?.(); return true; };
    const close = () => { modal.classList.add('hidden'); openButton.focus?.(); return true; };
    const onBackdrop = event => { if (event.target === modal) close(); };
    const bind = () => {
      if (bound) return false;
      bound = true;
      openButton.addEventListener('click', open);
      closeButton.addEventListener('click', close);
      modal.addEventListener('click', onBackdrop);
      return true;
    };
    return { bind, open, close, isOpen: () => !modal.classList.contains('hidden') };
  }
  return { createHelpUI };
});
