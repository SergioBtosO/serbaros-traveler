# ADR-021: Versiones fijadas del stack V1

- **Estado:** Aceptado en S01 (25-nov-2026). Es una decisión técnica: se informa al PO al cerrar el sprint. Desarrolla ADR-002 (Angular 22, D-09) y ADR-003 (Tailwind v4).
- **Historias:** TV1-009, TV1-010, TV1-011, TV1-014, TVA-004.

> Desde ADR-022, todos los archivos que cita este ADR (`package.json`, `.npmrc`, `.nvmrc`, `package-lock.json`, `components.json`, `src/...`) están en `app/`.

## Contexto
ADR-002 pide fijar en S01, con lockfile, las versiones exactas de Angular 22.x, Node, Zard, Tailwind v4 y el gestor de paquetes. La segunda opinión de S00 (#3) pide además verificar en real la compatibilidad con zard-cli, sus dependencias transitivas, la licencia OFL de las fuentes y la CSP.

## Decisión

### Entorno
| Pieza | Versión | Dónde se fija |
|---|---|---|
| Node.js | 24 (verificado con 24.22.3) | `.nvmrc`, `engines` (`>=24.11.0 <25`), CI con `node-version-file` |
| npm | 11 (verificado con 11.19.1) | `packageManager: npm@11.19.1`, `engines` |
| Versiones exactas | Sí | `.npmrc` (`save-exact=true`, `engine-strict=true`) y `package-lock.json` |

### Dependencias de ejecución
| Paquete | Versión | Origen |
|---|---|---|
| `@angular/*` (core, common, compiler, forms, platform-browser, router, service-worker) | 22.3.0 | `ng new` (D-09) y S07 (`TV1-038a`, `ADR-008`) |
| `@angular/cdk` | 22.3.0 | zard-cli init |
| `rxjs` · `tslib` | 7.8.2 · 2.9.1 | `ng new` |
| `@ng-icons/core` · `@ng-icons/lucide` | 36.1.0 | zard-cli init (informe 04 §5) |
| `class-variance-authority` · `clsx` · `tailwind-merge` | 0.7.1 · 2.1.1 · 3.7.1 | zard-cli init |
| `dexie` | 4.4.7 | S02: IndexedDB tras repositorios (ADR-009). Apache-2.0. Publicada el 19-oct-2026 (más de 14 días) |
| `@fontsource-variable/inter` · `/rubik` | 5.3.0 · 5.3.0 | Informe 04 §5. Licencia **OFL-1.1** verificada en su `package.json` y `LICENSE` |

### Herramientas de desarrollo
| Paquete | Versión | Uso |
|---|---|---|
| `@angular/cli` · `@angular/build` · `@angular/compiler-cli` | 22.3.0 | Build (esbuild/Vite) |
| `typescript` | 6.0.3 | `strict`, `strictTemplates`, `typeCheckHostBindings` |
| `tailwindcss` · `@tailwindcss/postcss` · `postcss` · `tailwindcss-animate` | 4.3.5 · 4.3.5 · 8.5.33 · 1.0.7 | Tailwind v4 por PostCSS (`.postcssrc.json`) |
| `vitest` · `jsdom` | 5.1.2 · 31.0.1 | Tests unitarios, de contrato y de componentes (`@angular/build:unit-test`) |
| `@playwright/test` | 1.65.1 | E2E (Chromium escritorio y móvil) |
| `fake-indexeddb` | 6.2.8 | S02: tests de contrato de los repositorios Dexie sin navegador. Apache-2.0 |
| `eslint` · `angular-eslint` · `typescript-eslint` · `@eslint/js` | 10.15.0 · 22.8.0 · 8.72.2 · 10.0.1 | Lint y reglas DR-03, DR-12, DR-13 |
| `dependency-cruiser` | 18.9.0 | Reglas DR-01, 02, 04–11 y ciclos |
| `prettier` | 3.10.1 | Formato |

### Zard UI
- **zard-cli 1.13.1**, `init` en modo Angular Application, base `neutral`, sin RTL. Se invoca siempre con versión fija (`npx zard-cli@1.13.1 …`), no con `@latest`.
- Alias por defecto de la CLI (`components.json`): el código de Zard se copia a `src/app/shared/components`, `shared/core` y `shared/utils`. Es código de terceros: no se edita a mano, se actualiza con la CLI. ESLint no le aplica las reglas de estilo ni de selectores; sí las de seguridad (DR-12), las recomendadas y las de accesibilidad de plantillas.
- Set mínimo de S01: `button sidebar dropdown tabs`. La CLI instaló también las transitivas `tooltip`, `skeleton` y `separator`, lo que confirma el informe 03 §5.
- S02 añade `card input alert-dialog badge avatar empty`; la CLI trajo también `input-group`. No añadió dependencias npm. Del `alert-dialog` solo se usa la variante declarativa: el servicio pinta la descripción con `[innerHTML]` (DR-12) y ESLint prohíbe importarlo.
- No se instalan `dark-mode` (D-11) ni `map` (ADR-004 / D-10).
- El `z-sidebar-provider` se usa con `[zDefaultOpen]="true"`, que desactiva la cookie `sidebar_state` que Zard escribe por defecto (verificado por E2E: no hay cookies).

### Ajustes al scaffold
- Se descarta `noUncheckedIndexedAccess`: el código copiado de Zard no compila con esa opción, y ese código no se modifica.
- En producción, `optimization.styles.inlineCritical` queda desactivado: el CSS crítico incrustado añade un `<style>` y un `<script>` en línea que la CSP bloquea (ver ADR-016).
- Presupuesto inicial: 473,6 kB sin comprimir (116,5 kB transferidos), por debajo del aviso de 500 kB.
  - Con el proyecto en la raíz eran 536,6 kB, porque Tailwind generaba también las clases de `legacy/` y `docs/` (ADR-022).
  - El JavaScript (unos 412 kB) se debe sobre todo al overlay de CDK y al sidebar.
  - Se revisa en S07 (calidad y rendimiento).

### Lockfile
- El `package-lock.json` de referencia se genera con **npm de Linux** (el de la CI). npm resuelve distinto en Windows las dependencias `@emnapi/*` de los paquetes opcionales wasm (`@tailwindcss/oxide-wasm32-wasi`, que las incluye como `bundleDependencies`), y `npm ci` en Linux rechaza un lockfile generado en Windows. Al revés no pasa: Windows acepta con `npm ci` el lockfile de Linux sin modificarlo (verificado).
- En el día a día, en Windows se instala con **`npm ci`**, no con `npm install`.
- Para añadir o actualizar dependencias: `npm install <paquete>` en Windows para probar y, antes del commit, regenerar el lockfile con npm de Linux (WSL o contenedor `node:24`): `npm install --package-lock-only`. La CI falla si el lockfile no es válido en Linux.

## Alternativas
1. Rangos `^`/`~`: impiden builds reproducibles, como ya advertía el informe 04.
2. pnpm: no está instalado en el entorno y npm 11 cubre lo necesario (lockfile y `save-exact`).
3. Karma/Jasmine: Angular 22 genera Vitest por defecto y es más rápido. Los dobles en memoria hacen innecesario TestBed fuera de presentation.

## Consecuencias
- (+) Builds reproducibles. Las actualizaciones son PR explícitos (Renovate/Dependabot con `minimumReleaseAge` de 14 días, pendiente en S07 según el informe 04 §5).
- (−) Hay que actualizar Zard con la CLI y revisar el diff, porque su código vive en el repo.

## Requiere aprobación del PO
**No** (decisión técnica). Se informa al cerrar S01.
