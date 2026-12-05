# Technische basis Grabbr 1.0.0

| Component | Vastgelegd beleid |
| --- | --- |
| Node.js | Major 26 LTS, exact afgedwongen in helpers en CI |
| npm | Major 11; package manager metadata exact vastgelegd |
| Electron | Exact gepinde stabiele patch |
| electron-builder | Exact gepinde stabiele patch |
| Lockfile | Volledige lockfile v3, geverifieerd vóór tests/build/audit |
| Runtime security | Productionaudit totaal 0 |
| Build security | Critical blokkeert; high alleen met exacte, niet-verlopen, machineleesbare review |
| Evidence | Gescheiden audits, samenvatting, CycloneDX-SBOM, manifest en SHA-256 |
| Platforms | macOS arm64 en Windows x64 native gebouwd en gestart |

Er worden geen transitive-major overrides en geen `npm audit fix --force` gebruikt. Een builderupgrade wordt alleen geaccepteerd met een nieuwe lockfile, volledige audits, beide native builds en de shipped-artifactsmokes.

Projecten, instellingen en runtime-sentinel gebruiken duurzame atomische writes. Projectcontainers en renderer→main-IPC zijn begrensd en gevalideerd. De Prepare Release-workflow bewijst de actuele default-branchcommit vóór tagcreatie; de tagworkflow maakt uitsluitend een Draft Release.
