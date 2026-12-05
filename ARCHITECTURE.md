# Grabbr-architectuur

## Ontwerpdoelen

1. **Zelfstandig en voorspelbaar:** geen accounts, uploads, analytics of backend.
2. **Gedeelde editor:** alle annotatie- en exportlogica is platformonafhankelijk.
3. **Vervangbare capturelaag:** Electron `desktopCapturer` is de eerste backend; ScreenCaptureKit en Windows.Graphics.Capture kunnen later als native modules worden toegevoegd.
4. **Niet-destructief tot export:** annotaties blijven scene-objecten en worden pas bij kopiëren of opslaan gerasterd.
5. **Veilige renderer:** context isolation, sandbox en een kleine IPC-whitelist.

## Runtime-identiteit en lokale testbuild

`src/app-identity.js` leidt de runtime-identiteit af uit de ingebedde pakketmetadata voordat de single-instance-lock wordt aangevraagd. De normale bron- en releasebuild blijven `Grabbr` / `com.grabbr.app` gebruiken. `electron-builder.development.js` injecteert uitsluitend voor de lokale testapp `grabbr.buildChannel: development`, waardoor de runtime **Grabbr Development** heet, `com.grabbr.app.development` gebruikt en `userData` naar `~/Library/Application Support/Grabbr Development` verplaatst. De standaard screenshotmap wordt overeenkomstig `~/Pictures/Grabbr Development`.

De scheiding voorkomt dat instellingen, history, single-instance-lock en macOS-loginitem van een stabiele installatie worden hergebruikt. Globale hotkeys blijven per definitie systeembreed en kunnen dus nog steeds met een draaiende stabiele app conflicteren. De developmentconfig bouwt alleen het unpacked macOS `dir`-target, schakelt de release-updatebron uit en bevat een expliciete waarschuwing dat de lokale ad-hoc seal geen Developer ID-signature of notarization is.

## Onderhoudsgrenzen vanaf 0.8.2

0.8.2 voert geen rewrite uit, maar maakt vier bestaande verantwoordelijkheden expliciet. `document-model.js` levert `DocumentModel` voor de annotatiecollectie, ID-index en selectie. `interaction-engine.js` levert `InteractionEngine` voor de exclusieve lifecycle van drawing, moving, resizing, step placement en crop: precies één sessie kan actief zijn en iedere completion, cancel of handoff eindigt in idle. `canvas-renderer.js` levert `CanvasRenderer` voor de canvascompositie en het onderscheid tussen documentrender en editoroverlays. `persistence-coordinator.js` levert `PersistenceCoordinator` en serialiseert autosave, expliciete projectwrites en flushes via de bestaande `ProjectAutosaveQueue`.

`ui-components.js` is de centrale rendererlaag voor bestaande buttons, iconen, dropdowns, sliders, dialogen, toggles en propertypanelen. De module verrijkt de huidige DOM en de bestaande `grabbr-dropdown.js`; instellingenpayloads, acties en visuele layout blijven compatibel.

## Securitygrenzen vanaf 0.8.3

- `browser-window-security.js` bewaakt lokale navigatie, blokkeert nieuwe vensters/webviews en hanteert deny-by-default sessionrechten.
- `ipc-security.js` accepteert alleen afzenders uit de gebundelde lokale `src`-root en valideert per kanaal type en omvang vóór een main-processhandler wordt uitgevoerd.
- `project-format-secure.js` begrenst en valideert de ZIP-envelope, JSON-structuur en afbeeldingsheaders voordat `project-format.js` legacyprojecten migreert.
- Externe URLs worden nooit vanuit renderercontent geopend; alleen bestaande, repositorygebonden main-processhandlers mogen een gevalideerde HTTPS-URL aan de standaardbrowser doorgeven.
- Deze grenzen veranderen geen editorfunctionaliteit en zijn afzonderlijk regressiegetest.

## Datamodel

Een document bestaat uit:

- een onveranderlijke bitmap (`baseDataUrl` / `Image`);
- frame-instellingen voor schaduw en achtergrond;
- een geordende lijst annotaties;
- een history van scene-snapshots.

Vanaf 0.7.4 bevat een scene `coordinateVersion: 2` en een `coordinateSpace` met logische en bitmapafmetingen plus `scaleX/scaleY`. `coordinate-space.js` is de enige plek voor logisch↔bitmap, client↔logisch en exportprojecties. De canvas heeft intrinsieke bitmapafmetingen, terwijl de CSS-afmetingen uit logische documentafmetingen en editorzoom komen. Hierdoor wordt DPR nooit tweemaal toegepast. `normalizeLegacyScene()` deelt 0.7.3-bitmapcoördinaten éénmalig door de vastgelegde schaal.

Capturepayloads dragen waar mogelijk de display-scale mee. De area-overlay stuurt expliciet bitmap- én logische selectieafmetingen. Mixed-DPI-monitorverplaatsing verandert daardoor alleen CSS-layout, nooit annotatiegegevens.

Annotatiecoördinaten zijn relatief aan de oorspronkelijke bitmap. De schaduwmarge wordt alleen tijdens rendering toegevoegd. Daardoor verschuiven annotaties niet wanneer de gebruiker blur, offset of dekking van de schaduw aanpast.

Ondersteunde annotatietypen:

- `pen`: puntenlijst;
- `line`, `arrow`, `rect`, `ellipse`: begin- en eindpunt;
- `text`: positie, tekst en fontgrootte;
- `step`: positie, radius, nummer en optionele `anchorConnection`;
- `blur`, `pixelate`, `redact`: rechthoekige regio.

`annotation-types.js` is vanaf 0.7.9 de centrale capabilityregistratie voor deze typen. De module beschrijft per type toolinteractie, coördinatenvorm, hit-testvorm, resizevorm en bewerkbare properties. `model.js` en `canvas-engine.js` consumeren die registratie in plaats van ieder een eigen typenlijst te onderhouden. Lijn en pijl publiceren bovendien stabiele `start`/`end`-endpointbeschrijvingen.

