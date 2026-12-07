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

test('releasejobs gebruiken Node 26, actuele acties, exacte installs en minimale rechten', () => {

  const actions = [
    'actions/checkout',
    'actions/setup-node',
    'actions/upload-artifact',
    'actions/download-artifact',
    'softprops/action-gh-release'
  ];

  for (const action of actions) {
    const escapedAction = action.replace('/', '\\/');

    const pattern = new RegExp(
      'uses:\\s*' + escapedAction +
      '@[0-9a-f]{40}\\s+#\\s+v\\d+\\.\\d+\\.\\d+'
    );

    assert.match(
      release,
      pattern,
      action + ' moet een volledige commit-SHA en versiecommentaar hebben'
    );
  }

  assert.doesNotMatch(release, /uses:\s*[^\n]+@v\d/);

  assert.match(release, /permissions:\s*\n\s*contents: read/);

  assert.match(
    release,
    /draft-release:[\s\S]*?permissions:\s*\n\s*contents: write/
  );

  assert.doesNotMatch(release, /npm install --no-audit/);

  assert.ok((release.match(/npm ci/g) || []).length >= 3);

  assert.equal((release.match(/node-version: 26/g) || []).length, 3);

  assert.match(release, /npm run lockfile:verify/);

});

test('Dependabot onderhoudt npm en GitHub Actions wekelijks en afzonderlijk',()=>{

  assert.match(dependabot,/package-ecosystem: npm/);

  assert.match(dependabot,/package-ecosystem: github-actions/);

  assert.equal((dependabot.match(/interval: weekly/g)||[]).length,2);

});