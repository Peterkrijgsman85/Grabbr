# Grabbr-architectuur

## Procesgrenzen

- `main.js`: Electron lifecycle, vensters, capture, veilige IPC-handlers, opslag, geschiedenis en updates.
- `preload.js` en `overlay-preload.js`: kleine contextBridge-contracten zonder algemeen Node- of Electronobject.
- `src/renderer.js`: editorworkflow en UI-coördinatie; `ui-components.js` centraliseert herbruikbare bediening en toegankelijkheid.
- `src/canvas-engine.js`: renderen, hit-testing, annotatie-interactie en export.
- `src/project-format.js` en `src/project-format-secure.js`: begrensde projectcontainer, validatie en migratie.
- `src/atomic-file.js`: duurzame atomische writes.
- `src/runtime-health.js`: startup-sentinel, begrensde recovery en lokale incidentdiagnostiek.

Renderers gebruiken `contextIsolation`, sandboxing, uitgeschakelde Node-integratie, web security en een default-deny Content Security Policy. Navigatie, pop-ups, webviews, browserrechten en renderer→main-IPC worden centraal beperkt.

## Document en geometrie

Annotaties hebben stabiele IDs en leven in logische documentcoördinaten. Bitmapresolutie, display scaling en editorzoom zijn afzonderlijke transformaties. `DocumentModel`, `InteractionEngine`, `CanvasRenderer` en `PersistenceCoordinator` scheiden state, interacties, compositie en projectwrites.

Connectors bewaren relaties met doelobject, anker, endpoint en curve-informatie. Geometrie wordt na load, move en resize opnieuw opgelost. Snapping gebruikt zichtbare CSS-afstand en ondersteunt expliciete detach/resnap en Option/Alt-bypass.

## Opslag en herstel

Projectautosavequeues serialiseren writes. `atomicWriteFile` gebruikt een uniek tijdelijk bestand, file sync, close, atomische rename, best-effort directory-sync en foutcleanup. Het bestaande doel wordt niet vooraf verwijderd. Een al geopend project wordt hergebruikt als enige schrijvende venstersessie.

Geschiedenis bewaart beheerde bron, preview, optionele export en projectpad. Rendererrecovery opent bij voorkeur het laatst vertrouwde project. Recovery heeft een budget om crashlussen te voorkomen; incidenten blijven lokaal en worden begrensd geroteerd.

## Releasegrenzen

Runtime- en builddependencies zijn exact gepind. CI en release gebruiken Node 26/npm 11 en de gecommitte lockfile. De Prepare Release-workflow test bron, security evidence, native packaging en clean-profile startup zonder te publiceren. De tagworkflow vereist een succesvolle voorbereiding voor dezelfde commit en produceert alleen een Draft Release.
