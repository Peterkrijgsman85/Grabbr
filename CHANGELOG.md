# Changelog

Alle belangrijke wijzigingen aan Grabbr worden in dit bestand bijgehouden.

## 0.8.3 — 2026-12-05

### Security, GitHub-proces en releasebetrouwbaarheid

- Electron BrowserWindow- en sessiondefaults expliciet gehard; navigatie, redirects, webviews en pop-ups geblokkeerd.
- Default-deny CSP en centrale, gevalideerde IPC-sendergate toegevoegd.
- `.grabbr` ZIP-, JSON-, schema- en afbeeldingsvalidatie begrensd en aangescherpt.
- PR-CI opgesplitst in verplichte tests, statische checks en securitygate; branch- en tagbescherming gedocumenteerd.
- Bestaande tag-triggered Draft Release-flow behouden en uitgebreid met immutable-releasecheck, artifactmanifest en SHA-256-set.
- Lockfile-, audit- en SBOM-validatie reproduceerbaarder gemaakt; Electron 45.5.0 en electron-builder 26.18.1 ongewijzigd.
- Dev/build `tar@7.5.24` krijgt geen geforceerde major override maar een tijdelijke schema-2-review met exacte controle op versie, node, affected range, twintig advisories, dependencyketen, production=0 en vervaldatum 2026-12-19.
- Iedere nieuwe of ontbrekende tar-advisory, versie-/keten-/scopewijziging of verlopen review blokkeert; development-moderate blijft report-only volledig in audit evidence en SBOM zichtbaar.
- Geen nieuwe gebruikersfunctionaliteit; 0.8.2-interacties, snapping, connectors, OCR, history/autosave en lokale Help behouden.

## 0.8.2 — 2026-12-05

### Technische onderhoudsronde

- Eén expliciete `InteractionEngine` bewaakt de pointerlevenscyclus. Drawing, moving, resizing, step placement en crop kunnen niet meer gelijktijdig actief zijn; handoff, completion en cancel keren atomisch terug naar idle.
- `DocumentModel`, `CanvasRenderer` en `PersistenceCoordinator` vormen afzonderlijke grenzen voor documentstate, canvascompositie en geserialiseerde projectwrites, zonder wijziging aan het `.grabbr`-schema.
- `GrabbrUIComponents` centraliseert iconen, buttons, dropdowns, sliders, dialogen, toggles en propertypanelen bovenop de bestaande markup en styling.
- De bestaande lokale Help is volledig behouden en vermeldt nu correct de 30 zichtbare CSS-schermpixels voor stap-, pijl- en lijnsnapping.
- Nieuwe interaction/regressietests voeren de werkelijke pointerflows uit voor tekenen, selecteren, slepen, resizen, snapping, detach/resnap, curves en stappen, plus autosave, history en projectroundtrip.
- Electron 45.5.0 en electron-builder 26.18.1 blijven ongewijzigd; er is geen nieuwe gebruikersfunctionaliteit toegevoegd.

## 0.8.1 — 2026-12-05

### Correctieronde na praktijktest

