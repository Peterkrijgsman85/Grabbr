# Bijdragen aan Grabbr

## Branchmodel

`main` is de enige integratie- en releasebranch. Maak werkbranches vanaf de actuele `main`:

Toegestane patronen zijn `feature/*` en `fix/*`.

```bash
git switch main
git pull --ff-only
git switch -c feature/korte-omschrijving
# of: git switch -c fix/korte-omschrijving
```

Directe commits, force-pushes en tagmutaties zijn niet toegestaan.

## Pull request

1. Houd de scope gericht en voeg regressietests toe.
2. Werk dependencies uitsluitend bij met Node 26/npm 11 en zonder `--force`.
3. Draai `npm test`, `npm run check` en `npm run security:release`.
4. Vul de PR-checklist en handmatige testresultaten in.
5. Vereis groen voor `Required — tests`, `Required — static checks` en `Required — security gate`.
6. Laat security-, projectformaat-, persistence- en releasewijzigingen door een tweede persoon beoordelen.
7. Merge alleen naar `main`; gebruik een nieuwe patchversie wanneer een gepubliceerde release moet worden gecorrigeerd.

## Releasewerk

Releasewerk volgt `RELEASE.md`. Een releasecommit moet de huidige default-branch head zijn. Eerst draait **Prepare Release (no tag)**; pas na `READY FOR RELEASE` mag de exacte commit een nieuwe immutable versie-tag krijgen. De tagworkflow maakt uitsluitend een Draft Release.
