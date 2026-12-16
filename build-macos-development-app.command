#!/bin/bash
set -u

ROOT="$(cd "$(dirname "$0")" && pwd)"
OUTPUT_DIR="$ROOT/local-macos-build"
DEST_APP="$OUTPUT_DIR/Grabbr Development.app"
WORK_DIR=""

cleanup() {
  if [ -n "$WORK_DIR" ] && [ -d "$WORK_DIR" ]; then
    /bin/rm -rf -- "$WORK_DIR"
  fi
}
trap cleanup EXIT INT TERM

finish() {
  code="$1"
  echo
  if [ "$code" -eq 0 ]; then
    echo "============================================================"
    echo "SUCCESS: Grabbr Development is lokaal gebouwd."
    echo "App: $DEST_APP"
    echo "============================================================"
  else
    echo "============================================================"
    echo "FAILED: de lokale development-app is niet gebouwd."
    echo "Lees de fout hierboven; de officiële releaseflow is niet gewijzigd."
    echo "============================================================"
  fi
  printf '\nDruk op Enter om Terminal te sluiten...'
  read -r _
  exit "$code"
}

fail() {
  echo "FOUT: $1"
  finish 1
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

printf '%s\n' \
  "Grabbr — lokale macOS development-app" \
  "Bronmap: $ROOT" \
  "Doel: $DEST_APP" \
  "" \
  "Deze build heet 'Grabbr Development', gebruikt een afzonderlijke bundle-ID" \
  "en afzonderlijke gebruikersdata. Hij wordt alleen ad-hoc verzegeld:" \
  "GEEN Developer ID-signature en NIET genotariseerd."

[ "$(/usr/bin/uname -s)" = "Darwin" ] || fail "dit dubbelklikscript werkt uitsluitend op macOS."
command -v node >/dev/null 2>&1 || fail "Node.js ontbreekt. Installeer Node.js 26 met npm 11."
command -v npm >/dev/null 2>&1 || fail "npm ontbreekt. Installeer Node.js inclusief npm."
command -v codesign >/dev/null 2>&1 || fail "codesign ontbreekt. Installeer de Xcode Command Line Tools."
[ -x /usr/bin/rsync ] || fail "/usr/bin/rsync ontbreekt."
[ -x /usr/bin/ditto ] || fail "/usr/bin/ditto ontbreekt."
[ -x /usr/libexec/PlistBuddy ] || fail "PlistBuddy ontbreekt."

NODE_MAJOR="$(node -p "Number(process.versions.node.split('.')[0])" 2>/dev/null)" || fail "Node.js-versie kon niet worden gelezen."
[ "$NODE_MAJOR" = "26" ] 2>/dev/null || fail "Node.js 26 is vereist; gevonden: $(node --version 2>/dev/null)."
NPM_MAJOR="$(npm --version | cut -d. -f1)" || fail "npm-versie kon niet worden gelezen."
[ "$NPM_MAJOR" = "11" ] 2>/dev/null || fail "npm 11 is vereist; gevonden: $(npm --version 2>/dev/null)."

for required in package.json package-lock.json electron-builder.development.js DEVELOPMENT-BUILD.txt main.js preload.js overlay-preload.js; do
  [ -s "$ROOT/$required" ] || fail "vereist bronbestand ontbreekt of is leeg: $required"
done
for required_dir in src assets tests; do
  [ -d "$ROOT/$required_dir" ] || fail "vereiste bronmap ontbreekt: $required_dir"
done

echo
echo "--- Package- en lockfileconsistentie ---"
LOCK_PACKAGE_COUNT="$(node -e '
  const fs=require("node:fs");
  const root=process.argv[1];
  const pkg=JSON.parse(fs.readFileSync(root+"/package.json","utf8"));
  const lock=JSON.parse(fs.readFileSync(root+"/package-lock.json","utf8"));
  if(!/^\d+\.\d+\.\d+$/.test(pkg.version))throw new Error(`ongeldige stabiele pakketversie: ${pkg.version}`);
  if(lock.version!==pkg.version||lock.packages?.[""]?.version!==pkg.version)throw new Error("package-lock.json-versie wijkt af");
  if(JSON.stringify(lock.packages?.[""]?.devDependencies)!==JSON.stringify(pkg.devDependencies))throw new Error("lockfile rootdependencies wijken af");
  console.log(Object.keys(lock.packages||{}).length);
' "$ROOT")"
[ "$?" -eq 0 ] || finish 1
if [ "$LOCK_PACKAGE_COUNT" -gt 50 ] 2>/dev/null; then
  echo "Volledige bron-lockfile gevonden ($LOCK_PACKAGE_COUNT packages); de tijdelijke build gebruikt die exact."
else
  echo "WAARSCHUWING: de bron-lockfile bevat alleen rootmetadata."
  echo "Voor deze lokale testbuild wordt uitsluitend in de tijdelijke kopie een volledige lockfile gegenereerd."
  echo "De bron-lockfile blijft ongewijzigd; gebruik de bestaande lockfilevalidatiehelper vóór commit/release."
fi

if /usr/bin/pgrep -f '/Grabbr Development.app/Contents/MacOS/Grabbr Development' >/dev/null 2>&1; then
  fail "sluit de actieve Grabbr Development-app en start deze build opnieuw."
fi

WORK_DIR="$(/usr/bin/mktemp -d "${TMPDIR:-/tmp}/grabbr-development-build.XXXXXX")" || fail "tijdelijke bouwmap kon niet worden gemaakt."
STAGE="$WORK_DIR/source"
/bin/mkdir -p "$STAGE" || fail "tijdelijke bronmap kon niet worden gemaakt."

run_step "Bron veilig naar tijdelijke bouwmap kopiëren" /usr/bin/rsync -a \
  --exclude node_modules \
  --exclude release \
  --exclude release-development \
  --exclude release-test \
  --exclude local-macos-build \
  --exclude dist \
  --exclude release-evidence \
  --exclude smoke-results \
  --exclude .git \
  --exclude .DS_Store \
  "$ROOT/" "$STAGE/"

cd "$STAGE" || fail "tijdelijke bouwmap kon niet worden geopend."
run_step "Node.js-versie" node --version
run_step "npm-versie" npm --version
if [ "$LOCK_PACKAGE_COUNT" -le 50 ] 2>/dev/null; then
  run_step "Volledige lockfile alleen in tijdelijke bouwkopie genereren" npm install --package-lock-only --ignore-scripts --no-audit --no-fund
fi
run_step "Exacte dependencies uit tijdelijke package-lock installeren" npm ci --no-audit --no-fund
run_step "Volledige testsuite" npm test
run_step "Statische JavaScript-controles" npm run check
run_step "Release-readiness en repositoryhygiëne" npm run release:readiness
run_step "Unpacked macOS development-app bouwen" ./node_modules/.bin/electron-builder --config electron-builder.development.js --mac dir --publish never

BUILT_APP="$(/usr/bin/find "$STAGE/release-development" -type d -name 'Grabbr Development.app' -print -quit 2>/dev/null)"
[ -n "$BUILT_APP" ] && [ -x "$BUILT_APP/Contents/MacOS/Grabbr Development" ] || fail "electron-builder leverde geen complete Grabbr Development.app op."

BUNDLE_ID="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$BUILT_APP/Contents/Info.plist" 2>/dev/null)" || fail "bundle-ID kon niet worden gelezen."
[ "$BUNDLE_ID" = "com.grabbr.app.development" ] || fail "onverwachte bundle-ID: $BUNDLE_ID"
[ -s "$BUILT_APP/Contents/Resources/DEVELOPMENT-BUILD.txt" ] || fail "developmentwaarschuwing ontbreekt in de appbundle."