0.7.10 trok de bestaande lineaire interpolatie en vectorberekening naar `path-geometry.js`. In 0.8.0 fase 3 ondersteunt dit zuivere contract zowel `linear` als cubic `cubic` paden, inclusief interpolatie, afgeleiden/eindtangent, benaderde padlengte, exacte Bézier-bounds en curve-hit-testing. `arrow-style.js` gebruikt hetzelfde padcontract voor Klassiek en Modern; de pijlpuntgeometrie wordt altijd uit de eindtangent afgeleid.

`connector-geometry.js` is de fase-3-domeingrens voor `straight`, `curved` en `auto`. Handmatige curves bewaren twee control-offsets, elk relatief aan het bijbehorende connector-eindpunt. Daardoor verschuift een control point mee wanneer het gekoppelde kaderanker verschuift, terwijl de gebruikerbocht behouden blijft. Automatische curves bewaren geen afgeleide control points: zij worden deterministisch uit eindpunten en ankerzijden berekend en kunnen daarom met één reset opnieuw worden opgebouwd. Een automatisch grab point verslepen materialiseert de actuele curve als handmatige `curved`-geometrie. De module voert nog geen obstacle routing uit.

`connection-model.js` vormt vanaf 0.8.0 fase 1 een aparte domeingrens en levert in fase 2 ook de zuivere snapkandidaatselectie. Een `line` of `arrow` heeft expliciete `connections.start` en `connections.end`; elk eindpunt is `null` of verwijst via `{ targetId, anchor }` naar een stabiele kader-ID. Kaders en ellipsen publiceren acht deterministische ankers: vier diagonale punten en vier zijmiddens. De module valideert en resolveert relaties, maakt ongeldige verwijzingen veilig los, remapt interne relaties bij graph-copy en bevat geen DOM-, canvas- of Electron-afhankelijkheden. `snapCandidate()` accepteert naast het documentpunt een X/Y-schermschaal. Afstanden worden daardoor in zichtbare CSS-pixels vergeleken; verborgen en ongeschikte objecten worden genegeerd, de kleinste afstand wint en bij exacte gelijke afstand wint de hoogste scene-index.

`canvas-engine.js` resolveert de graph na sceneherstel en geometriewijzigingen. Kaderverplaatsing en -resize laten gekoppelde eindpunten volgen. Handmatige connectorverplaatsing maakt beide eindpunten los; endpoint-resize maakt alleen het aangepaste eindpunt los. Dit gedrag is volledig scene-gebaseerd en valt daardoor automatisch onder Undo/Redo en autosave. Fase 2 laat de engine tijdens connector-draw en endpoint-resize een tijdelijke snapkandidaat toepassen. Alleen het relevante kader krijgt een editoroverlay; export passeert die overlay. `event.altKey` dekt zowel Option op macOS als Alt op Windows af. Fase 3 tekent geselecteerde curves met twee rustige control guides en grab points. Handle-radius en lijnbreedte gebruiken `visualScale()`, waardoor de bediening bij Retina/DPI en editorzoom visueel constant blijft. `render(true)` tekent uitsluitend documentinhoud en sluit selectie-, grab-point-, snap- en cropoverlays uit.

Fase 4 maakt endpointmutaties expliciet transactioneel. `connection-model.js` publiceert `mutateEndpoint()`, `endpointSnapshot()` en `assertEndpointPreserved()`. De mutatie deep-clonet eerst de volledige connector, vervangt uitsluitend de gekozen connection/positie en vergelijkt daarna de genormaliseerde connection, positie en endpointgebonden curve-offset van het andere uiteinde. `CanvasEngine` legt bij pointerdown de endpoint-ID en de tegenoverliggende snapshot vast. Pointermove en pointerup berekenen de gerichte wijziging steeds vanuit dezelfde `drag.original`; er is tijdens een endpointdrag geen volledige `reconcileConnections()` meer. Daardoor kan een startdrag nooit incidenteel state van end meenemen uit een tijdelijk draftobject. Graph-reconciliatie blijft wel de juiste grens voor kader move/resize en sceneherstel.

De herziene fase-4 selection-handoff gebruikt `prepareForPointerDown()` als transactiegrens. Een eventueel nog actief oud interactionobject wordt eerst met zijn laatste geldige punt voltooid; daarna worden draft, snappreview, active handle, pointer-ID en tijdelijke punten gewist en wordt de committed graph éénmaal gereconcilieerd. De nieuwe drag bewaart zowel een monotone `interactionId` als de stabiele `annotationId`; pointermove en pointerup zoeken het actieve object opnieuw op ID in plaats van een oude array-index te vertrouwen. `lostpointercapture` finaliseert alleen de werkelijk actieve pointer en negeert een release-event met `buttons === 0`, zodat een vertraagd event van de vorige endpointdrag een net gestarte kaderdrag niet kan opruimen. Rendering leest vervolgens uitsluitend committed annotations; er kan geen stale connector-draft over de bijgewerkte graph heen worden getekend.

De release candidate gebruikt dezelfde handoffgrens wanneer één connectoruiteinde bewust vrij is. Graph-reconciliatie verandert alleen aanwezige connections; een null-endpoint behoudt zijn vrije coördinaat terwijl de gekoppelde overzijde het kader volgt. CanvasEngine sorteert documentannotaties stabiel op semantische laag (`blur/pixelate/redact`, overige vormen, `text/step`) en gebruikt dezelfde laagprioriteit om de bovenste hit te kiezen. Selectiehandles blijven een afzonderlijke editorlaag en export roept uitsluitend de documentrender aan. Copy/paste materialiseert een deep clone met nieuw ID en maakt connectorconnections expliciet aan beide zijden null.

RC2 voegt `grabbr-dropdown.js` toe als kleine renderercomponent zonder wijziging aan settingsschema's. De bestaande `<select>` blijft als verborgen waarde- en change-eventbron bestaan; een ARIA-comboboxtrigger en eigen listbox representeren de zichtbare bediening. Eén globale open-instancecoördinator sluit een eerder menu en document-level pointerdown verzorgt click-outside. De lijst gebruikt fixed positioning om overflowcontainers te passeren en kiest boven/onder op basis van beschikbare viewportruimte. Hierdoor blijven rendererlogica, migraties en formulierpayloads ongewijzigd terwijl native OS-optiemenu's verdwijnen.

