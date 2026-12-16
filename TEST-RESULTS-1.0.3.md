# Grabbr 1.0.3-testresultaten

Datum: 10 december 2026

## Uitgevoerd

| Controle | Resultaat |
| --- | --- |
| `npm test` | 700 geslaagd, 0 mislukt, 0 overgeslagen |
| `npm run check` | geslaagd |
| Versieconsistentie | `package.json`, `package-lock.json` en lock-root zijn 1.0.3 |
| Lockfileomvang | 284 package-items |
| Dependencyboom | gelijk aan de aangeleverde volledige 1.0.2-lockfile, afgezien van de rootversie 1.0.3 |
| Windows-importscope | uitsluitend PNG, JPG/JPEG en WebP |
| macOS-importscope | PNG, JPG/JPEG, WebP, HEIC en HEIF |
| Windows OCR-praktijktest | meegeleverd; moet op echte Windows worden uitgevoerd met `npm run test:windows-ocr` |

De gerichte tests dekken onder meer platformfilters, commandoregel-openen, dialoogfilters, bestandslimieten, menu/IPC-bedrading, bestandstype-registratie, de shell-vrije native macOS-decode-opdracht, tijdelijke-bestandsopruiming, byte-voor-byte behoud van het gekozen origineel, render-only pijlcorrectie, de standaard-uitgeschakelde clipboardinstelling, het ongewijzigde Ctrl/Cmd+C-contract en platformspecifieke pointer-centered zoom.

## Omgevingsgrens

De validatieomgeving gebruikte Node.js 24.22.1 en npm 11.21.2. Grabbr vergrendelt de volledige preflight bewust op Node.js 26. Daarom is `npm run ci:preflight` hier niet als geslaagd opgegeven. De afhankelijkheden konden in deze omgeving bovendien niet opnieuw worden geïnstalleerd doordat de ingestelde npm-proxy een pakket met HTTP 403 blokkeerde.

Voer op een echte Mac met Node.js 26 en npm 11 `npm run ci:preflight` en daarna `build-macos-development-app.command` uit. Voer op echte Windows daarnaast `npm run test:windows-ocr` uit. De native HEIC/HEIF-decodering, Windows OCR/clipboard en beide platforminteracties moeten praktisch worden gecontroleerd volgens `PRACTICAL-TESTS-1.0.3.md`.

Er is geen GitHub-tag, GitHub Release of publieke distributie gemaakt.
