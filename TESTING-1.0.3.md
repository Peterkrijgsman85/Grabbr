# Grabbr 1.0.3 — lokale testversie

## Doel

Deze bron bevat de complete 1.0.3-testversie voor afbeeldingsimport. Grabbr opent **PNG, JPEG/JPG en WebP** op macOS en Windows, plus **HEIC en HEIF uitsluitend op macOS**.

Dit is bewust **geen release**: maak nog geen tag, GitHub Release of publieke distributie. De versie kan later nog aanvullende bugfixes krijgen voordat 1.0.3 wordt afgerond.

## Wat is toegevoegd

- **Afbeelding openen…** op het lege startscherm.
- **Bestand → Afbeelding openen…** met `Cmd+O` op macOS of `Ctrl+O` op Windows.
- **Afbeelding openen…** in het tray-/menubalkmenu.
- Openen via Finder/Verkenner of een tweede Grabbr-proces wanneer het besturingssysteem een ondersteund bestand aan Grabbr doorgeeft.
- Bestandstype-registratie voor `.png`, `.jpg`, `.jpeg`, `.webp` en bestaande `.grabbr`-projecten in verpakte testapps, plus `.heic` en `.heif` in de macOS-appbundel.
- Een grens van 64 MB vóór decoderen en controle dat het gekozen pad een regulier bestand is.
- Een afzonderlijke `image-file`-open-intent, zodat image-import niet wordt verward met capture, history of project-openen.
- HEIC/HEIF-decodering via macOS `/usr/bin/sips` en ImageIO naar een unieke tijdelijke PNG. Er wordt geen shell gebruikt; de tijdelijke map wordt ook na een fout verwijderd.

Het originele beeldbestand wordt alleen gelezen. Grabbr opent een lokale editorrepresentatie, registreert een beheerde bronkopie in de lokale geschiedenis en maakt pas bij bewerkbare wijzigingen een `.grabbr`-project. Automatisch opslaan maakt bij openen niet meteen een extra exportbestand.

## macOS-testapp bouwen

Vereist: **Node.js 26 LTS**, **npm 11**, netwerktoegang tot het npm-register en Xcode Command Line Tools.

1. Pak de ZIP uit.
2. Open de uitgepakte map.
3. Controleer eerst de toolchain in Terminal: `node --version` moet 26.x zijn en `npm --version` 11.x.
4. Dubbelklik op `build-macos-development-app.command`.
5. De helper installeert exact uit `package-lock.json`, voert de tests en statische controles uit, controleert release-readiness en bouwt daarna:

   `local-macos-build/Grabbr Development.app`

6. Start uitsluitend **Grabbr Development**. Deze testapp gebruikt een eigen bundle-ID en eigen gebruikersdata naast een normale Grabbr-installatie.
7. Controleer desgewenst de geregistreerde macOS-formaten:

   ```bash
   plutil -p "local-macos-build/Grabbr Development.app/Contents/Info.plist" | grep -E 'grabbr|png|jpg|jpeg|webp|heic|heif'
   ```

## Windows lokaal testen

Vereist: **Node.js 26 LTS** en **npm 11**.

```powershell
npm ci --no-audit --no-fund
npm test
npm run check
npm run release:readiness
npm run test:windows-ocr
npm start
```

Gebruik voor een niet-publiceerbare unpacked testbuild desgewenst:

```powershell
npx electron-builder --dir --publish never
```

## Gerichte functionele test

1. Open Grabbr Development.
2. Maak vóór de test hashes van de vijf bronbestanden: `shasum -a 256 test.png test.jpg test.webp test.heic test.heif`.
3. Kies op het startscherm **Afbeelding openen…** en open achtereenvolgens een PNG, JPEG, WebP, HEIC en HEIF.
4. Controleer dat iedere afbeelding scherp, volledig, met de juiste kleur en oriëntatie opent; gebruik bij HEIC/HEIF bij voorkeur een iPhone-foto met EXIF-oriëntatie.
5. Voeg in elk formaat minstens een pijl, tekst, kader, vervaging en crop toe.
6. Controleer **Undo/Redo**, **Kopiëren** en **Opslaan**.
7. Bereken dezelfde vijf SHA-256-hashes opnieuw en vergelijk ze met stap 2. Ze moeten exact gelijk zijn.
8. Open opnieuw via **Bestand → Afbeelding openen…** en via het traymenu.
9. Test de instelling **Nieuwe screenshot in nieuw venster openen** zowel aan als uit; image-import volgt dezelfde veilige vensterhergebruikregel.
10. Sleep op macOS elk ondersteund beeld op de Grabbr Development-app en controleer dat het bestand opent.
11. Probeer een GIF, BMP, TIFF, AVIF, SVG, leeg bestand, hernoemd tekstbestand met `.png` en bestand groter dan 64 MB; Grabbr moet deze duidelijk weigeren.
12. Controleer de lokale geschiedenis, heropen het geïmporteerde item en bevestig dat een bewerkbaar project na annoteren correct wordt hersteld.
13. Schakel autosave in, open een afbeelding en controleer dat alleen openen niet meteen een extra export maakt; controleer daarna dat een normale capture nog steeds volgens de autosave-instelling wordt bewaard.
14. Controleer normale venster-, gebieds-, scherm- en OCR-captures, inclusief annoteren, geschiedenis en heropenen.
15. Sluit alle vensters, start de app opnieuw en controleer herstel van geschiedenis/projecten.

Op Windows moeten `.heic` en `.heif` niet in de open-dialoog staan en via **Openen met** duidelijk worden geweigerd. PNG, JPEG/JPG en WebP doorlopen daar dezelfde stappen 3–15.

## Automatische validatie in deze bundel

- Gerichte tests voor extensies, dialoogfilters, padselectie, bestandsgrootte, menu's, IPC-bedrading, open-intents en bestandstype-registratie.
- Volledige regressiesuite: **700 tests geslaagd, 0 mislukt**.
- `npm run check`: geslaagd.
- Gerichte tests bewijzen de platformafbakening, de shell-vrije native macOS-opdracht, tijdelijke decode-opruiming en de ongewijzigde Windows-formaten.

De bundel is voorbereid in een omgeving met Node.js 24.22.1 en npm 11.21.2. Daarom is de Node-26-vergrendelde `lockfile:verify`/release-readiness-gate hier bewust niet als geslaagd opgegeven. De macOS-helper en de bovenstaande Windows-stappen voeren die gate opnieuw uit onder de vereiste Node.js 26-toolchain.

Lees ook `PRACTICAL-TESTS-1.0.3.md`. Daar staan de nieuwe pijl-, Ctrl/Cmd+C-, automatische clipboard-, pointer-zoom- en echte Windows OCR/clipboardtests stap voor stap.

## Nog niet doen

- Geen `v1.0.3`-tag maken.
- Geen Draft Release of publieke release maken.
- Geen 1.0.2-installatiebestanden overschrijven.
- Geen `node_modules`, buildoutput, testgeschiedenis of lokale gebruikersdata committen.
