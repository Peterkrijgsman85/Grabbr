const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const ci=fs.readFileSync(path.join(root,'.github/workflows/ci.yml'),'utf8');
const release=fs.readFileSync(path.join(root,'.github/workflows/release.yml'),'utf8');
const dependabot=fs.readFileSync(path.join(root,'.github/dependabot.yml'),'utf8');

test('pull requests en stabiele branches draaien dezelfde test- en checkflow',()=>{
  assert.match(ci,/pull_request:/);
  assert.match(ci,/branches:\s*\n\s*- main\s*\n\s*- master\s*\n\s*- stable/);
  assert.match(ci,/npm ci --ignore-scripts/);
  assert.match(ci,/run: npm test/);
  assert.match(ci,/run: npm run check/);
  assert.equal((ci.match(/node-version: 26/g)||[]).length,3);
  assert.equal((ci.match(/npm run lockfile:verify/g)||[]).length,3);
  assert.match(ci,/permissions:\s*\n\s*contents: read/);
});

test('releasejobs gebruiken Node 26, actuele acties, exacte installs en minimale rechten',()=>{
  for(const [action,sha,version] of [
    ['actions/checkout','3d3c42e5aac5ba805825da76410c181273ba90b1','v7.0.1'],
    ['actions/setup-node','949feb2413d6458794dcd2491c4babbbce0c15c1','v7.1.0'],
    ['actions/upload-artifact','cf430e030ddbb5b0abf93d22962f4752f3646cd9','v7.0.2'],
    ['actions/download-artifact','9000827ccba6bdab643e8b6fd33ac0654aef8333','v8.0.2'],
    ['softprops/action-gh-release','8a0cd651e5b2365bd640854a3fa5dfc70e4875f3','v3.0.4']
  ])assert.match(release,new RegExp(`${action.replace('/','\\/')}@${sha} # ${version.replace('.','\\.')}`));
  assert.doesNotMatch(release,/uses:\s*[^\n]+@v\d/);
  assert.match(release,/permissions:\s*\n\s*contents: read/);
  assert.match(release,/draft-release:[\s\S]*?permissions:\s*\n\s*contents: write/);
  assert.doesNotMatch(release,/npm install --no-audit/);
  assert.ok((release.match(/npm ci/g)||[]).length>=3);
  assert.equal((release.match(/node-version: 26/g)||[]).length,3);
  assert.match(release,/npm run lockfile:verify/);
});

test('Dependabot onderhoudt npm en GitHub Actions wekelijks en afzonderlijk',()=>{
  assert.match(dependabot,/package-ecosystem: npm/);
  assert.match(dependabot,/package-ecosystem: github-actions/);
  assert.equal((dependabot.match(/interval: weekly/g)||[]).length,2);
});
