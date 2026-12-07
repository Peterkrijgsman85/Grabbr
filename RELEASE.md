# Grabbr-releaseflow

De flow is: **PR → CI → Prepare Release → native beoordeling → tag → Draft Release → publicatie**.

## 1. Repositorybescherming

Configureer de rulesets uit `GITHUB-BRANCH-PROTECTION.md`, inclusief de beschermde GitHub Environment `release` met een vereiste reviewer. Tags worden nooit verplaatst, verwijderd of hergebruikt.

## 2. Lokale preflight

Gebruik Node.js 26 en npm 11 en voer vóór push uit:

```bash
npm run ci:preflight
```

Deze opdracht installeert exact de lockfile en voert dezelfde broncontroles uit als GitHub: lockfilevalidatie, tests, statische checks, release-readiness, dependency-audits en CycloneDX-SBOM. De native macOS- en Windows-builds blijven bewust in GitHub Actions draaien en worden hiermee niet vervangen.

## 3. Pull request

- Versie, changelog en lockfile zijn consistent.
- De volledige lockfile bevat de exacte dependencyboom.
- De drie beschermde CI-checks zijn groen.
- Security- en persistencewijzigingen hebben een tweede review.
- Er staan geen binaries, secrets, evidence of buildmappen in Git.

## 4. Prepare Release zonder tag

Start **Actions → Prepare Release (no tag)** op `main` en klik op **Run workflow**. Er zijn geen handmatige versie-, commit- of acceptatievelden. De workflow leest de versie uit `package.json`, gebruikt exact de workflow-dispatchcommit en controleert dat die commit nog steeds de actuele `main`-head is. De beschermde GitHub Environment `release` blijft de menselijke goedkeuringsgrens.

De workflow weigert een branch- of versiemismatch, ontbrekende beschermde CI-checks, een onvolledige lockfile, verlopen/afwijkende securityreview of onverwachte publieke overdrachtsdocumenten. Daarna bouwt hij macOS arm64 en Windows x64.

De echte ZIP, DMG, Portable en geïnstalleerde Setup starten met elk een nieuwe geïsoleerde gebruikersmap. Integriteit, architectuur, PE-header, codesignseal, preloadcontract, IPC, instellingen, renderer-ready, checksums, audit evidence en SBOM worden gecontroleerd. Alleen de laatste job toont **READY FOR RELEASE**. Er wordt geen tag of release gemaakt.

Download de kandidaatset en rond `NATIVE-RELEASE-CHECKLIST.md` af op echte doelmachines.

## 5. Tag

Maak pas na goedkeuring een tag op exact de voorbereide commit:

```bash
git switch main
git pull --ff-only
test "$(git rev-parse HEAD)" = "<bevestigde-commit-sha>"
git tag -a v1.0.1 -m "Grabbr 1.0.1"
git push origin refs/tags/v1.0.1:refs/tags/v1.0.1
```

De releaseworkflow accepteert alleen een stabiele `vX.Y.Z`-tag op de actuele default-branch head én vereist een succesvolle Prepare Release-run voor dezelfde SHA.

## 6. Draft Release

De tagworkflow herhaalt bron-, security- en native gates en maakt achter de beschermde `release`-omgeving uitsluitend een Draft Release. De exacte set bevat:

- macOS arm64 ZIP en DMG;
- Windows x64 Setup en Portable;
- production- en development-audit;
- dependency-auditsamenvatting;
- CycloneDX-SBOM;
- artifactmanifest met broncommit en workflowrun;
- SHA-256-manifest.

Een bestaande release wordt niet overschreven. Ontbrekende of extra artifacts, checksumverschillen, een niet-groene audit of ongeldige SBOM blokkeren.

## 7. Publiceren

Publiceer handmatig nadat:

- de checklist volledig met bewijs is ingevuld;
- SHA-256 lokaal opnieuw is gecontroleerd;
- eerste start, capture, OCR, clipboard, projecten, herstel en updates op beide platforms zijn getest;
- signingbeperkingen duidelijk in de release notes staan;
- de resterende buildtoolingreview expliciet is geaccepteerd of verwijderd.

Bij twijfel: niet publiceren. Corrigeer op `main` en begin opnieuw met een nieuwe commit; bij een al gepubliceerde fout volgt een nieuwe patchversie.
