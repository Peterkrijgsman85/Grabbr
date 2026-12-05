# Grabbr

Grabbr is een screenshottool voor **macOS en Windows** met vensterselectie, fullscreen gebiedsselectie, een instelbare vensterschaduw en een uitgebreide annotatie-editor. De app gebruikt geen account, backend of cloudopslag.

## Grabbr 0.8.3 development-source

0.8.3 is een gerichte technische onderhoudsrelease op de praktisch bevestigde 0.8.2-bron. Er is geen nieuwe gebruikersfunctionaliteit toegevoegd en Electron blijft **45.5.0**.

- Alle BrowserWindows gebruiken expliciet context isolation, uitgeschakelde Node-integratie, sandboxing, web security en geblokkeerde webviews, navigatie en pop-ups.
- De lokale pagina's gebruiken een default-deny CSP. Ongevraagde browser-, device- en mediarechten worden geweigerd; screen capture blijft via de bestaande main-processselectie beschikbaar.
- Alle renderer→main-IPC loopt via één sendergate en kanaalspecifieke, begrensde payloadvalidatie.
- Onbetrouwbare `.grabbr`-bestanden hebben vaste limieten voor bestandsgrootte, itemaantal, uitgepakte omvang, JSON-diepte en annotatieaantal. Lokale en centrale ZIP-metadata, CRC, paden, verwachte entries en PNG/JPEG-signatures worden vóór migratie gecontroleerd.
- Pull requests krijgen drie afzonderlijk beschermbare checks: tests, statische checks en securitygate. `CONTRIBUTING.md` beschrijft de overstap van `develop` naar `feature/*`/`fix/*` zonder branches of GitHub-instellingen automatisch te wijzigen.
- De taggestuurde Draft Release-flow blijft behouden, weigert bestaande tagreleases te overschrijven en publiceert naast SHA-256 ook een machineleesbaar artifactmanifest.
- Lockfile-, audit- en SBOM-gates leggen toolchain en lockfilehash vast. Productie-high/critical en development-critical blokkeren altijd. De tijdelijke dev/build-review accepteert uitsluitend exact `tar@7.5.24`, de vastgelegde advisoryset en dependencyketen tot 2026-12-19; iedere afwijking blokkeert. Development-moderate blijft report-only volledig zichtbaar in evidence en SBOM.

Zie `SECURITY-REVIEW-0.8.3.md` voor de begrensde tar-beoordeling en `GITHUB-UPLOAD-MANIFEST-0.8.3.md` voor exact toevoegen, vervangen en verwijderen ten opzichte van de bevestigde 0.8.2-source.

## Grabbr 0.8.2 development-source

0.8.2 bouwt gecontroleerd voort op de bevestigde 0.8.1 screen-space-snapping-bronbasis, zonder rewrite of nieuwe gebruikersfunctionaliteit.

- `InteractionEngine` bewaakt drawing, move, resize, step placement en crop als exclusieve pointertransacties: er kan steeds maar één interactie actief zijn.
- `DocumentModel`, `CanvasRenderer` en `PersistenceCoordinator` scheiden documentstate, canvascompositie en geserialiseerde projectwrites verder zonder schema- of gedragswijziging.
- `GrabbrUIComponents` centraliseert de bestaande buttons, iconen, dropdowns, sliders, dialogen, toggles en propertypanelen bovenop dezelfde markup en styling.
- Kopiëren, opslaan en Instellingen zijn compacte, toegankelijke icoonknoppen. De bestaande drie **Na kopiëren**-acties zijn inhoudelijk ongewijzigd en sturen het kopieericoon, de tooltip en het ARIA-label contextueel aan.
- Het lege startscherm toont de vier actuele, platformconforme capture-sneltoetsen in één rustige groep zonder losse tegels en verwijst subtiel naar **Vastleggen ▾**. Projecten blijven expliciet te openen via **Bestand → Project openen…**.
- Toolbar en geschiedeniscarousel zijn verfijnd zonder tools of thumbnails af te knippen; alleen de carousel blijft horizontaal scrollen.
- **Toon in Finder** en **Tonen in Verkenner** gebruiken uitsluitend een history-ID naar het main process. Het beleid kiest eerst een bestaande export, daarna het bewerkbare project en ten slotte de door Grabbr beheerde bron.
- Stappen, pijlpunten en lijneindpunten gebruiken één schermgebaseerde snapinteractie. Het gesleepte eindpunt of het werkelijke badge-middelpunt snapt binnen **30 zichtbare CSS-pixels** exact op alle acht kader- en ellipsankers; vanaf **60 zichtbare CSS-pixels** verschijnen de acht contextankers. De gedeelde afstandsprobe gebruikt de actuele document-naar-CSS-transformatie en past `devicePixelRatio` niet dubbel toe, zodat 30%, 50%, 100% en 200% editorzoom, Retina en Windows 125%/150% hetzelfde aanvoelen. Relaties volgen move/resize, ondersteunen detach/resnap en Option/Alt-bypass, en blijven behouden in Undo/Redo, autosave, history en `.grabbr`.
- Een volledige lokale, taakgerichte Nederlandse Help is als sectie binnen **Instellingen** beschikbaar. **Help → Help bij Grabbr…**, F1, de zichtbare Help-knop en het traymenu openen rechtstreeks die sectie op macOS en Windows. Dertien scanbare onderwerpen behandelen capture, OCR, alle tools, snapping, curves, pijlen, geschiedenis/projecten, instellingen, updates, permissies en troubleshooting zonder website of internetafhankelijkheid.
- Het bevestigde Instellingen-tandwiel uit de bovenbalk wordt ook gebruikt in het macOS-appmenu en Windows System Tray-menu. De native asset wordt op 16px geschaald; macOS gebruikt platformgeschikte template-rendering.
- De rustige startschermindeling blijft gelijk. Hotkeys worden per toets/modifier als even hoge en verticaal gecentreerde caps weergegeven, met macOS-symbolen of Windows-benamingen.
- Het zelfstandige Instellingen-venster opent standaard met een ruime 1040×820-contentmaat en een passende 840×680-minimumgrootte, begrensd door de actuele schermworkarea. Normale secties hebben geen overbodige scrollbar; op kleine schermen blijft alle inhoud via een responsive navigatie en interne scroll bereikbaar.
- Carouselacties gebruiken een apart renderer-eventflowcontract: pointerdown binnen het menu bewaart het clickdoel; alleen een buitenklik sluit. Daardoor bereiken **Toon in Finder** en **Tonen in Verkenner** aantoonbaar de veilige main-processhandler.
- De 0.8.0-audit-, evidence-, SBOM-, lockfile- en releasegates blijven behouden.

### Behouden uit 0.8.0 final