- Help is een duidelijke zesde sectie in de bestaande Instellingen-navigatie. Het Electron-applicatiemenu, F1, de zichtbare Help-knop en het traymenu openen rechtstreeks **Instellingen → Help**. De inhoud is uitgebreid tot een substantiële taakgerichte Nederlandse handleiding met dertien scanbare onderwerpen, concrete stappen, waarschuwingen en troubleshooting; alles blijft lokaal zonder externe links.
- Het zelfstandige Instellingen-venster gebruikt op macOS en Windows een consistente contentmaat van 1040×820 met 840×680 als normale minimumgrootte. De maat wordt begrensd door de actuele display-workarea, gebruikt `useContentSize` om titelbalkverschillen te neutraliseren en schakelt op kleinere schermen over naar horizontale sectienavigatie met uitsluitend interne, bereikbare contentscroll.
- De onbedoelde verticale vensterscrollbar is verwijderd: document en settings-shell blijven overflowvrij; alleen de inhoudskolom scrolt wanneer een werkelijk lange sectie of kleine workarea dat vereist. Algemeen past bij 1040×820 zonder scrollbar en Help blijft tot het laatste onderwerp bereikbaar.
- Het lege startscherm gebruikt geen vier afzonderlijk omlijnde tegels meer. De rustige tweekolomslayout en verwijzing naar **Vastleggen ▾** blijven behouden; iedere hotkey wordt nu per toets/modifier gerenderd met gelijke hoogte, fontgrootte, padding, baseline en verticale centrering in platformconforme macOS-/Windows-notatie.
- Het bevestigde tandwielpad uit de bovenbalk is als dezelfde 1,75px-SVG naar een scherpe 32px native menuasset gerenderd. Zowel het macOS-appmenu als het Windows System Tray-menu gebruiken die asset op 16px; macOS behandelt hem als template image.
- Instellingen, Kopiëren en Opslaan gebruiken één optisch uitgelijnde 24px-SVG-taal met afgeronde 1,75px-strokes, consistente 36px-knoppen en expliciete hover-, focus-, active- en disabled-states. Kopiëren en sluiten/minimaliseren gebruiken compacte badges binnen dezelfde iconenfamilie; alle acties, tooltips en ARIA-labels blijven gelijk.
- De carousel-contextmenu-eventflow is gerepareerd: een document-level pointerdown verwijderde het menu voorheen al vóór de daaropvolgende click kon uitvoeren. Interne pointerdown blijft nu in het menu; alleen een echte buitenklik sluit het.
- De complete reveal-keten is afgedekt: renderer geeft uitsluitend een history-ID door, preload gebruikt het vaste IPC-kanaal, main haalt het vertrouwde historyrecord op, kiest export → project → beheerde bron, valideert een absoluut bestaand bestand en roept `shell.showItemInFolder` aan. macOS- en Windows-paden en zichtbare foutresultaten zijn met geïnjecteerde Electron-contracttests uitgevoerd.
- Snapping voor stappen, pijlpunten en lijneindpunten gebruikt nu één uniforme straal van 30 zichtbare CSS-schermpixels in plaats van documentpixels. Dezelfde schermmetriek toont vanaf 60 CSS-pixels alle acht contextankers en bepaalt de actieve highlight; het gesnapte punt landt exact op het anker. De berekening gebruikt de actuele canvas-rect/documenttransformatie zonder `devicePixelRatio` dubbel toe te passen.
- Nieuwe gedragsmatige tests voeren menu- en trayiconcontracten, Help-inhoud, hotkeycap-layout in echte Chromium, Help-sectierouting, platformonafhankelijke vensterbegrenzing, renderer pointerdown→click, macOS-/Windows-reveal, excentrische step-grab, alle drie annotatietypen, alle acht ankers, 30/50/100/200% zoom, DPR 1/2, Windows 125%/150% scaling en 30/30,01- plus 60/60,01-grensdetectie werkelijk uit.

### Polish

- Tekst op Kopiëren, Opslaan en Instellingen in de editorbovenbalk vervangen door compacte SVG-iconen met hover-tooltips, focusweergave en ARIA-labels. De kopieerknop weerspiegelt **Alleen kopiëren**, **Kopiëren en sluiten** of **Kopiëren en minimaliseren** zonder de bestaande logica te wijzigen.
- Het lege startscherm vereenvoudigd: dubbele captureknoppen en **Project openen** verwijderd, alle actuele capturehotkeys dynamisch en platformconform getoond en een verwijzing naar **Vastleggen ▾** toegevoegd.
- De annotatietoolbar verbreed en de scrollbar visueel rustig gemaakt terwijl scrollen op lage vensters beschikbaar blijft. De carousel behoudt horizontale scroll en voorkomt verticale overflow zonder thumbnails af te knippen.

### Opgelost

- Carouselactie toont op macOS **Toon in Finder** en op Windows **Tonen in Verkenner** en werkt via `shell.showItemInFolder` in het main process. Het vaste beleid is export → project → beheerde bron; ontbrekende bestanden geven een zichtbare fout.
- De renderer geeft voor deze actie alleen een history-ID door en kan geen willekeurig bestandspad laten openen.

### Toegevoegd

