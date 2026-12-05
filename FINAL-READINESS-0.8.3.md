# Grabbr 0.8.3 — lokale readiness

Deze development-source bouwt uitsluitend voort op de door de gebruiker praktisch bevestigde `Grabbr-0.8.2-development-source.zip` met SHA-256 `7cefbc67eabf8a98c6b458db20c0d9900b860dd29301699601ecd971141d82b5`.

## Scope

- Geen nieuwe gebruikersfunctionaliteit of rewrite; versie blijft exact `0.8.3`.
- Electron blijft exact `45.5.0`; electron-builder blijft exact `26.18.1`.
- BrowserWindow-, session-, CSP-, navigatie-, popup-, externe-URL- en IPC-grenzen blijven gericht aangescherpt.
- Onbetrouwbare `.grabbr`-projectbestanden behouden begrensde ZIP-, JSON-, schema- en afbeeldingsvalidatie.
- Pull-request-CI behoudt afzonderlijke verplichte tests, statische checks en securitygate als basis voor een beschermde `main`.
- De bestaande tag-triggered Draft Release-flow blijft behouden; deze bron maakt geen tag, release of binaries.

## Securitycorrectie

- `tar@7.5.24` komt uitsluitend via electron-builder 26.18.1 → app-builder-lib 26.18.1 en via @electron/rebuild 4.2.1 → node-gyp 12.4.0 in development/build-tooling terecht.
- Alle onderzochte tar-advisories vereisen een overgang naar tar 8; volledige dekking vereist minimaal `8.0.2`.
- app-builder-lib 26.18.1 en node-gyp 12.4.0 verklaren tar 8 niet compatibel. Daarom is geen `overrides`, `npm audit fix --force`, electron-builder-downgrade of onnodige Electron-upgrade toegepast.
- `security/dependency-audit-review.json` schema 2 bevat één tijdelijke uitzondering voor exact `tar@7.5.24`, auditnode `node_modules/tar`, range `<=8.0.1`, de exact waargenomen twintig GHSA-ID's en de vastgelegde dependencyketen.
- De uitzondering vereist `npm audit --omit=dev` met **0 vulnerabilities totaal** en vervalt automatisch na 2026-12-19 23:59:59 UTC.
- Iedere nieuwe/ontbrekende advisory, versie-, node-, range-, keten-, scope- of datumafwijking blokkeert opnieuw. Development critical blokkeert altijd. Development moderate blijft report-only volledig zichtbaar in audit evidence en CycloneDX-SBOM.
- Zie `SECURITY-REVIEW-0.8.3.md` voor besluit, risico's, triggers en herbeoordeling.

## In deze Linux-omgeving uitgevoerd

- Node.js `24.22.1` en npm `11.21.2` gebruikt.
- `npm run check`: geslaagd, inclusief `scripts/security-review.js`.
- Nieuwe securityreview-grenstests: **6/6 geslaagd**.
- Bijgewerkte dependency-audit-policytests: **5/5 geslaagd**.
- Volledige source-suite is uitgevoerd; alle source-/gedragstests slagen. Alleen de bestaande lockfilegate kan in deze omgeving niet slagen omdat de verplichte packagefeed Electron/electron-builder met HTTP 403 blokkeert en de development-source daarom bewust root-only lockmetadata bevat.
- Er is geen native `.app` of `.exe` gebouwd of geclaimd.

## Nog lokaal uitvoeren op macOS of Windows

1. Pak de source-ZIP uit.
2. Gebruik Node.js 24 en npm 11.
3. Start `generate-lockfile-macos.command` of `generate-lockfile-windows.bat`.
4. Controleer dat `package-lock.json` meer dan 50 package entries bevat, versie `0.8.3` vermeldt en exact `tar@7.5.24` via de vastgelegde dev/buildketen bevat.
5. Bevestig `npm test` zonder failures, `npm run check` en `npm run security:release` groen. De audit-samenvatting moet `result: pass` tonen en de tar-review mag geen rejection reasons bevatten.
6. Controleer dat de productionaudit 0 vulnerabilities totaal meldt en dat development moderate volledig in evidence/SBOM staat.
7. Test de zelfstandige development-app, inclusief capture, OCR, clipboard, snapping op verschillende zoom/DPI, detach/resnap, curves, stappen, Undo/Redo, autosave/history en `.grabbr`-roundtrip.
8. Voer de native packaged smoke-tests op macOS arm64 en Windows x64 uit vóór een latere release.
9. Upload daarna alleen volgens `GITHUB-UPLOAD-MANIFEST-0.8.3.md` via een `feature/*`- of `fix/*`-pull request naar `main`.

Er zijn bewust geen binaries, tag, GitHub-release, branchwijziging of GitHub-instelling gemaakt.
