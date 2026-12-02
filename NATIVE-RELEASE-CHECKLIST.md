# Grabbr 0.8.0 — native releasechecklist

Gebruik deze checklist per exacte commit en tag. Een lege bewijsregel is **niet geslaagd**. Bewaar bij iedere stap de datum, tester, platform/OS-versie, artifactnaam, SHA-256 en een korte resultaatnotitie.

## 1. Bron- en dependencygates

| Gate | Vereist bewijs | Status |
| --- | --- | --- |
| `package.json` en volledige `package-lock.json` zijn 0.8.0 | commit-SHA en lockfile package-count > 50 | ☐ |
| Schone installatie | volledige uitvoer van `npm ci --ignore-scripts --no-audit --no-fund` | ☐ |
| Tests | `npm test` zonder failures | ☐ |
| Statische checks | `npm run check` zonder failures | ☐ |
| Production/runtime-audit | `Grabbr-0.8.0-npm-audit-production.json`; 0 high en 0 critical | ☐ |
| Development/build-audit | volledig rapport plus `Grabbr-0.8.0-dependency-audit-summary.json`; 0 critical en iedere high expliciet beoordeeld | ☐ |
| SBOM | geldige `Grabbr-0.8.0-CycloneDX.json` | ☐ |
| Taggate | `v0.8.0` wijst naar dezelfde geteste commit op de stabiele branch | ☐ |

## 2. Geautomatiseerde packaged smoke

De releaseworkflow moet op de echte unpacked app van beide native jobs bewijzen: processtart, lokaal hoofdvenster, preload-API, `app:info`-IPC-roundtrip, renderer-ready-handshake, juiste versie/platform/architectuur en schone exit.

| Platform | Vereist bewijs | Status |
| --- | --- | --- |
| macOS arm64 | workflowlog `Packaged smoke-test geslaagd: 0.8.0 darwin/arm64` | ☐ |
| Windows x64 | workflowlog `Packaged smoke-test geslaagd: 0.8.0 win32/x64` | ☐ |

## 3. macOS arm64 — artifact- en installatietest

Test zowel `Grabbr-0.8.0-macOS-arm64.dmg` als de ZIP op een echte Apple Silicon-Mac.

- [ ] SHA-256 komt overeen met `Grabbr-0.8.0-SHA256SUMS.txt`.
- [ ] DMG mount; app kan naar `/Applications` worden gekopieerd; ZIP behoudt appstructuur.
- [ ] Executable is arm64; `codesign --verify --deep --strict --verbose=4` slaagt.
- [ ] Leg expliciet vast dat 0.8.0 ad-hoc signed/niet genotariseerd is, tenzij echte Developer ID/notarisatiebewijs aanwezig is.
- [ ] Eerste start, Dock-activatie, menubalk, settings en normaal afsluiten werken.
- [ ] **Start met besturingssysteem** start exact deze app na uit-/inloggen verborgen/op de achtergrond; daarna weer uitschakelen.
- [ ] Schermopnametoestemming: weigeren, later toestaan en herstarten zijn begrijpelijk en crashvrij.
- [ ] Venster-, scherm- en gebiedscapture werken; test minimaal twee displays en mixed DPI indien beschikbaar.
- [ ] Bij uitgeschakelde optie voor nieuw venster blijft de eerste carousel-open na cold start in één venster.
- [ ] Met de optie ingeschakeld blijven twee annotatievensters onafhankelijk.
- [ ] Clipboard-PNG, OCR-tekst plus notificatie, opslaan, projectautosave, undo/redo en projectreopen werken.
- [ ] Updatecontrole toont 0.8.0 correct; expliciete download vraagt geen locatie, toont direct voortgang en gebruikt `~/Downloads`.
- [ ] Checksum-success geeft reveal/open vrij; een bewust fout manifest of gewijzigde asset wordt verwijderd/geblokkeerd.
- [ ] Onverwachte `window.open`, externe navigatie en redirects openen geen popup en vervangen geen Grabbr-content.

## 4. Windows x64 — Setup en Portable

Test `Grabbr-0.8.0-Windows-x64-Setup.exe` en `Grabbr-0.8.0-Windows-x64-Portable.exe` op een schone x64-Windowsmachine of VM.

- [ ] SHA-256 van beide executables komt overeen.
- [ ] Setup installeert, Startmenu/desktopshortcut werken en uninstall verwijdert de app zonder gebruikersbestanden onverwacht te wissen.
- [ ] Portable start zonder installatie en blijft gescheiden van een geïnstalleerde kopie voor single-instanceverwachtingen.
- [ ] Leg expliciet vast dat artifacts unsigned zijn en SmartScreen kunnen activeren, tenzij geldig Authenticodebewijs aanwezig is.
- [ ] **Start met besturingssysteem** start exact de geïnstalleerde executable verborgen/op de achtergrond; daarna weer uitschakelen.
- [ ] Traymenu, globale hotkeys, single-instance, instellingen en normaal afsluiten werken.
- [ ] Venster-, scherm- en gebiedscapture werken op 100%, 125% en 150% display scaling waar beschikbaar.
- [ ] Cold-start carousel-open respecteert vensterhergebruik; multiwindowmodus blijft werken.
- [ ] Clipboard-PNG, lokale Windows OCR, notificatie, opslaan, projectautosave en projectreopen werken.
- [ ] Update-download gaat zonder dialoog direct naar `%USERPROFILE%\Downloads`, toont voortgang en overschrijft geen bestaand bestand.
- [ ] Checksum-success en checksum-mismatch zijn beide praktisch getest.
- [ ] Onverwachte popup, navigatie en redirect worden geblokkeerd.

## 5. Draft-release en publicatie

- [ ] Draft bevat exact DMG, macOS ZIP, Windows Setup, Windows Portable, SHA-256-manifest, productionaudit, developmentaudit, audit-samenvatting en CycloneDX-SBOM.
- [ ] Bestandsnamen en versie zijn overal 0.8.0; geen 0.7.9-validatierapporten of tijdelijke buildmappen staan in de commit.
- [ ] Release notes noemen geen nieuwe gebruikersfunctionaliteit en behouden de 0.7.9-fixes voor vensterhergebruik en directe download naar Downloads.
- [ ] Alle bovenstaande native resultaten zijn door een tweede persoon of op een tweede machine beoordeeld waar mogelijk.
- [ ] De Draft Release wordt pas handmatig gepubliceerd nadat alle harde gates groen zijn.

## Beslisregel

**Geen releaseclaim bij een mislukte of niet uitgevoerde `npm ci`, test, check, productionaudit, developmentaudit/review, SBOM, packaged smoke of relevante native praktijktest.** Een ongetekende/ad-hoc build kan functioneel worden beoordeeld, maar is geen bewijs van signing, notarization of SmartScreen-reputatie.
