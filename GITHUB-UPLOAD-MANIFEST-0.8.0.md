# Definitief GitHub-uploadmanifest — Grabbr 0.8.0 final

Dit manifest vergelijkt de final development-source met de laatst bevestigde Grabbr 0.8.0 RC2-source (bron-ZIP SHA-256 `6baaa23994b27ab0656f26fca885851a8647009b835c0d897c75aeb44aa69d82`). Alle paden zijn relatief aan de repository-root. Handmatig uploaden verwijdert oude bestanden niet: voer **toevoegen**, **vervangen** en **verwijderen** expliciet uit.

## Toevoegen

- `FINAL-READINESS-0.8.0.md`
- `security/dependency-audit-review.json`
- `tests/dependency-audit-policy.test.js`

## Vervangen

- `.github/workflows/ci.yml`
- `.github/workflows/release.yml`
- `BUILDING.md`
- `CHANGELOG.md`
- `DEVELOPMENT-BUILD.txt`
- `GITHUB-UPLOAD-MANIFEST-0.8.0.md`
- `LOCAL-VALIDATION.txt`
- `NATIVE-RELEASE-CHECKLIST.md`
- `README.md`
- `RELEASE.md`
- `generate-lockfile-macos.command`
- `generate-lockfile-windows.bat`
- `package.json`
- `scripts/cleanup-validation-output.js`
- `scripts/dependency-audit.js`
- `tests/local-validation-helpers-077.test.js`
- `tests/release-security-evidence.test.js`
- `tests/validation-cleanup.test.js`

## Voorwaardelijk vervangen na de verplichte lokale validatie

- `package-lock.json` — vervang dit bestand uitsluitend nadat de lokale helper een volledige lockfile met meer dan 50 package entries heeft gegenereerd en gevalideerd; de root-only lockfile in de ZIP is bytegelijk aan RC2 en mag niet over een volledige GitHub-lockfile worden geschreven

## Verwijderen

- `GITHUB-UPLOAD-MANIFEST-0.8.0-RC2.md`
- `RC2-READINESS-0.8.0.md`

## Niet gewijzigd; behouden zoals bevestigd in RC2

Alle appcode en functionele tests buiten de hierboven genoemde audit/validationtests blijven bytegelijk aan RC2. Dit omvat onder meer `main.js`, `src/connection-model.js`, `src/connector-geometry.js`, `src/canvas-engine.js`, `src/renderer.js`, `src/open-intent.js`, `src/grabbr-dropdown.js`, OCR, autosave/history, schema 3 en de bijbehorende regressietests.

## Verplichte lokale lockfile- en securitygate vóór upload

De ZIP bevat bewust rootmetadata in `package-lock.json`, omdat de volledige npm-boom in de afleveromgeving niet kon worden opgehaald. Overschrijf de bestaande volledige GitHub-lockfile niet met deze root-only variant.

1. Pak de source-ZIP uit op macOS of Windows.
2. Start `generate-lockfile-macos.command` of `generate-lockfile-windows.bat`.
3. De helper genereert de volledige lockfile en probeert `npm audit fix` uitsluitend zonder `--force`, package-lock-only en met scripts uitgeschakeld.
4. Controleer dat `package-lock.json` meer dan 50 entries bevat en Electron `45.5.0` plus electron-builder `26.18.1` behoudt.
5. Controleer in `release-evidence/`:
   - `Grabbr-0.8.0-npm-audit-production.json`: 0 high en 0 critical (bij de bevestigde lokale audit: 0 vulnerabilities);
   - `Grabbr-0.8.0-npm-audit-development.json`: volledige dev/build-audit;
   - `Grabbr-0.8.0-dependency-audit-summary.json`: geen development critical en geen onbeoordeelde high;
   - `Grabbr-0.8.0-CycloneDX.json`: geldige CycloneDX-SBOM.
6. Upload daarna pas de volledig gegenereerde `package-lock.json` samen met alle bestanden onder Toevoegen/Vervangen.

## Niet uploaden

`node_modules/`, `release*/`, `local-macos-build/`, `dist/`, `release-evidence/`, `smoke-results/`, `.DS_Store`, logs, `.app`, `.exe`, DMG en andere gegenereerde artifacts. `release-evidence/` wordt lokaal bewaard voor review maar door `.gitignore` buiten de commit gehouden; GitHub Actions maakt bij de exacte commit nieuwe evidence-artifacts.

## Releasevolgorde

1. Upload eerst naar een developmentbranch.
2. Laat CI volledig slagen en controleer de vier dependency-evidencebestanden.
3. Merge exact de beoordeelde commit naar de stabiele branch.
4. Maak nog geen tag totdat `NATIVE-RELEASE-CHECKLIST.md` is afgerond.
5. De gebruiker maakt daarna zelf `v0.8.0`; GitHub Actions bouwt de native artifacts en maakt uitsluitend een Draft Release.

Upload de inhoud van `Grabbr-0.8.0-final-development-source/` naar de repository-root, niet de buitenste map.
