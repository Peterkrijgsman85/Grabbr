# GitHub-bescherming voor Grabbr

## Branch-ruleset `main`

- Werkbranches gebruiken `feature/*` of `fix/*`.
- Pull request verplicht.
- Minimaal één goedkeuring; opnieuw vereisen na nieuwe commits.
- Conversaties opgelost en branch actueel vóór merge.
- Force-push en branchverwijdering blokkeren.
- Vereiste statuschecks:
  - `Required — tests`
  - `Required — static checks`
  - `Required — security gate`
- Geen algemene bypass; alleen een expliciet beheerdersnoodpad.
- Merge Queue mag worden gebruikt; CI ondersteunt `merge_group`.

## Tag-ruleset `v*`

- Creatie alleen door releasebeheerders.
- Updates, verwijdering en force-updates blokkeren.
- Een fout wordt opgelost met een nieuwe patchversie.

## Environment `release`

Maak een beschermde GitHub Environment met naam `release`:

- minimaal één vereiste reviewer;
- deploymentbranches beperkt tot protected branches/tags;
- alleen secrets toevoegen wanneer signing daadwerkelijk wordt ingericht.

De Draft Release-job gebruikt deze environment. De workflow kan zonder de vereiste menselijke goedkeuring geen releaseobject schrijven.
