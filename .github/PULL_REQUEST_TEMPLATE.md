## Doel

Beschrijf het probleem, de oplossing en wat bewust buiten scope blijft.

## Risico

- [ ] Geen wijziging aan persistence, projectformaat, IPC, dependencies of releaseflow
- [ ] Wel een wijziging; risico, rollback en tweede reviewer staan hieronder beschreven

## Validatie

- [ ] Branch is `feature/*` of `fix/*` vanaf actuele `main`
- [ ] Regressietests toegevoegd of gemotiveerd waarom niet
- [ ] `npm test` groen
- [ ] `npm run check` groen
- [ ] `npm run security:release` groen
- [ ] Geen binaries, secrets, evidence of gegenereerde buildmappen gecommit
- [ ] Publieke documentatie bevat alleen actuele release-informatie
- [ ] Security-/projectformaat-/persistence-/releasewijzigingen zijn door een tweede persoon beoordeeld

## Handmatige test

Beschrijf platform, OS-versie, clean-profiletest en relevante gebruikersinteracties.
