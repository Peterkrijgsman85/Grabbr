# Changelog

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
