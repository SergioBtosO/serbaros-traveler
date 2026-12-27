// @ts-check
// ESLint de Traveler. Reglas de arquitectura en código (DR-03, DR-12, DR-13 de
// docs/architecture/hexagonal-architecture.md §9). Las reglas de imports entre capas
// (DR-01, 02, 04–11) y los ciclos (DR-09) viven en .dependency-cruiser.cjs. DR-16 (plantillas en
// línea) y DR-18 (textos fuera de los diccionarios) también están aquí.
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
 * (segunda opinión S01, M3). sessionStorage solo guarda el token de una invitación (TV2-021; 07, §5).
 */
const STORAGE_MESSAGE = {
  localStorage:
    'DR-13: localStorage solo en profile/infrastructure/{theme,language} y data-portability/infrastructure/legacy-storage.',
  sessionStorage:
    'DR-13: sessionStorage solo en access/infrastructure/session-invitation-token-store.ts.',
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
    'src/app/features/profile/infrastructure/language/**',
    'src/app/features/data-portability/infrastructure/legacy-storage/**',
  ],
  indexedDB: ['src/app/shared/infrastructure/**'],
  sessionStorage: ['src/app/features/access/infrastructure/session-invitation-token-store.ts'],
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

/**
 * DR-16: en los componentes propios, una plantilla de más de 30 líneas o unos estilos de más de 20 van
 * en su propio archivo (`templateUrl`, `styleUrl`). Se cuentan las líneas no vacías del literal. El código
 * copiado de Zard y los tests quedan fuera. Los `.html` siguen pasando DR-12 y las reglas de accesibilidad.
 */
const INLINE_LIMITS = { template: 30, styles: 20 };

/** Texto de un literal de cadena o de plantilla; `null` si no es literal (p. ej. una constante). */
function literalText(node) {
  if (node.type === 'TemplateLiteral') return node.quasis.map((q) => q.value.raw).join('${}');
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  return null;
}

const countLines = (text) => text.split('\n').filter((line) => line.trim()).length;

/**
 * DR-18 (ADR-028): lo que se lee en pantalla sale de un diccionario (`*.texts.ts`), que obliga a tener los
 * dos idiomas. La regla busca texto escrito en plantillas y en el código de presentación. Es una ayuda, no
 * una prueba: no ve una palabra suelta en minúscula ni un texto que llegue de otra capa.
 */
const TEXT_SOURCES = [
  'src/app/core/**/*.ts',
  'src/app/shared/ui/**/*.ts',
  'src/app/features/*/presentation/**/*.ts',
  'src/app/**/*.routes.ts',
];
/** Pantallas que aún no están traducidas (TV2-028, partes 2 y 3). La lista solo puede encoger. */
const TEXT_PENDING = [
  'src/app/features/access/presentation/access-choice-dialog.component.*{,/**}',
  'src/app/features/access/presentation/access.page.html{,/**}',
  'src/app/features/access/presentation/access.page.ts{,/**}',
  'src/app/features/access/presentation/access.store.ts{,/**}',
  'src/app/features/access/presentation/invite-dialog.component.*{,/**}',
  'src/app/features/agenda/presentation/**',
  'src/app/features/bookings/presentation/**',
  'src/app/features/data-portability/presentation/**',
  'src/app/features/finance/presentation/**',
  'src/app/features/notifications/presentation/**',
  'src/app/features/planning/presentation/**',
  'src/app/features/reporting/presentation/**',
  'src/app/features/trip-upload/presentation/**',
  'src/app/features/trips/presentation/**',
  'src/app/shared/ui/approval-gate-dialog.component.*{,/**}',
  'src/app/shared/ui/city-combobox/**',
  'src/app/shared/ui/date-range-picker/**',
  'src/app/shared/ui/expense-split-editor.component.*{,/**}',
  'src/app/shared/ui/lightbox/**',
  'src/app/shared/ui/receipt-preview-dialog.component.*{,/**}',
];
/** El nombre del producto no se traduce. */
const BRAND = /\b(Serbaros Developing Technology|Traveler|by Serbaros|Serbaros)\b/g;
const TEXT_ATTRIBUTES =
  /^(aria-(label|description|roledescription|valuetext)|alt|title|placeholder|label|heading|text|hint|message|description|(confirm|cancel|submit)Label|z(Title|Description|Placeholder|Label|Content|Tooltip))$/;
const TEXT_PROPERTIES = /^(label|title|heading|text|hint|message|description|placeholder)$/;

const hasWords = (text) => /\p{L}{2,}/u.test(text.replace(BRAND, '').replace(/&\w+;/g, ''));
/** Una frase o palabra para personas: signos o tildes del español, o mayúscula inicial y minúsculas. */
const looksWritten = (text) => {
  const clean = text.replace(BRAND, '');
  return (
    /[áéíóúñü¿¡«»…]/i.test(clean) ||
    /'de'/.test(clean) ||
    /^\s*\p{Lu}\p{Ll}+(\s+[\p{L}\d]|[.:,]?\s*$)/u.test(clean)
  );
};
const looseText = (text) =>
  `DR-18: «${text.trim().replace(/\s+/g, ' ').slice(0, 50)}» va en un diccionario *.texts.ts, en español y en inglés.`;

