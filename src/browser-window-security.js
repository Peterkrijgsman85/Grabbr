'use strict';

const path = require('node:path');
const { fileURLToPath } = require('node:url');

function isInside(candidate, root) {
  const relative = path.relative(path.resolve(root), path.resolve(candidate));
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function isTrustedLocalUrl(rawUrl, allowedRoots) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'file:' || parsed.username || parsed.password || parsed.host) return false;
    const filePath = fileURLToPath(parsed);
    return allowedRoots.some(root => isInside(filePath, root));
  } catch {
    return false;
  }
}

function installBrowserWindowSecurity(win, options = {}) {
  if (!win?.webContents) throw new TypeError('Een geldig BrowserWindow is vereist.');
  const allowedRoots = (options.allowedRoots || []).map(root => path.resolve(root));
  if (!allowedRoots.length) throw new TypeError('Minimaal één lokale toegestane map is vereist.');

  const blocked = typeof options.onBlocked === 'function' ? options.onBlocked : () => {};
  const guard = (event, url, kind) => {
    if (isTrustedLocalUrl(url, allowedRoots)) return;
    event.preventDefault();
    blocked({ kind, url });
  };

  win.webContents.setWindowOpenHandler(details => {
    blocked({ kind: 'window-open', url: details?.url || '' });
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => guard(event, url, 'navigation'));
  win.webContents.on('will-frame-navigate', (event, url) => guard(event, url, 'frame-navigation'));
  win.webContents.on('will-redirect', (event, url) => guard(event, url, 'redirect'));
  win.webContents.on('will-attach-webview', event => {
    event.preventDefault();
    blocked({ kind: 'webview', url: '' });
  });
  return win;
}

function installSessionSecurity(targetSession, options = {}) {
  if (!targetSession) throw new TypeError('Een geldige Electron-session is vereist.');
  const blocked = typeof options.onBlocked === 'function' ? options.onBlocked : () => {};
  targetSession.setPermissionCheckHandler?.((_webContents, permission, origin) => {
    blocked({ kind: 'permission-check', permission, origin: origin || '' });
    return false;
  });
  targetSession.setPermissionRequestHandler?.((_webContents, permission, callback, details) => {
    blocked({ kind: 'permission-request', permission, origin: details?.requestingUrl || '' });
    callback(false);
  });
  targetSession.setDevicePermissionHandler?.(details => {
    blocked({ kind: 'device-permission', permission: details?.deviceType || '', origin: details?.origin || '' });
    return false;
  });
  return targetSession;
}

module.exports = { isInside, isTrustedLocalUrl, installBrowserWindowSecurity, installSessionSecurity };