- Stappen snappen met hun middelpunt op dezelfde acht kader- en ellipsankers als pijl-/lijneindpunten. De directe drag/snap-interactie ondersteunt target-follow bij move/resize, detach/resnap, Option/Alt-bypass, Undo/Redo, ongesnapte copy/paste, autosave, history en `.grabbr`-roundtrip.
- Volledig lokale Help in Grabbr-stijl voor capture, OCR, annotaties, snapping, curves, stappen, projecten, geschiedenis, hotkeys, kopiëren/opslaan, updates en troubleshooting.
- Native applicatiemenucontracten voor macOS en Windows met Help, Instellingen en Project openen; Windows houdt het menu zichtbaar en de compacte Instellingen-knop blijft daarnaast in de bovenbalk.
- Gerichte 0.8.1-regressietests voor UI-polish, platformmenu's, veilige file reveal en step snapping.

### Behouden

- Electron 45.5.0, electron-builder 26.18.1, lockfilebeleid, production/runtime-audit, developmentreview, SBOM en de bestaande releasegates.
- Geen `.app`, `.exe`, tag of GitHub-release gemaakt.

## 0.8.0 — 2026-12-02

### Final: dependency-audit en release-evidence

- De production/runtime-boom wordt hard geblokkeerd op high/critical via `npm audit --omit=dev --audit-level=high`.
- De volledige development/build-boom wordt apart geaudit en als evidence bewaard; critical of een niet-beoordeelde high finding blokkeert.
- De bekende dev-only `minimatch`-keten en `tar`-finding hebben een expliciete review met production-zero-voorwaarde.
- macOS- en Windows-helpers proberen eerst een niet-geforceerde package-lock-only auditfix, behouden Electron 45.5.0 en electron-builder 26.18.1, en bewaren audit evidence na validatie.
- CI en de tagworkflow publiceren gescheiden production/development-audits, een machineleesbare samenvatting en de CycloneDX-SBOM.
- Alle bevestigde RC2-functionaliteit blijft ongewijzigd; er zijn geen native artifacts, tag of release gemaakt.

### RC2: custom dropdowns en finale releasevalidatie

- Alle relevante native OS-selectmenu's zijn visueel vervangen door één herbruikbare Grabbr-combobox/listboxcomponent met eigen optielijst en SVG-chevron.
- De component ondersteunt één open menu, click-outside, viewport-aware boven/onder openen, selected/hover/focus/disabled en volledige toetsenbordnavigatie met correcte ARIA-semantiek.
- De onderliggende selectwaarden, change-events, settingsopslag en migratiecontracten blijven behouden.
- Tekst wijzigen en Verwijderen staan consequent verticaal onder elkaar, volledig breed en gelijk van hoogte; verwijderen blijft destructief.
- Finale regressiecontrole uitgevoerd over connectorgraph/handoff, migraties, snapping/curves, Undo/Redo, copy/paste, autosave/history, lagen, DPI/zoom, export, OCR, startup/hotkeys/window reuse en updatedownload.
- Geen nieuwe functionaliteit of architectuurrefactor toegevoegd.
- Pijlen en lijnen kunnen tevens snappen op acht geometrisch correcte ellipsomtrekankers. Diagonale punten gebruiken de ellipsparameterisatie; automatische curves gebruiken de actuele uitwendige ellipsnormal en gekoppelde endpoints volgen ellips move/resize.
- Expliciet **Grabbr openen** via Dock/tray/menubalk of Windows app-reopen opent vanuit background/no-visible-window een schoon startscherm. Pending autosave wordt vóór veilig vensterhergebruik geflusht; history/projectbestanden worden niet verwijderd of gedupliceerd. Zichtbaar annotatiewerk blijft bij een gewone macOS activate behouden.

### Release candidate: laatste polishronde

- De detach-selection-handoff is gerepareerd voor beide connectoruiteinden, pijl/lijn en Recht/Gebogen/Automatisch: het gekoppelde punt volgt direct kader move/resize, terwijl het vrije punt exact blijft staan.
- Alle selects gebruiken één toegankelijke Grabbr-stijl; tekstselectieacties hebben een responsive layout met duidelijke destructieve verwijderactie.
- Object copy/paste gebruikt opeenvolgende 16px-offsets, unieke IDs en altijd volledig losgemaakte geplakte connectoren zonder gedeelde curve- of connectionreferenties.
- Annotaties renderen en hit-testen volgens vaste semantische lagen, onafhankelijk van toevoegvolgorde; export gebruikt dezelfde volgorde zonder editorhandles.
- Automatische curves volgen kardinale ankernormalen en kiezen bij hoekankers deterministisch de beste zijde met begrensde controlafstand.
- Bestaande tekst is rechtstreeks bewerkbaar via Tekst-toolklik of dubbelklik in Selecteren, met één commit en behoud van ID en stijl.
- Windows OCR gebruikt een in-memory Windows.Media.Ocr-pipeline, UTF-8-resultaat, tekstnormalisatie en clipboardreadback met afzonderlijke empty/OCR/clipboard-foutstatus. macOS Vision blijft ongewijzigd.
- Brede renderer-, model-, DOM- en platformintegratietests toegevoegd; geen obstacle routing of nieuwe scope.

