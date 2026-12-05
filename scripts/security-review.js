'use strict';

function uniqueSorted(values) {
  return [...new Set((values || []).map(value => String(value)))].sort();
}

function sameSet(left, right) {
  const a = uniqueSorted(left);
  const b = uniqueSorted(right);
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function packageVersion(lock, node) {
  const value = lock?.packages?.[node]?.version;
  return typeof value === 'string' ? value : null;
}

function evaluateTemporaryException({ finding, review, lock, pkg, productionCounts, now = new Date() }) {
  const reasons = [];
  const candidates = (review?.findings || []).filter(entry =>
    entry.package === finding.package &&
    entry.severity === finding.severity &&
    entry.scope === 'development/build' &&
    entry.decision === 'temporary-exception'
  );
  const entry = candidates.length === 1 ? candidates[0] : null;

  if (review?.schemaVersion !== 2) reasons.push('review-schema-is-not-2');
  if (!entry) reasons.push(candidates.length > 1 ? 'multiple-matching-exceptions' : 'no-matching-exception');
  if (!entry) return { accepted:false, reasons, entry:null, installedVersions:[] };

  if (entry.requiresProductionAuditZero !== true || Number(productionCounts?.total ?? -1) !== 0) {
    reasons.push('production-audit-is-not-zero');
  }

  const runtimeDependencies = {
    ...(pkg?.dependencies || {}),
    ...(pkg?.optionalDependencies || {})
  };
  if (Object.prototype.hasOwnProperty.call(runtimeDependencies, finding.package)) {
    reasons.push('package-is-a-runtime-dependency');
  }

  if (typeof entry.auditRange !== 'string' || entry.auditRange !== finding.range) {
    reasons.push('audit-range-mismatch');
  }
  if (!sameSet(entry.advisories, finding.advisories) || uniqueSorted(finding.advisories).length === 0) {
    reasons.push('advisory-set-mismatch');
  }
  if (!sameSet(entry.expectedNodes, finding.nodes) || uniqueSorted(finding.nodes).length === 0) {
    reasons.push('audit-node-set-mismatch');
  }

  const installedVersions = uniqueSorted((finding.nodes || []).map(node => packageVersion(lock, node)).filter(Boolean));
  if (installedVersions.length !== uniqueSorted(finding.nodes).length) {
    reasons.push('audit-node-missing-from-lockfile');
  }
  if (!sameSet(entry.allowedVersions, installedVersions) || installedVersions.length === 0) {
    reasons.push('installed-version-mismatch');
  }

  const requiredLockPackages = entry.requiredLockPackages || {};
  if (Object.keys(requiredLockPackages).length < 2) reasons.push('dependency-chain-not-bounded');
  for (const [node, version] of Object.entries(requiredLockPackages)) {
    if (packageVersion(lock, node) !== version) reasons.push(`lock-package-mismatch:${node}`);
  }

  const validUntil = Date.parse(entry.validUntil || '');
  const nowValue = now instanceof Date ? now.getTime() : Date.parse(String(now));
  if (!Number.isFinite(validUntil) || !Number.isFinite(nowValue) || nowValue > validUntil) {
    reasons.push('exception-expired');
  }

  if (!Array.isArray(entry.reassessmentTriggers) || entry.reassessmentTriggers.length < 4) {
    reasons.push('reassessment-triggers-missing');
  }
  if (!Array.isArray(entry.riskControls) || entry.riskControls.length < 3) {
    reasons.push('risk-controls-missing');
  }
  if (typeof entry.rationale !== 'string' || entry.rationale.length < 80) reasons.push('rationale-too-short');
  if (typeof entry.remediation !== 'string' || entry.remediation.length < 80) reasons.push('remediation-too-short');

  return { accepted:reasons.length === 0, reasons, entry, installedVersions };
}

module.exports = { evaluateTemporaryException, sameSet, uniqueSorted };
