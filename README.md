# Grabbr

Grabbr is een lokale screenshot- en annotatie-app voor **macOS Apple Silicon** en **Windows x64**. De app kan vensters, schermen en gebieden vastleggen, tekst lokaal herkennen en screenshots als afbeelding of bewerkbaar `.grabbr`-project bewaren.

Grabbr heeft geen account, backend, telemetrie of cloudopslag nodig. Alleen de optionele updatecontrole en een door de gebruiker gestarte updatedownload maken verbinding met GitHub Releases.

## Functies

- Venster-, scherm- en gebiedscapture, ook op meerdere beeldschermen.
- Bestaande PNG-, JPEG- en WebP-afbeeldingen openen om ze te annoteren; op macOS ook HEIC en HEIF via de native ImageIO-decoder, zonder het origineel te wijzigen.
- Lokale OCR naar het systeemklembord.
- Pijlen, lijnen, kaders, ellipsen, vrije pen, tekst en genummerde stappen.
- Blur, pixelate en ondoorzichtige redactie.
- Snapping van connectors en stappen op kader- en ellipsankers.
- Rechte en gebogen connectors met handmatige grab points.
- Crop, zoom, undo/redo en annotatie copy/paste.
- PNG/JPEG-export, native clipboard en configureerbaar automatisch opslaan.
- Bewerkbare `.grabbr`-projecten met autosave en lokale screenshotgeschiedenis.
- Onafhankelijke annotatievensters, configureerbare globale sneltoetsen en OS-login.
- Nederlandse en Engelse interface met volledige ingebouwde Help.

## Downloaden

Gebruik uitsluitend bestanden uit de gepubliceerde GitHub Release:

| Platform | Bestand |
| --- | --- |
| macOS Apple Silicon | `Grabbr-1.0.2-macOS-arm64.dmg` of `.zip` |
| Windows x64 | `Grabbr-1.0.2-Windows-x64-Setup.exe` |
| Windows x64 zonder installatie | `Grabbr-1.0.2-Windows-x64-Portable.exe` |

Controleer het bestand met `Grabbr-1.0.2-SHA256SUMS.txt`. Het releaseartifactmanifest, de dependency-audits en de CycloneDX-SBOM staan in dezelfde release.

## Installatie

### macOS

1. Open de DMG en kopieer Grabbr naar **Programma's**, of pak de ZIP uit.
2. Open Grabbr.
3. Geef schermopnametoegang via **Systeeminstellingen → Privacy en beveiliging → Scherm- en systeemaudio-opname**.
4. Start Grabbr opnieuw wanneer macOS daarom vraagt.

De distributie is momenteel niet met Apple Developer ID ondertekend of genotariseerd. macOS kan daarom bevestiging via **Privacy en beveiliging → Open toch** vereisen. Controleer altijd eerst de SHA-256.

### Windows

1. Start de Setup en kies desgewenst de installatiemap, of gebruik de Portable-uitvoering.
2. Bevestig de beveiligingsmelding alleen wanneer bestandsnaam en SHA-256 overeenkomen met de release.

De distributie is momenteel niet met Authenticode ondertekend. Windows SmartScreen kan daarom een waarschuwing tonen.

## Eerste gebruik

Start een capture via **Vastleggen**, het menubalk-/traymenu of een sneltoets. De standaardcombinaties zijn:

| Actie | Sneltoets |
| --- | --- |
| Venster vastleggen | `Ctrl/Cmd + Shift + 2` |
| Gebied vastleggen | `Ctrl/Cmd + Shift + 3` |
| Scherm vastleggen | `Ctrl/Cmd + Shift + 4` |
| OCR-tekst vastleggen | configureerbaar in Instellingen |

Sneltoetsen, opslaglocatie, bestandsnamen, exportformaat, editorstandaarden en het gedrag na kopiëren zijn configureerbaar. **Help → Help bij Grabbr** of `F1` opent de lokale handleiding.

Een bestaande afbeelding annoteren kan via **Afbeelding openen…** op het startscherm, via **Bestand → Afbeelding openen…** (`Ctrl/Cmd+O`) of via het traymenu. Grabbr ondersteunt PNG, JPEG en WebP op macOS en Windows. HEIC en HEIF zijn uitsluitend op macOS beschikbaar en worden daar met de ingebouwde `/usr/bin/sips`/ImageIO-keten naar een tijdelijke PNG-editorrepresentatie gedecodeerd. Het gekozen origineel wordt alleen gelezen, nooit overschreven en de tijdelijke decode wordt na openen verwijderd.

## Projecten en gegevensbescherming

Grabbr schrijft project-, instellingen- en sessiebestanden atomisch: eerst naar een uniek tijdelijk bestand, daarna flush/sync en pas dan een atomische rename. Een schrijffout laat het laatst geldige bestand intact. Autosaves zijn per venster geserialiseerd; een project dat al openstaat wordt gefocust in plaats van als tweede schrijvende sessie geopend.

Projectbestanden worden vóór openen begrensd en gevalideerd op containerstructuur, paden, afmetingen, aantallen, JSON-diepte, annotatietypen en afbeeldingssignatures. Beschadigde of onverwachte inhoud wordt geweigerd in plaats van stil gerepareerd.

Maak voor belangrijke projecten desondanks normale back-ups. Visuele blur en pixelate zijn geen cryptografische verwijdering; gebruik **Redact** voor een ondoorzichtig vlak in de gerasterde export.

## Privacy en netwerk

- Captures, OCR, geschiedenis, projecten en instellingen blijven lokaal.
- Er is geen account, tracking, analytics of cloud-OCR.
- Automatische updatecontrole kan maximaal eenmaal per 24 uur GitHub Releases benaderen.
- Downloaden is altijd een expliciete gebruikersactie; Grabbr installeert of start een update nooit automatisch.
- Een download wordt vóór reveal/open gecontroleerd tegen het SHA-256-manifest van dezelfde release.

## Ontwikkelen

Vereist: **Node.js 26 LTS** en **npm 11**.

```bash
npm run ci:preflight
npm start
```

`ci:preflight` gebruikt de gecommitte, volledige `package-lock.json` en voert in één opdracht de lockfilecontrole, tests, statische checks, release-readiness, dependency-audits en SBOM uit. Genereer de lockfile alleen opnieuw bij een bewuste dependencywijziging. Zie [BUILDING.md](BUILDING.md), [CONTRIBUTING.md](CONTRIBUTING.md) en [RELEASE.md](RELEASE.md).

`build-macos-development-app.command` maakt lokaal **Grabbr Development** met bundle-ID `com.grabbr.app.development` en gescheiden gebruikersdata. Deze testapp is niet Developer ID-signed en niet genotariseerd en mag niet als distributie worden gebruikt.

## Releasekwaliteit

De repository bevat afzonderlijke CI-gates voor tests, statische checks en security. **Prepare Release (no tag)** controleert de exacte default-branchcommit, eerdere CI-resultaten, lockfile, audits, SBOM en de werkelijk verpakte macOS- en Windowsbestanden. De workflow maakt geen tag en publiceert niets. De tagworkflow accepteert alleen dezelfde voorbereide commit en maakt uitsluitend een Draft Release achter de beschermde `release`-omgeving.

Een tijdelijke development/build-securityreview is machineleesbaar en fail-closed: productie moet volledig schoon zijn, critical blokkeert altijd en iedere niet-verlopen uitzondering moet exact overeenkomen met package, versie, node, keten en advisoryset. Zie [SECURITY-REVIEW-1.0.3.md](SECURITY-REVIEW-1.0.3.md).

## Licentie

MIT. Zie [LICENSE](LICENSE).
