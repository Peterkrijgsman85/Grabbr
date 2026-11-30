# Grabbr troubleshooting

## Project meldt ontbrekende of dubbele annotatie-ID's

Grabbr 0.7.7 bewaart iedere annotatie als object met een stabiele unieke ID. Nieuwe annotaties krijgen de ID bij creatie; plakken maakt altijd een nieuwe ID. Bij het openen van legacy `.grabbr`-data worden uitsluitend ontbrekende, ongeldige of dubbele IDs deterministisch gemigreerd. De eerste geldige ID blijft behouden en geen annotatie wordt verwijderd. De editor meldt wanneer zo'n migratie is uitgevoerd.

Als openen toch faalt, bewaar het originele `.grabbr`-bestand en maak geen handmatige wijzigingen in de ZIP-container. Een corrupte container, onbekend annotatietype of beschadigde brondata wordt bewust niet stil gerepareerd.

## Tekenvorm lijkt na loslaten nog actief

Kader, pijl, lijn en ellips horen na de eerste pointerup direct te committen en daarna idle te zijn terwijl de gekozen tekentool actief blijft. De zojuist gemaakte annotatie mag handles tonen, maar resize start alleen met een nieuwe pointerdown op een handle. Een minimale drag onder vier documentpixels wordt geannuleerd. Loslaten buiten het canvas wordt via pointer capture en een window-fallback verwerkt. Controleer bij afwijkend gedrag dat de nieuwste 0.7.7 development source is gebruikt en dat geen oude rendererbestanden in een bestaande appbundle zijn achtergebleven.

## Stap blijft geselecteerd en blokkeert nieuwe stappen

In de actuele bron gebruikt Stap geen pointer capture of dragstate voor plaatsing. Een stap mag geselecteerd blijven, maar clicks buiten het begrensde badge-/handle-hitgebied moeten direct het volgende nummer plaatsen. Als dat niet gebeurt, controleer dat zowel `src/canvas-engine.js` als `src/styles.css` uit dezelfde nieuwste source zijn geladen; oude rendererbestanden kunnen de eerdere hit- of pointerstate behouden.

## Directe updatedownload ontbreekt

De knop wordt alleen getoond als de nieuwste gepubliceerde niet-draft release een exact benoemde asset voor het actieve platform en de actieve architectuur bevat:

- `Grabbr-<versie>-macOS-arm64.dmg` (ZIP alleen als fallback)
- `Grabbr-<versie>-Windows-x64-Setup.exe`
- optioneel `Grabbr-<versie>-Windows-x64-Portable.exe`

Bij ontbrekende, dubbele of onveilige assets blijft **Bekijk release** beschikbaar. Grabbr downloadt uitsluitend de `browser_download_url` uit de GitHub API-respons, installeert niets automatisch en overschrijft geen bestaand bestand.

## macOS Gatekeeper

Development- en ad-hoc builds kunnen unsigned zijn. Een gedownloade macOS-build kan daarom bevestiging via Systeeminstellingen → Privacy en beveiliging vereisen. Definitieve notificatiebranding en normale Gatekeeper-verificatie moeten met een packaged, code-signed build worden getest.
