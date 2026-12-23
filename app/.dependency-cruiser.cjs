/**
 * Reglas de dependencias de Traveler (TVA-004). Implementan DR-01, 02, 04–11 y 15 de
 * docs/architecture/hexagonal-architecture.md §9. DR-03, DR-12 y DR-13 están en eslint.config.js;
 * DR-14 en la CI (legacy/SHA256SUMS).
 * Ejecutar: npm run arch. Autoprueba con infracciones sembradas: npm run arch:selftest.
 */
const F = '^src/app/features/([^/]+)/';
const CORE_LAYERS = '^src/app/(features/[^/]+|shared/kernel)/(domain|application)/';
const ZARD = '^src/app/shared/(components|core|utils|services|blocks)/';
/** Shell: lo que no es feature ni shared (core/ y los archivos de src/app/). */
const SHELL = '^src/app/(core/|[^/]+\\.ts$)';
/**
 * Paquetes npm o módulos de Node que domain y application pueden importar (DR-02). Vacía en S01:
 * añadir uno (por ejemplo una librería decimal para Money, ADR-018) exige un ADR.
 */
const NUCLEO_NPM_PERMITIDO = [];
const FRAMEWORKS =
  'node_modules/(@angular|rxjs|dexie|d3[^/]*|topojson[^/]*|maplibre-gl|ng-mapcn|zod|@ng-icons|@angular/cdk)/';
