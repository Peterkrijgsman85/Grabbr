'use strict';

function createHelpWindowController({ BrowserWindow, windowOptions, secureLocalWindow, htmlPath, getContentProtection = () => false, rendererReadyWindows = null } = {}) {
  if (typeof BrowserWindow !== 'function' || typeof windowOptions !== 'function' || typeof secureLocalWindow !== 'function' || !htmlPath) throw new TypeError('Ongeldige Help-vensterconfiguratie.');
  let helpWindow = null;

  function open() {
    if (helpWindow && !helpWindow.isDestroyed()) {
      helpWindow.show();
      helpWindow.focus();
      helpWindow.webContents.send('help:open');
      return helpWindow;
    }
    helpWindow = new BrowserWindow({ ...windowOptions('Grabbr — Help'), width: 960, height: 760, minWidth: 720, minHeight: 560 });
    const webContentsId = helpWindow.webContents.id;
    secureLocalWindow(helpWindow);
    helpWindow.setContentProtection(getContentProtection() === true);
    helpWindow.loadFile(htmlPath, { query: { mode: 'help' } });
    helpWindow.once('ready-to-show', () => {
      if (!helpWindow || helpWindow.isDestroyed()) return;
      helpWindow.show();
      helpWindow.focus();
      helpWindow.webContents.send('help:open');
    });
    helpWindow.on('closed', () => {
      rendererReadyWindows?.delete?.(webContentsId);
      helpWindow = null;
    });
    return helpWindow;
  }

  function current() { return helpWindow && !helpWindow.isDestroyed() ? helpWindow : null; }
  return { open, current };
}

module.exports = { createHelpWindowController };