- Alle zes logische editor- en instellingenpulldowns gebruiken één herbruikbare eigen Grabbr-dropdown. De onderliggende waarden, change-events en settingsmigraties blijven gelijk, maar macOS-/Windows-native optiemenu’s worden niet meer getoond.
- De component biedt een eigen SVG-chevron, geselecteerde optie, hover/focus/disabled, click-outside, maximaal één open menu, viewport-aware boven/onder-plaatsing en toetsenbordbediening met pijlen, Enter, Space, Escape, Home en End. Trigger, listbox en opties gebruiken correcte ARIA-semantiek.
- **Tekst wijzigen** staat altijd boven **Verwijderen**; beide acties zijn volledige breedte, gelijk van hoogte en verticaal gescheiden. Verwijderen blijft destructief.
- De bevestigde connectorgraph-, detach/resnap- en selection-handofffixes blijven ongewijzigd behouden.
- De finale regressieronde dekt migraties, snapping, curves, grab points, Undo/Redo, copy/paste, autosave/history, renderlagen, DPI/zoom, export, OCR, startup/hotkeys/window reuse en updatedownload.
- Geen nieuwe functionaliteit, maintenance-release of architectuurrefactor toegevoegd.

### Ellipse-snapping

- Pijlen en lijnen kunnen nu naast kaders ook op ellipsen snappen met acht contextuele omtrekankers: `n`, `ne`, `e`, `se`, `s`, `sw`, `w` en `nw`.
- De vier diagonale punten liggen werkelijk op de ellips via de ellipsparameterisatie en zijn geen bounding-boxhoeken. Dit werkt ook voor brede en hoge niet-cirkelvormige ellipsen.
- Ellipsconnections bewaren expliciet `targetType: ellipse` en de geometrische uitwendige normal. Bij move/resize worden endpointpositie en normal vanuit de actuele ellips opnieuw berekend.
- Automatische curves gebruiken de echte ellipsnormal, ook op diagonale ankers, zodat de aansluiting zoveel mogelijk loodrecht op de omtrek staat.
- Bestaande contextfeedback, 30 zichtbare CSS-pixels snapafstand, Option/Alt-bypass, detach/resnap, onafhankelijke endpoints, selection-handoff, curves, projectroundtrip en exportgedrag blijven behouden.

### Expliciet Open Grabbr

- Een expliciete Dock-, tray- of menubalkactie **Grabbr openen** vanuit background/no-visible-window opent voortaan het lege standaardstartscherm en herstelt niet stil de laatst gebruikte screenshot- of projectscene.
- Wanneer hetzelfde venster wordt hergebruikt, wordt pending projectautosave eerst geflusht en daarna alleen de venstercontext teruggezet. History- en projectbestanden blijven bestaan en er ontstaat geen nieuw history-item.
- Een zichtbaar actief annotatievenster wordt door een ongerelateerd macOS activate-event niet gewist.
- **Laatste screenshot openen**, een carousel/history-item, een `.grabbr`-bestand, capture/hotkey en Instellingen behouden elk hun eigen expliciete intent.
- Login/background-start blijft verborgen en onderdrukt een initiële activate zonder gebruikersactie.

Zie `GITHUB-UPLOAD-MANIFEST-0.8.2.md` voor exact toevoegen, vervangen en verwijderen ten opzichte van de bevestigde 0.8.1 screen-space-snapping-source.

## Nieuw in 0.7.10

0.7.10 is bewust de laatste onderhouds- en stabilisatierelease vóór 0.8.0 en voegt geen gebruikersfunctionaliteit toe.

- De native releaseworkflow start de echte unpacked app op macOS arm64 en Windows x64 en valideert hoofdvenster, lokale `file:`-content, preload-API, renderer-ready en een echte IPC-roundtrip vóór artifacts worden geaccepteerd.
- Ieder hoofd-, annotatie-, instellingen- en overlayvenster weigert nieuwe vensters, externe navigatie en redirects. Externe GitHub-pagina's blijven uitsluitend via de bestaande gevalideerde main-processhandlers naar de standaardbrowser lopen.
- De releasegate bewaart aparte production/runtime- en development/build-auditrapporten, een review-samenvatting en CycloneDX-SBOM. Production high/critical, development critical, niet-beoordeelde development high, ontbrekende evidence, een onvolledige lockfile, falende tests of checks blokkeren de release.
- `NATIVE-RELEASE-CHECKLIST.md` legt de volledige macOS- en Windows-praktijktest vast; het toenmalige uploadmanifest legde exact vast welke bestanden bij handmatige GitHub-upload moesten worden toegevoegd, vervangen en verwijderd.
- Lineaire padgeometrie is in een kleine zuivere module ondergebracht. Bestaande lijn- en pijlweergave blijft gelijk; connectors, snapping en Bézier-controlpoints worden nog niet geactiveerd.
- De bevestigde 0.7.9-fixes blijven behouden: veilig vensterhergebruik direct na opstarten en updatedownload zonder locatievraag naar de standaardmap **Downloads**, inclusief voortgang, naamconflictafhandeling en SHA-256-verificatie.

## Nieuw in 0.7.9

- Opruimen van een vernietigd hoofdvenster leest niet langer `webContents.id` nadat Electron het object heeft vernietigd. De capture-actiondispatcher bewaart de stabiele ID vooraf en dekt de gemelde `TypeError: Object has been destroyed` af met een regressietest.
- Handmatig gedownloade updates worden vóór reveal/open byte-voor-byte gecontroleerd tegen het exacte `Grabbr-<versie>-SHA256SUMS.txt` van dezelfde GitHub-release. Ontbrekende, dubbele, onveilige of afwijkende checksums blokkeren de download; een afgekeurd bestand wordt verwijderd.
- Na een expliciete downloadklik gebruikt Grabbr zonder locatievraag de OS-standaardmap **Downloads** en toont meteen een voortgangsbalk. Een bestaande asset wordt niet overschreven; Grabbr kiest automatisch een veilige volgnaam.
- De releaseworkflow gebruikt Node 24-compatibele Actions die op volledige, onveranderlijke commit-SHA's zijn gepind, minimale tokenrechten en `npm ci` in alle jobs. Een aparte CI-workflow test pull requests en stabiele branches; Dependabot onderhoudt npm en GitHub Actions wekelijks.
- Versietests lezen de actuele pakketversie en dependencyversies dynamisch uit `package.json` en `package-lock.json`. Een toekomstige release vereist daardoor geen tweede hardcoded versietest meer.
- Een nieuw dubbelklikbaar `build-macos-development-app.command` maakt lokaal een zelfstandige **Grabbr Development.app** met aparte bundle-ID, gebruikersdata, screenshotmap en loginitemidentiteit, zodat macOS-integraties zonder `npm start` kunnen worden getest.
- `annotation-types.js` centraliseert toolgedrag, coördinatenvormen, resizegedrag, properties en stabiele endpointbeschrijvingen. De editor behoudt exact dezelfde zichtbare functies, maar lijn- en pijlpunten hebben nu een uitbreidingsgrens voor de geplande verbindingen in 0.8.0.