### Fase 4: endpoint-isolatie, polish en compatibiliteit

- Een intermitterende regressie is structureel opgelost: opnieuw snappen of aanpassen van `start` kan `end`, eindanker, eindpositie of de controlpointrelatie van de eindzijde niet meer wijzigen; dezelfde garantie geldt omgekeerd.
- `connection-model.js` gebruikt één immutable, deep-clonend endpointmutatiepad met expliciete snapshots en invariantcontrole van het onaangeraakte uiteinde.
- CanvasEngine bewaart pointer-handle-identiteit en bouwt iedere endpointdrag vanuit dezelfde committed `drag.original`. Pointermove en pointerup committen alleen het bedoelde uiteinde en voeren geen volledige graph-reconciliatie uit tijdens die drag.
- Een direct aangeklikt kader neemt nu atomisch de selectie over van een geselecteerde connector. Voor de handoff worden alle tijdelijke connectorstates committed/idle gemaakt en de nieuwe kaderdrag wordt aan de stabiele kader-ID gekoppeld.
- Vertraagde `lostpointercapture`-events met `buttons === 0` van de vorige endpointinteractie worden genegeerd wanneer een nieuwe kaderdrag al actief is. De nieuwe drag kan daardoor niet meer intermitterend voortijdig worden afgerond.
- Move/resize resolveert de actieve annotatie via `drag.annotationId` in plaats van uitsluitend via een mogelijk gewijzigde `selectedIndex`.
- Volledige graph-normalisatie blijft behouden voor sceneherstel en kaderverplaatsing/-resize, zodat beide gekoppelde uiteinden daar bewust hun ankers blijven volgen.
- Rechte, handmatig gebogen en automatische connectoren bewaren de juiste controlpointrelatie bij endpointmutaties.
- Nieuwe integratietests dekken start/eind resnap, directe kaderhandoff zonder deselectie, delayed lost-capture, kader move/resize, exact één uiteinde losmaken, herhaald heen-en-weer snappen, overlap, Option/Alt, vrije/gekoppelde control points, Undo/Redo, autosave, history reopen, graph-copy en schema-3-roundtrip.
- Fase-4-compatibiliteitscontrole behoudt hit-testing, export zonder handles, DPI/zoom, migraties en alle fase-2-/fase-3-functionaliteit zonder obstacle routing of scope-uitbreiding.

### Fase 3: Bézier-curves en handmatige grab points

- Pijlen en lijnen ondersteunen `straight`, `curved` en `auto`, zichtbaar als **Recht**, **Gebogen** en **Automatisch**.
- Gebogen connectoren gebruiken twee cubic Bézier-control points die bij selectie zichtbaar en versleepbaar zijn. De punten ondersteunen zowel een rustige enkele bocht als een S-curve.
- Automatische control points worden deterministisch uit begin/eindpositie en gekoppelde ankerzijden afgeleid. Volledige obstacle routing is bewust niet toegevoegd.
- Handmatige curvepunten worden als eindpuntrelatieve offsets bewaard, zodat kaderverplaatsing en -resize de gekozen curvevorm niet onnodig verliezen.
- Klassieke en moderne pijlen renderen langs hetzelfde curvepad; de pijlpunt volgt de Bézier-eindtangent.
- Curve-hit-testing, selectie, zoom-/DPI-onafhankelijke handles, automatische reset en export zonder editorhandles zijn toegevoegd.
- Undo/Redo, copy/paste, autosave, history reopen en project-roundtrip bewaren verbindingsstijl en curvevorm.
- `.grabbr` schrijft `schemaVersion: 3`; schema 1 en 2 migreren visueel behoudend naar rechte connectoren.
- Uitgebreide geometrie-, model-, CanvasEngine-interactie-, renderer/DOM-, hit-test-, export- en migratietests toegevoegd.

