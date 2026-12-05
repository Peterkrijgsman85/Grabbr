#!/bin/bash

# Grabbr 1.0.0 development-source: generate, safely remediate and validate the npm lockfile.
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
VALIDATION_STATE="${TMPDIR:-/tmp}/grabbr-validation-state-$$-${RANDOM}.json"
cd "$SCRIPT_DIR" || {
  echo "FAILED: de Grabbr-bronmap kon niet worden geopend."
  printf '\nDruk op Enter om Terminal te sluiten...'
  read -r _
  exit 1
}

finish() {
  code="$1"
  /bin/rm -f -- "$VALIDATION_STATE"
  echo
  if [ "$code" -eq 0 ]; then
    echo "============================================================"
    echo "SUCCESS: package-lock.json is gegenereerd en lokaal gevalideerd."
    echo "============================================================"
  else
    echo "============================================================"
    echo "FAILED: lokale validatie is gestopt. Lees de fout hierboven."
    echo "package-lock.json is niet verwijderd; corrigeer de fout en probeer opnieuw."
    echo "Gegenereerde output blijft bij een fout beschikbaar voor troubleshooting."
    echo "============================================================"
  fi
  printf '\nDruk op Enter om Terminal te sluiten...'
  read -r _
  exit "$code"
}

run_step() {
  label="$1"
  shift
  echo
  echo "--- $label ---"
  "$@"
  status=$?
  if [ "$status" -ne 0 ]; then
    echo "FOUT bij: $label (exitcode $status)"
    finish "$status"
  fi
}

echo "Grabbr 1.0.0 — volledige lokale lockfile- en securityvalidatie"
echo "Bronmap: $SCRIPT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "FAILED: Node.js is niet gevonden. Installeer Node.js 26 met npm 11."
  finish 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "FAILED: npm is niet gevonden. Installeer Node.js inclusief npm."
  finish 1
fi

run_step "Node.js-versie" node --version
run_step "npm-versie" npm --version
NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
NPM_MAJOR="$(npm --version | cut -d. -f1)"
if [ "$NODE_MAJOR" != "26" ] || [ "$NPM_MAJOR" != "11" ]; then
  echo "FAILED: deze source vereist Node.js 26 en npm 11; gevonden Node $NODE_MAJOR en npm $NPM_MAJOR."
  finish 1
fi
run_step "Beginsituatie van gegenereerde validatiemappen vastleggen" node scripts/cleanup-validation-output.js snapshot "$VALIDATION_STATE" "$SCRIPT_DIR"
run_step "Volledige package-lock.json genereren" npm install --package-lock-only --ignore-scripts --no-audit --no-fund
run_step "Veilige niet-breaking auditfix in package-lock.json proberen" npm run audit:fix:safe

echo
echo "--- Bestaande node_modules veilig verwijderen ---"
if [ -d "$SCRIPT_DIR/node_modules" ]; then
  /bin/rm -rf -- "$SCRIPT_DIR/node_modules"
  status=$?
  if [ "$status" -ne 0 ] || [ -e "$SCRIPT_DIR/node_modules" ]; then
    echo "FOUT: node_modules kon niet veilig worden verwijderd."
    finish 1
  fi
else
  echo "Geen bestaande node_modules-map gevonden."
fi

run_step "Schone installatie uit package-lock.json" npm ci --ignore-scripts --no-audit --no-fund
run_step "Volledige testsuite" npm test
run_step "Statische JavaScript-controles" npm run check
run_step "Release-readiness en repositoryhygiëne" npm run release:readiness
echo
echo "Securityreview: alleen exact tar@7.5.24 in de vastgelegde dev/buildketen kan tijdelijk worden geaccepteerd; iedere versie-, advisory-, scope-, node-, keten- of datumafwijking blokkeert."
run_step "Production- en development-audit, begrensde review plus CycloneDX-SBOM" npm run security:release
run_step "Tijdelijke validatie-output opruimen" node scripts/cleanup-validation-output.js cleanup "$VALIDATION_STATE" "$SCRIPT_DIR"
finish 0