## Nieuw in 0.7.8

- **Recente screenshots** worden direct bij een cold start geladen; er is geen eerste nieuwe capture meer nodig om de bestaande geschiedenis zichtbaar te maken.
- Klikken op Grabbr in het macOS Dock maakt en toont opnieuw een hoofdvenster wanneer alleen het menubalkicoon nog actief is. Een capture-overlay krijgt tijdens selectie voorrang, zodat Dock-activatie geen Grabbr-venster in de capture terugbrengt.
- Globale hotkeys bewaren de gekozen venster- of schermactie totdat een eventueel nieuw hoofdvenster volledig geladen is. De sneltoets focust Grabbr dus niet alleen, maar levert de captureactie na renderer-ready alsnog af.
- Automatisch starten bij OS-login gebeurt geminimaliseerd/op de achtergrond: Windows gebruikt de expliciete `--hidden` login-itemstart en macOS de native verborgen login-itemoptie.
- OCR-gebiedsselectie verbergt **altijd** alle zichtbare Grabbr-vensters, ook vanuit het hoofdvenster en ook wanneer de algemene capture-instelling dit voor gewone captures uitschakelt.
- De bestaande directe updatedownload is afgestemd op de releaseworkflow: macOS arm64 kiest eerst de exacte DMG en anders de ZIP; Windows x64 kiest de exacte Setup en biedt Portable aanvullend. Downloaden blijft handmatig en installeert niets automatisch.
- Pijlen hebben twee echte, achteraf wijzigbare stijlen. **Modern** is standaard, recht en organisch afgerond met een subtiel smallere middenschacht en vollere uiteinden. **Klassiek** gebruikt een rechte schacht met constante lijndikte en een scherpe symmetrische pijlpunt met zijden van 45 graden. De stijl blijft behouden in undo/redo, copy/paste, export en `.grabbr`-projecten; legacy Rond/Scherp-instellingen migreren naar Modern/Klassiek.
- De annotatie-optie **Schaduw** heeft een rechtstreekse booleanmapping: UIT rendert en exporteert geen annotatieschaduw; AAN rendert en exporteert de vaste Grabbr-schaduw. Nieuwe annotaties, geselecteerde annotaties, undo/redo en bestaande `.grabbr`-projecten gebruiken dezelfde waarde. Ontbrekende legacywaarden migreren veilig naar UIT.
- **Vervagen** en **Pixelen** hebben elk een eigen intensiteit: blur-radius 2–40 px (standaard 14) en pixelblokgrootte 3–40 px (standaard 12). Beide waarden zijn via slider of handmatige px-invoer instelbaar voor nieuwe en geselecteerde regio's, worden live vanuit de originele screenshot gerenderd en blijven behouden in undo/redo, autosave, history reopen, export en `.grabbr`.
- Een nieuwe tekstannotatie gebruikt een bewaakte single-submitflow. **Toevoegen** of Enter commit precies één tekst, sluit daarna de dialoog en focust de editor. Dubbele events worden genegeerd; bij lege invoer of een commitfout blijft de dialoog met een duidelijke melding open. De Tekst-tool blijft actief voor een volgende canvas-klik.
- Het kleurpaneel bevat altijd vijf niet-overschrijfbare standaardkleuren: rood, oranje, groen, blauw en paars. Daarnaast kan de gebruiker globaal maximaal vijf persoonlijke presets toevoegen, wijzigen en verwijderen. De vrije kleurenkiezer blijft beschikbaar; presets worden alleen op kleurgeschikte annotaties toegepast en worden in Grabbr-instellingen opgeslagen, niet per screenshot of `.grabbr`-project.
- De standaardkleurbolletjes gebruiken een expliciete volledige kleurvulling en contrastrijke selectie-/focusringen voor dark en light themes. De beheerknoppen voor persoonlijke presets zijn compacte 28px-controls, uitgelijnd met de swatches en voorzien van toegankelijke labels.
- De vaste kleurvulling wordt nu zowel door CSP-veilige stylesheet-fallbacks als bij rendererinitialisatie via CSSOM gezet. Daardoor gedragen vaste en persoonlijke swatches zich identiek, ook wanneer de Content Security Policy inline HTML-stijlen blokkeert.
- Het eigenschappenpaneel gebruikt één centrale type-matrix. Zonder selectie toont het uitsluitend defaults van de actieve tekentool; met selectie uitsluitend properties van dat object. Lijndikte, tekst-/stapgrootte, blur-/pixelintensiteit, pijlstijl, schaduw en kleur kunnen daardoor niet meer bij irrelevante annotatietypen zichtbaar of actief blijven. Toolwissel wist een oude selectie; undo/redo en projectreopen synchroniseren de matrix opnieuw.

De 0.8.0 fase-3-bron voegt cubic Bézier-curves, handmatige grab points en voorspelbare automatische C-/S-curves toe. Volledige obstacle routing rond andere objecten blijft bewust buiten fase 3.

## Nieuw in 0.7.7

- **Bewerkbare `.grabbr`-projecten** zijn in 0.7.7 geïntroduceerd met `schemaVersion: 1`. De 0.8.0-lezer migreert die containers naar schema 3 voor connectorrelaties en curvegeometrie; manifest, document, originele bron, actuele documentbron, preview, stabiele IDs, geometrie en stijl blijven behouden.
- Nieuwe annotaties krijgen direct een stabiele unieke object-ID. Legacy projecten met ontbrekende of dubbele IDs worden bij load gecontroleerd gemigreerd zonder annotaties te verliezen; scene-switch en window reuse vervangen de volledige ID-index zodat IDs nooit tussen screenshots lekken.
- **Lokale screenshotgeschiedenis** bewaart crash-safe maximaal 50 afbeeldingscaptures, ook clipboard-only captures. OCR-resultaten worden niet opgenomen. Onderaan ieder annotatievenster staat een standaard ingeklapte carousel met Openen, Tonen in Finder/Verkenner, Kopiëren en Verwijderen uit geschiedenis.
- Openen of herhaald openen vanuit **Recente screenshots** koppelt ieder nieuw onafhankelijk annotatievenster aan hetzelfde bestaande history-ID en, indien aanwezig, hetzelfde `.grabbr`-project. Alleen een echte nieuwe capture registreert een nieuw history-item.
- De open/dicht-status van **Recente screenshots** is een persistente gebruikersvoorkeur die door alle annotatievensters wordt gedeeld. Alleen de gebruiker wijzigt deze voorkeur; het openen of heropenen van een history-item doet dat niet.
- Zodra een capture annotaties bevat, bewaart een geserialiseerde en kort gedebouncete projectqueue iedere betekenisvolle editortransactie automatisch. Snelle wijzigingen worden samengevoegd, projectwrites gebruiken tempbestand plus atomische rename en pending autosave wordt vóór veilig vensterhergebruik of sluiten geflusht.
- Onder **Instellingen → Algemeen** bepaalt **Nieuwe screenshot in nieuw venster openen** of echte nieuwe captures ieder een eigen annotatievenster krijgen. De standaard blijft aan. Uitgeschakeld hergebruikt Grabbr waar mogelijk het actieve annotatievenster nadat projectautosave is bevestigd; zonder beschikbaar venster wordt veilig een nieuw venster gemaakt.
- **Multimonitor-gebiedsselectie** toont tegelijk een overlay op ieder aangesloten scherm en ondersteunt negatieve coördinaten en verschillende DPI/DPR-waarden. De eerste geldige selectie wint en blijft binnen één monitor; Escape en display-hot-plug sluiten alle overlays veilig.
- **Pijlpuntstijl** biedt Rond (standaard) en Scherp, zowel als editorstandaard als achteraf voor de geselecteerde pijl. De eigenschap blijft behouden in undo/redo, copy/paste en `.grabbr`.
- **Windows single-instancefix** vraagt de instance-lock vóór runtime-initialisatie aan. Tray en globale sneltoetsen ontstaan pas na `app.whenReady()`, één centrale shortcutmanager beheert registratie en cleanup, en een tweede start focust de bestaande instantie of opent een meegegeven `.grabbr`-bestand.

