// @ts-check
// ESLint de Traveler. Reglas de arquitectura en código (DR-03, DR-12, DR-13 de
// docs/architecture/hexagonal-architecture.md §9). Las reglas de imports entre capas
// (DR-01, 02, 04–11) y los ciclos (DR-09) viven en .dependency-cruiser.cjs.
const eslint = require('@eslint/js');
const { defineConfig, globalIgnores } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

/** Código copiado por zard-cli: no se reescribe (se actualiza con la CLI). No se le aplican las reglas de estilo ni de selectores; sí las de seguridad, las recomendadas y las de accesibilidad. */
const ZARD_VENDORED = [
  'src/app/shared/components/**',
  'src/app/shared/core/**',
  'src/app/shared/utils/**',
  'src/app/shared/services/**',
  'src/app/shared/blocks/**',
];

const CORE = ['src/app/**/domain/**/*.ts', 'src/app/**/application/**/*.ts'];

/** DR-12: APIs que inyectan HTML sin saneamiento (ADR-016). */
const UNSAFE_HTML = [
  {
    selector: 'AssignmentExpression > MemberExpression[property.name=/^(innerHTML|outerHTML)$/]',
    message: 'DR-12: prohibido asignar innerHTML/outerHTML (ADR-016).',
  },
  {
    selector:
      'AssignmentExpression > MemberExpression[computed=true][property.value=/^(innerHTML|outerHTML)$/]',
    message: 'DR-12: prohibido asignar innerHTML/outerHTML (ADR-016).',
  },
  {
    selector:
      'CallExpression[callee.property.name=/^(setProperty|setAttribute)$/] > Literal.arguments[value=/^(innerhtml|outerhtml|srcdoc)$/i]',
    message:
      'DR-12: prohibido escribir innerHTML/outerHTML/srcdoc con setProperty o setAttribute (ADR-016).',
  },
  {
    selector:
      "CallExpression[callee.object.name='Object'][callee.property.name='assign'] Property[key.name=/^(innerHTML|outerHTML)$/]",
    message: 'DR-12: prohibido asignar innerHTML/outerHTML con Object.assign (ADR-016).',
  },
  {
    selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
    message: 'DR-12: prohibido insertAdjacentHTML (ADR-016).',
  },
  {
    selector:
      "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]",
    message: 'DR-12: prohibido document.write (ADR-016).',
  },
  {
    selector: 'CallExpression[callee.property.name=/^bypassSecurityTrust/]',
    message: 'DR-12: prohibido bypassSecurityTrust* (ADR-016).',
  },
];

/**
 * DR-13: almacenamiento del navegador solo en los adaptadores autorizados, separado por global
 * (segunda opinión S01, M3). sessionStorage no se usa en ningún sitio.
 */
