/**
 * Reglas de dependencias de Traveler (TVA-004). Implementan DR-01, 02, 04–11 de
 * docs/architecture/hexagonal-architecture.md §9. DR-03, DR-12 y DR-13 están en eslint.config.js;
 * DR-14 en la CI (legacy/SHA256SUMS).
 * Ejecutar: npm run arch
 */
const F = '^src/app/features/([^/]+)/';
const CORE_LAYERS = '^src/app/(features/[^/]+|shared/kernel)/(domain|application)/';
const ZARD = '^src/app/shared/(components|core|utils)/';
const FRAMEWORKS = 'node_modules/(@angular|rxjs|dexie|d3[^/]*|topojson[^/]*|maplibre-gl|ng-mapcn|zod|@ng-icons|@angular/cdk)/';
const MAP_ENGINES = 'node_modules/(d3[^/]*|topojson[^/]*|maplibre-gl|ng-mapcn)/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'DR-01-domain-solo-su-domain',
      comment: 'features/*/domain solo importa su propio domain y shared/kernel/domain.',
      severity: 'error',
      from: { path: `${F}domain/` },
      to: { path: '^src/', pathNot: ['^src/app/features/$1/domain/', '^src/app/shared/kernel/domain/'] },
    },
    {
      name: 'DR-02-nucleo-sin-frameworks',
      comment: 'domain y application no importan Angular, RxJS, Dexie, D3/TopoJSON, MapLibre, Zard, zod ni legacy.',
      severity: 'error',
      from: { path: CORE_LAYERS },
      to: { path: [FRAMEWORKS, ZARD, '^legacy/'] },
    },
    {
      name: 'DR-04-application-sin-adaptadores-ni-ui',
      severity: 'error',
      from: { path: CORE_LAYERS.replace('(domain|application)', 'application') },
      to: { path: '/(infrastructure|presentation)/' },
    },
    {
      name: 'DR-05-presentation-sin-infrastructure',
      severity: 'error',
      from: { path: '/presentation/' },
      to: { path: ['/infrastructure/', 'node_modules/dexie/'] },
    },
    {
      name: 'DR-06-infrastructure-sin-presentation',
      severity: 'error',
      from: { path: '/infrastructure/' },
      to: { path: '/presentation/' },
    },
    {
      name: 'DR-07a-entre-features-solo-public-api',
      comment: 'Entre features solo se importa features/<x>/public-api.ts.',
      severity: 'error',
      from: { path: F },
      to: { path: '^src/app/features/', pathNot: ['^src/app/features/$1/', '^src/app/features/[^/]+/public-api\\.ts$'] },
    },
    {
      name: 'DR-07b-public-api-solo-desde-infra-o-composicion',
      comment: 'La public-api de otra feature solo se usa desde infrastructure o *.providers.ts.',
      severity: 'error',
      from: { path: `${F}(domain|application|presentation)/` },
      to: { path: '^src/app/features/', pathNot: '^src/app/features/$1/' },
    },
    {
      name: 'DR-08a-shared-sin-features',
      severity: 'error',
      from: { path: '^src/app/shared/' },
      to: { path: '^src/app/features/' },
    },
    {
      name: 'DR-08b-kernel-sin-angular-ni-dexie',
      severity: 'error',
      from: { path: '^src/app/shared/kernel/' },
      to: { path: ['node_modules/(@angular|dexie)/', ZARD] },
    },
    {
      name: 'DR-09-sin-ciclos',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'DR-10-adaptadores-solo-en-composicion',
      comment: 'Los adaptadores (infrastructure) solo se referencian desde infrastructure, *.providers.ts o app.config.ts.',
      severity: 'error',
      from: { pathNot: ['/infrastructure/', '\\.providers\\.ts$', '^src/app/app\\.config\\.ts$', '\\.spec\\.ts$'] },
      to: { path: '^src/app/(features/[^/]+|shared)/infrastructure/' },
    },
    {
      name: 'DR-11-motor-de-mapa-encapsulado',
      comment: 'D3/TopoJSON (y MapLibre/ng-mapcn, prohibidos en V1) solo en planning/presentation/map y reporting/infrastructure/map-image.',
      severity: 'error',
      from: { pathNot: ['^src/app/features/planning/presentation/map/', '^src/app/features/reporting/infrastructure/map-image/'] },
      to: { path: MAP_ENGINES },
    },
    {
      name: 'no-resolubles',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: ['\\.angular/', 'dist/'] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
