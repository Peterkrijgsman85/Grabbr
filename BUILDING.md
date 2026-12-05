# Distributiebuilds maken

## Bronvalidatie voor 0.8.3

De eenvoudigste route is dubbelklikken op de helper voor het lokale platform:

- macOS: `generate-lockfile-macos.command`
- Windows: `generate-lockfile-windows.bat`

Beide helpers werken vanuit hun eigen scriptlocatie, controleren Node.js en npm, genereren de volledige lockfile, proberen eerst een niet-geforceerde package-lock-only auditfix, verwijderen de lokale `node_modules`, voeren een schone `npm ci` uit en draaien daarna tests, statische controles, gescheiden production/development-audits, de exact begrensde tijdelijke tar-review en CycloneDX-SBOM. Zie `SECURITY-REVIEW-0.8.3.md`; de review blokkeert bij iedere versie-, advisory-, scope-, node-, keten- of datumafwijking. Pas nadat **alle** gates slagen, verwijderen ze automatisch `node_modules/` plus uitsluitend tijdens die run nieuw ontstane outputmappen zoals `smoke-results/`, `release-test/`, `release-development/`, `local-macos-build/`, `release/` en `dist/`. Een gelijknamige optionele buildmap die al vóór de run bestond, blijft behouden.

De helper toont exact welke mappen zijn verwijderd en eindigt met **De bronmap is klaar voor GitHub-upload**. Bij een fout wordt deze succescleanup niet aangeroepen. Bij succes wordt `release-evidence/` eveneens behouden voor review en door `.gitignore` buiten GitHub gehouden. `package-lock.json`, source, tests, scripts, documentatie en configuratie worden nooit door de cleanup verwijderd.

De equivalente handmatige macOS-route is:

```bash
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
npm run audit:fix:safe
rm -rf node_modules
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run check
npm run security:release
rm -rf node_modules  # bewaar release-evidence voor review
```

De laatste regel hoort alleen na een volledig succesvolle handmatige run te worden uitgevoerd. Gebruik bij voorkeur de platformhelper: die bewaakt de volgorde en ruimt optionele output alleen op wanneer die aantoonbaar door dezelfde run is aangemaakt.

De validatiehelpers bouwen zelf geen `.app`, `.exe`, MSI of MSIX. De aparte lokale macOS-developmenthelper hieronder bouwt uitsluitend een unpacked test-`.app`; `npm run dist:*` blijft voor de officiële platformrelease.

## Zelfstandige lokale macOS-testapp

Dubbelklik op:

```text
build-macos-development-app.command
```

De helper:

1. controleert dat hij op macOS draait en dat Node.js 22+, npm, `codesign`, `rsync`, `ditto` en `PlistBuddy` beschikbaar zijn;
2. controleert versie-, dependency- en lockfileconsistentie;
3. kopieert de bron zonder `node_modules`, buildoutputs of Git-metadata naar een unieke tijdelijke map;
4. gebruikt een volledige bron-lockfile exact; als de aangeleverde bron alleen rootmetadata bevat, genereert hij uitsluitend in de tijdelijke kopie een volledige lockfile en laat hij de bron-lockfile onaangeraakt;
5. voert daar `npm ci`, `npm test` en `npm run check` uit;
6. bouwt alleen een unpacked macOS `dir`-target met `electron-builder.development.js`;
7. verifieert de aparte bundle-ID en developmentwaarschuwing, verzegelt lokaal ad-hoc en controleert die seal;
8. plaatst het resultaat op de vaste locatie:

```text
local-macos-build/Grabbr Development.app
```

De helper wijzigt de bron, `package.json`, `package-lock.json`, GitHub-tags en `.github/workflows/release.yml` niet. Een eerdere development-app op dezelfde vaste locatie wordt alleen vervangen wanneer die niet actief is. De officiële `release/`-map blijft onaangeraakt.

### Bewuste scheiding van de stabiele app

| Onderdeel | Stabiel | Lokale testbuild |
| --- | --- | --- |
| Zichtbare naam | Grabbr | Grabbr Development |
| Bundle-ID | `com.grabbr.app` | `com.grabbr.app.development` |
| Instellingen/history | `~/Library/Application Support/Grabbr` | `~/Library/Application Support/Grabbr Development` |
| Standaard screenshots | `~/Pictures/Grabbr` | `~/Pictures/Grabbr Development` |
| Updatebron | release-injectie | uitgeschakeld |
| Ondertekening | afhankelijk van release | alleen lokale ad-hoc seal |

Door de aparte bundle-ID, userData-map en executable kan de development-app naast een stabiele Grabbr-installatie bestaan. De single-instance-lock en het macOS-loginitem horen bij de developmentapp. Zelfgekozen hotkeys zijn wel systeembreed: macOS kan een combinatie weigeren wanneer de stabiele app of een andere app die al gebruikt.

### Starten en praktijktesten

Na een geslaagde build opent Finder bij de app. Start hem daarna rechtstreeks door op **Grabbr Development.app** te dubbelklikken, of gebruik:

