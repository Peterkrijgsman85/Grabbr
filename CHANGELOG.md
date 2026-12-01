# Changelog

Alle belangrijke wijzigingen aan Grabbr worden in dit bestand bijgehouden.

## 0.7.8 — 2026-12-01

### Toegevoegd

- OS-loginstart op de achtergrond voor macOS en Windows, met expliciete native login-itemconfiguratie en zonder automatisch zichtbaar hoofdvenster.
- Pijlstijlen **Modern** (standaard, afgerond en variabel van dikte) en **Klassiek** (constant, scherp en symmetrisch 45 graden), inclusief property editing, undo/redo, copy/paste, export en `.grabbr`-roundtrip.

### Opgelost

- De carousel **Recente screenshots** laadt nu meteen bij de eerste rendererinitialisatie.
- macOS Dock-activatie opent opnieuw een hoofdvenster wanneer Grabbr uitsluitend via de menubalk/tray actief is.
- Captureacties van globale hotkeys worden bij een cold window-start uitgesteld tot `did-finish-load`, zodat de gekozen actie niet verloren gaat achter alleen appactivatie.
- OCR verbergt alle zichtbare Grabbr-vensters ongeacht de algemene zichtbaarheidsschakelaar en blokkeert Dock-reactivatie zolang de selectie-overlay actief is.
- De directe updatedownload is opnieuw gekoppeld aan de exacte macOS arm64- en Windows x64-bestandsnamen uit de releaseworkflow en blijft download-only zonder automatische installatie.
- De annotatieschaduw-checkbox is niet langer visueel omgekeerd: UIT verwijdert iedere annotatieschaduw en AAN voegt de vaste schaduw toe in editor én export. Impliciete schaduwen van Modern-pijlen en ellipsen zijn verwijderd; projectmigratie, selectie en undo/redo synchroniseren nu dezelfde strikte booleanwaarde.
- Vervagen en Pixelen hebben onafhankelijke intensiteitssliders, px-waarden en handmatige invoer, met begrensde defaults, live property-editing en project/undo/export-roundtrip zonder bitmapuitrekking.
- De tekstinvoerdialoog sluit en focust de editor na exact één geslaagde submit, blokkeert click/Enter-dubbelsubmits, houdt fouten zichtbaar open en laat de actieve Tekst-tool daarna opnieuw gebruiken.
- Het eigenschappenpaneel groepeert vijf vaste standaardkleuren en maximaal vijf globale persoonlijke kleurpresets. Persoonlijke presets zijn persistent, toevoegbaar/wijzigbaar/verwijderbaar en kunnen de vaste kleuren niet overschrijven; de vrije kleurkiezer blijft behouden.
- De vijf standaardkleurbolletjes zijn weer volledig gevuld; active/focus-ringen blijven contrastrijk in dark en light themes. Plus/min voor persoonlijke presets zijn verkleind en responsief uitgelijnd zonder functionaliteitswijziging.
- De standaardkleuren gebruiken niet langer door CSP geblokkeerde inline HTML-custom-properties. CSS-fallbacks en rendererinitialisatie vullen alle vijf swatches aantoonbaar; een echte Chromium DOM-test controleert computed backgrounds, persoonlijke presets, active-state en compacte controls.
- Eigenschappen worden nu centraal per tool/annotatietype gemapt. Verborgen irrelevante controls zijn ook echt disabled; toolwissels scheiden defaults van geselecteerde-objectproperties en project/history/undo-herstel laat geen stale sliders achter. Een echte Chromium-integratietest doorloopt alle tools en annotatietypen.
- De achtergebleven 0.7.7-releasegates voor pijlpuntstijl en pakketversie zijn bijgewerkt voor 0.7.8. De tests controleren nu Modern/Klassiek, veilige migratie van legacy `round`/`sharp`, copy/paste en schaalgedrag via publieke geometrie in plaats van een verouderde rendererconstante, plus consistente 0.7.8-versies en exact gepinde builddependencies.

### Bewust uitgesteld

- Geen magnetische kaderankers, snap-to-connectors, Bézier-curves of grab points; deze blijven gepland voor 0.8.0.

## 0.7.7 — 2026-11-30

### Toegevoegd