Smart connectors, magnetische kaderpunten en Bézier-control points zijn bewust geen onderdeel van 0.7.7. De stabiele object-IDs en uitbreidbare projectvelden bereiden een latere migratie voor zonder 0.7.7-projecten te breken.

### Echte lokale macOS-development-app bouwen

Dubbelklik op macOS op `build-macos-development-app.command`. De helper controleert macOS, Node.js 22+, npm en de Xcode Command Line Tools, valideert de lockfilemetadata, kopieert de bron naar een tijdelijke bouwmap en voert daar `npm ci`, alle tests, statische controles en een unpacked electron-builder-build uit. Bij een nog onvolledige bron-lockfile genereert hij alleen in die tijdelijke kopie de dependencyboom; de bestaande bronmap, `package-lock.json`, GitHub-tags en releaseworkflow worden niet gewijzigd.

Het resultaat staat in `local-macos-build/Grabbr Development.app` en kan daarna rechtstreeks vanuit Finder worden gestart, zonder `npm start` of een geopende bron-Terminal. Deze lokale app gebruikt de aparte bundle-ID `com.grabbr.app.development`, de gebruikersmap `~/Library/Application Support/Grabbr Development` en standaard `~/Pictures/Grabbr Development`. Daardoor deelt hij geen instellingen, history, single-instance-lock of standaard screenshotmap met een stabiele Grabbr-installatie. Ook de macOS-loginitemregistratie verwijst naar de developmentbundle en het developmentpad.

De app heet zichtbaar **Grabbr Development**. Hij wordt alleen lokaal ad-hoc verzegeld, is **niet Developer ID-signed en niet genotariseerd**, en mag niet als officiële release worden verspreid. Notificatiebranding van deze build is daarom niet representatief voor een uiteindelijke signed/notarized app. Test wel Dock-activatie, menubalk, globale hotkeys, window lifecycle en het loginitem. Schakel **Start met besturingssysteem** in de development-app weer uit voordat je de app definitief verwijdert. Zie `BUILDING.md` voor de volledige checklist.

### Development source lokaal valideren

Pak de bron uit en dubbelklik op `generate-lockfile-macos.command` op macOS of `generate-lockfile-windows.bat` op Windows. De helper controleert Node.js/npm, genereert de volledige `package-lock.json`, maakt `node_modules` schoon, voert `npm ci --ignore-scripts --no-audit --no-fund` uit en draait `npm test`, `npm run check` en `npm run security:release`. Alleen na volledig succes ruimt hij `node_modules/` en andere uitsluitend tijdens die run gemaakte tijdelijke output op; `release-evidence/` blijft voor beoordeling behouden en staat in `.gitignore`. `package-lock.json` en echte bronbestanden blijven altijd behouden. Het venster toont welke mappen zijn verwijderd en eindigt met een duidelijke SUCCESS/FAILED-status. Zie ook `LOCAL-VALIDATION.txt` en `NATIVE-RELEASE-CHECKLIST.md`.

## Nieuw in 0.7.6

Instellingen bevat nu **Over** met het Grabbr-logo, productnaam, dynamische runtimeversie en het daadwerkelijk actieve platform en architectuur. De updatebediening is vanuit Algemeen naar Over verplaatst. Het scherm toont alleen bij een nieuwere gepubliceerde release de updateversie en **Bekijk release**. **GitHub** gebruikt dezelfde geïnjecteerde `grabbr.githubRepository`-metadata als de updatechecker en opent uitsluitend een gevalideerde exacte repository-URL.

De updatecontrole kan een strikt gevalideerde publieke release-asset voor het actieve platform downloaden via de `browser_download_url` uit GitHubs API-respons. Na een expliciete klik wordt het bestand rechtstreeks in de OS-standaardmap **Downloads** bewaard en verschijnt direct de voortgang; een bestaand bestand krijgt een veilige volgnaam. Grabbr kan het voltooide bestand tonen of openen, maar installeert of start een update nooit automatisch. Bij ontbrekende of ambigue assets blijft **Bekijk release** de fallback. Automatische controle blijft maximaal eenmaal per 24 uur; **Nu controleren** controleert direct.

## Release-infrastructuur 0.7.5

De macOS releasejob gebruikt `macos-15`. De regressietests koppelen de veiligheidscontroles niet meer aan één specifieke runnernaam, maar valideren semantisch dat de arm64-job een ondersteunde macOS-runner gebruikt, na de testjob draait, `uname -m = arm64` afdwingt, expliciet arm64 bouwt en de executable-architectuur controleert. De draft-releasejob moet aantoonbaar wachten op test, macOS en Windows.

> Status: functioneel prototype / uitbreidbare MVP-basis.

## Nieuw in 0.7.4

- Eén logisch, display-onafhankelijk documentcoördinatenstelsel voor annotaties, ongeacht DPR, bitmapresolutie, editorzoom en Windows display scaling.
- Scherpe export naar de werkelijke bitmapresolutie zonder dubbele scaling.
- Een leeg hoofdvenster sluit na een succesvolle nieuwe capture, terwijl bestaande annotatievensters en tray/hotkeys actief blijven.
- Tray-/menubalkactie **Instellingen** opent een zelfstandig instellingenvenster en brengt een bestaand venster naar voren.
- **Na kopiëren** heeft drie acties: alleen kopiëren, sluiten of minimaliseren.
- De primaire knoptekst volgt de gekozen kopieeractie direct.
- Migratie van de 0.7.3-instelling `closeAfterCopy` naar de nieuwe actie.
- Handmatige update-detectie en maximaal dagelijkse controle tegen gepubliceerde GitHub Releases, zonder download of installatie.
- Taggestuurde GitHub Draft Release-flow voor macOS arm64 en Windows x64.
- Lokale **OCR-tekst vastleggen** via dezelfde gebiedsselectie-overlay.

