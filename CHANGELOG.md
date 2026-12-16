# Changelog

## 1.0.3 — 2026-12-10

### Toegevoegd in de testversie

- Open bestaande PNG-, JPEG- en WebP-afbeeldingen rechtstreeks in de annotatie-editor op macOS en Windows.
- Open HEIC- en HEIF-afbeeldingen uitsluitend op macOS via de native ImageIO-decoder (`sips`), zonder extra runtime-dependency.
- De nieuwe actie **Afbeelding openen…** staat op het startscherm, in het Bestand-menu (`Ctrl/Cmd+O`) en in het traymenu.
- Afbeeldingen die via Finder, Verkenner of een tweede Grabbr-proces aan de app worden doorgegeven, openen eveneens in de editor.
- Het origineel blijft ongewijzigd; native HEIC/HEIF-decodes gebruiken een tijdelijke PNG die na openen wordt verwijderd. Grabbr beheert een lokale editorbron in de geschiedenis en maakt alleen bij bewerkingen een `.grabbr`-project.
- Gesnapte klassieke en moderne pijlpunten worden alleen bij het tekenen gecorrigeerd voor stroke-cap/join-overhang; opgeslagen ankers, curves en het bestaande snappingmodel blijven ongewijzigd.
- De standaard uitgeschakelde instelling **Screenshot automatisch naar klembord kopiëren** kopieert uitsluitend de originele capture, vóór annotaties. OCR en afbeeldingsimport activeren deze instelling niet.
- Trackpad-pinch, `Ctrl`+muiswiel op Windows en `Cmd`+muiswiel op macOS zoomen rond de aanwijzer. De plus/min-knoppen blijven bestaan en document-/snappingcoördinaten blijven logisch onveranderd.
- De Windows OCR-route maakt de WinRT-streams rechtstreeks, begrenst de afbeelding en decodeert vóór herkenning expliciet naar ondersteund BGRA8. De meegeleverde praktijktest controleert echte herkenning, overdracht en externe klembord-readback.
- Het bestaande `Ctrl/Cmd+C`-contract is bewust niet gewijzigd: tekstinvoer gebruikt normale tekstkopie, een selectie gebruikt de interne annotatiekopie en zonder selectie wordt de samengestelde afbeelding gekopieerd.

### Teststatus

- Dit is bewust een lokale testversie. Er is geen tag, openbare release of distributiebuild gemaakt.
- De bestaande 1.0.2-release blijft de publiek beschreven download totdat 1.0.3 na aanvullende bugfixes en native tests wordt afgerond.

## 1.0.2 — 2026-12-08

### Opgelost

- Een geldige `null`-waarde voor optionele annotatiecontext (`historyId` en `projectPath`) wordt niet meer ten onrechte door de IPC-validatie afgewezen.
- De seriële rendererqueue herstelt na een mislukte laadactie, zodat een volgende gebieds-, venster- of schermcapture opnieuw kan worden geladen.
- Een afzonderlijke laadfout wordt zichtbaar gemeld zonder volgende captures permanent te blokkeren.

### Regressiedekking en compatibiliteit

- Nieuwe regressietests dekken opeenvolgende gebieds- en venstercaptures, macOS-vensterhergebruik, echt sluiten en herstel na een mislukte editor-nevenstap.
- De bestaande capture-, OCR-, autosave-, history-, hotkey-, multiwindow- en releaseflow blijft ongewijzigd.
- De fix is praktisch op macOS bevestigd met vijf opeenvolgende captures.

## 1.0.1 — 2026-12-07

### Opgelost

- Geschiedenis bewaart bij gelijke capturetijdstempels voortaan een persistente registratievolgorde in plaats van een willekeurige UUID-volgorde.
- Bestaande history-indexen worden veilig en deterministisch gemigreerd naar indexformaat 2.
- De regressietest dekt gelijke tijdstempels, de limiet van 50 captures en dezelfde volgorde na herstart.

### Releasevalidatie

- `npm run ci:preflight` voert lokaal dezelfde Node 26-broncontroles uit als GitHub Actions: exacte installatie, lockfile, tests, statische checks, release-readiness, dependency-audits en SBOM.

## 1.0.0 — 2026-12-05

Eerste officiële Grabbr-release.

### Hoogtepunten

- Cross-platform screenshotcapture en uitgebreide annotatie-editor.
- Lokale OCR, projecten, autosave, geschiedenis en multiwindow.
- Connectoren, snapping, curves en configureerbare editorinstellingen.
- Lokale updatecontrole met expliciete download en SHA-256-verificatie.
- Fail-closed projectvalidatie, beveiligde Electronvensters en begrensde IPC.
- Atomische gegevensopslag, runtimeherstel en lokale diagnostiek.
- Node 26/npm 11 releasebasis met gescheiden audits, CycloneDX-SBOM en native packaged smoke-tests.
- Tagloze Prepare Release-gate en taggestuurde Draft Release met immutable-artifactcontroles.
