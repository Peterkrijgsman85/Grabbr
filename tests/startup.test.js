const test = require('node:test');
const assert = require('node:assert/strict');
const { isSupportedPlatform, loginItemOptions, normalizeState, shouldStartHidden } = require('../src/startup.js');

test('autostart ondersteunt macOS en Windows, maar niet Linux', () => {
  assert.equal(isSupportedPlatform('darwin'), true);
  assert.equal(isSupportedPlatform('win32'), true);
  assert.equal(isSupportedPlatform('linux'), false);
});

test('Windows gebruikt het actuele executable-pad en geen losse shell-opdracht', () => {
  assert.deepEqual(loginItemOptions('win32', 'C:\\Apps\\Grabbr\\Grabbr.exe', true), {
    openAtLogin: true,
    path: 'C:\\Apps\\Grabbr\\Grabbr.exe',
    args: ['--hidden']
  });
});

test('macOS gebruikt de native login-iteminstelling en start ingeschakeld verborgen', () => {
  assert.deepEqual(loginItemOptions('darwin', '/Applications/Grabbr.app/Contents/MacOS/Grabbr', false), { openAtLogin: false, openAsHidden: false });
  assert.deepEqual(loginItemOptions('darwin', '/Applications/Grabbr.app/Contents/MacOS/Grabbr', true), { openAtLogin: true, openAsHidden: true });
});

test('alleen een echte OS-loginstart met ingeschakelde voorkeur begint op de achtergrond',()=>{
  assert.equal(shouldStartHidden('win32',['Grabbr.exe','--hidden'],{},true),true);
  assert.equal(shouldStartHidden('darwin',[],{wasOpenedAtLogin:true},true),true);
  assert.equal(shouldStartHidden('darwin',[],{wasOpenedAsHidden:true},true),true);
  assert.equal(shouldStartHidden('win32',['Grabbr.exe'],{},true),false);
  assert.equal(shouldStartHidden('win32',['Grabbr.exe','--hidden'],{},false),false);
});

test('native status wordt consistent genormaliseerd', () => {
  assert.deepEqual(normalizeState('win32', { openAtLogin: true, wasOpenedAtLogin: true }, true), {
    supported: true,
    openAtLogin: true,
    desired: true,
    wasOpenedAtLogin: true,
    wasOpenedAsHidden: false
  });
});