### OCR-tekst vastleggen

Start OCR via de compacte capture-splitbutton, het macOS-menubalkmenu, Windows System Tray-menu of de configureerbare globale sneltoets onder **Instellingen → Sneltoetsen**. Selecteer een gebied zoals bij area capture. Grabbr herkent uitsluitend lokaal de tekst in dat geselecteerde beeldgebied, schrijft de genormaliseerde platte tekst naar het systeemklembord en toont een native notificatie. Er wordt geen annotatie- of hoofdvenster geopend.

### Compacte capture-splitbutton

De titelbalk toont één compacte primaire captureactie met aparte chevron. De primaire knop start direct de laatst gebruikte modus; de chevron opent een toetsenbordbedienbaar menu met Venster, Gebied, Scherm en OCR plus de actuele platformhotkeys. De laatst gebruikte modus wordt persistent bewaard en is bij een bestaande installatie standaard **Gebied vastleggen**. Interface en native menu gebruiken dezelfde icoonassets.

- macOS gebruikt het lokale Vision-framework en NSPasteboard/pbcopy-fallbacks.
- Windows gebruikt `Windows.Media.Ocr` en het lokale Windows-clipboard.
- Er is geen cloud-OCR, upload, account, token of telemetrie.
- Bij lege herkenning wordt het clipboard niet aangeraakt.
- OCR- of clipboardfouten geven een niet-blokkerende notificatie en openen geen vervolgvenster.

De macOS-helper gebruikt `/usr/bin/osascript` met JXA, AppKit en Vision. De afbeelding wordt rechtstreeks als PNG via stdin verwerkt met `VNImageRequestHandler.initWithDataOptions`; de eerdere NSImage→CGImage-bridge is verwijderd. Packaged builds gebruiken voor meldingen eerst Electron Notification; development kan terugvallen op een lokale native helper. Windows gebruikt vaste PowerShell/WinRT-helperpaden.

In een packaged en correct code-signed build gebruikt Grabbr voor OCR-meldingen eerst de officiële Electron `Notification` API. Windows gebruikt daarbij de vaste Grabbr AppUserModelID en het Grabbr-appicoon. Op macOS beheert het systeem de identiteit en het icoon van de ondertekende app; Grabbr forceert daar geen custom notification-icon. Unsigned/ad-hoc macOS-testbuilds kunnen volgens de Electron/macOS-beperkingen geen betrouwbare appgebonden UNNotification leveren. Development valt daarom terug op duidelijk als Grabbr gelabelde `osascript`-meldingen; het door macOS gekozen fallback-icoon is niet representatief voor de uiteindelijke signed app.

### Tekenen met slepen

Kader, pijl, lijn en ellips gebruiken één standaardinteractie: pointer indrukken, live slepen en loslaten om direct te committen. Loslaten buiten het canvas wordt via pointer capture en een window-fallback afgehandeld. Een zeer korte beweging wordt geannuleerd; een geldige annotatie blijft na commit geselecteerd en vormt precies één undo- en autosavestap.

De gekozen annotatietool blijft na commit actief, zodat direct een volgend object van hetzelfde type kan worden getekend. Dit geldt voor pijl, kader, lijn, ellips, stap, pen, blur, pixelate, redact en tekst. Een pointerdown op een handle of de reeds geselecteerde annotatie krijgt voorrang voor resize/verplaatsen; een pointerdown op leeg canvas start een nieuw object. **Selecteren** blijft de expliciete modus voor uitsluitend selectie en verplaatsing.

Stap gebruikt vanaf 0.8.1 dezelfde pointerdrag als connectors: indrukken start één badge, slepen toont direct magnetische ankerfeedback en loslaten commit de positie en eventuele relatie. Een korte klik blijft één stap plaatsen. De badge blijft geselecteerd voor properties, blokkeert alleen binnen zijn begrensde hitgebied en de tool blijft actief voor 1, 2, 3 enzovoort.

In source/development mode logt Grabbr de OCR-fasen naar de terminal met prefix `[Grabbr OCR]`: selectie ontvangen, helperpreflight, helperstart, OCR-resultaatstatus, clipboardstatus en notificatiestatus. Alleen methode, platform, byteaantal en afmetingen worden gelogd — nooit de afbeelding of herkende tekst. In packaged mode staat deze logging uit, tenzij `GRABBR_OCR_DEBUG=1` expliciet is gezet.

### Update-detectie

Onder **Instellingen → Over** staat **Automatisch controleren op updates**, standaard aan. Grabbr controleert bij opstarten en daarna maximaal eenmaal per 24 uur. **Nu controleren** omzeilt alleen het interval en installeert nooit iets. Draft releases en standaard ook pre-releases worden genegeerd. Bij een nieuwere versie opent **Bekijk release** uitsluitend een gevalideerde `https://github.com/<owner>/<repo>/releases/...`-URL in de standaardbrowser. Een expliciet gestarte platformdownload gaat zonder locatievraag naar de OS-standaardmap **Downloads**, toont direct voortgang en wordt vóór reveal/open gecontroleerd tegen het SHA-256-manifest van dezelfde release.

Releasebuilds krijgen de echte repository automatisch vanuit GitHub Actions. Een lokale bronbuild zonder geconfigureerde repository toont een niet-blokkerende configuratiemelding.

### Draft releaseflow

`.github/workflows/release.yml` start alleen op `v*`-tags waarvan de versie exact overeenkomt met `package.json` en waarvan de commit op `main`, `master` of `stable` staat. Na `npm ci`, tests, checks, de harde productionaudit, de beoordeelde developmentaudit en SBOM worden macOS arm64 en Windows x64 parallel gebouwd en als echte packaged app gestart voor een smoke-test. De workflow maakt pas daarna een Draft Release met gegenereerde notes, checksums, auditrapport, CycloneDX-SBOM en artifacts; publiceren blijft handmatig. Zie `RELEASE.md`.

### Coördinaten en Retina/DPI

Annotaties worden opgeslagen in logische documenteenheden. Een document bewaart afzonderlijk zijn logische afmetingen, bitmapafmetingen en schaal per as. Renderen gebruikt één transformatie van logisch naar bitmap; CSS-zoom verandert alleen de weergavegrootte. Daardoor blijven tekst, lijnen, pijlpunten, kaders, ellipsen, pen, stappen, blur/pixelate, schaduwen, handles en hit-testing dezelfde visuele grootte houden op DPR 1/2 en Windows 100/125/150%. Bestaande 0.7.3-scenes zonder `coordinateVersion` worden bij herstel éénmalig genormaliseerd.

### Na kopiëren

