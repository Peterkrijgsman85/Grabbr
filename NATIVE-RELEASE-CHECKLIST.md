# Grabbr 0.8.3 — native releasechecklist

Gebruik deze checklist per exacte commit en tag. Een lege bewijsregel is **niet geslaagd**. Bewaar bij iedere stap de datum, tester, platform/OS-versie, artifactnaam, SHA-256 en een korte resultaatnotitie.

## 1. Bron- en dependencygates

| Gate | Vereist bewijs | Status |
| --- | --- | --- |
| `package.json` en volledige `package-lock.json` zijn 0.8.3 | commit-SHA en lockfile package-count > 50 | ☐ |
| Schone installatie | volledige uitvoer van `npm ci --ignore-scripts --no-audit --no-fund` | ☐ |
| Tests | `npm test` zonder failures | ☐ |
| Statische checks | `npm run check` zonder failures | ☐ |
| Production/runtime-audit | `Grabbr-0.8.3-npm-audit-production.json`; 0 vulnerabilities totaal voor de tijdelijke tar-review en in elk geval 0 high/critical | ☐ |
| Development/build-audit | volledig rapport plus samenvatting; 0 critical, high alleen via exacte niet-verlopen review, moderate volledig report-only vastgelegd | ☐ |
| SBOM | geldige `Grabbr-0.8.3-CycloneDX.json` | ☐ |
| Taggate | `v0.8.3` wijst naar dezelfde geteste commit op de stabiele branch | ☐ |

## 2. Geautomatiseerde packaged smoke

De releaseworkflow moet op de echte unpacked app van beide native jobs bewijzen: processtart, lokaal hoofdvenster, preload-API, `app:info`-IPC-roundtrip, renderer-ready-handshake, juiste versie/platform/architectuur en schone exit.

| Platform | Vereist bewijs | Status |
| --- | --- | --- |
| macOS arm64 | workflowlog `Packaged smoke-test geslaagd: 0.8.3 darwin/arm64` | ☐ |
| Windows x64 | workflowlog `Packaged smoke-test geslaagd: 0.8.3 win32/x64` | ☐ |

## 3. macOS arm64 — artifact- en installatietest

Test zowel `Grabbr-0.8.3-macOS-arm64.dmg` als de ZIP op een echte Apple Silicon-Mac.

- [ ] SHA-256 komt overeen met `Grabbr-0.8.3-SHA256SUMS.txt`.
- [ ] DMG mount; app kan naar `/Applications` worden gekopieerd; ZIP behoudt appstructuur.
- [ ] Executable is arm64; `codesign --verify --deep --strict --verbose=4` slaagt.
- [ ] Leg expliciet vast dat 0.8.3 ad-hoc signed/niet genotariseerd is, tenzij echte Developer ID/notarisatiebewijs aanwezig is.
- [ ] Eerste start, Dock-activatie, menubalk, settings en normaal afsluiten werken.
- [ ] **Start met besturingssysteem** start exact deze app na uit-/inloggen verborgen/op de achtergrond; daarna weer uitschakelen.
- [ ] Schermopnametoestemming: weigeren, later toestaan en herstarten zijn begrijpelijk en crashvrij.
- [ ] Venster-, scherm- en gebiedscapture werken; test minimaal twee displays en mixed DPI indien beschikbaar.
- [ ] Bij uitgeschakelde optie voor nieuw venster blijft de eerste carousel-open na cold start in één venster.
- [ ] Met de optie ingeschakeld blijven twee annotatievensters onafhankelijk.
- [ ] Clipboard-PNG, OCR-tekst plus notificatie, opslaan, projectautosave, undo/redo en projectreopen werken.
- [ ] Updatecontrole toont 0.8.3 correct; expliciete download vraagt geen locatie, toont direct voortgang en gebruikt `~/Downloads`.
- [ ] Checksum-success geeft reveal/open vrij; een bewust fout manifest of gewijzigde asset wordt verwijderd/geblokkeerd.
- [ ] Onverwachte `window.open`, externe navigatie en redirects openen geen popup en vervangen geen Grabbr-content.
- [ ] Een te groot, beschadigd of van extra ZIP-items voorzien `.grabbr`-bestand wordt met een duidelijke fout geweigerd.

## 4. Windows x64 — Setup en Portable

Test `Grabbr-0.8.3-Windows-x64-Setup.exe` en `Grabbr-0.8.3-Windows-x64-Portable.exe` op een schone x64-Windowsmachine of VM.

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
- [ ] Een te groot, beschadigd of van extra ZIP-items voorzien `.grabbr`-bestand wordt met een duidelijke fout geweigerd.

## 5. Draft-release en publicatie

