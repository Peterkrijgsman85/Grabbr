# Grabbr bouwen

## Vereisten

- Node.js 26 LTS
- npm 11
- macOS Apple Silicon voor DMG/ZIP
- Windows x64 voor Setup/Portable
- Een volledige, gecommitte `package-lock.json`

## Bron valideren

De normale lokale controle is één opdracht:

```bash
npm run ci:preflight
```

Deze gebruikt de gecommitte, volledige `package-lock.json`, installeert exact en draait achtereenvolgens de lockfilecontrole, tests, statische checks, release-readiness, dependency-audits en CycloneDX-SBOM. Alleen een volledig groene preflight is geschikt om naar een pull request te brengen.

De bestanden `generate-lockfile-macos.command` en `generate-lockfile-windows.bat` zijn uitsluitend onderhoudshulpen voor een bewuste dependencywijziging. Gebruik ze niet voor een normale releasecontrole en commit nooit een opnieuw gegenereerde lockfile zonder de volledige dependency- en securityreview te herhalen.

`npm run release:readiness` vereist Node 26, npm 11 en een volledige lockfile. In GitHub controleert dezelfde gate bovendien commitidentiteit, publieke documentatie en expliciete behandeling van een eventuele tijdelijke securityreview.

## Lokale macOS-testapp

Dubbelklik `build-macos-development-app.command`. De helper bouwt `local-macos-build/Grabbr Development.app` in een geïsoleerde tijdelijke bronkopie. Deze app heeft een eigen bundle-ID, userData-map, screenshotmap en loginitemidentiteit en mag naast Grabbr worden getest.

De bundle-ID is `com.grabbr.app.development`. De testapp is alleen ad-hoc verzegeld, niet Developer ID-signed en niet genotariseerd en is niet bedoeld voor distributie. Schakel **Start met besturingssysteem** uit voordat je de testapp verwijdert.

## Distributie lokaal bouwen

macOS:

```bash
npm ci --no-audit --no-fund
npm run security:release
npm run dist:mac
```

Windows:

```powershell
npm ci --no-audit --no-fund
npm run security:release
npm run dist:win
```

Lokale builds vervangen de GitHub-releasegates niet. Gebruik voor een release de flow in `RELEASE.md`.

## Signing

De huidige configuratie levert een ad-hoc verzegelde macOS-app en unsigned Windowsbestanden. Voeg Apple Developer ID/notarisatie en Authenticode pas toe met echte certificaten, beschermde secrets en afzonderlijke verificatiestappen. Claim geen signing op basis van een ad-hoc seal of een succesvolle functionele smoke-test.
