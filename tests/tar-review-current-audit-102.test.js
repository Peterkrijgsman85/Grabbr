'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pkg = require('../package.json');
const review = require('../security/dependency-audit-review.json');
const { evaluateTemporaryException } = require('../scripts/security-review');

const ORIGINAL_20 = Object.freeze([
  'GHSA-25mm-r35j-6hgm',
  'GHSA-mhqm-9wj8-w7r4',
  'GHSA-jmj2-9c5q-vw73',
  'GHSA-hqgx-p3r3-2cfg',
  'GHSA-gvrf-jx37-rjv5',
  'GHSA-6wwr-g865-f46r',
  'GHSA-4pf9-5fpx-xmr6',
  'GHSA-3wwj-8j6r-q339',
  'GHSA-98v3-7xjr-fg83',
  'GHSA-wpwg-r92p-fjjh',
  'GHSA-rgjp-p5j7-w36x',
  'GHSA-qv2w-fc3h-pm27',
  'GHSA-p96f-8xj2-g85p',
  'GHSA-mpg7-vg3p-wc3m',
  'GHSA-ffhw-4r4q-5cwv',
  'GHSA-7c32-79xj-j3jp',
  'GHSA-72fp-85cc-g945',
  'GHSA-xm6h-2993-3ch9',
  'GHSA-9hmx-4f52-v64x',
  'GHSA-9239-v992-p74f',
]);
const APPROVED_NEW = Object.freeze([
  'GHSA-343g-5v7x-x325',
  'GHSA-5qxq-cgm8-6j7r',
]);

function upper(value) {
  return String(value).toUpperCase();
}

function reviewedLock(entry) {
  return {
    packages: Object.fromEntries(
      Object.entries(entry.requiredLockPackages).map(([node, version]) => [node, { version }]),
    ),
  };
}

test('current npm tar delta is case-insensitively exactly the two approved advisories', () => {
  const entry = review.findings.find(item => item.package === 'tar');
  const existing = new Set(ORIGINAL_20.map(upper));
  const current = entry.advisories.map(upper);
  const added = current.filter(value => !existing.has(value));
  const removed = [...existing].filter(value => !new Set(current).has(value));

  assert.equal(new Set(current).size, 22);
  assert.deepEqual(added.sort(), APPROVED_NEW.map(upper).sort());
  assert.deepEqual(removed, []);
  assert.deepEqual(entry.advisories.slice(-2), APPROVED_NEW);
});

test('the exact current 22-item tar finding passes the bounded temporary review', () => {
  const entry = review.findings.find(item => item.package === 'tar');
  const finding = {
    package: 'tar',
    severity: 'high',
    range: '<=8.0.1',
    nodes: ['node_modules/tar'],
    advisories: [...entry.advisories],
    effects: [],
  };
  assert.deepEqual(finding.effects, []);
  const result = evaluateTemporaryException({
    finding,
    review,
    lock: reviewedLock(entry),
    pkg,
    productionCounts: { total: 0 },
    now: new Date('2026-12-08T22:16:05+01:00'),
  });
  assert.equal(result.accepted, true, result.reasons.join(', '));
  assert.deepEqual(result.reasons, []);
});

test('a 23rd tar advisory remains fail-closed', () => {
  const entry = review.findings.find(item => item.package === 'tar');
  const result = evaluateTemporaryException({
    finding: {
      package: 'tar',
      severity: 'high',
      range: '<=8.0.1',
      nodes: ['node_modules/tar'],
      advisories: [...entry.advisories, 'GHSA-1111-2222-3333'],
      effects: [],
    },
    review,
    lock: reviewedLock(entry),
    pkg,
    productionCounts: { total: 0 },
    now: new Date('2026-12-08T22:16:05+01:00'),
  });
  assert.equal(result.accepted, false);
  assert.ok(result.reasons.includes('advisory-set-mismatch'));
});
