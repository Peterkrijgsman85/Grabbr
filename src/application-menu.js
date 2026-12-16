'use strict';

function buildApplicationMenuTemplate(platform, actions = {}, options = {}) {
  if (!['darwin', 'win32', 'linux'].includes(platform)) throw new TypeError('Onbekend platform voor applicatiemenu.');
  const text = typeof options.t === 'function' ? options.t : key => ({menu_settingsEllipsis:'Instellingen…',menu_file:'Bestand',menu_openImage:'Afbeelding openen…',menu_openProject:'Project openen…',menu_close:'Sluit venster',menu_quit:'Afsluiten',menu_help:'Help',menu_helpGrabbr:'Help bij Grabbr…',menu_about:'Over Grabbr',menu_hide:'Verberg Grabbr',menu_hideOthers:'Verberg overige',menu_showAll:'Toon alles',menu_stop:'Stop Grabbr',menu_window:'Venster',menu_minimize:'Minimaliseer',menu_zoom:'Zoom',menu_front:'Breng alles naar voren',menu_settings:'Instellingen'}[key]||key);
  const settingsItem = { label: text('menu_settingsEllipsis'), accelerator: 'CommandOrControl+,', click: actions.openSettings, ...(actions.settingsIcon ? { icon: actions.settingsIcon } : {}) };
  const fileMenu = {
    label: text('menu_file'),
    submenu: [
      { label: text('menu_openImage'), accelerator: 'CommandOrControl+O', click: actions.openImage },
      { label: text('menu_openProject'), accelerator: 'CommandOrControl+Shift+O', click: actions.openProject },
      { type: 'separator' },
      platform === 'darwin' ? { role: 'close', label: text('menu_close') } : { label: text('menu_quit'), click: actions.quit }
    ]
  };
  const helpMenu = { label: text('menu_help'), submenu: [{ id: 'help.open', label: text('menu_helpGrabbr'), accelerator: 'F1', click: actions.openHelp }] };
  if (platform === 'darwin') {
    return [
      { label: 'Grabbr', submenu: [{ role: 'about', label: text('menu_about') }, { type: 'separator' }, settingsItem, { type: 'separator' }, { role: 'hide', label: text('menu_hide') }, { role: 'hideOthers', label: text('menu_hideOthers') }, { role: 'unhide', label: text('menu_showAll') }, { type: 'separator' }, { role: 'quit', label: text('menu_stop') }] },
      fileMenu,
      { label: text('menu_window'), submenu: [{ role: 'minimize', label: text('menu_minimize') }, { role: 'zoom', label: text('menu_zoom') }, { role: 'front', label: text('menu_front') }] },
      helpMenu
    ];
  }
  return [fileMenu, { label: text('menu_settings'), submenu: [settingsItem] }, helpMenu];
}

function registerApplicationMenu(Menu, platform, actions = {}, options = {}) {
  if (!Menu || typeof Menu.buildFromTemplate !== 'function' || typeof Menu.setApplicationMenu !== 'function') throw new TypeError('Electron Menu API ontbreekt.');
  const template = buildApplicationMenuTemplate(platform, actions, options);
  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
  return { menu, template };
}

module.exports = { buildApplicationMenuTemplate, registerApplicationMenu };
