'use strict';

function buildApplicationMenuTemplate(platform, actions = {}) {
  if (!['darwin', 'win32', 'linux'].includes(platform)) throw new TypeError('Onbekend platform voor applicatiemenu.');
  const settingsItem = { label: 'Instellingen…', accelerator: 'CommandOrControl+,', click: actions.openSettings, ...(actions.settingsIcon ? { icon: actions.settingsIcon } : {}) };
  const fileMenu = {
    label: 'Bestand',
    submenu: [
      { label: 'Project openen…', accelerator: 'CommandOrControl+O', click: actions.openProject },
      { type: 'separator' },
      platform === 'darwin' ? { role: 'close', label: 'Sluit venster' } : { label: 'Afsluiten', click: actions.quit }
    ]
  };
  const helpMenu = { label: 'Help', submenu: [{ id: 'help.open', label: 'Help bij Grabbr…', accelerator: 'F1', click: actions.openHelp }] };
  if (platform === 'darwin') {
    return [
      { label: 'Grabbr', submenu: [{ role: 'about', label: 'Over Grabbr' }, { type: 'separator' }, settingsItem, { type: 'separator' }, { role: 'hide', label: 'Verberg Grabbr' }, { role: 'hideOthers', label: 'Verberg overige' }, { role: 'unhide', label: 'Toon alles' }, { type: 'separator' }, { role: 'quit', label: 'Stop Grabbr' }] },
      fileMenu,
      { label: 'Venster', submenu: [{ role: 'minimize', label: 'Minimaliseer' }, { role: 'zoom', label: 'Zoom' }, { role: 'front', label: 'Breng alles naar voren' }] },
      helpMenu
    ];
  }
  return [fileMenu, { label: 'Instellingen', submenu: [settingsItem] }, helpMenu];
}

function registerApplicationMenu(Menu, platform, actions = {}) {
  if (!Menu || typeof Menu.buildFromTemplate !== 'function' || typeof Menu.setApplicationMenu !== 'function') throw new TypeError('Electron Menu API ontbreekt.');
  const template = buildApplicationMenuTemplate(platform, actions);
  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
  return { menu, template };
}

module.exports = { buildApplicationMenuTemplate, registerApplicationMenu };