const travelerPlugin = {
  meta: { name: 'traveler' },
  rules: {
    'inline-template-size': {
      meta: {
        type: 'suggestion',
        schema: [
          {
            type: 'object',
            properties: { template: { type: 'integer' }, styles: { type: 'integer' } },
            additionalProperties: false,
          },
        ],
      },
      create(context) {
        const limits = { ...INLINE_LIMITS, ...context.options[0] };
        return {
          "Decorator > CallExpression[callee.name='Component'] > ObjectExpression > Property"(
            property,
          ) {
            const key = property.key.name ?? property.key.value;
            if (key !== 'template' && key !== 'styles') return;
            const parts =
              property.value.type === 'ArrayExpression'
                ? property.value.elements
                : [property.value];
            const texts = parts.map((part) => (part ? literalText(part) : null));
            if (texts.some((text) => text === null)) return;
            const lines = texts.reduce((sum, text) => sum + countLines(text), 0);
            const max = limits[key];
            if (lines <= max) return;
            const target = key === 'template' ? 'un .html con templateUrl' : 'un .css con styleUrl';
            context.report({
              node: property,
              message: `DR-16: ${key} en línea de ${lines} líneas (máximo ${max}); muévelo a ${target}.`,
            });
          },
        };
      },
    },
    'no-loose-text': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const report = (node, text) => context.report({ node, message: looseText(text) });
        if (context.filename.endsWith('.html')) {
          return {
            Text: (node) => hasWords(node.value) && report(node, node.value),
            TextAttribute: (node) =>
              TEXT_ATTRIBUTES.test(node.name) && hasWords(node.value) && report(node, node.value),
            LiteralPrimitive: (node) =>
              typeof node.value === 'string' &&
              looksWritten(node.value) &&
              report(node, node.value),
            TemplateLiteralElement: (node) => looksWritten(node.text) && report(node, node.text),
            Interpolation: (node) => {
              const written = (node.strings ?? []).find(hasWords);
              if (written) report(node, written);
            },
          };
        }
        const forDevelopers = (call) =>
          call.type === 'CallExpression' && call.callee.object?.name === 'console';
        const check = (node) => {
          const text = literalText(node);
          if (text === null) return;
          const { parent } = node;
          if (forDevelopers(parent)) return;
          // Un formato fijo en un idioma: `new Intl.NumberFormat('es-ES')`, `toLocaleString('es')`.
          if (/^(New|Call)Expression$/.test(parent.type) && /^(es|en)(-[A-Z]{2})?$/.test(text))
            return context.report({
              node,
              message: `DR-18: el formato «${text}» sale de activeLocale() (shared/i18n/language.ts).`,
            });
          if (/^(Import|Export)/.test(parent.type) || parent.type === 'TSLiteralType') return;
          if (parent.type === 'NewExpression' && /Error$|^InjectionToken$/.test(parent.callee.name))
            return;
          if (parent.type === 'Property') {
            if (parent.key === node) return;
            const key = parent.key.name ?? parent.key.value;
            // Las plantillas en línea se revisan como plantillas.
            if (key === 'template' || key === 'styles') return;
            if (TEXT_PROPERTIES.test(key) && /^\p{Lu}\p{Ll}/u.test(text.replace(BRAND, '').trim()))
              return report(node, text);
          }
          if (looksWritten(text)) report(node, text);
        };
        return { Literal: check, TemplateLiteral: check };
      },
    },
  },
};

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
    plugins: { traveler: travelerPlugin },
    rules: {
      'traveler/inline-template-size': ['error', INLINE_LIMITS],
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
  { files: TEXT_SOURCES, rules: { 'traveler/no-loose-text': 'error' } },
  // DR-13: cada adaptador autorizado solo libera su propia global.
  { files: STORAGE_ALLOWED.localStorage, rules: storageRules(['localStorage']) },
  { files: STORAGE_ALLOWED.indexedDB, rules: storageRules(['indexedDB']) },
  { files: STORAGE_ALLOWED.sessionStorage, rules: storageRules(['sessionStorage']) },
  // Los tests (jsdom y E2E) pueden preparar el almacenamiento para probar los adaptadores.
  { files: ['src/app/**/*.spec.ts', 'e2e/**/*.ts'], rules: storageRules(STORAGE_NAMES) },
  // DR-16 no aplica a los componentes de prueba de los tests.
  { files: ['src/app/**/*.spec.ts'], rules: { 'traveler/inline-template-size': 'off' } },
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
      // DR-16: el código de Zard se actualiza con la CLI y conserva sus plantillas en línea.
      'traveler/inline-template-size': 'off',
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
    files: ['src/app/**/*.html'],
    plugins: { traveler: travelerPlugin },
    rules: { 'traveler/no-loose-text': 'error' },
  },
  // DR-18 no aplica a los diccionarios, los tests ni el código de Zard.
  {
    files: [
      'src/app/**/*.texts.ts',
      'src/app/**/*.spec.ts',
      'src/app/**/*.spec.ts/**/*.html',
      'src/app/**/testing/**',
      ...ZARD_VENDORED,
      ...TEXT_PENDING,
    ],
    plugins: { traveler: travelerPlugin },
    rules: { 'traveler/no-loose-text': 'off' },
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
