# Grabbr troubleshooting

## Node.js start niet op macOS

Herstel eerst de Node 26 LTS-installatie. Omzeil de releasegate niet met een andere major.

```bash
node --version
npm --version
```

Verwacht: Node `v26.x` en npm `11.x`.

## Schermcapture werkt niet op macOS

Open **Systeeminstellingen → Privacy en beveiliging → Scherm- en systeemaudio-opname**, geef Grabbr toegang en start de app opnieuw. Een geweigerde permissie hoort een duidelijke fout te geven zonder project- of instellingenschade.

## Windows SmartScreen of macOS Gatekeeper waarschuwt

De huidige distributie is niet commercieel ondertekend. Controleer bestandsnaam en SHA-256 tegen de gepubliceerde release voordat je een OS-uitzondering gebruikt. Een functionele smoke-test bewijst geen Developer ID, notarisatie, Authenticode of reputatie.

## Onverwacht gesloten of hersteld venster

Grabbr kan een renderer begrensd herstellen. Een annotatievenster opent bij voorkeur het laatst atomisch opgeslagen project. Na herhaalde fouten stopt herstel om een crashlus te voorkomen.

Diagnostiek staat lokaal onder de Grabbr-userData in `runtime/session-state.json` en `runtime/incidents.jsonl`. Bewaar bij een reproduceerbare fout het originele project, de exacte stappen en deze logs.

## Project kan niet worden geopend

Maak geen handmatige wijzigingen in de ZIP-container. Grabbr weigert corrupte, te grote of onverwachte projectinhoud bewust. Bewaar het originele bestand voor analyse. Een project dat al in een venster openstaat wordt gefocust in plaats van opnieuw als schrijvende sessie geopend.

## Updatedownload ontbreekt

De gepubliceerde release moet exact benoemde assets en een geldig `Grabbr-<versie>-SHA256SUMS.txt` bevatten. Bij ontbrekende, dubbele of onveilige metadata blijft alleen **Bekijk release** beschikbaar. Grabbr installeert niets automatisch en overschrijft geen bestaand bestand.
