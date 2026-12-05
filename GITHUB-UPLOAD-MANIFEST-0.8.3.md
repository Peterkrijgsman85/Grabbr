# GitHub-uploadmanifest — Grabbr 0.8.3

Dit manifest vergelijkt deze development-source exact met de bevestigde `Grabbr-0.8.2-development-source.zip` (SHA-256 `7cefbc67eabf8a98c6b458db20c0d9900b860dd29301699601ecd971141d82b5`).

## Eerst lokaal valideren

1. Pak de source-ZIP uit op macOS of Windows.
2. Gebruik Node.js 24 en npm 11.
3. Start `generate-lockfile-macos.command` of `generate-lockfile-windows.bat`.
4. Upload de daardoor volledig gegenereerde `package-lock.json`, niet de root-only lockmetadata uit de oorspronkelijke ZIP.
   Controleer bovendien `SECURITY-REVIEW-0.8.3.md`: de tijdelijke review geldt alleen exact voor `tar@7.5.24` en vervalt op 2026-12-19.
5. Vereist vóór de pull request: `npm test` zonder failures, `npm run check` groen en `npm run security:release` met production=0, development critical=0 en een geldige niet-verlopen exacte tar-review.
6. Maak daarna een `feature/*`- of `fix/*`-branch vanaf `main` en open een pull request. Verwijder of wijzig `develop` niet automatisch.

## Toevoegen — 15

- `.github/PULL_REQUEST_TEMPLATE.md`
- `CONTRIBUTING.md`
- `FINAL-READINESS-0.8.3.md`
- `GITHUB-BRANCH-PROTECTION.md`
- `GITHUB-UPLOAD-MANIFEST-0.8.3.md`
- `SECURITY-REVIEW-0.8.3.md`
- `scripts/generate-artifact-manifest.js`
- `scripts/security-review.js`
- `scripts/verify-lockfile.js`
- `src/ipc-security.js`
- `src/project-format-secure.js`
- `tests/process-release-083.test.js`
- `tests/project-security-083.test.js`
- `tests/security-hardening-083.test.js`
- `tests/security-review-boundary.test.js`

## Vervangen — 22

- `.github/workflows/ci.yml`
- `.github/workflows/release.yml`
- `ARCHITECTURE.md`
- `BUILDING.md`
- `CHANGELOG.md`
- `DEVELOPMENT-BUILD.txt`
- `LOCAL-VALIDATION.txt`
- `NATIVE-RELEASE-CHECKLIST.md`
- `README.md`
- `RELEASE.md`
- `generate-lockfile-macos.command`
- `generate-lockfile-windows.bat`
- `main.js`
- `package-lock.json`
- `package.json`
- `scripts/dependency-audit.js`
- `security/dependency-audit-review.json`
- `tests/dependency-audit-policy.test.js`
- `src/browser-window-security.js`
- `src/index.html`
- `src/overlay.html`
- `src/project-format.js`

## Verwijderen — 2

- `FINAL-READINESS-0.8.2.md`
- `GITHUB-UPLOAD-MANIFEST-0.8.2.md`

## Niet uploaden

- de development-source-ZIP en het losse SHA-256-controlebestand;
- `node_modules/`, `release/`, `release-development/`, `local-macos-build/`, `release-evidence/` en `smoke-results/`;
- `.app`, `.dmg`, `.exe` of andere binaries;
- lokale logs, npm-cache of tijdelijke validatiebestanden.

## GitHub-instellingen

Deze levering wijzigt geen branches, branch protection, rulesets, tags of releases. Configureer na de eerste PR-run handmatig de drie verplichte checks uit `GITHUB-BRANCH-PROTECTION.md`. Houd bestaande tags immutable en behoud de tag-triggered Draft Release-flow.

## Releasegrens

Maak in deze fase geen tag of GitHub-release. Test eerst lokaal en via de PR-CI. Pas na volledige native validatie mag een nieuwe, nooit eerder gebruikte `v0.8.3`-tag op de goedgekeurde `main`-commit worden gezet.
