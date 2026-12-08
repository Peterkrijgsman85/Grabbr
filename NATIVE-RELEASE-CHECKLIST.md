# Grabbr 1.0.2 — native releasechecklist

Noteer per regel datum, tester, OS-versie, artifactnaam, SHA-256 en korte evidence. Een lege regel is niet geslaagd.

## Bron en voorbereiding

- [ ] `package.json` en volledige `package-lock.json` zijn exact versie 1.0.2.
- [ ] De commit is de actuele `main`-head en alle beschermde CI-checks zijn groen.
- [ ] `npm ci`, `npm test`, `npm run check`, audits en SBOM zijn groen.
- [ ] Productionaudit rapporteert totaal 0; development critical 0; iedere high is exact beoordeeld en niet verlopen.
- [ ] Prepare Release eindigt op **READY FOR RELEASE** voor dezelfde SHA.
- [ ] Kandidaatset bevat exact de verwachte tien bestanden en alle SHA-256-waarden kloppen.

## macOS Apple Silicon

- [ ] Test op een schone gebruikersaccount of VM zonder bestaande Grabbr-userData.
- [ ] DMG mount read-only; app kopieert naar Programma's; ZIP behoudt appstructuur.
- [ ] Executable is arm64 en `codesign --verify --deep --strict --verbose=4` slaagt.
- [ ] Signingstatus is eerlijk vastgelegd; ad-hoc is geen Developer ID/notarisatie.
- [ ] Eerste start, weigeren/toestaan schermopname en herstart zijn duidelijk en crashvrij.
- [ ] Dock, menubalk, tray-acties, globale hotkeys, loginitem en normaal afsluiten werken.
- [ ] Venster-, scherm-, gebieds- en multimonitorcapture werken.
- [ ] Minimaal vijf opeenvolgende gebieds- en venstercaptures laden zonder herstart; herhaal na sluiten/verbergen van een editorvenster.
- [ ] OCR, native clipboard, opslaan en geschiedenis werken.
- [ ] Autosave, handmatig opslaan, projectreopen, undo/redo en crash recovery behouden gegevens.
- [ ] Schijfvol- of geen-schrijfrechtenfout laat het bestaande project intact en toont een fout.
- [ ] Hetzelfde project opnieuw openen focust de bestaande schrijvende sessie.
- [ ] Corrupte, te grote en van extra items voorziene projecten worden duidelijk geweigerd.
- [ ] Updatecontrole negeert drafts, downloadt alleen expliciet en blokkeert checksum-mismatch.
- [ ] Onverwachte pop-up, navigatie, redirect en browserpermission worden geblokkeerd.

## Windows x64

- [ ] Test op een schone gebruikersaccount of VM zonder bestaande Grabbr-userData.
- [ ] Setup installeert; Startmenu/desktopshortcut werken; uninstall bewaart gebruikersdata.
- [ ] Portable start zonder installatie; single-instanceverwachtingen zijn correct.
- [ ] Signingstatus is eerlijk vastgelegd; unsigned kan SmartScreen activeren.
- [ ] Tray, globale hotkeys, loginitem, instellingen en normaal afsluiten werken.
- [ ] Capture werkt op 100%, 125% en 150% display scaling waar beschikbaar.
- [ ] Minimaal vijf opeenvolgende gebieds- en venstercaptures laden zonder herstart; herhaal na sluiten van een editorvenster.
- [ ] OCR, notificatie, native clipboard, opslaan en geschiedenis werken.
- [ ] Autosave, projectreopen en crash recovery behouden gegevens.
- [ ] Schijfvol- of geen-schrijfrechtenfout laat het bestaande project intact en toont een fout.
- [ ] Hetzelfde project opnieuw openen focust de bestaande schrijvende sessie.
- [ ] Corrupte, te grote en van extra items voorziene projecten worden duidelijk geweigerd.
- [ ] Update-download gebruikt Downloads, overschrijft niets en blokkeert checksum-mismatch.
- [ ] Onverwachte pop-up, navigatie, redirect en browserpermission worden geblokkeerd.

## UX-regressie op beide platforms

- [ ] Alle capturemodi, annotatietools, crop, zoom en export functioneren.
- [ ] Snapping, detach/resnap, curves, grab points en Option/Alt-bypass functioneren.
- [ ] Undo/redo, copy/paste, multiwindow en vensterhergebruik functioneren.
- [ ] Nederlands/Engels, systeemtaal, Instellingen en lokale Help zijn compleet.
- [ ] Klein scherm, hoge DPI en toetsenbordbediening blijven bruikbaar.

## Draft Release en publicatie

- [ ] Tag wijst exact naar de voorbereide commit en is beschermd tegen wijziging/verwijdering.
- [ ] Tagworkflow herhaalt alle gates en maakt alleen een Draft Release.
- [ ] Release Environment is door een reviewer goedgekeurd.
- [ ] Draft bevat exact de platformbestanden, audits, samenvatting, SBOM, manifest en SHA-256.
- [ ] Manifest noemt de juiste commit en workflowrun.
- [ ] Release notes beschrijven functies, privacy, installatie en signingbeperkingen zonder interne ontwikkelgeschiedenis.
- [ ] Een tweede persoon of tweede machine heeft waar mogelijk de artifacts beoordeeld.
- [ ] De tijdelijke buildtoolingreview is expliciet geaccepteerd of verwijderd.
- [ ] Pas na alle bovenstaande evidence is de Draft handmatig gepubliceerd.
