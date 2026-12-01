# Distributiebuilds maken

## Bronvalidatie voor 0.7.8

De eenvoudigste route is dubbelklikken op de helper voor het lokale platform:

- macOS: `generate-lockfile-macos.command`
- Windows: `generate-lockfile-windows.bat`

Beide helpers werken vanuit hun eigen scriptlocatie, controleren Node.js en npm, genereren de volledige lockfile, verwijderen uitsluitend de lokale `node_modules`, voeren een schone `npm ci` uit en draaien daarna tests en statische controles. Ze tonen duidelijk `SUCCESS` of `FAILED`, laten de uitvoer leesbaar open en verwijderen `package-lock.json` niet.

De equivalente handmatige macOS-route is:

```bash
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
rm -rf node_modules
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run check
```

De 0.7.8 source-only oplevering bouwt geen `.app`, `.exe`, MSI of MSIX. `npm run dist:*` hoort pas bij de latere platformrelease en niet bij deze bronvalidatie.

## Vooraf

Installeer Node.js 22+ en voer in deze map `npm install` uit. Voor de eerste prototypeversie zijn signing-variabelen niet nodig.

## macOS-build

Voer dit op een Mac uit:

```bash
npm ci   # gebruik npm install zolang er nog geen package-lock is
npm test
npm run check
npm run dist:mac
```

Resultaat: een DMG en ZIP in `release/`. De build is niet ondertekend of genotariseerd. Accepteer hem handmatig via Privacy en beveiliging. Geef daarna schermopnametoegang en start de app opnieuw.

Let op: een unsigned of ad-hoc macOS-testbuild kan geen betrouwbare appgebonden native UNNotification tonen. OCR gebruikt dan de developmentfallback via `osascript`; het zichtbare systeemicoon hoort bij die fallback en is geen indicatie van de uiteindelijke signed Grabbr-app. Test definitieve Grabbr-notificatiebranding uitsluitend met een packaged, code-signed build.

Voor de source-only Apple Silicon testbundle kan ook worden gebruikt:

```bash
./build-macos-arm64-test-app.sh
```

Dit maakt `release-test/Grabbr.app`. Deze bootstrapbundle vereist geen Node.js/npm op de test-Mac, maar downloadt bij de eerste start de officiële Electron arm64-runtime, controleert de officiële SHA-256, valideert de volledige ZIP-layout, extraheert met system `unzip`, controleert Resources/Frameworks/CodeResources/symlinks en verifieert daarna de Developer ID-signatuur. Vervolgens injecteert hij de Grabbr-payload en verzegelt de gewijzigde testbundle ad-hoc opnieuw. Gebruik `npm run dist:mac` op een Mac met geïnstalleerde dependencies voor een volledig offline Electron-bundle.

## Windows-build

Voer dit op Windows uit:

```powershell
npm install
npm test
npm run check
npm run dist:win
```

Resultaat: een NSIS-installer en portable executable in `release\`. De build is niet ondertekend en kan daarom SmartScreen activeren.

## Waarom op het doelplatform bouwen?

De JavaScript-bron is gedeeld, maar DMG-, NSIS- en platformmetadata worden het betrouwbaarst op het bijbehorende besturingssysteem gemaakt. Zet later eventueel een CI-matrix op met `macos-latest` en `windows-latest`.

## Later ondertekenen

- macOS: Apple Developer ID Application, hardened runtime en notarization toevoegen.
- Windows: Authenticode-certificaat instellen via electron-builder.

De huidige `package.json` schakelt hardened runtime bewust uit voor de ongetekende prototypebuild.
