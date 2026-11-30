# Changelog

Alle belangrijke wijzigingen aan Grabbr worden in dit bestand bijgehouden.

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