### Fase 2: magnetische ankerpunten

- Pijl- en lijneindpunten klikken binnen 12 logische pixels vast op de acht kaderankers; de afstand blijft onafhankelijk van canvas-DPI en editorzoom.
- Contextuele ankerfeedback verschijnt alleen tijdens tekenen of endpoint-resize nabij een geldig doel. Het actieve anker is duidelijk gemarkeerd en editorfeedback wordt nooit geëxporteerd.
- Option (macOS) en Alt (Windows) schakelen snapping tijdelijk uit; de persistente editorinstelling **Magnetisch vastklikken** staat standaard aan.
- Buiten de snapzone slepen maakt het betreffende eindpunt los. Hetzelfde eindpunt kan direct met een ander anker of kader worden verbonden.
- Alleen zichtbare rechthoekige kaders zijn kandidaten. Dichtstbijzijnde afstand wint; bij gelijke afstand wint het bovenste kader in scenevolgorde.
- Model-, CanvasEngine-, renderer-/DOM- en regressietests dekken snapping, overlap, modifiers, instellingen, export en behoud van fase-1-relaties.
- Bézier-curves, grab points en automatische C-/S-curves zijn in fase 3 toegevoegd; obstacle routing blijft bewust buiten 0.8.0 fase 3.

### Fase 1: verbindingsmodel

- Zuivere `connection-model.js` toegevoegd voor stabiele begin- en eindrelaties van pijlen/lijnen naar kader-ID's.
- Ieder kader heeft acht deterministische ankers: vier hoeken en vier zijmiddens.
- Gekoppelde eindpunten volgen kaderverplaatsing en -resize. Endpoint-resize maakt alleen dat eindpunt los; een handmatig verplaatste pijl/lijn wordt volledig vrijgemaakt.
- Verwijderen van een gekoppeld kader laat connectors veilig bestaan en behoudt de laatst geldige eindpuntcoördinaten.
- Enkelvoudige copy/paste maakt externe relaties los; graph-copy remapt interne doel-ID's en verwijdert externe relaties.
- Relaties maken deel uit van scene-snapshots en werken daardoor met Undo/Redo, autosave, history reopen en project-roundtrip.
- `.grabbr` is verhoogd naar `schemaVersion: 2`; schema-1-projecten worden bij openen gecontroleerd gemigreerd.
- Uitgebreide domein-, engine-, migratie- en regressietests toegevoegd.

### Bewust niet in fase 1

- Geen zichtbare snapping of magnetische interactie.
- Geen Bézier-curves, grab points of automatische routing.
- Geen `.app`, `.exe`, Git-tag of GitHub-release als onderdeel van deze sourcelevering.

## 0.7.11 — 2026-12-02

### Opgelost

- De runtime-capabilitytest verwacht niet langer hardcoded Electron 45.4.1, maar vergelijkt de exact gepinde Electron-versie dynamisch tussen `package.json`, de root van `package-lock.json` en — bij een volledige lockfile — `node_modules/electron`.
- Andere onderhoudstests gebruiken voor actuele Electron-runtimegegevens dezelfde pakketmetadata. Een nieuwe regressiegate voorkomt dat actuele Grabbr-, Electron- of electron-builderversies opnieuw als duplicaat in onderhoudstests worden vastgelegd.
- De historische macOS-bootstrap gebruikt Electron 45.5.0 en wordt dynamisch tegen de dependencyversie gecontroleerd.

### Gewijzigd

- Grabbr-versie verhoogd naar 0.7.11 en Electron exact gepind op 45.5.0 in package- en lockmetadata.
- Release-, validatie- en uploaddocumentatie bijgewerkt naar 0.7.11.

### Behouden

- De volledige 0.7.10-stabilisatiebasis, inclusief packaged smoke-tests, navigatie-/popupblokkering, audit/SBOM, native checklist, vensterhergebruik, directe geverifieerde updatedownload naar Downloads en success-only cleanup van lokale validatie-output.

## 0.7.10 — 2026-12-01

### Toegevoegd

