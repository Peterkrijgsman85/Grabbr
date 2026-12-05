'use strict';

const packageMetadata = require('./package.json');
const base = packageMetadata.build;

module.exports = {
  ...base,
  appId: 'com.grabbr.app.development',
  productName: 'Grabbr Development',
  directories: {
    ...base.directories,
    output: 'release-development'
  },
  mac: {
    ...base.mac,
    target: ['dir'],
    identity: null,
    hardenedRuntime: false,
    gatekeeperAssess: false,
    extendInfo: {
      ...base.mac.extendInfo,
      CFBundleDisplayName: 'Grabbr Development'
    }
  },
  extraResources: [
    {
      from: 'DEVELOPMENT-BUILD.txt',
      to: 'DEVELOPMENT-BUILD.txt'
    }
  ],
  extraMetadata: {
    name: 'grabbr-development',
    productName: 'Grabbr Development',
    grabbr: {
      ...packageMetadata.grabbr,
      githubRepository: '',
      buildChannel: 'development'
    }
  }
};