Het ankermodel gebruikt een expliciete target-geometrieregistratie (`rect: box`, `ellipse: ellipse`). Rechthoeken behouden hun bestaande acht ankers. Ellipsankers gebruiken acht parameterhoeken op de werkelijke omtrek; ieder ellipspunt levert naast positie een genormaliseerde gradientnormal. Een ellipsconnection bewaart `targetType: ellipse` en deze normal in schema 3. `normalizeAnnotations()` herberekent beide bij move, resize en projectreopen, zodat automatische control points steeds de actuele omtreknormal volgen. Legacy rechthoekconnections blijven bytecompatibel zonder verplicht nieuw veld.

`open-intent.js` scheidt home, laatste screenshot, history-item, projectbestand, capture en settings. Alleen home-intent mag naar een leeg startscherm resetten. `openGrabbrHome()` bewaart zichtbaar werk bij een gewone macOS activate, maar reset vanuit tray-only/no-visible-window. Bij hergebruik van een annotatievenster vraagt `resetWindowToHome()` eerst de renderer om pending autosave te flushen, verwijdert daarna uitsluitend window registry/payloadstate en laadt `mode=home`. De history store en projectbestanden worden niet gewijzigd; de homeflow registreert geen history. Login/background-start markeert tijdelijk activate-suppressie en toont geen venster.

0.8.1 hergebruikt hetzelfde ankercontract voor stappen. Een stap bewaart maximaal één `anchorConnection` naar een kader of ellips; normalisatie zet het badge-middelpunt exact op het actuele anker. Target move/resize herberekent die positie, targetverwijdering maakt de stap vrij op de laatst geldige positie en copy/paste wist de relatie. `CanvasEngine.screenScale()` leidt rechtstreeks uit de actuele `getBoundingClientRect()` en de logische documentafmetingen af hoeveel CSS-pixels één documenteenheid inneemt. `snapProbe()` gebruikt die X/Y-schaal uniform voor pijl, lijn en stap: 30 CSS-pixels voor werkelijk snappen en 60 CSS-pixels voor vroege ankerfeedback. Het gesleepte connector-eindpunt of het uit de drag-offset vertaalde badge-middelpunt is steeds het meetpunt. Omdat CSS-pixels de invoereenheid zijn, wordt Retina/Windows-DPI niet nogmaals vermenigvuldigd. Tests dekken 30/50/100/200%, DPR 1/2, Windows 125%/150%, 30/30,01 en 60/60,01. Option/Alt schakelt snapping én feedback tijdelijk uit. De relatie blijft gewone scenedata en valt daardoor onder Undo/Redo, autosave, history en projectserialisatie.

`application-menu.js` bouwt en registreert via een geïnjecteerde Electron `Menu`-API een platformcontract met Bestand, Instellingen en Help zonder rendererprivileges. Help gebruikt geen aparte windowflow meer: menu, F1, topbar en tray sturen `section: help` naar hetzelfde beveiligde lokale `settingsWindow`; de renderer activeert daar de Help-sectie. Er wordt geen remote content geladen. `history-menu-controller.js` houdt een pointerdown binnen het contextmenu intact tot de click is uitgevoerd en sluit uitsluitend bij buitenklik. `history-reveal.js` maakt van uitsluitend een history-ID een main-processactie: export, anders project, anders beheerde bron, gevolgd door absoluut-pad- en bestandsvalidatie en `shell.showItemInFolder`.

## Renderpipeline

1. Bereken transparante marge uit schaduwblur en offset.
2. Maak de canvas exact zo groot als bitmap plus marge.
3. Teken een optionele witte achtergrond.
4. Teken de bitmap met Canvas 2D-drop-shadow.
5. Teken annotaties in volgorde.
6. Teken alleen in editorweergave selectie-, tijdelijke snapanker- en cropoverlays.
7. Render voor export nogmaals zonder editoroverlays.

Blur en pixelate gebruiken nooit een momentopname van een eerder verwerkte canvas. `obscure-render.js` rekent de actuele annotatierechthoek terug naar originele screenshotpixels. De canvas-engine samplet vervolgens opnieuw uit `this.image`: blur gebruikt een vergrote bronregio voor nette filterranden; pixelate maakt een nieuw laagresolutiesample en tekent dat zonder smoothing. Daardoor levert iedere move of resize een verse render zonder uitrekken of cumulatief kwaliteitsverlies.

## Captureflow

1. Main process vraagt via `desktopCapturer` scherm- of vensterbronnen op met lichte previews.
2. Renderer toont de bronkiezer.
3. Na selectie autoriseert het main process precies die bron eenmalig via de display-media-handler; de renderer neemt vervolgens een frame op volledige resolutie via een `getDisplayMedia`-stroom.
4. Als die route niet beschikbaar is, vraagt de renderer een hoge-resolutiebron op via het main process.
5. De mediasporen worden onmiddellijk gestopt.
6. Voor vensters staat de schaduwrand standaard aan; voor schermen en gebieden uit.

### Cursorbeleid en self-exclusion

Window capture gebruikt eerst `desktopCapturer` met een windowbron en een grote thumbnailmaat. Deze OS-window-snapshot bevat geen cursor en vormt daarom de primaire pipeline op macOS en Windows. De getDisplayMedia-route is alleen fallback en krijgt `cursor: 'never'`; als `MediaStreamTrack.getSettings()` expliciet een ander cursorbeleid teruggeeft, wordt de stream afgewezen.

`src/capture-policy.js` centraliseert het beleid en is met unit-tests afgedekt. Zowel het editorvenster als de selectie-overlay gebruiken `setContentProtection(true)`. Eigen bronnen hebben namen die met `Grabbr` beginnen en worden tijdens bronenumeratie én vlak voor het vastleggen opnieuw geweigerd. Dit voorkomt dat verouderde bron-ID's of de overlay zelf in een window capture terechtkomen.

## Uitbreidingspunten

### Native capturebackends

Voeg achter dezelfde preload-interface platformmodules toe:

- macOS: Swift/Objective-C-module met ScreenCaptureKit;
- Windows: C++/Rust-module met Windows.Graphics.Capture;
- selectie van UI-elementen: Accessibility API respectievelijk UI Automation.

