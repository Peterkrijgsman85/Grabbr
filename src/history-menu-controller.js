(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrHistoryMenu = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function revealLabel(platform, language = 'nl') {
    if (platform === 'darwin') return language === 'en' ? 'Show in Finder' : 'Toon in Finder';
    if (platform === 'win32') return language === 'en' ? 'Show in File Explorer' : 'Tonen in Verkenner';
    return language === 'en' ? 'Show in file manager' : 'Tonen in bestandsbeheer';
  }

  function openHistoryContextMenu({ document, event, item, platform, language = 'nl', actions, onResult = () => {}, viewport = {} } = {}) {
    if (!document || !event || !item || !actions) throw new TypeError('Ongeldige geschiedenis-menuconfiguratie.');
    document.querySelector('.history-menu')?.remove();
    const menu = document.createElement('div');
    menu.className = 'history-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', language === 'en' ? 'Actions for recent screenshot' : 'Acties voor recent screenshot');
    const globalViewport = typeof globalThis === 'object' ? globalThis : {};
    const width = Number(viewport.width) || Number(globalViewport.innerWidth) || 1024;
    const height = Number(viewport.height) || Number(globalViewport.innerHeight) || 768;
    menu.style.left = `${Math.max(8, Math.min(width - 203, Number(event.clientX) || 0))}px`;
    menu.style.top = `${Math.max(8, Math.min(height - 188, Number(event.clientY) || 0))}px`;
    const definitions = [
      [language === 'en' ? 'Open' : 'Openen', () => actions.open(item)],
      [revealLabel(platform, language), () => actions.reveal(item.id)],
      [language === 'en' ? 'Copy' : 'Kopiëren', () => actions.copy(item.id)],
      [language === 'en' ? 'Remove from history' : 'Verwijderen uit geschiedenis', () => actions.remove(item.id)]
    ];
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('pointerdown', onDocumentPointerDown, true);
      menu.remove();
    };
    const onDocumentPointerDown = pointerEvent => {
      if (!menu.contains(pointerEvent.target)) close();
    };
    for (const [label, action] of definitions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'menuitem');
      button.textContent = label;
      button.addEventListener('click', async clickEvent => {
        clickEvent.preventDefault?.();
        clickEvent.stopPropagation?.();
        try {
          const result = await action();
          close();
          onResult(result);
        } catch (error) {
          close();
          onResult({ ok: false, reason: error?.message || 'Actie kon niet worden uitgevoerd.' });
        }
      });
      menu.append(button);
    }
    document.body.append(menu);
    document.addEventListener('pointerdown', onDocumentPointerDown, true);
    menu.querySelector('button')?.focus?.();
    return { menu, close };
  }

  return { revealLabel, openHistoryContextMenu };
});
