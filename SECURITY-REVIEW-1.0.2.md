# Grabbr 1.0.2 — tijdelijke securityreview voor dev/build `tar@7.5.24`

## Status

De production/runtime-audit moet exact **0 kwetsbaarheden** blijven rapporteren. De actuele stabiele electron-builder 26.18.1 gebruikt in zijn uitsluitend lokale buildketen nog `tar@7.5.24`. Tar 8.0.5 was bij deze beoordeling actueel, maar app-builder-lib en node-gyp verklaren in deze vastgelegde keten geen compatibele tar-8-range. Grabbr forceert daarom geen transitive major override en gebruikt nooit `npm audit fix --force`.

De bestaande machineleesbare uitzondering in `security/dependency-audit-review.json`:

- geldt alleen exact voor release 1.0.2, `tar@7.5.24`, `node_modules/tar`, range `<=8.0.1`, de vastgelegde 22 GHSA-ID's en de volledige dependencyketen;
- vereist production total 0, development critical 0 en exact dezelfde auditmetadata;
- vervalt op **2026-12-19 23:59:59 UTC**;
- blokkeert bij iedere versie-, advisory-, node-, scope-, keten- of datumafwijking;
- blijft zichtbaar in audit evidence en de CycloneDX-SBOM.
- omvat na herbeoordeling uitsluitend de twee werkelijk nieuwe IDs `GHSA-343g-5v7x-x325` en `GHSA-5qxq-cgm8-6j7r`; de bestaande twintig IDs, schrijfwijze en volgorde blijven behouden.

## Releasebesluit

Deze tijdelijke review is uitsluitend een begrensde overgangsmaatregel voor lokale ontwikkeling en de 1.0.2-releasekandidaat. Electron 45.6.1 is officieel bijgewerkt; electron-builder 26.18.1 blijft de stabiele builderbasis. Een publieke 1.0.2 mag alleen worden gepubliceerd wanneer de volledige Node 26-gate op de exacte releasecommit groen is en de eigenaar het resterende buildtoolingrisico expliciet opnieuw heeft beoordeeld. Als vóór publicatie een stabiele, compatibele electron-builder/app-builder-lib-keten met tar 8.0.2 of nieuwer beschikbaar is, heeft die migratie de voorkeur en moet deze uitzondering worden verwijderd.

## Verplichte controles

1. Genereer de volledige lockfile met Node.js 26 en npm 11.
2. Voer `npm run security:release` uit zonder `--force`, overrides of genegeerde scripts.
3. Controleer dat production total 0 is en dat iedere development high exact door de review wordt gedekt.
4. Bewaar production/development audit-JSON, de samenvatting en de SBOM.
5. Doorloop macOS arm64 en Windows x64 packaged smoke plus de native releasechecklist.