De renderer hoeft alleen een PNG/data-URL en bronnaam te ontvangen.

### Scrolling capture

Aanbevolen als afzonderlijke module:

- frame capture;
- programmeerbare scrollactie;
- overlapanalyse;
- detectie en maskering van sticky regions;
- stitcher met foutgrenzen.

### Documentbestanden

Voor bewerkbare sessies kan het scene-model als JSON naast een PNG worden opgeslagen. Gebruik dan verwijzingen of gecomprimeerde blobs om te voorkomen dat elke history-state dezelfde bitmap dupliceert.

### Pluginmodel

Nieuwe tools kunnen worden toegevoegd met een object dat `pointerDown`, `pointerMove`, `pointerUp`, `draw`, `bounds` en `serialize` implementeert. Het huidige prototype houdt dit bewust nog in één enginebestand, zodat het gedrag eerst stabiel kan worden gemaakt.

## Beveiligingsgrenzen

- Geen remote content.
- CSP: `connect-src 'none'`.
- Geen Node.js in de renderer.
- Alleen vooraf gedefinieerde IPC-methoden.
- `browser-window-security.js` wordt direct na constructie op ieder hoofd-, annotatie-, instellingen- en overlayvenster geïnstalleerd. `window.open` wordt altijd geweigerd; top-levelnavigatie en redirects mogen alleen naar lokale `file:`-bestanden onder de expliciet toegestane `src/`-map.
- Externe GitHub-links blijven uitsluitend via gevalideerde main-process IPC-handlers en `shell.openExternal` naar de standaardbrowser lopen; ze worden nooit in Grabbr geladen.
- Handmatige screenshotexports gebruiken de native opslaan-dialoog. Expliciet gestarte update-downloads gaan rechtstreeks naar de OS-standaardmap `Downloads`, met een veilige automatische volgnaam bij een bestaand bestand.
- Geen stille uploads of automatische cloudintegraties.
- Updatecontrole draait uitsluitend in het main process. Een expliciet gestarte download vereist een exact benoemde platformasset én het exacte SHA-256-manifest uit dezelfde release. De download wordt pas als voltooid vrijgegeven nadat de lokale bytes met de gepubliceerde digest overeenkomen; bij een mismatch wordt het bestand verwijderd.

## Packaged smoke en supply-chainbewijs

`packaged-smoke.js` is alleen actief wanneer een echte packaged app met de expliciete CI-omgevingsvariabele wordt gestart. De test schrijft atomisch een receipt nadat het hoofdvenster lokale content laadt, de preload-API zichtbaar is, `app:info` via IPC antwoordt en de renderer-ready-handshake slaagt. De macOS- en Windows-buildjobs valideren versie, platform, architectuur en Electron-runtime vóór packaging/upload. Normale gebruikersstarts raken dit pad niet.

De testjob vereist een volledige lockfile en schone `npm ci`, draait tests en syntaxchecks, schrijft daarna een npm-auditrapport en een CycloneDX-SBOM. High/critical auditbevindingen en ontbrekende/ongeldige evidence zijn harde fouten. Gegenereerde evidence wordt als workflowartifact doorgegeven aan de Draft Release en hoort niet in de bronrepository.

## Fullscreen selectie-overlay

Gebiedscapture is gescheiden van de hoofdeditor:

1. Het hoofdvenster wordt verborgen.
2. Het scherm onder de muisaanwijzer wordt vóór opening van de overlay vastgelegd.
3. Een frameloos, always-on-top overlayvenster bedekt exact dat beeldscherm.
4. `overlay.js` tekent de schermafbeelding, dimming en selectiegrenzen op een canvas.
5. De geselecteerde bronpixels worden op oorspronkelijke resolutie uitgesneden.
6. Alleen de PNG-data wordt naar de editor teruggestuurd; de overlay wordt direct gesloten.

`overlay-preload.js` geeft de overlay uitsluitend drie acties: initialisatie ontvangen, selectie voltooien en annuleren.

## Globale hotkeys

`src/hotkeys.js` bevat platformonafhankelijke validatie, standaardwaarden en conversie van toetsenbordevents naar Electron accelerators. Het main process registreert alle drie combinaties atomair: als één combinatie bezet is, worden de vorige instellingen hersteld. Geldige instellingen worden als JSON in Electron `userData` bewaard.

## Resize-model

`src/model.js` levert zuivere functies voor resize-handles, handle-hit-testing en geometrische transformaties. De canvas-engine gebruikt deze functies voor:

- pijl: onafhankelijk begin- en eindpunt;
- lijn: onafhankelijk begin- en eindpunt;
- rechthoek en ellips: vier hoek- en vier zijhandles;
- blur en pixelate: vier hoek- en vier zijhandles;
- stapnummer: proportionele radius- en fontschaling vanuit vier hoeken.

Een resize begint altijd met een diepe kopie van de oorspronkelijke annotatie. Tijdens pointerbewegingen wordt de nieuwe geometrie daarvan afgeleid, zodat er geen cumulatieve afrondingsfouten ontstaan. De volledige interactie wordt als één history-stap opgeslagen.

CSS-pointercoördinaten worden via de werkelijke canvas/CSS-verhouding en schaduwmarge naar documentcoördinaten omgerekend. Dezelfde mapping voedt handle-hit-testing bij zoom, Retina en Windows-DPI-scaling. Blur/pixelate move- en resizecommits gebruiken de normale scene-history en zijn daardoor volledig undo/redo-baar.

## Opslagbeleid

De opslagmap en auto-savekeuze staan naast de hotkeys in `settings.json`. De standaardmap is `Pictures/Grabbr`. Automatische exports gebruiken PNG, een tijdstempel tot op milliseconden en een opgeschoonde bronnaam. Het main process schrijft met de exclusieve `wx`-vlag en probeert bij `EEXIST` een volgnummer; bestaande bestanden worden niet overschreven.

## Native autostart

`src/startup.js` houdt platformdetectie en login-itemopties zuiver en testbaar. Het main process voert de mutatie uit met `app.setLoginItemSettings()` en leest daarna de werkelijk bevestigde status terug met `app.getLoginItemSettings()`.