const MAP_ENGINES = 'node_modules/(d3[^/]*|topojson[^/]*|maplibre-gl|ng-mapcn)/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'DR-01-domain-solo-su-domain',
      comment: 'features/*/domain solo importa su propio domain y shared/kernel/domain.',
      severity: 'error',
      from: { path: `${F}domain/`, pathNot: '\\.spec\\.ts$' },
      to: {
        path: '^src/',
        pathNot: ['^src/app/features/$1/domain/', '^src/app/shared/kernel/domain/'],
      },
    },
    {
      name: 'DR-01b-kernel-domain-solo-kernel-domain',
      comment: 'shared/kernel/domain solo importa shared/kernel/domain.',
      severity: 'error',
      from: { path: '^src/app/shared/kernel/domain/', pathNot: '\\.spec\\.ts$' },
      to: { path: '^src/', pathNot: '^src/app/shared/kernel/domain/' },
    },
    {
      name: 'DR-02-nucleo-sin-frameworks',
      comment:
        'domain y application no importan Angular, RxJS, Dexie, D3/TopoJSON, MapLibre, Zard, zod ni legacy.',
      severity: 'error',
      from: { path: CORE_LAYERS },
      to: { path: [FRAMEWORKS, ZARD, '^legacy/'] },
    },
    {
      name: 'DR-02b-nucleo-npm-en-lista-blanca',
      comment:
        'domain y application solo importan paquetes npm o módulos de Node de NUCLEO_NPM_PERMITIDO.',
      severity: 'error',
      from: { path: CORE_LAYERS, pathNot: '\\.spec\\.ts$' },
      to: {
        dependencyTypes: [
          'npm',
          'npm-dev',
          'npm-optional',
          'npm-peer',
          'npm-bundled',
          'npm-no-pkg',
          'npm-unknown',
          'core',
        ],
        ...(NUCLEO_NPM_PERMITIDO.length ? { pathNot: NUCLEO_NPM_PERMITIDO } : {}),
      },
    },
    {
      name: 'DR-04-application-sin-adaptadores-ni-ui',
      severity: 'error',
      from: { path: CORE_LAYERS.replace('(domain|application)', 'application') },
      to: { path: '/(infrastructure|presentation)/' },
    },
    {
      name: 'DR-04b-application-solo-su-nucleo-y-kernel',
      comment:
        'features/*/application solo importa su domain, su application y shared/kernel/(domain|application). Segunda opinión S02, M4.',
      severity: 'error',
      from: { path: `${F}application/`, pathNot: '\\.spec\\.ts$' },
      to: {
        path: '^src/',
        pathNot: [
          '^src/app/features/$1/(domain|application)/',
          '^src/app/shared/kernel/(domain|application)/',
        ],
      },
    },
    {
      name: 'DR-04c-kernel-application-solo-kernel',
      comment:
        'shared/kernel/application solo importa shared/kernel/(domain|application). Segunda opinión S02, M4.',
      severity: 'error',
      from: { path: '^src/app/shared/kernel/application/', pathNot: '\\.spec\\.ts$' },
      to: { path: '^src/', pathNot: '^src/app/shared/kernel/(domain|application)/' },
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
      to: {
        path: '^src/app/features/',
        pathNot: ['^src/app/features/$1/', '^src/app/features/[^/]+/public-api\\.ts$'],
      },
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
      name: 'DR-08c-shared-sin-core',
      comment: 'shared/** no importa core/** (el shell consume shared, no al revés).',
      severity: 'error',
      from: { path: '^src/app/shared/' },
      to: { path: '^src/app/core/' },
    },
    {
      name: 'DR-09-sin-ciclos',
      comment:
        'Sin ciclos en el código propio. El código de Zard (ZARD) queda fuera: es de terceros, no se edita y alert-dialog trae un ciclo interno ref ↔ contenedor (S02).',
      severity: 'error',
      from: { pathNot: ZARD },
      to: { circular: true },
    },
    {
      name: 'DR-10-adaptadores-solo-en-composicion',
      comment:
        'Los adaptadores (infrastructure) solo se referencian desde infrastructure, *.providers.ts o app.config.ts.',
      severity: 'error',
      from: {
        pathNot: [
          '/infrastructure/',
          '\\.providers\\.ts$',
          '^src/app/app\\.config\\.ts$',
          '\\.spec\\.ts$',
        ],
      },
      to: { path: '^src/app/(features/[^/]+|shared)/infrastructure/' },
    },
    {
      name: 'DR-11-motor-de-mapa-encapsulado',
      comment:
        'D3/TopoJSON (y MapLibre/ng-mapcn, prohibidos en V1) solo en planning/presentation/map y reporting/infrastructure/map-image.',
      severity: 'error',
      from: {
        pathNot: [
          '^src/app/features/planning/presentation/map/',
          '^src/app/features/reporting/infrastructure/map-image/',
        ],
      },
      to: { path: MAP_ENGINES },
    },
    {
      name: 'DR-12b-sin-servicio-alert-dialog-de-zard',
      comment:
        'El servicio y el contenedor de alert-dialog y de dialog de Zard pintan contenido con [innerHTML]: solo los usa su propio componente. Las confirmaciones van por shared/ui/confirm-dialog (D-21) y los modales por <z-dialog> declarativo (S03). Segunda opinión S02, M1.',
      severity: 'error',
      from: { pathNot: '^src/app/shared/components/(alert-dialog|dialog)/' },
      to: {
        path: [
          '^src/app/shared/components/alert-dialog/(alert-dialog[.]service|alert-dialog-container[.]component)[.]ts$',
          // dialog (S03, M02): mismo problema con zContent; solo se usa <z-dialog> declarativo.
          '^src/app/shared/components/dialog/(dialog[.]service|dialog-container[.]component)[.]ts$',
        ],
      },
    },
    {
      name: 'DR-13b-dexie-solo-en-su-sitio',
      comment:
        'Dexie solo se importa en shared/infrastructure/db (esquema TravelerDb) y en features/<x>/infrastructure/dexie (repositorios). Segunda opinión S01, M3.',
      severity: 'error',
      from: {
        pathNot: [
          '^src/app/shared/infrastructure/db/',
          '^src/app/features/[^/]+/infrastructure/dexie/',
        ],
      },
      to: { path: 'node_modules/dexie/' },
    },
    {
      name: 'DR-13c-dexie-solo-tabla-de-su-feature',
      comment:
        'Cada feature solo importa su interfaz <feature>-tables.ts en shared/infrastructure/db, nunca TravelerDb ni tablas ajenas desde infrastructure/, providers o cualquier otro archivo de la feature (m11, M1).',
      severity: 'error',
      from: { path: F, pathNot: '\\.spec\\.ts$' },
      to: {
        path: '^src/app/shared/infrastructure/db/',
        pathNot: '^src/app/shared/infrastructure/db/$1-tables\\.ts$',
      },
    },
    {
      name: 'DR-17-api-solo-en-adaptadores-http',
      comment:
        'La API de la cuenta solo se conoce en features/*/infrastructure/http/ y en los *.providers.ts que la componen (TV2-011). Ni la interfaz, ni los casos de uso, ni los adaptadores del dispositivo la importan.',
      severity: 'error',
      from: {
        pathNot: [
          '^src/app/shared/infrastructure/http/',
          '^src/app/features/[^/]+/infrastructure/http/',
          '\\.providers\\.ts$',
          '\\.spec\\.ts$',
        ],
      },
      to: {
        path: '^src/app/(shared|features/[^/]+)/infrastructure/http/',
      },
    },
    {
      name: 'DR-15a-shell-solo-entradas-de-feature',
      comment:
        'El shell (core/ y src/app/*.ts) solo importa de cada feature public-api.ts, ui.ts, <x>.providers.ts y <x>.routes.ts.',
      severity: 'error',
      // Los *.spec.ts del shell componen features con sus dobles de testing/.
      from: { path: SHELL, pathNot: '\\.spec\\.ts$' },
      to: {
        path: '^src/app/features/',
        pathNot: '^src/app/features/[^/]+/(public-api|ui|[^/]+\\.providers|[^/]+\\.routes)\\.ts$',
      },
    },
    {
      name: 'DR-15b-ui-solo-su-presentation',
      comment: 'features/<x>/ui.ts expone al shell solo piezas de su propia presentation.',
      severity: 'error',
      from: { path: `${F}ui\\.ts$` },
      to: { path: '^src/', pathNot: '^src/app/features/$1/presentation/' },
    },
    {
      name: 'DR-15c-shell-sin-dexie',
      severity: 'error',
      from: { path: SHELL },
      to: { path: 'node_modules/dexie/' },
    },
    {
      name: 'DR-15d-features-sin-core',
      comment:
        'Las features no importan core/ (el shell importa de las features por public-api/ui). Segunda opinión S02, M4.',
      severity: 'error',
      from: { path: '^src/app/features/' },
      to: { path: '^src/app/core/' },
    },
    {
      name: 'testing-fuera-de-produccion',
      comment:
        'Los dobles de testing/ solo se importan desde *.spec.ts u otros archivos de testing/.',
      severity: 'error',
      from: { pathNot: ['\\.spec\\.ts$', '/testing/'] },
      to: { path: '/testing/' },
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
    // Anclado a la raíz de app/: sin `^`, `dist/` también excluía los paquetes cuyo punto de entrada
    // está en su `dist/` (d3-geo 3.1.2 → dist/d3-geo.mjs) y DR-11 no veía esas importaciones (S04).
    exclude: { path: ['^\\.angular/', '^dist/'] },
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
