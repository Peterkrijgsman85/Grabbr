const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
const lock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json'),'utf8'));

test('packageversie is stabiele semver en blijft dynamisch consistent met de lockfile',()=>{
  assert.match(pkg.version,/^\d+\.\d+\.\d+$/);
  assert.equal(lock.version,pkg.version);
  assert.equal(lock.packages[''].version,pkg.version);
});

test('builddependencies blijven exact gepind zonder releaseversies in de test',()=>{
  for(const dependency of ['electron','electron-builder']){
    const version=pkg.devDependencies[dependency];
    assert.match(version,/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/);
    assert.equal(lock.packages[''].devDependencies[dependency],version);
  }
});

test('changelog bevat een sectie voor de pakketversie',()=>{
  const changelog=fs.readFileSync(path.join(root,'CHANGELOG.md'),'utf8');
  const escaped=pkg.version.replace(/\./g,'\\.');
  assert.match(changelog,new RegExp(`^## ${escaped}(?:\\s|$)`,'m'));
});
