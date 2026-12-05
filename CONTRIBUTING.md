# Bijdragen aan Grabbr

## Branchmodel vanaf 0.8.3

`main` is de enige integratie- en releasebranch. Begin normaal vanaf de actuele `main`:

```bash
git switch main
git pull --ff-only
git switch -c feature/korte-omschrijving
# of: git switch -c fix/korte-omschrijving
```

Open daarna een pull request naar `main`. Gebruik geen directe commits op `main` en merge pas wanneer alle verplichte controles groen zijn.

### Overstap vanaf `develop`

De bestaande `develop`-branch wordt **niet automatisch verwijderd, hernoemd of aangepast**. Rond eventueel lopend werk daar eerst bewust af. Nieuw werk start op `feature/*` of `fix/*` vanaf `main`. Wanneer `develop` geen uniek werk meer bevat, kan een beheerder hem later handmatig archiveren of verwijderen. Deze sourcelevering wijzigt geen branches, rulesets of repository-instellingen.

## Pull-requestflow

1. Maak één gerichte branch vanaf `main`.
2. Houd de wijziging klein en voeg regressietests toe.
3. Werk `package-lock.json` alleen bij met de afgesproken Node/npm-versie en zonder `--force`.
4. Open een PR en vul de checklist in.
5. Vereiste checks:
   - `Required — tests`
   - `Required — static checks`
   - `Required — security gate`
6. Laat minimaal één review uitvoeren voor security-, release- of projectformaatwijzigingen.
7. Merge met squash of rebase volgens de repositoryafspraak; force-push nooit naar `main`.

## Releaseflow en immutable tags

Releases blijven taggestuurd:

1. Merge de releasewijziging naar `main`.
2. Controleer versie, changelog, volledige lockfile en groene PR-checks.
3. Maak één nieuwe tag, bijvoorbeeld `v0.8.3`, op de bedoelde commit op `main`.
4. Push de tag één keer. De workflow bouwt en test en maakt daarna een **Draft Release**.
5. Test de artifacts uit de Draft Release voordat deze wordt gepubliceerd.

Een gepushte tag wordt nooit verplaatst, opnieuw gebruikt of geforceerd overschreven. Bij een fout volgt een nieuwe patchversie/tag. De releaseworkflow weigert een bestaande release voor dezelfde tag te overschrijven. Configureer daarnaast handmatig een GitHub tag-ruleset voor `v*`; zie `GITHUB-BRANCH-PROTECTION.md`.

## Lokale basiscontrole

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run check
npm run security:release
```

Voor een echte distributiebuild moet ook de packaged smoke-test op macOS arm64 en Windows x64 groen zijn.