- [ ] Draft bevat exact DMG, macOS ZIP, Windows Setup, Windows Portable, artifactmanifest, SHA-256-manifest, productionaudit, developmentaudit, audit-samenvatting en CycloneDX-SBOM.
- [ ] Bestandsnamen en versie zijn overal 0.8.3; geen 0.7.9-validatierapporten of tijdelijke buildmappen staan in de commit.
- [ ] Release notes noemen geen nieuwe gebruikersfunctionaliteit en behouden de 0.7.9-fixes voor vensterhergebruik en directe download naar Downloads.
- [ ] Alle bovenstaande native resultaten zijn door een tweede persoon of op een tweede machine beoordeeld waar mogelijk.
- [ ] De Draft Release wordt pas handmatig gepubliceerd nadat alle harde gates groen zijn.

## Beslisregel

**Geen releaseclaim bij een mislukte of niet uitgevoerde `npm ci`, test, check, productionaudit, developmentaudit/review, SBOM, packaged smoke of relevante native praktijktest.** Een ongetekende/ad-hoc build kan functioneel worden beoordeeld, maar is geen bewijs van signing, notarization of SmartScreen-reputatie.

## 0.8.3 gerichte regressiecheck

Voer dit op **beide** doelplatformen uit voordat de Draft Release wordt gepubliceerd:

- [ ] Bovenbalk toont compacte iconen voor Instellingen, Kopiëren en Opslaan; hover en screenreadernaam volgen de gekozen Na-kopiëren-actie.
- [ ] Alle drie Na-kopiëren-acties werken ongewijzigd: alleen kopiëren, sluiten en minimaliseren/verbergen.
- [ ] Leeg startscherm toont de vier actuele platformhotkeys in één rustige groep zonder losse tegels of dubbele capture-/projectknoppen; **Bestand → Project openen…** werkt.
- [ ] Linker toolbar blijft bruikbaar bij normaal en laag venster; carousel scrolt horizontaal zonder verticale scrollbar of afgeknipte bediening.
- [ ] History-item toont op macOS **Toon in Finder** en op Windows **Tonen in Verkenner**; test export, projectfallback, bronfallback en zichtbaar ontbrekend-bestandbericht.
- [ ] Stap slepen snapt met het middelpunt op ieder kader- en ellipsanker, volgt move/resize, kan detach/resnap en respecteert Option/Alt.
- [ ] Step Undo/Redo, copy/paste als ongesnapte kopie, autosave, history reopen en `.grabbr`-reopen blijven intact; nummering loopt door.
- [ ] Native **Help → Help bij Grabbr** opent rechtstreeks de volledige lokale sectie **Instellingen → Help** zonder netwerk; de gear en menu/tray openen standaard **Algemeen**.
- [ ] Help opent daarnaast via F1, de zichtbare `?`-knop en het traymenu in hetzelfde Instellingen-venster; herhaald openen focust dezelfde instance en activeert Help zonder layoutproblemen.
- [ ] Open Instellingen via macOS-menubalk en Windows System Tray: contentmaat is normaal 1040×820, minimum 840×680, Algemeen toont geen overbodige verticale scrollbar en navigatie/acties blijven netjes uitgelijnd.
- [ ] Herhaal Instellingen en Help op een kleine workarea: het venster blijft binnen het beschikbare scherm, navigatie wordt horizontaal en het laatste Help-onderwerp blijft via interne scroll bereikbaar zonder document-/outer scrollbar.
- [ ] Rechtsklik een carouselitem en klik de revealactie normaal met de muis: de actie moet afgaan en niet alleen het menu sluiten. Herhaal met buitenklik, die juist alleen het menu sluit.
- [ ] Test reveal met (a) bestaande export, (b) ontbrekende export maar bestaand project, (c) alleen beheerde bron en (d) alle bestanden verwijderd. Alleen (d) mag een zichtbare fout geven.
- [ ] Benader met een stap, pijlpunt en lijneindpunt langzaam een kader én ellips: de acht ankers verschijnen vanaf 60 zichtbare CSS-pixels; binnen 30 CSS-pixels licht precies één anker actief op en snapt het gesleepte punt exact. Controleer binnen/buiten de grens (30/30,01 en 60/60,01) op alle acht ankers bij 30%, 50%, 100% en 200% editorzoom, DPR 1/2 en Windows 125%/150%. Pak een grote stap excentrisch vast en bevestig dat het badge-middelpunt — niet de pointer — wordt gemeten. Herhaal met Option/Alt om snapping én feedback te omzeilen.
- [ ] Controleer dat Shift en alle andere toetsen/modifiers op het rustige startscherm dezelfde caphoogte, fontgrootte, padding en verticale centrering hebben in macOS- én Windows-notatie.
- [ ] Controleer dat Instellingen in het macOS-appmenu en Windows System Tray-menu exact hetzelfde tandwiel als de bovenbalk gebruikt, scherp op native menuschaal en zonder afwijkend fallbackicoon.
- [ ] Lees de lokale Help steekproefsgewijs voor capture, OCR, alle tools, snapping/detach/resnap, curves/grab points, pijlstijlen, geschiedenis/.grabbr/autosave, kopieeropties, hotkeys, updates, permissies en troubleshooting; er mogen geen externe links of layoutbreuken zijn.