```bash
open -n "local-macos-build/Grabbr Development.app"
```

Controleer minimaal:

- app starten zonder `npm start` en zonder actieve bron-Terminal;
- Dock-activatie nadat alleen het menubalkicoon actief is;
- menubalkmenu, globale hotkeys en single-instancegedrag;
- hoofd-, instellingen-, overlay- en annotatievensters openen en sluiten;
- capture- en schermopnamerechten voor de developmentbundle;
- **Start met besturingssysteem** inschakelen, uit-/inloggen en bevestigen dat de app verborgen start;
- daarna **Start met besturingssysteem weer uitschakelen vóór de development-app definitief wordt verwijderd**;
- notificatieflow functioneel controleren, maar niet de branding als releasebewijs behandelen.

De build is herkenbaar als **Grabbr Development**, bevat `Contents/Resources/DEVELOPMENT-BUILD.txt`, is **niet Developer ID-signed en niet genotariseerd** en mag niet als officiële release worden verspreid. Een ad-hoc appgebonden macOS-notificatie kan anders werken of een andere identiteit/icoon tonen dan een uiteindelijke Developer ID-signed en genotariseerde build.

Opnieuw bouwen gebruikt hetzelfde apppad, zodat een bestaand development-loginitem niet onnodig naar steeds wisselende tijdelijke paden verwijst. Sluit de development-app vóór een rebuild.

## Vooraf

Installeer Node.js 22+ en voer in deze map `npm install` uit. Voor de eerste prototypeversie zijn signing-variabelen niet nodig.

## Packaged smoke-test in de releaseworkflow

De tagworkflow bouwt op beide doelplatformen eerst een unpacked app. Die echte packaged runtime wordt met een tijdelijke testmodus gestart en moet een geldige receipt schrijven voor appstart, lokaal hoofdvenster, preload, renderer-ready, IPC, pakketversie en architectuur. Pas daarna worden DMG/ZIP of Setup/Portable genormaliseerd en geüpload. Deze testmodus is in een normale of unpackaged start uitgeschakeld.

De smoke-test vervangt de handmatige controles in `NATIVE-RELEASE-CHECKLIST.md` niet. De Linux-sandbox kan macOS- en Windows-artifacts niet betrouwbaar uitvoeren.

## macOS-build

Voer dit op een Mac uit:

```bash
npm ci --no-audit --no-fund
npm test
npm run check
npm run security:release
npm run dist:mac
```

Resultaat: een DMG en ZIP in `release/`. De build is niet ondertekend of genotariseerd. Accepteer hem handmatig via Privacy en beveiliging. Geef daarna schermopnametoegang en start de app opnieuw.

Let op: een unsigned of ad-hoc macOS-testbuild kan geen betrouwbare appgebonden native UNNotification tonen. OCR gebruikt dan de developmentfallback via `osascript`; het zichtbare systeemicoon hoort bij die fallback en is geen indicatie van de uiteindelijke signed Grabbr-app. Test definitieve Grabbr-notificatiebranding uitsluitend met een packaged, code-signed build.

De bestaande source-only Apple Silicon bootstrap blijft voor compatibiliteit beschikbaar:

```bash
./build-macos-arm64-test-app.sh
```

Dit maakt `release-test/Grabbr.app`. Deze bootstrapbundle vereist geen Node.js/npm op de test-Mac, maar downloadt bij de eerste start de officiële Electron arm64-runtime, controleert de officiële SHA-256, valideert de volledige ZIP-layout, extraheert met system `unzip`, controleert Resources/Frameworks/CodeResources/symlinks en verifieert daarna de Developer ID-signatuur van de ongewijzigde officiële Electron-runtime. Na payloadinjectie is het eindresultaat alleen ad-hoc verzegeld.

Gebruik deze historische bootstrap niet voor de hier beschreven loginitem-, gebruikersdata- of naast-een-stabiele-installatie-tests: hij heeft niet de nieuwe volledig gescheiden developmentidentiteit. Gebruik daarvoor uitsluitend `build-macos-development-app.command`. Gebruik `npm run dist:mac` op een Mac met geïnstalleerde dependencies voor de reguliere distributiebuild.

## Windows-build

Voer dit op Windows uit:

```powershell
npm ci --no-audit --no-fund
npm test
npm run check
npm run security:release
npm run dist:win
```

Resultaat: een NSIS-installer en portable executable in `release\`. De build is niet ondertekend en kan daarom SmartScreen activeren.

## Waarom op het doelplatform bouwen?

De JavaScript-bron is gedeeld, maar DMG-, NSIS- en platformmetadata worden het betrouwbaarst op het bijbehorende besturingssysteem gemaakt. Zet later eventueel een CI-matrix op met `macos-latest` en `windows-latest`.

## Later ondertekenen

- macOS: Apple Developer ID Application, hardened runtime en notarization toevoegen.
- Windows: Authenticode-certificaat instellen via electron-builder.

De huidige `package.json` schakelt hardened runtime bewust uit voor de ongetekende prototypebuild.
