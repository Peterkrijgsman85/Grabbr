#!/bin/bash

# Grabbr 0.7.10 development-source: generate and validate the full npm lockfile.
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR" || {
  echo "FAILED: de Grabbr-bronmap kon niet worden geopend."
  printf '\nDruk op Enter om Terminal te sluiten...'
  read -r _
  exit 1
}

finish() {
  code="$1"
  echo
  if [ "$code" -eq 0 ]; then
    echo "============================================================"
    echo "SUCCESS: package-lock.json is gegenereerd en lokaal gevalideerd."
    echo "============================================================"
  else
    echo "============================================================"
    echo "FAILED: lokale validatie is gestopt. Lees de fout hierboven."
    echo "package-lock.json is niet verwijderd; corrigeer de fout en probeer opnieuw."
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

echo "Grabbr 0.7.10 — volledige lokale lockfile-validatie"
echo "Bronmap: $SCRIPT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "FAILED: Node.js is niet gevonden. Installeer Node.js 22 of nieuwer."
  finish 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "FAILED: npm is niet gevonden. Installeer Node.js inclusief npm."
  finish 1
fi

run_step "Node.js-versie" node --version
run_step "npm-versie" npm --version
run_step "Volledige package-lock.json genereren" npm install --package-lock-only --ignore-scripts --no-audit --no-fund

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
run_step "Dependency-audit en CycloneDX-SBOM" npm run security:release
finish 0
