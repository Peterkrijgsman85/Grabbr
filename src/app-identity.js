'use strict';

const path = require('node:path');

const STABLE_IDENTITY = Object.freeze({
  channel: 'stable',
  development: false,
  name: 'Grabbr',
  appId: 'com.grabbr.app',
  userDataDirectoryName: null,
  picturesDirectoryName: 'Grabbr'
});

const DEVELOPMENT_IDENTITY = Object.freeze({
  channel: 'development',
  development: true,
  name: 'Grabbr Development',
  appId: 'com.grabbr.app.development',
  userDataDirectoryName: 'Grabbr Development',
  picturesDirectoryName: 'Grabbr Development'
});

function resolveAppIdentity(packageMetadata = {}) {
  if (packageMetadata?.grabbr?.buildChannel === 'development') return { ...DEVELOPMENT_IDENTITY };
  return {
    ...STABLE_IDENTITY,
    appId: packageMetadata?.build?.appId || STABLE_IDENTITY.appId
  };
}

function isolatedUserDataPath(appDataPath, identity) {
  if (!identity?.development) return null;
  if (typeof appDataPath !== 'string' || !appDataPath.trim()) throw new TypeError('appDataPath ontbreekt.');
  return path.join(appDataPath, identity.userDataDirectoryName);
}

function defaultPicturesPath(picturesPath, identity) {
  if (typeof picturesPath !== 'string' || !picturesPath.trim()) throw new TypeError('picturesPath ontbreekt.');
  return path.join(picturesPath, identity?.picturesDirectoryName || STABLE_IDENTITY.picturesDirectoryName);
}

module.exports = {
  STABLE_IDENTITY,
  DEVELOPMENT_IDENTITY,
  resolveAppIdentity,
  isolatedUserDataPath,
  defaultPicturesPath
};