run_step "Lokale ad-hoc sealing" /usr/bin/codesign --force --deep --sign - "$BUILT_APP"
run_step "Ad-hoc seal controleren" /usr/bin/codesign --verify --deep --strict --verbose=2 "$BUILT_APP"

/bin/mkdir -p "$OUTPUT_DIR" || fail "doelmap kon niet worden gemaakt."
if [ -e "$DEST_APP" ]; then
  /bin/rm -rf -- "$DEST_APP" || fail "vorige development-app kon niet veilig worden vervangen."
fi
run_step "Development-app naar vaste lokale testlocatie kopiëren" /usr/bin/ditto --rsrc --extattr "$BUILT_APP" "$DEST_APP"
/usr/bin/xattr -dr com.apple.quarantine "$DEST_APP" >/dev/null 2>&1 || true
run_step "Gekopieerde app controleren" /usr/bin/codesign --verify --deep --strict --verbose=2 "$DEST_APP"

ARCHITECTURE="$(/usr/bin/file "$DEST_APP/Contents/MacOS/Grabbr Development")"
echo
echo "Klaar."
echo "App: $DEST_APP"
echo "Architectuur: $ARCHITECTURE"
echo "Gebruikersdata: $HOME/Library/Application Support/Grabbr Development"
echo "Standaard screenshots: $HOME/Pictures/Grabbr Development"
echo
echo "Zelfstandig testen:"
echo "1. Open Finder en dubbelklik op Grabbr Development.app."
echo "2. Open PNG, JPEG en WebP via startscherm, Bestand-menu en traymenu; controleer dat het origineel ongewijzigd blijft."
echo "3. Test Openen met/naar app slepen, annoteren, opslaan, history-heropenen en zowel nieuw venster als vensterhergebruik."
echo "4. Test Dock-activatie, normale capturemodi, globale hotkeys en vensters sluiten/heropenen."
echo "5. Schakel in de development-app 'Start met besturingssysteem' in, log uit/in en test de verborgen loginstart."
echo "6. Schakel die optie weer uit vóór je de development-app definitief verwijdert."
echo "7. Notificatiebranding is bij een ad-hoc, niet-genotariseerde build niet representatief voor een officiële Developer ID-build."

/usr/bin/open -R "$DEST_APP" >/dev/null 2>&1 || true
printf '\nGrabbr Development nu zelfstandig starten? [j/N] '
read -r launch_answer
case "$launch_answer" in
  j|J|y|Y) /usr/bin/open -n "$DEST_APP" ;;
esac

finish 0
