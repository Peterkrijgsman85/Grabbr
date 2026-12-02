# Grabbr 0.8.0 final — release readiness

Deze development-source is gebaseerd op de laatst bevestigde RC2-source met SHA-256 `6baaa23994b27ab0656f26fca885851a8647009b835c0d897c75aeb44aa69d82`. Er zijn geen native `.app`-/`.exe`-artifacts, tag of GitHub-release gemaakt.

## Functionele basis behouden

De finalisatie verandert geen appfunctionaliteit. Behouden zijn onder meer kader- en ellips-snapping met acht punten, onafhankelijke connector-endpoints, detach/resnap/selection-handoff, Recht/Gebogen/Automatisch, grab points, custom dropdowns, frisse startsemantiek voor expliciet Open Grabbr, OCR, autosave/history, schema 3, copy/paste, Undo/Redo, DPI/zoom en export zonder editorhandles.

## Security- en dependencybeleid

1. `npm audit --omit=dev --audit-level=high` is de harde production/runtime-releasegate. Iedere high of critical finding blokkeert.
2. `npm audit --audit-level=high` controleert daarnaast de volledige development/build-boom en wordt integraal als JSON-evidence bewaard.
3. Critical development/build-findings blokkeren. High findings moeten expliciet voorkomen in `security/dependency-audit-review.json`; een niet-beoordeelde high finding blokkeert.
4. De lokale helpers proberen eerst `npm audit fix --package-lock-only --ignore-scripts --no-fund --audit-level=critical`. Dit gebruikt bewust geen `--force`, wijzigt Electron 45.5.0/electron-builder 26.18.1 niet in `package.json` en is beperkt tot een veilige lockfile-remediation.
5. De gemelde `minimatch`-keten is als development/build-only beoordeeld. De door npm voorgestelde electron-builder 25.1.0-wijziging is breaking en wordt voor 0.8.0 niet toegepast.
6. De gemelde high `tar`-finding wordt eerst via de niet-geforceerde lockfile-remediation aangepakt. Blijft deze daarna aanwezig terwijl production/runtime nul high/critical blijft, dan is de expliciete tijdelijke build-toolingbeoordeling in het reviewbestand vereist en blijft het volledige auditrapport bewijs.

## Evidence

Een geslaagde securityrun maakt en bewaart:

- `release-evidence/Grabbr-0.8.0-npm-audit-production.json`
- `release-evidence/Grabbr-0.8.0-npm-audit-development.json`
- `release-evidence/Grabbr-0.8.0-dependency-audit-summary.json`
- `release-evidence/Grabbr-0.8.0-CycloneDX.json`

GitHub CI uploadt deze evidence bij iedere run. De tagworkflow voegt alle vier bestanden toe aan de Draft Release. Lokale validatie verwijdert `node_modules/`, maar bewaart `release-evidence/` voor beoordeling; de map blijft via `.gitignore` buiten de commit.

## Validatiestatus van deze sourcelevering

- De RC2-bron-ZIP is opnieuw gehasht en zonder ZIP-fouten uitgepakt.
- Alle **565/565** functionele, renderer/model/DOM-, platform-, releasecontract- en securitypolicytests buiten de afzonderlijke volledige-lockfilegate zijn geslaagd.
- De volledige `npm test` staat op **565/566**: uitsluitend `tests/package-lock.test.js` faalt omdat de meegeleverde lockfile bewust alleen rootmetadata bevat.
- `npm run check` is volledig geslaagd.
- De auditbeslislogica is deterministisch gevalideerd: production high blokkeert; een exact op GHSA beoordeelde dev-only high finding kan uitsluitend bij production zero passeren. Ook de CycloneDX-outputvalidatie is met een geldige fixture geslaagd.
- Deze sandbox kan de volledige npm-boom niet ophalen: de verplichte packagefeed retourneert HTTP 403 voor Electron. Daardoor konden de echte `npm audit`, veilige tar-lockfilefix en echte `npm sbom` hier niet worden herhaald. De gebruiker moet die volledige lockfile/audits op macOS of Windows genereren met de helper.
- De gebruiker moet daarna bevestigen dat de productionaudit nul vulnerabilities/high/critical bevat, de veilige tar-remediation is toegepast of expliciet beoordeeld, alle **566/566** tests groen zijn en de vier evidencebestanden bestaan.

## Finale lokale gate

macOS: dubbelklik `generate-lockfile-macos.command`.

Windows: dubbelklik `generate-lockfile-windows.bat`.

Maak pas daarna een commit op de developmentbranch. Bouw uitsluitend via GitHub Actions en maak pas een tag nadat `NATIVE-RELEASE-CHECKLIST.md` volledig met bewijs is afgerond.
