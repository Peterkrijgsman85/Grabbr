# Grabbr 1.0.3 naar GitHub

Dit is een **volledige source-kandidaat**, geen patch. De bestaande versie 1.0.2 is de vorige release.

1. Pak de ZIP uit in een aparte map en controleer met Node 26/npm 11: `npm run ci:preflight`. Voer de Windows OCR-praktijktest apart uit met `npm run test:windows-ocr` op Windows.
2. Controleer de huidige GitHub `main` en behoud nieuwe wijzigingen die sinds deze bronbasis zijn gemerged. Vergelijk bestanden en verwijder verouderde bestanden bewust; alleen uploaden verwijdert ze niet automatisch.
3. Plaats de volledige gevalideerde bron in een nieuwe branch (bijv. `release/1.0.3`), maak een PR naar `main` en laat CI slagen.
4. Start daarna `Prepare Release (no tag)` voor de nieuwe main-commit. Controleer dat alle jobs groen zijn en READY FOR RELEASE melden.
5. Maak pas na goedkeuring een `v1.0.3` tag op exact die commit. De tagworkflow maakt de Draft Release. Test de distributiebestanden vóór publicatie.

**Security:** `security/dependency-audit-review.json` bevat een tijdelijke tar-uitzondering met vervaldatum 19 december 2026. Controleer deze vóór een release. Verleng of verruim haar niet automatisch. De volledige actuele npm-audit en de native macOS/Windows-builds zijn niet in deze opleveromgeving bewezen.

**Wijzigingen:** Windows OCR houdt herkende regels gescheiden; Unicode NFC behoudt bestaande accenten. OCR-herkenning zelf is afhankelijk van OS-taalpakketten en beeldkwaliteit. De succesmelding in `src/ocr-service.js` luidt al `Tekst is naar het klembord gekopieerd.`.