Onder **Instellingen → Algemeen** kan worden gekozen:

- **Alleen kopiëren** — venster blijft open;
- **Kopiëren en sluiten** — alleen het huidige annotatievenster sluit na bevestigd succes;
- **Kopiëren en minimaliseren** — hetzelfde venster wordt verborgen op macOS of geminimaliseerd op Windows, met canvas, selectie, annotaties en undo/redo-history intact.

Bij een clipboardfout wordt geen van deze vensteracties uitgevoerd.

## Functies

- Vensterselectie met previews
- Cursorvrije window capture op macOS en Windows
- Fullscreen selectie-overlay voor gebiedscapture
- Dimming buiten de selectie, dubbele selectierand, hoekmarkeringen en live afmetingen
- Schermcapture
- Hoge-resolutie capture met thumbnailfallback
- Instelbare transparante schaduwrand rond vastgelegde vensters
- Pijl, lijn, rechthoek, ellips en vrije pen
- Moderne, afgeronde pijlen en ellipslijnen geïnspireerd op de meegeleverde Shottr-referentie
- Interactieve resize-handles voor pijlen, lijnen, kaders, ellipsen, blur, pixelate en stapnummers
- Tekst en automatisch oplopende stapnummers
- Blur, pixelate en permanente ondoorzichtige redactie
- Bijsnijden in de editor
- Selecteren, verplaatsen en verwijderen van annotaties
- Undo/redo met maximaal 50 stappen
- PNG met transparantie en JPEG
- Kopiëren naar het systeemklembord en opslaan als bestand
- Menubalk/system tray
- Tray-/menubalkoptie **Laatste screenshot openen** op macOS en Windows
- Configureerbare globale hotkeys voor venster, gebied en scherm
- Optionele native autostart op macOS en Windows, standaard uitgeschakeld
- Configureerbare standaard opslagmap met native folder picker
- Automatisch opslaan van nieuwe captures met unieke bestandsnamen en zonder stil overschrijven
- Ieder screenshot in een nieuw, onafhankelijk annotatievenster
- Betrouwbare PNG-kopie naar het native systeemklembord
- Geen account, backend, tracking, uploads of cloudopslag; alleen de configureerbare updatecontrole en een expliciet gestarte updatedownload benaderen GitHub Releases

## Cursorvrije window capture

Bij het vastleggen van een afzonderlijk venster gebruikt Grabbr primair de native window-snapshot van Electron `desktopCapturer`. Deze bron bevat geen muiscursor; Grabbr verwijdert de cursor dus niet achteraf uit pixels.

Als een platform de primaire snapshot niet kan leveren, gebruikt Grabbr een beveiligde streamfallback met de expliciete media-constraint `cursor: 'never'`. Wanneer het platform expliciet meldt dat toch een cursor wordt opgenomen, wordt die stream niet gebruikt en valt Grabbr terug op de cursorvrije bronthumbnail.

De Grabbr-editor en fullscreen selectie-overlay zijn daarnaast afgeschermd met native content protection, hebben herkenbare Grabbr-bronnamen en worden uit capturebronlijsten gefilterd. Daardoor kunnen de editor, bronkiezer en selectie-overlay niet per ongeluk als doel of als onderdeel van window capture worden gebruikt.

## Snel starten

Vereist: Node.js 22 of nieuwer en npm.

```bash
npm install
npm start
```

Of gebruik `start-macos.command` respectievelijk `start-windows.bat`.

## Standaardhotkeys

| Actie | Sneltoets |
|---|---|
| Venster vastleggen | `Ctrl/Cmd + Shift + 2` |
| Gebied vastleggen | `Ctrl/Cmd + Shift + 3` |
| Scherm vastleggen | `Ctrl/Cmd + Shift + 4` |

Open **Instellingen** in de titelbalk om deze combinaties te wijzigen. Klik in een veld en druk de gewenste combinatie. Grabbr controleert of de combinaties geldig, uniek en beschikbaar zijn. De instellingen worden bewaard in de gebruikersmap van de applicatie.

## Annotatievensters

Standaard opent iedere nieuwe window-, screen- of area-capture een afzonderlijk annotatievenster. Met **Instellingen → Algemeen → Nieuwe screenshot in nieuw venster openen** kan veilig hergebruik van het actieve annotatievenster worden ingeschakeld. Grabbr flusht dan eerst pending projectautosave en vervangt pas daarna de editorinhoud; als die flush niet kan worden bevestigd, wordt alsnog een nieuw venster geopend. Elk geopend venster heeft een eigen:

- bronbitmap;
- annotatielijst;
- selectie;
- undo/redo-history;
- crop- en schaduwstatus;
- zoomniveau.

Vanuit een annotatievenster kan opnieuw een capture worden gestart. Bij de standaardinstelling blijft het oorspronkelijke venster ongewijzigd open; bij hergebruik wordt hetzelfde venster pas na een bevestigde flush vervangen. Annotatievensters worden in het hoofdproces apart geregistreerd en kunnen onafhankelijk worden gesloten.

## Kopiëren naar het klembord

De knop **Kopiëren** rendert eerst de volledige screenshot, schaduw en annotaties naar PNG-bytes zonder selectiehandles. Het hoofdproces:

1. valideert de PNG-signature;
2. maakt een native Electron-afbeelding van de bytes;
3. schrijft die afbeelding naar het macOS- of Windows-systeemklembord;
4. leest het klembord terug;
5. bevestigt dat breedte en hoogte exact overeenkomen.

Een fout wordt zichtbaar in het annotatievenster gemeld. Onder **Instellingen → Algemeen** staat de optie **Annotatievenster sluiten na kopiëren**. Deze staat standaard uit. Indien ingeschakeld wordt uitsluitend het venster waarin op **Kopiëren** is geklikt gesloten, en pas nadat het klembord de volledige afbeelding heeft bevestigd. Bij een kopieerfout blijft het venster open.

De renderer gebruikt nadrukkelijk niet `navigator.clipboard.write()` en krijgt via de preload ook geen algemeen clipboardobject. De enige beschikbare bridge is `writePngToClipboard(pngBytes)`, die één IPC-handler in het Electron main process aanroept.

De main-process service detecteert tijdens runtime of `electron.clipboard.writeImage`, `readImage` en `nativeImage.createFromBuffer` daadwerkelijk bestaan. Als deze Electron-API beschikbaar is, wordt deze eerst gebruikt en met readback geverifieerd. Als de runtime de API niet aanbiedt of de Electron-route faalt, gebruikt Grabbr automatisch een native fallback:

- macOS: AppKit `NSPasteboard` via de ingebouwde `/usr/bin/osascript` JXA-runtime, met ruwe PNG-bytes via stdin;
- Windows: PowerShell in STA-modus met `.NET System.Windows.Forms.Clipboard.SetImage/GetImage`, met base64-PNG via stdin.

