# Grabbr 0.8.3 — tijdelijke securityreview voor dev/build `tar@7.5.24`

## Besluit

`tar@7.5.24` wordt **niet** via een npm override naar tar 8 geforceerd. De finding krijgt uitsluitend voor Grabbr 0.8.3 een tijdelijke, machinegecontroleerde uitzondering tot en met **2026-12-19 23:59:59 UTC**.

Dit is geen algemene high-severity bypass. De releasegate accepteert alleen de exact vastgelegde combinatie van package, versie, auditnode, affected range, dependencyketen, scope en advisoryset. Iedere afwijking blokkeert opnieuw.

## Waarom geen compatibele patch

De lokale dependencyboom is:

```text
electron-builder@26.18.1
└─ app-builder-lib@26.18.1
   ├─ tar@7.5.24
   └─ @electron/rebuild@4.2.1
      └─ node-gyp@12.4.0
         └─ tar@7.5.24 (deduped)
```

`app-builder-lib@26.18.1` en `node-gyp@12.4.0` gebruiken de tar 7-majorlijn. De complete finding is pas afgedekt door `tar@8.0.2` of nieuwer: tar 8.0.0 repareert de eerste groep advisories en tar 8.0.2 de resterende `GHSA-7c32-79xj-j3jp`. Een override naar tar 8 gaat dus buiten de gedeclareerde semver-compatibiliteit van beide consumers. Dat is voor deze onderhoudscorrectie niet verantwoord zonder native packaged tests op macOS arm64 en Windows x64.

Daarom blijven Electron **45.5.0** en electron-builder **26.18.1** ongewijzigd. `npm audit fix --force`, een transitive major override en een electron-builder-downgrade zijn verboden.

## Exacte uitzondering

De machineleesbare bron is `security/dependency-audit-review.json` (schema 2). De uitzondering geldt alleen als alle onderstaande controles tegelijk slagen:

- package: exact `tar`;
- geïnstalleerde versie: exact `7.5.24`;
- severity: exact `high`;
- scope: exact `development/build`;
- auditnode: exact `node_modules/tar`;
- affected range uit npm audit: exact `<=8.0.1`;
- productionaudit: **0 vulnerabilities totaal** via `npm audit --omit=dev`;
- dependencyketen: exact de vastgelegde versies van electron-builder, app-builder-lib, @electron/rebuild, node-gyp en tar;
- advisoryset: exact de twintig hieronder genoemde GHSA-ID's, niet een subset;
- geldigheid: niet later dan 2026-12-19 23:59:59 UTC.

De gecontroleerde advisoryset is:

- `GHSA-25mm-r35j-6hgm`
- `GHSA-mhqm-9wj8-w7r4`
- `GHSA-jmj2-9c5q-vw73`
- `GHSA-hqgx-p3r3-2cfg`
- `GHSA-gvrf-jx37-rjv5`
- `GHSA-6wwr-g865-f46r`
- `GHSA-4pf9-5fpx-xmr6`
- `GHSA-3wwj-8j6r-q339`
- `GHSA-98v3-7xjr-fg83`
- `GHSA-wpwg-r92p-fjjh`
- `GHSA-rgjp-p5j7-w36x`
- `GHSA-qv2w-fc3h-pm27`
- `GHSA-p96f-8xj2-g85p`
- `GHSA-mpg7-vg3p-wc3m`
- `GHSA-ffhw-4r4q-5cwv`
- `GHSA-7c32-79xj-j3jp`
- `GHSA-72fp-85cc-g945`
- `GHSA-xm6h-2993-3ch9`
- `GHSA-9hmx-4f52-v64x`
- `GHSA-9239-v992-p74f`

## Risicobegrenzing

- `tar` staat niet in de production/runtime-dependencies van Grabbr.
- De productionaudit moet volledig nul blijven; de bestaande high/critical productiongate blijft daarnaast hard blokkeren.
- `npm ci` gebruikt uitsluitend de gereviewde lockfile. Bouw geen release met willekeurige of door derden aangeleverde archieven als buildinput.
- Development critical blijft altijd blokkeren.
- Development moderate blijft zichtbaar in het volledige auditrapport, de samenvatting en de CycloneDX-SBOM, maar is report-only; dit beleid kan de high-review niet accepteren.
- De volledige auditrapporten, reviewredenen, toolchainversie en lockfile-SHA-256 worden in `release-evidence/` bewaard.

## Automatische herbeoordeling

De gate blokkeert opnieuw bij:

1. het bereiken van de geldigheidsdatum;
2. iedere versieafwijking in electron-builder, app-builder-lib, @electron/rebuild, node-gyp of tar;
3. een gewijzigde advisoryset, severity, affected range of auditnode;
4. een productionaudit die niet exact nul is;
5. tar als runtime-dependency;
6. een wijziging waardoor onbetrouwbare archieven buildinput worden.

Bij herbeoordeling heeft een compatibele upstream-update naar tar 8.0.2 of nieuwer de voorkeur. Voer daarna minimaal `npm ci`, alle tests, `npm run check`, `npm run security:release` en de native packaged smoke-tests voor macOS arm64 en Windows x64 uit.