- macOS gebruikt het login-item voor de gebundelde `.app`.
- Windows gebruikt `process.execPath` met een lege argumentenlijst, zodat precies de geïnstalleerde Grabbr-runtime wordt gestart.
- Linux wordt expliciet als niet ondersteund gemarkeerd.
- De voorkeur is standaard `false` en wordt samen met hotkeys en opslag in `settings.json` bewaard.

## Iconen

Het hoofdicoon is beschikbaar als SVG, PNG, ICO en ICNS. Voor de macOS-menubalk gebruikt het main process een afzonderlijk 18/36-pixel template-icoon. Dit icoon is monochroom en gebruikt uitsluitend alpha-informatie: de sqircle is de templatevorm en de G is transparant uitgesneden. `setTemplateImage(true)` laat macOS de uiteindelijke kleur voor light/dark mode bepalen.

## macOS titlebar en vensterlevenscyclus

Alle normale Grabbr-vensters gebruiken op macOS `titleBarStyle: 'hiddenInset'`, `titleBarSeparatorStyle: 'none'` en een vaste `trafficLightPosition`. De HTML-titelbalk gebruikt dezelfde `--bg` als de app. De balk zelf en het merkgebied zijn draggable; knoppen, inputs, links, captureacties en headeracties zijn `no-drag`. Canvas en toolbars liggen buiten de drag-regio.

`WindowLifecyclePolicy` voorkomt dat het programmatisch sluiten van een annotatievenster na succesvol kopiëren een direct macOS `activate`-event omzet in een leeg hoofdvenster. `activate` toont uitsluitend een reeds bestaand hoofdvenster en maakt nooit zelf een venster. `window-all-closed` sluit de app niet zolang de tray/menubalk bestaat. Daardoor blijven hotkeys en traycapture beschikbaar zonder zichtbaar venster.

## macOS arm64 testbundle

De reproduceerbare builder `build-macos-arm64-test-app.sh` maakt een geldige `.app`-structuur met Info.plist, Grabbr.icns, bronpayload en een executable launcher. Omdat de officiële Electronbinary niet door het netwerkbeleid van de Linux-bouwomgeving kon worden opgehaald, downloadt de launcher de exact in `package.json` en `package-lock.json` gepinde Electron arm64-runtime bij de eerste start. De bundle vereist geen Node.js of npm, maar is niet volledig offline. Een contracttest controleert dat de launcherversie gelijk blijft aan de pakketmetadata.

De verificatie kent twee verschillende trustfasen:

1. **Officieel artifact:** archivehash uit `SHASUMS256.txt`, architectuur, sealed root, nested codeobjecten, Developer ID authority en TeamIdentifier worden gecontroleerd vóór iedere wijziging.
2. **Grabbr-testbundle:** het toevoegen/vervangen van `Contents/Resources/app` wijzigt de resource seal. Na deze bewuste wijziging wordt de testbundle daarom ad-hoc opnieuw ondertekend en met `codesign --verify --deep --strict` gecontroleerd. Dit vervangt niet de voorafgaande controle op de officiële Electron-signatuur.

De eerdere launcher onderdrukte codesign-output en wijzigde de Electron-bundle na verificatie zonder opnieuw te verzegelen. Dat kon een geldige officiële download later als onbruikbare bundle laten eindigen. De nieuwe launcher valideert de daadwerkelijke ZIP-resources en symlinks vóór codesign, geeft de laatste verificatiediagnostiek weer en scheidt officiële verificatie van testbundlesigning.

### Electron ZIP-layout en extractiepreflight

De officiële Darwin-ZIP wordt vóór extractie geïnspecteerd met `unzip -tq` en `unzip -Z1`. De launcher vereist exact één top-level `Electron.app/Contents/MacOS/Electron` en expliciete entries voor `Info.plist`, `_CodeSignature/CodeResources`, `Resources/default_app.asar` en het versioned Electron Framework-executable. Hierdoor wordt nooit een geneste helperapp of gedeeltelijke directorylaag gekozen.

Extractie gebruikt `/usr/bin/unzip -q`, omdat de Electron-release-ZIP executable modes en frameworksymlinks als standaard Unix ZIP-attributen bevat. Na extractie wordt exact `$extracted/Electron.app` gebruikt. De preflight controleert directoryinhoud, execute-bit, de `Versions/Current`-symlink en vergelijkt de SHA-256 van het uitgepakte `CodeResources` byte-for-byte met `unzip -p` uit het al geverifieerde archief. De fout `code has no resources but signature indicates they must be present` is daardoor een harde preflightfout en geen toegestaan codesignresultaat.

## Multiwindow-annotatiearchitectuur

Het hoofdvenster is de blijvende capture- en instellingenhost. Elke capture levert een immutable payload op die met `annotation:open` naar het hoofdproces gaat. `createAnnotationWindow()` maakt vervolgens een nieuwe `BrowserWindow` met een eigen rendererproces en registreert het venster in `WindowRegistry`.

De initiële payload wordt per `webContents.id` opgeslagen. Het annotatievenster vraagt deze na het opbouwen van zijn eigen UI op via `annotation:get-initial`. Daardoor bestaat geen timingafhankelijk push-event en heeft ieder venster een eigen `CanvasEngine`, bitmap, annotaties en history. Het sluiten van één venster verwijdert alleen de bijbehorende registry- en payload-entry.

Area capture volgt dezelfde route: na selectie maakt het hoofdproces direct een nieuw annotatievenster en herstelt het uitsluitend het venster dat de overlay heeft gestart.

Een leeg hoofdvenster vraagt na een geslaagde `annotation:open` via `window:close-empty-home` om vernietiging van uitsluitend zichzelf. Het hoofdproces accepteert dit alleen wanneer de afzender exact `mainWindow` is. De tray houdt het proces actief; bestaande annotatievensters worden niet geraakt.

Het Instellingen-menu gebruikt een afzonderlijk `settingsWindow`. Een bestaande instance wordt getoond, gefocust en naar de gevraagde sectie gestuurd; anders wordt één nieuw settings-mode-venster gemaakt. `settings-window.js` begrenst de voorkeurs-contentmaat 1040×820 en minimummaat 840×680 tot de workarea van het scherm bij de cursor. `useContentSize` houdt de renderermaat gelijk op macOS en Windows. De settings-mode-shell heeft geen documentoverflow; de inhoudskolom scrolt alleen wanneer de actieve sectie of workarea dat vereist. Hierdoor openen native tray/menuacties direct een ruime, consistente Instellingen- of Help-sectie zonder leeg capturevenster of onbedoelde outer scrollbar.

