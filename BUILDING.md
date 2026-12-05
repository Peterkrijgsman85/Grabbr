# Grabbr bouwen

## Vereisten

- Node.js 26 LTS
- npm 11
- macOS Apple Silicon voor DMG/ZIP
- Windows x64 voor Setup/Portable
- Een volledige, gecommitte `package-lock.json`

## Bron valideren

Gebruik bij voorkeur de platformhelper:

- macOS: `generate-lockfile-macos.command`
- Windows: `generate-lockfile-windows.bat`

De helper genereert de lockfile, voert een veilige package-lock-only auditfix uit, installeert exact, draait tests/checks/audit/SBOM en ruimt uitsluitend door dezelfde run gemaakte tijdelijke output op. `package-lock.json` en `release-evidence/` blijven behouden.

Handmatig:

```bash
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
npm run audit:fix:safe
rm -rf node_modules
npm ci --ignore-scripts --no-audit --no-fund
npm run lockfile:verify
npm test
npm run check
npm run security:release
```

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