Geen van beide fallbacks schrijft tijdelijke bestanden. Beide lezen het native clipboard terug en bevestigen de afbeeldingsafmetingen voordat succes wordt gemeld. Dit voorkomt de runtimefout `clipboard.write is not a function` en houdt de contextBridge klein.

## Laatste screenshot opnieuw openen

Het tray-/menubalkmenu bevat op macOS en Windows **Laatste screenshot openen**. Grabbr bewaart het pad van iedere automatisch of handmatig opgeslagen screenshot in de instellingen. De menuactie leest het bestand en opent het als een nieuw, onafhankelijk annotatievenster zonder het bestand opnieuw automatisch op te slaan.

Als nog niets is opgeslagen, het bestand is verwijderd of geen leesbare afbeelding bevat, toont Grabbr een duidelijke native melding. Andere vensters en de tray blijven actief.

## Eigenschappen, undo/redo en annotatieclipboard

Na selectie kunnen de volgende eigenschappen achteraf worden aangepast:

- lijndikte van pijl, lijn, kader, ellips en pen;
- tekstgrootte van tekstannotaties;
- kleur van bestaande annotaties.
- transparante annotatieschaduw voor pijl, lijn, kader, ellips, tekst en stapnummer.

De lijndikteslider loopt van 5–50 px. De aanklikbare px-waarde naast lijndikte, tekstgrootte en stapgrootte accepteert handmatig 1–200 px; waarden buiten het visuele sliderbereik blijven volledig behouden.

Lijnannotaties hebben twee eindpunthandles. Hit-testing en coördinaten worden omgerekend vanuit de werkelijke canvas/CSS-verhouding, zodat resizen ook bij zoom en Retina/DPI-scaling correct blijft.

Undo/redo omvat toevoegen, verwijderen, verplaatsen, resizen, propertywijzigingen, plakken, schaduw en crop. Sneltoetsen:

- Undo: `Cmd+Z` / `Ctrl+Z`;
- Redo Windows/Linux: `Ctrl+Y`;
- Redo macOS: `Cmd+Shift+Z` en `Cmd+Y`.

Met een geselecteerde annotatie kopieert `Cmd/Ctrl+C` de annotatie intern. `Cmd/Ctrl+V` plakt een duplicaat met offset en behoudt alle eigenschappen. Zonder selectie blijft `Cmd/Ctrl+C` de volledige geannoteerde screenshot naar het systeemklembord kopiëren. Tekstinvoer behoudt het normale tekstclipboard.

## Transparante vensterschaduw

Windowschaduw staat onder **Instellingen → Vastleggen**. PNG-export en automatisch opslaan behouden echte alpha-transparantie rondom de schaduw. JPEG gebruikt bewust een vaste witte achtergrond, omdat JPEG geen alpha ondersteunt. Annotatieschaduw is een afzonderlijke per-annotatieoptie en staat standaard uit.

## Start met besturingssysteem

Onder **Instellingen → Algemeen** kan **Start met besturingssysteem** worden ingeschakeld. De optie staat standaard uit.

- Op macOS gebruikt Grabbr het native login-itemmechanisme van Electron/macOS.
- Op Windows registreert Grabbr het actuele executable-pad als login-item, zonder losse scripts of geplande taken.
- Bij uitschakelen wordt het login-item weer verwijderd.
- Grabbr leest de bevestigde status terug van het besturingssysteem en meldt het wanneer de wijziging niet is geaccepteerd.

## Automatisch opslaan en bestandsnamen

Nieuwe captures worden standaard automatisch als PNG opgeslagen in `Afbeeldingen/Grabbr`. Onder **Instellingen → Vastleggen** kun je:

- automatisch opslaan in- of uitschakelen;
- met de native mapkiezer een andere standaardmap aanwijzen;
- de ingestelde map controleren voordat je opslaat.
- PNG/JPEG en JPEG-kwaliteit kiezen;
- een bestandsnaampatroon instellen met `{date}`, `{time}`, `{year}`, `{month}`, `{day}`, `{hour}`, `{minute}`, `{second}`, `{type}` en `{counter}`.

Het live voorbeeld toont direct het resultaat. Ongeldige tekens worden veilig vervangen. Grabbr gebruikt exclusieve bestandsaanmaak en voegt bij een botsing `-2`, `-3` enzovoort toe wanneer het patroon geen `{counter}` bevat. Een bestaand bestand wordt nooit stil overschreven.

## Instellingensecties

- **Algemeen:** autostart, sluiten na kopiëren, Grabbr-vensters verbergen tijdens capture.
- **Vastleggen:** windowschaduw, opslagmap, automatisch opslaan, naamgevingspatroon en uitvoerformaat.
- **Sneltoetsen:** globale capturehotkeys en conflictcontrole.
- **Editor:** standaard lijndikte, tekstgrootte, stapgrootte en annotatieschaduw.

## Annotaties achteraf aanpassen

Kies **Selecteer** en klik op een annotatie:

- pijlen krijgen een handle aan begin- en eindpunt;
- kaders en ellipsen krijgen acht handles voor hoeken en zijden;
- stapnummers krijgen vier proportionele hoekhandles;
- slepen binnen de selectie verplaatst de annotatie;
- `Delete` of `Backspace` verwijdert de selectie.

Bij het resizen van een stapnummer schalen badge en cijfer samen.

Blur- en pixelate-regio's krijgen dezelfde acht hoek- en zijhandles als kaders en ellipsen. Ze kunnen vrij worden verplaatst en in alle richtingen worden geresized. Na iedere wijziging samplet Grabbr de actuele regio opnieuw uit de originele screenshotbitmap. Een eerder verwerkte bitmap wordt nooit uitgerekt of opnieuw gefilterd, zodat opeenvolgend resizen geen cumulatief kwaliteitsverlies veroorzaakt.

## Gebied vastleggen

Gebiedscapture start direct een schermvullende overlay op het beeldscherm waar de muisaanwijzer staat:

1. Het scherm wordt vastgelegd voordat de overlay verschijnt.
2. De omgeving wordt verduisterd.
3. Sleep van de ene hoek naar de andere.
4. Tijdens het slepen blijven de selectie en afmetingen zichtbaar.
5. Laat de muisknop los om de uitsnede in de editor te openen.
6. Druk `Esc` of klik met rechts om te annuleren.

## macOS

Grabbr gebruikt op macOS een native `hiddenInset`-titelbalk. De verkeerslichtknoppen blijven native, terwijl de applicatieachtergrond doorloopt tot bovenaan. Alleen de daarvoor bedoelde titelbalkgebieden zijn draggable; captureknoppen, instellingen, canvas, toolbar en overige interactieve elementen zijn expliciet niet draggable.

Bouw op een Mac met:

```bash
npm install
npm test
npm run check
npm run dist:mac
```