const STORAGE_MESSAGE = {
  localStorage:
    'DR-13: localStorage solo en profile/infrastructure/theme y data-portability/infrastructure/legacy-storage.',
  sessionStorage: 'DR-13: sessionStorage no se usa en Traveler.',
  indexedDB: 'DR-13: indexedDB solo en shared/infrastructure.',
};
const STORAGE_NAMES = Object.keys(STORAGE_MESSAGE);
/** Reglas de almacenamiento que siguen prohibidas, salvo las globales de `allowed`. */
function storageRules(allowed = []) {
  const names = STORAGE_NAMES.filter((name) => !allowed.includes(name));
  // En flat config, una regla con solo la severidad conserva las opciones anteriores: hay que apagarla.
  if (names.length === 0)
    return { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' };
  return {
    'no-restricted-globals': [
      'error',
      ...names.map((name) => ({ name, message: STORAGE_MESSAGE[name] })),
    ],
    'no-restricted-properties': [
      'error',
      ...['window', 'globalThis', 'self'].flatMap((object) =>
        names.map((property) => ({ object, property, message: STORAGE_MESSAGE[property] })),
      ),
    ],
  };
}
const STORAGE_ALLOWED = {
  localStorage: [
    'src/app/features/profile/infrastructure/theme/**',
    'src/app/features/data-portability/infrastructure/legacy-storage/**',
  ],
  indexedDB: ['src/app/shared/infrastructure/**'],
};

/**
 * DR-12: el servicio de alert-dialog de Zard pinta la descripción con [innerHTML]. Solo se usa la
 * variante declarativa, envuelta en tr-confirm-dialog (shared/ui, D-21).
 */
const ZARD_ALERT_SERVICE = {
  importNames: ['ZardAlertDialogService', 'ZardAlertDialogContainerComponent'],
  message:
    'DR-12: usa tr-confirm-dialog de shared/ui; el servicio de Zard pinta la descripción con [innerHTML].',
};

/** DR-12: lo mismo para dialog (S03, M02): el servicio y su contenedor pintan `zContent` con [innerHTML]. */
const ZARD_DIALOG_SERVICE = {
  importNames: ['ZardDialogService', 'ZardDialogContainerComponent'],
  message:
    'DR-12: usa la variante declarativa <z-dialog> (ZardDialogImports); el servicio de Zard pinta el contenido con [innerHTML].',
};

/** DR-03: el núcleo no usa reloj, azar ni temporizadores del sistema (ADR-019). */
const CORE_PROPERTIES = [
  { object: 'Date', property: 'now', message: 'DR-03: el tiempo viene de Clock (ADR-019).' },
  {
    object: 'Math',
    property: 'random',
    message: 'DR-03: los IDs y el azar vienen de IdGenerator (ADR-019).',
  },
];

module.exports = defineConfig([
  globalIgnores([
    'dist/**',
    '.angular/**',
    'node_modules/**',
    'planning/**',
    'legacy/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
  ]),
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: ['tr', 'app'], style: 'camelCase' },
      ],
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: ['tr', 'app'], style: 'kebab-case' },
      ],
      'no-restricted-syntax': ['error', ...UNSAFE_HTML],
      'no-restricted-imports': [
        'error',
        {
          // Cualquier forma de llegar al barril de alert-dialog: alias, ruta relativa o /index
          // (segunda opinión S02, M1). Los archivos del servicio y del contenedor los vigila DR-12b.
          patterns: [
            { regex: 'shared/components/alert-dialog(/index)?$', ...ZARD_ALERT_SERVICE },
            // Igual con dialog (S03, M02): solo la variante declarativa z-dialog (ZardDialogImports).
            { regex: 'shared/components/dialog(/index)?$', ...ZARD_DIALOG_SERVICE },
          ],
        },
      ],
      ...storageRules(),
    },
  },
  // DR-13: cada adaptador autorizado solo libera su propia global.
  { files: STORAGE_ALLOWED.localStorage, rules: storageRules(['localStorage']) },
  { files: STORAGE_ALLOWED.indexedDB, rules: storageRules(['indexedDB']) },
  // Los tests (jsdom y E2E) pueden preparar el almacenamiento para probar los adaptadores.
  { files: ['src/app/**/*.spec.ts', 'e2e/**/*.ts'], rules: storageRules(STORAGE_NAMES) },
  {
    // DR-02/DR-03: domain y application son TypeScript puro, sin globales del navegador ni reloj del sistema.
    files: CORE,
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'window',
          'document',
          'localStorage',
          'sessionStorage',
          'indexedDB',
          'fetch',
          'crypto',
          'navigator',
          'globalThis',
          'self',
          'location',
          'XMLHttpRequest',
          'performance',
          'setTimeout',
          'setInterval',
        ].map((name) => ({
          name,
          message:
            'DR-03: domain/application no usan globales del navegador; usa un puerto de salida.',
        })),
      ],
      'no-restricted-properties': ['error', ...CORE_PROPERTIES],
      'no-restricted-syntax': [
        'error',
        ...UNSAFE_HTML,
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'DR-03: el tiempo viene de Clock (ADR-019).',
        },
        {
          selector: "CallExpression[callee.name='Date']",
          message: 'DR-03: el tiempo viene de Clock (ADR-019).',
        },
      ],
    },
  },
  {
    files: ZARD_VENDORED.map((g) => `${g}/*.ts`),
    rules: {
      '@angular-eslint/directive-selector': 'off',
      '@angular-eslint/component-selector': 'off',
      '@angular-eslint/no-output-native': 'off',
      '@angular-eslint/no-input-rename': 'off',
      '@angular-eslint/no-output-rename': 'off',
      'no-restricted-imports': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      '@typescript-eslint/consistent-indexed-object-style': 'off',
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/no-inferrable-types': 'off',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/class-literal-property-style': 'off',
      'no-useless-escape': 'off',
    },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      // DR-12 en plantillas: sin [innerHTML]/[outerHTML] ni srcdoc. Sin distinguir mayúsculas,
      // porque Angular remapea [innerHtml] a innerHTML (segunda opinión S01, M1).
      'no-restricted-syntax': [
        'error',
        {
          selector: 'BoundAttribute[name=/^(innerhtml|outerhtml|srcdoc)$/i]',
          message: 'DR-12: prohibido [innerHTML]/[outerHTML]/[srcdoc] en plantillas (ADR-016).',
        },
        {
          selector: 'TextAttribute[name=/^srcdoc$/i]',
          message: 'DR-12: prohibido srcdoc en plantillas (ADR-016).',
        },
      ],
    },
  },
  {
    // DR-12, excepción con justificación (hexagonal-architecture §9): el contenedor del servicio de
    // alert-dialog de Zard usa [innerHTML] para la descripción. Es código de terceros que no se edita,
    // Angular sanea ese binding y el servicio está prohibido por no-restricted-imports (ZARD_ALERT_SERVICE).
    // Lo mismo para el contenedor del servicio de dialog (S03), prohibido por ZARD_DIALOG_SERVICE y DR-12b.
    files: [
      'src/app/shared/components/alert-dialog/alert-dialog-container.component.ts/**/*.html',
      'src/app/shared/components/dialog/dialog-container.component.ts/**/*.html',
    ],
    rules: { 'no-restricted-syntax': 'off' },
  },
]);
