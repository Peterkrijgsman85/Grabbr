# Grabbr 0.7.10 releaseflow

## Handmatige GitHub-upload

Gebruik eerst `GITHUB-UPLOAD-MANIFEST-0.7.10.md`. Upload/commit alle paden onder **Toevoegen** en **Vervangen**, verwijder expliciet ieder pad onder **Verwijderen**, en upload geen gegenereerde mappen. Een handmatig uitgepakte ZIP verwijdert oude repositorybestanden niet.

Stel geen GitHub-token in de app in. De releaseworkflow injecteert `${{ github.repository }}` alleen tijdens de native builds als updatebron.

## Harde brongates

Voer op een ondersteund platform vanuit een schone bronmap uit:

```bash
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
rm -rf node_modules
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run check
npm run security:release
```

De commit mag pas door wanneer de lockfile de volledige dependencyboom bevat, de audit 0 high/critical rapporteert en de CycloneDX-SBOM geldig is. Gebruik op Windows de equivalente opdrachten uit `LOCAL-VALIDATION.txt`.

## Van develop naar Draft Release

1. Commit en push naar `develop`.
2. Laat CI volledig slagen en merge exact die beoordeelde commit naar `main`, `master` of `stable`.
3. Controleer dat `package.json` en de root van `package-lock.json` exact `0.7.10` bevatten.
4. Maak de tag alleen op die stabiele commit:

   ```bash
   git checkout main
   git pull --ff-only
   git tag v0.7.10
   git push origin v0.7.10
   ```

5. De workflow herhaalt `npm ci`, tests, checks, audit en SBOM.
6. macOS arm64 en Windows x64 bouwen daarna de unpacked app plus distributieformats. Iedere unpacked app moet vóór artifactupload zijn packaged smoke-receipt doorstaan.
7. Alleen als alle jobs slagen verschijnt een **Draft Release** met:
   - `Grabbr-0.7.10-macOS-arm64.zip`
   - `Grabbr-0.7.10-macOS-arm64.dmg`
   - `Grabbr-0.7.10-Windows-x64-Setup.exe`
   - `Grabbr-0.7.10-Windows-x64-Portable.exe`
   - `Grabbr-0.7.10-npm-audit.json`
   - `Grabbr-0.7.10-CycloneDX.json`
   - `Grabbr-0.7.10-SHA256SUMS.txt`
8. Download alle artifacts en rond `NATIVE-RELEASE-CHECKLIST.md` af. Test met name:
   - vensterhergebruik bij eerste carousel-open na cold start;
   - directe updatedownload zonder locatievraag naar Downloads;
   - voortgang, vrije volgnaam en SHA-256-success/mismatch;
   - OS-login, capture, OCR, clipboard, projects, multiwindow en navigatie-/popupblokkering.
9. Publiceer de Draft Release uitsluitend handmatig nadat alle harde en native gates met bewijs zijn afgevinkt.

## Ondertekening

De huidige workflow ad-hoc signeert macOS en levert Windows unsigned. Claim geen Developer ID/notarization of Authenticode zolang de checklist daar geen echt bewijs voor bevat. Deze beperking staat los van functionele smoke-tests.
