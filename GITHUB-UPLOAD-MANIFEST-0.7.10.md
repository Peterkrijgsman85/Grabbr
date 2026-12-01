# GitHub-uploadmanifest — Grabbr 0.7.10

Dit manifest vergelijkt de meegeleverde 0.7.10 development-source met de aangeleverde laatste 0.7.9 update-download-fix-source. Gebruik repository-root als basis voor alle paden.

**Belangrijk:** handmatig uploaden/uitpakken overschrijft bestanden, maar verwijdert oude bestanden niet. Voer daarom alle drie categorieën expliciet uit.

## Toevoegen

```text
GITHUB-UPLOAD-MANIFEST-0.7.10.md
NATIVE-RELEASE-CHECKLIST.md
RELEASE-READINESS-0.7.10.md
scripts/dependency-audit.js
scripts/generate-sbom.js
scripts/validate-smoke-receipt.js
src/browser-window-security.js
src/packaged-smoke.js
src/path-geometry.js
tests/browser-window-security.test.js
tests/packaged-smoke.test.js
tests/path-geometry.test.js
tests/release-security-evidence.test.js
```

## Vervangen

Vervang deze bestaande GitHub-bestanden volledig door de versies uit de ZIP:

```text
.github/workflows/ci.yml
.github/workflows/release.yml
.gitignore
ARCHITECTURE.md
BUILDING.md
CHANGELOG.md
DEVELOPMENT-BUILD.txt
LOCAL-VALIDATION.txt
README.md
RELEASE.md
build-macos-arm64-test-app.sh
build-macos-development-app.command
generate-lockfile-macos.command
generate-lockfile-windows.bat
main.js
package-lock.json
package.json
src/arrow-style.js
src/index.html
tests/release-workflow.test.js
```

`package-lock.json` staat bewust in deze lijst. De ZIP bevat nog alleen de bekende rootmetadata-lockfile zolang de lokale lockfile-releasegate niet is uitgevoerd. Genereer en valideer de volledige lockfile met de helper en commit daarna die volledige gevalideerde versie vóór tagging.

## Verwijderen

Deze verouderde 0.7.9-resultaatbestanden verdwijnen niet automatisch bij handmatige upload en moeten expliciet uit GitHub worden verwijderd:

```text
RELEASE-READINESS-0.7.9.md
VALIDATION-RESULTS.txt
```

Reden: beide documenten beschrijven de oude 0.7.9-kandidaat, oude testaantallen en de toenmalige incomplete gate. Ze naast de 0.7.10-documentatie laten staan is misleidend. Verwijder geen andere bronbestanden zonder een afzonderlijke reden.

## Niet naar GitHub uploaden

De volgende gegenereerde of lokale mappen/bestanden horen niet in de bronrepository:

```text
node_modules/
release/
release-development/
release-test/
local-macos-build/
dist/
release-evidence/
smoke-results/
.DS_Store
*.log
```

Ook de buitenste ZIP-mapnaam en de ZIP zelf zijn geen repositorysubmap. Upload de **inhoud** vanaf de repository-root; maak dus niet per ongeluk `Grabbr-0.7.10-development-source/` als extra map in GitHub.

## Controle na handmatige upload

1. Controleer dat alle paden onder Toevoegen bestaan.
2. Controleer dat beide paden onder Verwijderen werkelijk weg zijn.
3. Controleer dat geen generated map is gecommit.
4. Voer de volledige lockfilehelper uit en commit de resulterende `package-lock.json`.
5. Laat CI slagen; maak pas daarna `v0.7.10` op de stabiele commit.