- Bewerkbare en versieerbare `.grabbr`-projectcontainer met `schemaVersion: 1`, veilige ZIP-validatie, originele/actuele bron, preview en stabiele annotatie-IDs.
- Lokale crash-safe screenshotgeschiedenis van maximaal 50 captures, inclusief clipboard-only captures en exclusief OCR-tekstacties.
- Standaard ingeklapte carousel **Recente screenshots** in ieder onafhankelijk annotatievenster met openen, tonen, kopiëren en uit geschiedenis verwijderen.
- Gelijktijdige gebiedsselectie-overlay op alle aangesloten monitors, inclusief mixed-DPI, Retina, negatieve coördinaten en hot-plug cleanup.
- Pijlpuntstijlen **Rond** en **Scherp** als editorstandaard en wijzigbare annotatie-eigenschap.

### Opgelost

- Windows-startfout `globalShortcut cannot be used before the app is ready` door vroege single-instance-lock, ready-only initialisatie, centrale shortcutregistratie en nette cleanup.
- Tweede starts via executable, taakbalk of Startmenu creëren geen tweede tray, dubbele listeners of dubbele shortcutregistratie.
- Openen vanuit **Recente screenshots** hergebruikt nu exact hetzelfde history-record en bestaande `.grabbr`-project. Herhaald openen maakt geen nieuwe history-ID, bron, preview, export of projectfile; ieder venster blijft wel onafhankelijk bewerkbaar en bewaart latere wijzigingen gecontroleerd terug naar hetzelfde project.
- De carouselstatus blijft persistent open of dicht in alle annotatievensters en wordt niet meer door history-open gewijzigd.
- Projectautosave verwerkt alle betekenisvolle editorcommits via één serialized/debounced queue, schrijft atomisch en flusht vóór venstersluiten, app-quit en veilig vensterhergebruik.
- De nieuwe standaard ingeschakelde optie **Nieuwe screenshot in nieuw venster openen** laat gebruikers kiezen tussen onafhankelijke capturevensters en veilig hergebruik van het actieve annotatievenster.
- Uitvoerbare macOS- en Windows-helpers maken volledige lokale lockfilegeneratie en validatie met duidelijke SUCCESS/FAILED-uitvoer toegankelijk via dubbelklik.
- De volle captureknoppenrij is vervangen door een compacte, toegankelijke splitbutton: directe laatst gebruikte actie plus dropdown voor Venster, Gebied, Scherm en OCR, met gedeelde iconen en live platformhotkeys.
- Klikken op het reeds actieve carousel-item behoudt de actuele in-memory scene. Cross-window reopen flusht en bevestigt eerst projectautosave; bij een savefout wordt niets vanaf disk over de actuele editorstatus geladen.
- Kader, pijl, lijn en ellips committen nu robuust op de eerste pointerup, ook bij release buiten het canvas; minimale drags annuleren en iedere geldige drag levert exact één undo/autosavecommit.
- Pointerup wist nu vóór callbacks atomisch alle draw/resize-interactiestatus, consumeert de compat-click en negeert hover-moves zonder ingedrukte knop. Handles blijven zichtbaar, maar resize kan pas met een nieuwe pointerdown beginnen.
- Herhaalbare annotatietools blijven na commit actief. Een volgende lege-canvas pointerdown tekent direct een nieuw object; een expliciete pointerdown op de geselecteerde annotatie of handle krijgt voorrang voor move/resize zonder automatische toolwissel.
- De Step-state-machine is losgemaakt van pointer capture/drawdrag: iedere lege-canvas pointerdown plaatst atomisch één volgend nummer, ruimt transient state vóór callbacks op en gebruikt begrensde badge/handle-hitgebieden. Counterherstel gebruikt het hoogste bestaande nummer plus de opgeslagen documentcounter.
- Packaged OCR-notificaties gebruiken eerst Electron Notification met consistente Grabbr Windows-identiteit en appicoon; macOS signed builds laten de appidentiteit aan macOS en development gebruikt een expliciet gedocumenteerde osascript-fallback.
- Stabiele annotation-ID's worden bij creatie geregistreerd, bij paste vernieuwd en bij scene-switch atomisch vervangen. Legacy missing/duplicate IDs worden deterministisch gemigreerd zonder cross-scene leakage.
- De updatecontrole selecteert nu strikt benoemde macOS arm64- en Windows x64-assets uit de GitHub API-respons en biedt een veilige DownloadItem-route met voortgang, annulering, reveal/open en zonder automatische installatie.

### Bewust uitgesteld

- Smart connectors, magnetische kaderpunten en Bézier-curves blijven gepland voor een latere release.
