# Grabbr 0.8.3 releaseflow

> Deze 0.8.3 development-source maakt bewust geen tag of release. Gebruik deze flow pas nadat alle fasen, lockfile- en native gates afzonderlijk zijn goedgekeurd.

## Handmatige GitHub-upload

Gebruik eerst `GITHUB-UPLOAD-MANIFEST-0.8.3.md`. Upload/commit alle paden onder **Toevoegen** en **Vervangen**, verwijder expliciet ieder pad onder **Verwijderen**, en upload geen gegenereerde mappen. Een handmatig uitgepakte ZIP verwijdert oude repositorybestanden niet.

Stel geen GitHub-token in de app in. De releaseworkflow injecteert `${{ github.repository }}` alleen tijdens de native builds als updatebron.

## Harde brongates

Voer op een ondersteund platform vanuit een schone bronmap uit:

```bash
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
npm run audit:fix:safe
rm -rf node_modules
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run check
npm run security:release
```

De commit mag pas door wanneer de lockfile de volledige dependencyboom bevat, de productionaudit **0 vulnerabilities totaal** rapporteert, development critical 0 is, iedere development high door een geldige exact begrensde review wordt gedekt en de CycloneDX-SBOM geldig is. Development-moderate is report-only maar moet volledig in auditrapport, samenvatting en SBOM zichtbaar blijven. Voor `tar@7.5.24` gelden alle grenzen en de vervaldatum uit `SECURITY-REVIEW-0.8.3.md`. Gebruik op Windows de equivalente opdrachten uit `LOCAL-VALIDATION.txt`.

## Van pull request naar Draft Release

1. Open vanaf `feature/*` of `fix/*` een pull request naar `main`.
2. Laat de drie verplichte PR-checks volledig slagen en merge exact die beoordeelde commit naar `main`.
3. Controleer dat `package.json` en de root van `package-lock.json` exact `0.8.3` bevatten.
4. Maak de tag alleen op die stabiele commit:

   ```bash
   git checkout main
   git pull --ff-only
   git tag v0.8.3
   git push origin v0.8.3
   ```

5. De workflow herhaalt `npm ci`, tests, checks, audit en SBOM.
6. macOS arm64 en Windows x64 bouwen daarna de unpacked app plus distributieformats. Iedere unpacked app moet vóór artifactupload zijn packaged smoke-receipt doorstaan.
7. Alleen als alle jobs slagen verschijnt een **Draft Release** met:
   - `Grabbr-0.8.3-macOS-arm64.zip`
   - `Grabbr-0.8.3-macOS-arm64.dmg`
   - `Grabbr-0.8.3-Windows-x64-Setup.exe`
   - `Grabbr-0.8.3-Windows-x64-Portable.exe`
   - `Grabbr-0.8.3-npm-audit-production.json`
   - `Grabbr-0.8.3-npm-audit-development.json`
   - `Grabbr-0.8.3-dependency-audit-summary.json`
   - `Grabbr-0.8.3-CycloneDX.json`
   - `Grabbr-0.8.3-artifact-manifest.json`
   - `Grabbr-0.8.3-SHA256SUMS.txt`
8. Download alle artifacts en rond `NATIVE-RELEASE-CHECKLIST.md` af. Test met name:
   - vensterhergebruik bij eerste carousel-open na cold start;
   - directe updatedownload zonder locatievraag naar Downloads;
   - voortgang, vrije volgnaam en SHA-256-success/mismatch;
   - OS-login, capture, OCR, clipboard, projects, multiwindow en navigatie-/popupblokkering.
9. Publiceer de Draft Release uitsluitend handmatig nadat alle harde en native gates met bewijs zijn afgevinkt.

## Ondertekening

De huidige workflow ad-hoc signeert macOS en levert Windows unsigned. Claim geen Developer ID/notarization of Authenticode zolang de checklist daar geen echt bewijs voor bevat. Deze beperking staat los van functionele smoke-tests.
