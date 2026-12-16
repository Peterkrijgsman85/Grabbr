# Grabbr 1.0.3 — gerichte praktijktests

Deze checklist hoort bij de complete 1.0.3-testsource. Maak geen tag of release. Test bij voorkeur met een developmentbuild en een schoon testprofiel.

## 1. Vooraf op beide platforms

1. Gebruik Node.js 26 LTS en npm 11.
2. Voer `npm run ci:preflight` uit.
3. Start de developmentapp volgens `TESTING-1.0.3.md`.
4. Bewaar minstens één PNG, JPEG en WebP als importtest. Voeg op macOS ook een echte HEIC en HEIF toe.

## 2. Pijlpunt bij magnetisch koppelen

Test **Klassiek** en **Modern**, met rechte, gebogen en automatische verbindingen.

1. Teken een kader met een duidelijk contrasterende, dikke lijn (bijvoorbeeld 12 px).
2. Teken een pijl en snap het eindpunt achtereenvolgens aan alle acht kaderankers.
3. Zoom in tot 300% en controleer dat de zichtbare pijlpunt de buitenzijde van de kaderrand niet passeert.
4. Herhaal met een ellips en met een pijl die aan beide kanten is gesnapt.
5. Sleep het kader/ellips en bevestig dat de verbinding blijft volgen.
6. Sla als `.grabbr` op, open opnieuw en controleer dezelfde ankers.
7. Maak Undo/Redo, copy/paste en export; de connector mag niet loskomen en het snappinggedrag mag niet veranderen.

De correctie is render-only: de opgeslagen eindpuntcoördinaat blijft exact het anker.

## 3. Ctrl/Cmd+C-contract

Test op Windows expliciet met `Ctrl+C` en op macOS met `Cmd+C`.

1. Klik op een leeg deel van een geopende capture zodat geen annotatie is geselecteerd. Gebruik de sneltoets en plak in Paint/Voorvertoning of Word. Verwacht: de volledige samengestelde afbeelding inclusief annotaties.
2. Selecteer één annotatie. Gebruik de sneltoets en daarna `Ctrl/Cmd+V` in Grabbr. Verwacht: interne annotatiekopie met offset; geen claim dat een systeemafbeelding is gekopieerd.
3. Activeer een tekstinvoerveld, selecteer tekst en gebruik de sneltoets. Plak in Kladblok/TextEdit. Verwacht: normale tekstkopie.
4. Herstart Grabbr en herhaal stap 1–3.
5. Gebruik de knop **Kopiëren** of **Kopiëren en minimaliseren**. Verwacht altijd de volledige samengestelde afbeelding.

De sneltoetsroute is niet gewijzigd omdat het gemelde Windows-probleem na herstart niet reproduceerbaar was; deze test bewaakt het bestaande onderscheid.

## 4. Automatisch clipboard na capture

1. Controleer na een schoon profiel dat **Instellingen → Algemeen → Screenshot automatisch naar klembord kopiëren** uit staat.
2. Maak een capture. Verwacht: het bestaande klembord wordt niet automatisch vervangen.
3. Schakel de instelling in en maak een venster-, gebieds- en schermcapture.
4. Plak direct na iedere capture in Paint/Voorvertoning. Verwacht: de originele capture zonder later toegevoegde annotaties.
5. Voeg annotaties toe en gebruik daarna de normale kopieerknop. Verwacht: de samengestelde afbeelding mét annotaties.
6. Gebruik **OCR-tekst vastleggen**. Verwacht: uitsluitend herkende tekst; de automatische afbeeldingskopie mag niet worden geactiveerd.
7. Open een PNG/JPEG/WebP en op macOS een HEIC/HEIF. Verwacht: import opent zonder automatische clipboardwijziging.
8. Schakel de instelling weer uit en bevestig stap 2.

## 5. Zoom rond de aanwijzer

1. Plaats de aanwijzer op een herkenbaar klein detail of snappinganker.
2. Windows: gebruik `Ctrl`+muiswiel en trackpad-pinch. macOS: gebruik `Cmd`+muiswiel en trackpad-pinch.
3. Verwacht: het detail onder de aanwijzer blijft visueel op dezelfde plek terwijl de zoomwaarde verandert.
4. Controleer de grenzen 10% en 300%.
5. Controleer dat gewoon scrollen zonder modifier niet zoomt.
6. Gebruik de bestaande plus/min-knoppen en **Passend**; deze moeten blijven werken.
7. Teken, verplaats, resize en snap annotaties op 25%, 100% en 300%. Verwacht: geen coördinaatverschuiving of afwijkende snapafstand op het scherm.

## 6. Windows OCR: automatische echte ketentest

Voer dit uit in een normale Windows Terminal of PowerShell, niet in WSL:

```powershell
npm run test:windows-ocr
```

De test doet drie echte OS-stappen:

1. genereert lokaal een scherpe PNG met de tekst `GRABBR OCR TEST`;
2. herkent die PNG via `Windows.Media.Ocr` na expliciete BGRA8-decode;
3. schrijft het echte resultaat naar Windows Clipboard en leest het in een afzonderlijk STA-PowerShellproces exact terug.

Alleen `GESLAAGD` betekent dat herkenning, Node/PowerShell-overdracht én extern klembord-readback zijn bevestigd. Een unit-test of succesnotificatie alleen is niet voldoende.

## 7. Windows OCR: handmatige app-test

1. Zet in Kladblok herkenbare oude klembordtekst, bijvoorbeeld `BEHOUD BIJ FOUT`.
2. Kies **OCR-tekst vastleggen** en selecteer groot, scherp tekstbeeld.
3. Plak in Kladblok. Verwacht: de werkelijk herkende tekst.
4. Selecteer daarna een leeg vlak. Verwacht: een melding dat geen tekst is herkend en de oude klembordinhoud blijft behouden.
5. Herhaal na app-herstart, na minimaliseren en met meerdere selecties achter elkaar.
6. Controleer dat de editor niet opent voor OCR.

Als PowerShell of Windows OCR door bedrijfsbeleid wordt geblokkeerd, moet Grabbr een fout melden in plaats van succes te tonen.

## 8. Import- en regressiecontrole

Volg daarnaast de volledige formaat- en importmatrix in `TESTING-1.0.3.md`. Bevestig op Windows PNG/JPEG/WebP en op macOS ook HEIC/HEIF. Controleer capture, autosave, geschiedenis, projectherstel, copy/save, OCR en multiwindow.

Noteer voor iedere mislukking: platform, Windows/macOS-versie, appbuild, exacte stappen, verwachte/werkelijke uitkomst en eventuele zichtbare foutmelding.