## Klembordpipeline

De renderer exporteert de definitieve compositie met `canvas.toBlob('image/png')` naar een `Uint8Array`. Daardoor hoeft een grote base64-data-URL niet via IPC te worden gekopieerd. `clipboard-payload.js` valideert de PNG-header en normaliseert `ArrayBuffer`, typed arrays en buffers.

De preload exposeert uitsluitend `writePngToClipboard(pngBytes)` naar de renderer. Deze methode gebruikt `ipcRenderer.invoke('clipboard:write-png', ...)`; er wordt geen Electron-clipboardmodule, browserclipboard of generieke `write`-functie aan de renderer doorgegeven.

`system-clipboard.js` draait uitsluitend vanuit het main process. De service inspecteert de daadwerkelijke runtime via `process.versions.electron`, platform en functie-capabilities. De Electron-route wordt alleen gebruikt wanneer `electron.clipboard.writeImage`, `readImage` en `nativeImage.createFromBuffer` werkelijk functies zijn. Een ontbrekende export wordt dus niet meer als beschikbare API verondersteld.

Bij een ontbrekende of falende Electron-route schakelt `native-clipboard.js` zonder gebruikersinteractie over naar:

- macOS AppKit `NSPasteboard`, aangeroepen via JXA/osascript met ruwe PNG-stdin;
- Windows `.NET System.Windows.Forms.Clipboard`, aangeroepen via PowerShell `-STA` met base64-stdin en retry bij tijdelijke clipboard-locks.

Beide helpers verwerken alles in geheugen en maken geen tijdelijke bestanden. Ze lezen de afbeelding terug uit het native clipboard en retourneren JSON met de bevestigde afmetingen. De service vergelijkt die met de PNG-IHDR-afmetingen. Alleen een niet-lege afbeelding met exact dezelfde afmetingen geldt als succes. Foutmeldingen bevatten afzonderlijk de Electron- en native oorzaak plus de gedetecteerde capabilities. Het succesresultaat bevat de actuele globale instelling `closeAfterCopy`. De renderer vraagt pas daarna met `window:close-self` het sluiten van zichzelf aan; het hoofdproces accepteert dit uitsluitend wanneer de aanroepende `BrowserWindow` in de annotatievensterregistry staat.

## Traymenu en recent bestand

`tray-menu.js` levert één platformonafhankelijke menustructuur die zowel door de macOS-menubalk als de Windows-system tray wordt gebruikt. Iedere succesvolle auto-save of handmatige save wordt via `recordLastSavedPath()` persistent opgeslagen. `recent-screenshot.js` onderscheidt geen historie, ontbrekend bestand, leesfout en geldige bytes. Alleen geldige afbeeldingsbytes worden als nieuwe annotatiepayload geopend; fouten worden via een native dialoog gemeld zonder vensters te muteren.

## Documenthistory en intern annotatieclipboard

Een scene bevat nu de bronbitmapreferentie, annotaties, stapnummer en schaduwstatus. Hierdoor kan ook een crop volledig via undo/redo worden teruggedraaid. `History.push()` negeert identieke snapshots, kapt redo af na een nieuwe bewerking en bewaart per annotatievenster maximaal 50 scènes.

Het interne annotatieclipboard leeft uitsluitend in de renderer van het betreffende annotatievenster. Een kopie is een diepe clone; plakken genereert een nieuw ID, verplaatst de geometrie met een oplopende offset en commit één nieuwe historystap. Het systeemclipboard wordt alleen gebruikt wanneer geen annotatie geselecteerd is of wanneer de zichtbare knop **Kopiëren** wordt gebruikt.

## Schaduw- en exportbeleid

De vensterschaduw heeft alleen `enabled`. Renderwaarden zijn vast en de canvas wordt vooraf transparant gewist; PNG en clipboard-PNG behouden alpha. JPEG wordt in een apart canvas met een vaste witte achtergrond gerasterd. Annotatieschaduw is per zichtbaar annotatieobject opgeslagen en staat los van windowschaduw; blur en pixelate ondersteunen deze property niet.

## Instellingenschema 0.7.3

`settings-schema.js` migreert 0.7.2-velden (`startup`, `annotation`, beperkte `storage`) naar de secties `general`, `capture`, `storage` en `editor`. Editorwaarden worden veilig tot 1–200 begrensd. De renderer toont 5–50 voor lijndikte, maar bewaart een handmatige echte waarde buiten dat bereik. `filename-pattern.js` rendert tokens, saneert platformongeldige tekens, kiest de extensie en maakt conflictvarianten. Het traymenu krijgt dezelfde shortcuts uit het centrale settingssnapshot en wordt direct opnieuw opgebouwd na succesvolle registratie.

## Update-detectie

`update-check.js` bevat pure semver-, releasefilter-, interval- en URLvalidatie. `update-service.js` doet één publieke GitHub REST-call zonder token. Het main process gebruikt `net.fetch`, bewaart alleen `lastCheckedAt` en een tijdelijke status, en broadcast die naar vensters. Een expliciete gebruikersactie downloadt exact één gevalideerde release-asset rechtstreeks naar de OS-standaardmap `Downloads`, kiest bij een naamconflict een vrije volgnaam, toont voortgang en verifieert SHA-256 voordat reveal/open beschikbaar wordt. Er is geen `electron-updater`, automatische installatieactie of telemetrie. Externe navigatie loopt via een specifieke IPC-handler die alleen de release-URL van de geconfigureerde repository accepteert.

De releaseworkflow injecteert `${{ github.repository }}` uitsluitend in de gebouwde package metadata. Daardoor verwijst een releasebuild naar zijn werkelijke repository zonder hardcoded eigenaar in de bron.

## Over-scherm

