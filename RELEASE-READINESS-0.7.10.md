# Grabbr 0.7.10 — release-readiness

Datum: 2026-12-01

## Oordeel

0.7.10 is opgezet als laatste onderhouds- en stabilisatierelease vóór 0.8.0, zonder nieuwe gebruikersfunctionaliteit. De bron behoudt de bevestigde 0.7.9-fixes voor vensterhergebruik en directe, geverifieerde updatedownload naar de standaardmap Downloads.

**Status van deze development-source: nog niet definitief releasegereed.** De meegeleverde `package-lock.json` bevat bij oplevering alleen rootmetadata. Daardoor kunnen `npm ci`, dependency-audit, SBOM, echte packaged smoke-tests en native artifactchecks nog niet als geslaagd worden geclaimd.

## Inhoudelijke stabilisatie

- Echte packaged smoke-contracten voor macOS arm64 en Windows x64 vóór artifactupload.
- Centrale blokkering van onverwachte pop-ups, externe navigatie en redirects op ieder BrowserWindow.
- Npm-auditrapport en CycloneDX-SBOM als release-evidence; high/critical bevindingen blokkeren de release.
- Volledige native checklist en exact GitHub-uploadmanifest.
- Kleine extractie van lineaire padgeometrie, zonder connectors, snapping of Bézier-functionaliteit te activeren.

## Lokale validatiestatus in de opleveromgeving

- 441/441 functionele, regressie-, security-, workflow- en contracttests buiten de afzonderlijke full-lockfile-gate: **geslaagd**.
- `npm run check`: **geslaagd**.
- Shellsyntax van de drie macOS/bash-helpers en YAML-parse van beide workflows: **geslaagd**.
- Gerichte regressies voor vensterhergebruik, destroyed-windowcleanup, directe download naar Downloads, voortgang, assets en SHA-256: **33/33 geslaagd**.
- Volledige `npm test`: **441/442**, uitsluitend doordat `tests/package-lock.test.js` de bekende root-only lockfile terecht weigert.
- Poging tot volledige lockfilegeneratie: **geblokkeerd** door HTTP 403 op `https://packagefeedproxy.microsoft.io/npm/electron`.
- Dependency-audit en SBOM: de scripts weigeren bewust te draaien op de onvolledige lockfile. Er wordt dus geen vals groen supply-chainbewijs geclaimd.
- Echte packaged smoke op macOS/Windows en native artifacttests: **niet uitvoerbaar in deze Linux-opleveromgeving**; de workflow en checklist moeten die gates op de doelplatformen afronden.

Een groene source-test vervangt deze ontbrekende lockfile- en native gates niet.

## Open harde gates

1. Genereer en commit een volledige `package-lock.json` met meer dan 50 package entries.
2. Verwijder `node_modules` en laat een schone `npm ci --ignore-scripts --no-audit --no-fund` slagen.
3. Laat `npm test` en `npm run check` volledig slagen op die installatie.
4. Laat `npm run security:release` een geldig auditrapport met 0 high/critical en een geldige CycloneDX-SBOM maken.
5. Laat de tagworkflow beide echte packaged smoke-tests slagen.
6. Rond `NATIVE-RELEASE-CHECKLIST.md` af op echte macOS arm64- en Windows x64-systemen.
7. Publiceer pas daarna de handmatig beoordeelde Draft Release.

## Basis voor 0.8.0

De richting is geschikt voor verdere uitbreiding zodra de bovenstaande gates groen zijn. Connectorrelaties moeten in 0.8.0 bij stabiele annotatie-ID's blijven; anchors/snapping, relatiegraph, routing en Bézier-geometrie horen in afzonderlijke domeinmodules en niet als extra vertakkingen in `main.js`, `renderer.js` of `canvas-engine.js`.