De DMG en ZIP verschijnen in `release/`. Omdat de prototypebuild niet is ondertekend of genotariseerd, kan macOS hem blokkeren. Klik met rechts op Grabbr → **Open**, of gebruik **Systeeminstellingen → Privacy en beveiliging → Open toch**.

Geef daarna schermopnametoegang via **Systeeminstellingen → Privacy en beveiliging → Scherm- en systeemaudio-opname** en start de app opnieuw.

### Apple Silicon test-.app

`build-macos-arm64-test-app.sh` maakt een testbare `Grabbr.app` voor Apple Silicon zonder Node.js/npm-vereiste bij de eindgebruiker. De meegeleverde testbundle is unsigned en mag via **Privacy en beveiliging → Open toch** worden geaccepteerd.

Door netwerkblokkades in de Linux-bouwomgeving kon de officiële Electron arm64-runtime niet in het artifact worden ingebed. Een volledig offline zelfstandige Electron-bundle kon daardoor hier niet eerlijk worden geproduceerd. De test-.app downloadt daarom bij de eerste start de officiële Electron 45.4.1 arm64-runtime en bewaart hem onder `~/Library/Application Support/Grabbr`. Daarna wordt de gecachte runtime gebruikt. Voor de eerste start is dus internet nodig; Node.js en npm niet.

De runtimecontrole en extractie zijn in 0.7.2 opnieuw gericht herzien voor de fout `code has no resources but signature indicates they must be present`:

1. download van runtime én `SHASUMS256.txt`;
2. exacte SHA-256-controle op de verwachte archiefnaam;
3. vóór extractie wordt de ZIP getest en gecontroleerd op exact één top-level `Electron.app` en de verplichte `Contents/Resources`, `Contents/Frameworks`, `_CodeSignature/CodeResources`, executable en frameworkbinary;
4. extractie gebruikt macOS system `unzip`, dat de Unix-modebits en frameworksymlinks uit de officiële Electron-ZIP herstelt; de eerdere `ditto -x -k --rsrc`-route is verwijderd;
5. de launcher verifieert uitsluitend `$extracted/Electron.app` en zoekt niet langer met `find` naar een mogelijk gedeeltelijke of verkeerd geneste bundle;
6. een diagnostische preflight controleert dat Resources en Frameworks niet leeg zijn, `CodeResources` niet leeg is, het executable-bit aanwezig is en `Electron Framework.framework/Versions/Current` een symlink is;
7. de SHA-256 van het uitgepakte `CodeResources` moet exact gelijk zijn aan dezelfde entry in het ZIP-archief;
8. daarna volgen arm64/universal architectuurcontrole en een onverkorte `codesign --verify --deep --strict --verbose=4` op de complete ongewijzigde officiële Electron.app;
9. signing authority en TeamIdentifier worden gecontroleerd;
10. pas daarna wordt de Grabbr-payload toegevoegd en wordt de gewijzigde unsigned testbundle ad-hoc opnieuw verzegeld en geverifieerd.

De concrete melding betekent dat `_CodeSignature/CodeResources` vóór `codesign` ontbrak of niet op de verwachte bundlelocatie stond. Deze fout wordt niet geaccepteerd of omzeild: de nieuwe preflight stopt eerder met een specifieke ontbrekende-directory/bestand/symlinkdiagnose. Alleen een complete bundle gaat door naar Apple's codesign-verificatie.

Deze beperking staat ook in `Contents/Resources/TEST_BUILD.txt` in de bundle.

## Windows

Bouw op Windows met:

```powershell
npm install
npm test
npm run check
npm run dist:win
```

De NSIS-installer en portable build verschijnen in `release\`. Een ongetekende build kan een SmartScreen-waarschuwing geven.

## Architectuur

```text
main.js                 vensters, capture, overlay, hotkeys en export
preload.js              beperkte IPC-brug voor de editor
overlay-preload.js      beperkte IPC-brug voor gebiedsselectie
src/renderer.js         editorworkflow en instellingen
src/overlay.js          fullscreen selectie en bitmapuitsnede
src/canvas-engine.js    annotaties, schaduw en export
src/model.js            geometrie, hit-testing en history
src/hotkeys.js          validatie en toetsenbordconversie
src/startup.js          platformopties en statusnormalisatie voor autostart
src/capture-policy.js   cursorbeleid en uitsluiting van eigen capturevensters
src/clipboard-payload.js PNG-validatie en dimensiecontrole voor het klembord
src/system-clipboard.js main-process writeImage/readImage en foutnormalisatie
src/window-registry.js  registratie van onafhankelijke annotatievensters
src/annotation-settings.js standaard en normalisatie voor annotatievensteropties
src/tray-menu.js        gedeeld tray-/menubalkmenu voor macOS en Windows
src/recent-screenshot.js veilige resolutie van de laatste opgeslagen screenshot
```

Beide renderers draaien met `nodeIntegration: false`, `contextIsolation: true` en `sandbox: true`. De Content Security Policy blokkeert externe content en netwerkverbindingen.

Zie `ARCHITECTURE.md` voor ontwerpbeslissingen en uitbreidingspunten.

## Privacy en redactie

Grabbr verstuurt niets. Capturedata blijft in het procesgeheugen totdat een nieuwe capture wordt gemaakt of de app wordt afgesloten.

- **Blur/pixelate** zijn visuele verhullingen.
- **Redact** schrijft een ondoorzichtig vlak in de uiteindelijke gerasterde export.
- Exports worden volledig gerasterd; annotaties blijven niet als afzonderlijke objecten in PNG of JPEG staan.

## Bekende beperkingen

- De selectie-overlay wordt geopend op het beeldscherm waar de muisaanwijzer staat; één selectie kan nog niet over meerdere beeldschermen lopen.
- Scrolling capture en OCR zijn nog niet geïmplementeerd.
- Tekst, vrije pen en redact zijn verplaatsbaar, maar hebben nog geen afzonderlijke resize-handles.
- Geminimaliseerde, DRM-beveiligde of door het besturingssysteem afgeschermde vensters kunnen niet altijd worden vastgelegd.
- Bijsnijden start een nieuwe history-basis; undo herstelt de bitmap van vóór de crop niet.
- De applicatie is nog niet ondertekend of genotariseerd.
- De huidige Apple Silicon test-.app is een gerepareerde runtime-bootstrapbundle, geen volledig offline Electron-bundle; de eerste start vereist een download van de officiële Electron-runtime.

## Branding en iconen

- `assets/icon.svg` en `assets/icon.png`: paars sqircle-appicoon met alleen een witte **G**.
- `assets/icon.ico`: Windows-iconenset.
- `assets/icon.icns`: macOS-appicoon.
- `assets/trayTemplate.png` en `trayTemplate@2x.png`: monochrome macOS-template-iconen met transparant uitgesneden **G**. Electron markeert deze met `setTemplateImage(true)`, zodat macOS ze passend rendert in light en dark mode.

## Licentie

MIT. Zie `LICENSE`.