De settings-navigatie bevat een zelfstandige `about`-sectie. `app:info` levert `app.getVersion()`, `process.platform` en `process.arch`; de renderer vertaalt alleen de platformnaam voor presentatie. Versie en architectuur staan nergens als vaste UI-tekst. Update-instelling, huidige versie, status, handmatige controle en externe links staan uitsluitend in Over.

`updates:open-release` valideert releasepaden via `isSafeReleaseUrl`. `updates:open-github` bouwt de repositoryroot uit exact dezelfde `githubRepository` en valideert met `isSafeRepositoryUrl`. De preload biedt alleen specifieke IPC-methoden; `shell` wordt niet blootgesteld.

## Lokale OCR-flow

OCR gebruikt dezelfde `overlayWindow` en regionselectie als area capture, maar `regionContext.action` is `ocr`. Bij voltooiing verwerkt het main process de geselecteerde PNG via `ocr-service.js` en keert vóór `createAnnotationWindow()` terug. Daardoor ontstaat geen annotatievenster of leeg hoofdvenster.

`native-ocr.js` routeert per platform naar lokale OS-technologie: Vision via JXA/AppKit op macOS en `Windows.Media.Ocr` via STA PowerShell/WinRT op Windows. De Windows helper verwijdert zijn tijdelijke PNG altijd in `finally`; macOS leest PNG-bytes direct via stdin. `ocr-text.js` normaliseert regeleinden, tabs en overtollige lege regels. `system-text-clipboard.js` verifieert de geschreven tekst via Electron main clipboard of lokale pbcopy/pbpaste dan wel Windows Forms Clipboard. De clipboardroute wordt uitsluitend aangeroepen als genormaliseerde OCR-tekst niet leeg is.

Resultaten en fouten worden niet-blokkerend gemeld. Packaged builds proberen eerst Electron `Notification`: Windows gebruikt `com.grabbr.app` plus het Grabbr-icoon, terwijl macOS de identiteit en het icoon van de code-signed app beheert. Development valt terug op lokale helpers of een Windows trayballoon. De macOS `osascript`-fallback wordt expliciet niet als appbranding behandeld. De OCR-flow bevat geen netwerkcode.

`ocr-flow-controller.js` vormt de testbare end-to-end orchestrator: data-URL valideren, PNG-dimensies controleren, OCR-service uitvoeren, clipboard bevestigen en op iedere succes- of foutuitgang de notificatiecallback aanroepen. Onverwachte pipeline-exceptions worden eveneens in een foutresultaat en melding omgezet.

Op macOS gebruikt `native-ocr.js` de bewezen Vision-datahandlerroute (`VNImageRequestHandler.initWithDataOptions`) en een vast absoluut `/usr/bin/osascript`-pad. `assertHelperAvailable()` controleert het helperpad vóór spawn. Op Windows wordt het absolute WindowsPowerShell-pad afgeleid uit `SystemRoot`. Helpers lopen via `child_process.spawn` met stdin en begrensde timeout; notificaties gebruiken apart `execFile` met vaste executable en argumenten. Deze paden werken onafhankelijk van source- of ASAR-locatie.

Developmentlogging loopt door een metadata-allowlist in `ocrDebug()`. Payload, data-URL en herkende tekst kunnen daardoor niet per ongeluk in de console terechtkomen. Packaged builds loggen standaard niet.

## Projectmodel en geschiedenis

`project-format.js` schrijft `.grabbr` als een begrensde ZIP-container met veilige relatieve entrynamen. `manifest.json` noemt exact de document-, bron-, actuele documentbron- en previewentries. `document.json` gebruikt vanaf 0.8.0 fase 3 `schemaVersion: 3`, unieke stabiele annotatie-IDs, het coordinate space, documentafmetingen, cropresultaat, annotatiestijlen, connectorrelaties, curvegeometrie en vrije `extensions`. De lezer accepteert schema 1, 2 en 3. Schema 1 krijgt expliciete lege connectorrelaties; schema 1 en 2 krijgen voor bestaande pijlen/lijnen `connectionStyle: straight`, zodat hun historische uiterlijk behouden blijft. Nieuwe en opnieuw opgeslagen documenten schrijven uitsluitend schema 3. Ontbrekende of niet-ondersteunde verbindingsdoelen worden losgemaakt met behoud van de laatst opgeslagen eindpuntcoördinaten. Traversal, absolute/externe paden, dubbele entries, te grote entries, onbekende types, corrupte CRCs en onbekende schema's blijven geweigerd.

`history-store.js` beheert maximaal 50 items onder `userData/history`. Elke indexupdate gaat via tempbestand plus atomische rename. Alleen bron en preview binnen deze beheerde map worden bij trimming/verwijderen gewist; export- en projectbestanden in gebruikersmappen blijven ongemoeid. Elke renderer vraagt zijn eigen snapshot van de index op, zodat meerdere annotatievensters onafhankelijk blijven.

## 0.7.7 multimonitor en runtime

Area capture maakt per `screen.getAllDisplays()` één overlay met de echte globale bounds, ook als `x` of `y` negatief is. `display_id` koppelt de juiste desktopCapturer-bron aan de overlay. Iedere overlay rekent zijn eigen natuurlijke bitmapafmetingen om naar logische CSS-coördinaten. Eén completion-token laat alleen de eerste selectie winnen; cancel, Escape en displaywijzigingen ruimen alle overlays op.

`single-instance.js` vraagt de lock aan voordat de ready-pipeline wordt ingepland. `shortcut-manager.js` kan pas na ready registreren, bezit de enige registratie-/unregisterroute en wordt bij `before-quit` opgeruimd. Een tweede instantie wordt tijdens initialisatie uitgesteld en focust daarna het bestaande venster of opent het aangeleverde project.

## Persistente carousel en projectautosave

`general.recentScreenshotsExpanded` is de enige bron voor de gedeelde carouselstatus. Een handmatige toggle bewaart de waarde via specifieke IPC en broadcast de settingssnapshot naar alle vensters. Initialisatie en `history:open` lezen de voorkeur uitsluitend en muteren haar niet. De carousel verandert alleen de CSS-layout; document-, bitmap- en clientcoördinaten blijven in `coordinate-space.js` en de CanvasEngine.