- Echte packaged smoke-tests voor de unpacked macOS arm64- en Windows x64-app, met bewijs voor processtart, lokaal hoofdvenster, preload-bridge, renderer-ready, IPC-roundtrip, versie en runtimearchitectuur.
- Release-evidence via een machineleesbaar npm-auditrapport en CycloneDX-SBOM; high/critical bevindingen of ontbrekende evidence blokkeren de draft-release.
- Volledige native releasechecklist en een exact GitHub-uploadmanifest met toevoegen/vervangen/verwijderen en expliciete generated-folderuitsluitingen.
- Consistente success-only cleanup in de lokale macOS- en Windows-lockfilehelpers: tijdelijke `node_modules/`, `release-evidence/` en tijdens dezelfde run gemaakte validatie-/buildoutput worden pas na alle geslaagde gates verwijderd; bij failure blijft diagnostische output behouden en lockfile/source worden nooit verwijderd.
- Een kleine zuivere lineaire padgeometriemodule als uitbreidingsgrens voor toekomstige Bézier-geometrie, zonder connectors of controlpoints te activeren.

### Beveiligd

- Alle BrowserWindows blokkeren onverwachte pop-ups, externe top-levelnavigatie en redirects. Alleen lokale bestanden binnen de expliciet toegestane appmap mogen in een Grabbr-venster laden.

### Behouden

- Alle 0.7.9-functionaliteit en fixes, in het bijzonder vensterhergebruik bij de eerste carousel-open na startup en directe updatedownload naar de OS-standaardmap Downloads met voortgang, veilige volgnaam en SHA-256-verificatie.

### Releasebeleid

- Geen nieuwe gebruikersfunctionaliteit. De volledige lockfile, `npm ci`, alle tests, statische checks, audit/SBOM, beide packaged smoke-tests en de relevante native checklist blijven harde gates vóór een definitieve releaseclaim.

## 0.7.9 — 2026-12-01

### Toegevoegd

- Cryptografische verificatie van handmatige update-downloads tegen het exacte `Grabbr-<versie>-SHA256SUMS.txt` uit dezelfde GitHub-release, inclusief strikt manifestformaat, veilige assetkoppeling, zichtbare verificatiestatus en verwijdering bij mismatch.
- Centrale annotatietyperegistratie voor toolgedrag, coördinaten, hit-testing, resize en properties, met stabiele endpointbeschrijvingen als structurele voorbereiding op de verbindingen van 0.8.0 zonder die functionaliteit al te activeren.
- Aparte CI-workflow voor pull requests en stabiele branches en wekelijkse Dependabotconfiguratie voor npm en GitHub Actions.
- Dubbelklikbare lokale macOS-developmentbuilder die na prerequisites-, lockfile-, test- en syntaxvalidatie een zelfstandige **Grabbr Development.app** maakt. De testapp gebruikt een aparte bundle-ID, userData-map, standaard screenshotmap en loginitemidentiteit en is expliciet alleen ad-hoc verzegeld, niet Developer ID-signed of genotariseerd.

### Gewijzigd

- Updatebestanden starten na een expliciete klik direct met downloaden naar de standaardmap **Downloads**. Er verschijnt geen locatiekeuze meer; bij een bestaande bestandsnaam kiest Grabbr automatisch een veilige volgnaam en toont meteen een voortgangsbalk.
- Versie- en releaseassettests lezen de actuele pakketversie en exact gepinde builddependencies dynamisch uit de pakketmetadata in plaats van hardcoded releasenummers te dupliceren.
- De releaseworkflow gebruikt actuele Node 24-actions die op volledige commit-SHA's zijn gepind, `npm ci` in alle jobs en verleent schrijfrechten alleen aan de uiteindelijke draft-releasejob.
- De privacydocumentatie onderscheidt lokale appfunctionaliteit van de configureerbare GitHub-updatecontrole en expliciete updatedownload.

### Opgelost

- `CaptureActionDispatcher.clear()` leest geen `webContents` meer nadat een `BrowserWindow` is vernietigd. De venster-ID wordt vóór teardown vastgelegd, waarmee de gemelde `TypeError: Object has been destroyed` is afgedekt.
- Wanneer **Nieuwe screenshot in nieuw venster openen** uit staat, wordt ook bij de eerste openactie na opstarten het bestaande lege hoofdvenster veilig als annotatievenster hergebruikt. Een renderer-ready-handshake voorkomt dat vroege history-, project- of capturepayloads verloren gaan; registry-cleanup, projectautosave en historycontext blijven bij deze promotie intact.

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
