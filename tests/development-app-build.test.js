const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const commandPath = path.join(root, 'build-macos-development-app.command');
const command = fs.readFileSync(commandPath, 'utf8');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const building = fs.readFileSync(path.join(root, 'BUILDING.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const developmentNotice = fs.readFileSync(path.join(root, 'DEVELOPMENT-BUILD.txt'), 'utf8');
const builder = require('../electron-builder.development.js');
const {
  resolveAppIdentity,
  isolatedUserDataPath,
  defaultPicturesPath
} = require('../src/app-identity.js');

function ordered(source, parts) {
  let previous = -1;
  for (const part of parts) {
    const next = source.indexOf(part);
    assert.ok(next > previous, `${part} staat niet in veilige volgorde`);
    previous = next;
  }
}

test('developmentidentity is herkenbaar en volledig gescheiden van stable data', () => {
  const stable = resolveAppIdentity({ build: { appId: 'com.grabbr.app' } });
  const development = resolveAppIdentity({ grabbr: { buildChannel: 'development' } });
  assert.equal(stable.name, 'Grabbr');
  assert.equal(stable.development, false);
  assert.equal(isolatedUserDataPath('/Users/test/Library/Application Support', stable), null);
  assert.equal(defaultPicturesPath('/Users/test/Pictures', stable), '/Users/test/Pictures/Grabbr');
  assert.deepEqual(development, {
    channel: 'development',
    development: true,
    name: 'Grabbr Development',
    appId: 'com.grabbr.app.development',
    userDataDirectoryName: 'Grabbr Development',
    picturesDirectoryName: 'Grabbr Development'
  });
  assert.equal(isolatedUserDataPath('/Users/test/Library/Application Support', development), '/Users/test/Library/Application Support/Grabbr Development');
  assert.equal(defaultPicturesPath('/Users/test/Pictures', development), '/Users/test/Pictures/Grabbr Development');
});

test('main configureert developmentnaam en userData vóór de single-instance lock', () => {
  ordered(main, [
    "const appIdentity = resolveAppIdentity(packageMetadata)",
    'app.setName(appIdentity.name)',
    "app.setPath('userData', developmentUserDataPath)",
    'acquireSingleInstance(app,focusOrOpenSecondInstance)'
  ]);
  assert.match(main, /defaultPicturesPath\(app\.getPath\('pictures'\), appIdentity\)/);
});

test('development builder maakt alleen een unpacked app met aparte bundle-ID en zonder release-updatebron', () => {
  assert.equal(builder.productName, 'Grabbr Development');
  assert.equal(builder.appId, 'com.grabbr.app.development');
  assert.equal(builder.directories.output, 'release-development');
  assert.deepEqual(builder.mac.target, ['dir']);
  assert.equal(builder.mac.identity, null);
  assert.equal(builder.mac.hardenedRuntime, false);
  assert.equal(builder.extraMetadata.name, 'grabbr-development');
  assert.equal(builder.extraMetadata.grabbr.buildChannel, 'development');
  assert.equal(builder.extraMetadata.grabbr.githubRepository, '');
  assert.deepEqual(builder.extraResources, [{ from: 'DEVELOPMENT-BUILD.txt', to: 'DEVELOPMENT-BUILD.txt' }]);
});

test('dubbelklikbaar command controleert prerequisites, valideert en bouwt in tijdelijke kopie', () => {
  assert.ok(fs.statSync(commandPath).mode & 0o100, 'commandbestand moet executable zijn');
  assert.match(command, /^#!\/bin\/bash/);
  assert.match(command, /Darwin/);
  assert.match(command, /Node\.js 26/);
  assert.match(command, /npm 11/);
  assert.match(command, /command -v codesign/);
  assert.match(command, /Object\.keys\(lock\.packages\|\|\{\}\)\.length/);
  assert.match(command, /LOCK_PACKAGE_COUNT.*-le 50/s);
  ordered(command, [
    'mktemp -d',
    'rsync -a',
    'npm install --package-lock-only --ignore-scripts --no-audit --no-fund',
    'npm ci --no-audit --no-fund',
    'npm test',
    'npm run check',
    'electron-builder --config electron-builder.development.js --mac dir --publish never',
    'codesign --force --deep --sign -',
    'codesign --verify --deep --strict',
    'Development-app naar vaste lokale testlocatie kopiëren'
  ]);
  assert.match(command, /uitsluitend in de tijdelijke kopie een volledige lockfile gegenereerd/);
  assert.doesNotMatch(command, /git\s+(tag|push)|gh\s+release/);
  assert.match(command, /GEEN Developer ID-signature en NIET genotariseerd/);
  assert.match(command, /com\.grabbr\.app\.development/);
  assert.match(command, /Start met besturingssysteem/);
});

test('ingebedde waarschuwing en documentatie begrenzen de developmentbuild duidelijk', () => {
  for (const text of [developmentNotice, building, readme]) {
    assert.match(text, /Grabbr Development/);
    assert.match(text, /com\.grabbr\.app\.development/);
    assert.match(text, /Developer ID/);
    assert.match(text, /niet genotariseerd|NIET genotariseerd/i);
  }
  assert.match(building, /build-macos-development-app\.command/);
  assert.match(building, /local-macos-build\/Grabbr Development\.app/);
  assert.match(building, /Start met besturingssysteem/);
});