Elke betekenisvolle `CanvasEngine.onCommit`-transactie plant een taak in `ProjectAutosaveQueue`. De queue houdt maximaal de nieuwste pending snapshot vast tijdens de korte debounce, voert nooit twee projectwrites tegelijk uit en kan expliciet worden geflusht. Undo en redo plannen na sceneherstel eveneens autosave. Bestaande projecten worden op hetzelfde pad bijgewerkt, ook wanneer de laatste annotatie wordt verwijderd; een nieuwe kale capture zonder annotaties maakt geen project. Main schrijft projectbytes via een tijdelijk bestand en atomische rename.

Main vraagt een rendererflush vóór annotatievenstersluiten, app-quit en vensterhergebruik. Als een flush voor hergebruik niet kan worden bevestigd, blijft het bestaande venster ongemoeid en wordt voor de nieuwe capture een ander venster geopend. `general.newScreenshotInNewWindow` staat standaard aan. Uitgeschakeld kiest main het aanroepende, laatst actieve of anders een bestaand annotatievenster; tray-only en no-window flows vallen terug op een nieuw venster. Reuse vervangt de editorpayload pas na flush. Een echte capture gebruikt `historyMode: new`; history/project-reopen gebruikt `historyMode: existing` en kan daardoor nooit als nieuwe capture worden geregistreerd.

## Flush-veilige history-open en gedeelde capture-iconen

De renderer flusht zijn lokale `ProjectAutosaveQueue` vóór een carousel-openactie. Main herhaalt de garantie via `flushBeforeHistoryOpen`: het aanroepende venster en vensters die hetzelfde history-ID bewerken bevestigen eerst `annotation:flush-request`. Een foutresultaat stopt de openactie vóór enig bestand wordt gelezen of een editorpayload wordt vervangen. Als het aangeklikte ID al in het aanroepende venster actief is, blijft de in-memory scene staan en is de actie een no-op. Anders wordt pas na succesvolle flush de nieuwste `.grabbr` van disk gelezen. `annotation:update-context` houdt history-ID en projectpad in main synchroon zonder nieuwe records of bestanden te maken.

De titelbalk gebruikt voor Venster, Gebied, Scherm en OCR exact `assets/menu/{window,region,screen,ocr}.png`, dezelfde bronnen die `trayMenuIcons()` aan het native menu levert. OCR in de interface roept de bestaande `beginRegionCapture(requester, 'ocr')`-flow aan; die keert na lokale herkenning, clipboardbevestiging en notificatie terug vóór de annotatievensterroute.

## Drag-to-draw transacties

`CanvasEngine` behandelt `rect`, `arrow`, `line` en `ellipse` als één pointertransactie. `pointerdown` maakt één draft en vraagt pointer capture; `pointermove` rendert uitsluitend live geometrie; de eerste passende `pointerup` neemt ook de finale pointercoördinaat over, valideert de minimale afstand, voegt het object toe, selecteert het en roept `onCommit` exact eenmaal aan. Een capturing `window.pointerup` is fallback wanneer release buiten het canvas plaatsvindt. `pointercancel` ruimt draft/drag op zonder commit. Daardoor worden history en projectautosave per geldige drag precies één keer bijgewerkt.

Finalisatie kopieert eerst de lokale draft/drag-data en wist daarna `draft`, `drag`, `activePointerId`, `activeHandle`, `drawingStart` en `lastInteractionPoint` vóór render-, selectie-, autosave- of toolcallbacks worden aangeroepen. Pointer capture wordt pas na deze reset vrijgegeven, zodat een synchroon `lostpointercapture` geen tweede finalisatie kan starten. De compatibele click na pointerup wordt kort geconsumeerd. Een pointermove met `buttons === 0` kan nooit een geselecteerde annotatie resizen; resize vereist altijd een nieuwe pointerdown op een handle.

Draw-finalisatie verandert de actieve tool niet. Pointerdown-prioriteit is: resizehandle van de geselecteerde annotatie, body van de geselecteerde annotatie voor move, en daarna pas de actieve tool op leeg canvas. Hierdoor blijven herhaalbare tools actief zonder resize/move onmogelijk te maken. Stap en tekst resetten hun pointerstate direct na de clicktransactie; lege tekst levert geen object of commit op. Selectiemodus gebruikt dezelfde move/resize-transacties maar creëert nooit een nieuw object.

Step placement gebruikt nadrukkelijk geen pointer capture en maakt geen `drag`-object. Na objectcreatie worden `activePointerId`, `activeHandle`, `drawingStart` en `lastInteractionPoint` vóór commit/render/selection teruggezet. De compat-click wordt kort geconsumeerd. Handle-hit-testing wordt begrensd tot 8–28 documenteenheden en step-body-padding tot 2; een niet-geselecteerde bestaande step gebruikt padding 4. `nextStepNumber()` neemt `max(hoogste bestaand nummer + 1, opgeslagen stepCounter)`, zodat undo/redo, legacy projecten, history reopen en window reuse geen stale of dubbele nummering veroorzaken.

## Annotation-ID-isolatie

`annotation-ids.js` valideert IDs en migreert alleen legacy missing/invalid/duplicate IDs deterministisch op basis van documentseed, objectinhoud en index. CanvasEngine houdt per actieve scene een eigen `annotationIds`-set. `setDocument` en `restoreScene` bouwen afbeelding, annotaties en ID-index eerst als volgende state op en vervangen vervolgens de volledige actieve scene; draft, drag en crop worden gewist. Geldige bestaande IDs blijven exact behouden. Paste vraagt altijd een nieuwe ID. Project decode normaliseert vóór validatie en retourneert een zichtbaar migratierapport.

## Veilige release-assets

`update-assets.js` accepteert alleen assets uit de geselecteerde niet-draft release van de exact geconfigureerde repository, met exact versiegebonden namen en een `github.com/<owner>/<repo>/releases/download/...` browser-download-URL. De DownloadItem-route staat uitsluitend HTTPS-redirects naar een beperkte GitHub-hostallowlist toe, schrijft zonder locatievraag naar de OS-standaardmap `Downloads`, kiest bij een naamconflict een veilige vrije volgnaam en exposeert alleen voortgang, voltooiing, tonen en openen. Traversal en overschrijven worden geweigerd. Er is geen install-, elevate- of auto-run-pad.
