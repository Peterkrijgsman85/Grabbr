# Aanbevolen GitHub-bescherming voor Grabbr

Deze instellingen worden bewust **niet** automatisch door de sourcelevering gewijzigd. Pas ze handmatig toe nadat de nieuwe workflow eenmaal op een PR heeft gedraaid, zodat GitHub de checknamen kent.

## Ruleset voor `main`

Maak een branch-ruleset voor `main` met:

- pull request verplicht vóór merge;
- minimaal één goedkeuring;
- goedkeuring opnieuw vereisen na nieuwe commits;
- conversaties opgelost vóór merge;
- branch moet actueel zijn vóór merge;
- force-pushes blokkeren;
- branchverwijdering blokkeren;
- vereiste statuschecks:
  - `Required — tests`
  - `Required — static checks`
  - `Required — security gate`;
- geen bypass behalve een expliciet beheerdersnoodpad.

Gebruik desgewenst GitHub Merge Queue; de workflow ondersteunt `merge_group`.

## Tag-ruleset voor `v*`

Maak daarnaast een tag-ruleset voor patroon `v*`:

- tagcreatie alleen voor releasebeheerders;
- updates blokkeren;
- verwijdering blokkeren;
- force-updates blokkeren.

Tags zijn immutable. Een fout in een release wordt opgelost met een nieuwe patchversie, nooit door dezelfde tag te verplaatsen. De bestaande tag-triggered Draft Release-flow blijft leidend.

## `develop`

Verwijder of wijzig `develop` niet als onderdeel van deze overstap. Controleer eerst of de branch commits bevat die niet in `main` staan. Nieuw werk gebruikt voortaan `feature/*` en `fix/*` vanaf `main`; pas daarna kan `develop` handmatig worden gearchiveerd.
