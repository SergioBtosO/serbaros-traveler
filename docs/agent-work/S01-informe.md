# Sprint 1: informe de cierre técnico

> Fundaciones Angular, Zard UI y arquitectura ejecutable. Rama `feature/S01-fundaciones`, 25-nov-2026.
> Estado: **segunda opinión hecha** (aprobar con cambios, sin bloqueantes). Los cambios previos a la fusión están aplicados: ver `docs/second-reviews/S01/`. Falta la aprobación del PO para fusionar.

## 1. Estado por historia

| ID | Historia | Estado | Evidencia |
|---|---|---|---|
| TV1-009 | Scaffold Angular CLI + TypeScript strict | Hecho | Angular 22.3.0, Node 24, npm 11; `strict`, `strictTemplates`, `typeCheckHostBindings`; versiones exactas y lockfile (ADR-021) |
| TV1-010 | `zard-cli init` | Hecho | zard-cli 1.13.1 (fijado). Diff revisado: `components.json`, `provideZard()`, `.postcssrc.json`, tokens en `styles.css`, alias `@/*` |
| TV1-011 | Set mínimo de Zard | Hecho | `button sidebar dropdown tabs` + transitivas `tooltip skeleton separator`. Sin `dark-mode` ni `map` |
| TV1-012 | Router, DI, Signals/RxJS, límites feature-first | Hecho | Rutas lazy con `withComponentInputBinding`; DI por `*.providers.ts`; Signals en el store de UI; RxJS solo para eventos del router |
| TV1-013 | Tokens de marca y temas obsidian/daylight | Hecho | `src/styles/traveler-tokens.css` (paleta del manual §5); fuentes Inter y Rubik autoalojadas (latin + latin-ext, OFL-1.1); `ThemePort` propio (D-11) con arranque síncrono externo |
| TV1-014 | Unit/component/E2E y CI | Hecho | Vitest (28 tests), Playwright (8 tests en escritorio y móvil), job `web` en la CI; casos financieros comprobados (`tools/check-financial-cases.mjs`) |
| TVA-004 | Import boundaries y pruebas de arquitectura | Hecho | dependency-cruiser (DR-01, 02, 04–11 y ciclos) y ESLint (DR-03, 12, 13). Cada regla se probó con una infracción deliberada |
| TVA-005 | Plantilla de feature hexagonal y composición DI | Hecho | `docs/architecture/feature-template.md`; referencia ejecutable `features/profile` |

## 2. Comandos y resultados (ejecutados en local el 25-nov-2026)

`npm run verify` (dentro de `app/` desde ADR-022) en Windows 11, Node 24.22.3 y npm 11.19.1:

| Paso | Resultado |
|---|---|
| `npm run lint` | All files pass linting |
| `npm run typecheck` | Sin errores (app y tests) |
| `npm run arch` | No dependency violations found (115 módulos, 324 dependencias) |
| `npm run check:cases` | 18 casos con esquema válido; 17 bloques `net` suman 0.00 |
| `npm run test:ci` | 6 archivos, 28 tests: todos pasan |
| `npm run build` | Compila. Antes de ADR-022 daba 536,6 kB iniciales y un aviso de presupuesto (límite de aviso: 500 kB). Desde `app/` da **473,6 kB** (116,5 kB transferidos) y ya no hay aviso (ver §6) |
| `npm run e2e` | 8 tests pasan (4 en escritorio y 4 en móvil, Pixel 7), sin violaciones de CSP ni errores de consola |

Pruebas negativas de las reglas (archivos temporales, ya borrados):
- **ESLint:** detectó 9 de 9 infracciones. `Date.now`, `new Date()`, `localStorage` y `window` en domain; `innerHTML`, `insertAdjacentHTML`, `document.write` y `globalThis.localStorage` en presentation; `[innerHTML]` en una plantilla.
- **dependency-cruiser:** detectó las 13 infracciones sembradas, con DR-01, 02, 04, 05, 07a, 07b, 09 y 10.

**CI de GitHub (Ubuntu, Node 24.22.3, npm 11.19.1)**: run `45680270451` del PR #14 (commit `120a69c`, ya con ADR-022), en verde en los dos jobs. Incluye arquitectura (115 módulos, sin violaciones), casos (18, suma 0.00), tests unitarios y E2E (8 pasan con la CSP activa).

## 3. Verificación arquitectónica

- **Domain puro:** `features/profile/domain` y `shared/kernel/domain` no importan nada externo (DR-01, DR-02 y DR-03 en la CI).
- **Presentation sin persistencia ni reglas:** `ThemeStore` invoca `GetThemeQuery` y `SetTheme`; nunca toca `localStorage` (DR-05, DR-10 y DR-13).
- **Puertos y adaptadores:**
  - `Clock` → `SystemClock`;
  - `IdGenerator` → `CryptoIdGenerator`;
  - `ThemePreferenceStore` → `LocalStorageThemeStore`.
  La composición está en `*.providers.ts` y `app.config.ts`.
- **Límites documentados:** `hexagonal-architecture.md` §9 indica dónde se hace cumplir cada regla, y `feature-template.md` lo explica.
- **Tests de dominio y de contrato:** el contrato de `ThemePreferenceStore` lo pasan el doble en memoria y el adaptador de `localStorage`.
- **Boundaries en CI:** sí (`npm run arch` y `npm run lint` en el job `web`).

## 4. Decisiones y hallazgos

1. **CSP (verificación pedida por ADR-016):**
   - `script-src 'self'` se mantiene, desactivando `inlineCritical`.
   - `style-src` necesita `'unsafe-inline'`, porque Angular, CDK y Zard inyectan estilos en tiempo de ejecución.
   - Queda registrado en ADR-016 («Verificación en S01»), con la política en `tools/csp.mjs`.
   - **Se informa al PO.**
2. **Cookie del sidebar de Zard:** por defecto escribe `sidebar_state`. Se desactiva con `[zDefaultOpen]="true"`, y la E2E comprueba que no queda ninguna cookie.
3. **Drawer móvil:** no se cerraba al navegar (lo detectó la E2E). El shell lo cierra en cada `NavigationEnd`.
4. **`noUncheckedIndexedAccess` descartado:** el código de Zard no compila con esa opción (ADR-021).
5. **Zard en `shared/components`, `shared/core` y `shared/utils`**, con los alias por defecto de la CLI. Es código de terceros y no se edita a mano. ESLint no le aplica las reglas de estilo ni de selectores; sí las de seguridad (DR-12), las recomendadas y las de accesibilidad de plantillas.
6. **Lockfile:** `npm ci` en Linux rechazaba el lockfile generado en Windows por las `@emnapi/*` de los paquetes wasm opcionales. Por eso el lockfile de referencia se genera con npm de Linux, y en Windows se instala con `npm ci` (ADR-021).
7. **Códigos de error:** en MAYÚSCULAS (`THEME_INVALID`), como indica hexagonal-architecture §11.

## 5. Riesgos y pendientes

| Tipo | Descripción | Cuándo |
|---|---|---|
| Riesgo | Presupuesto inicial con poco margen (473,6 kB frente al aviso de 500 kB) | Revisar en S07 (rendimiento) |
| Riesgo | `style-src 'unsafe-inline'` | Aceptado en ADR-016; revisar si se adopta un hosting con nonces |
| Pendiente | Cabeceras CSP en el hosting real | S07 (release V1), reutilizando `tools/csp.mjs` |
| Pendiente | Licencias en el build (`3rdpartylicenses.txt` con fuentes y atlas) y `license-checker` en CI | S07 (informe 04 §5) |
| Pendiente | Renovate/Dependabot con `minimumReleaseAge` | S07 |
| Pendiente | Hallazgos de la segunda opinión para S02 (DR-15 del shell, autoprueba de reglas, endurecimiento de DR-02/03, alcance de calidad, locale, `theme-color`) y DR-13/Dexie antes de S03 | S02 (ver `s01-resolucion.md`) |
| Pendiente | Aprobación del PO para fusionar | Antes de fusionar |

## 6. Cambio de estructura pedido por el PO (ADR-022)

Durante la revisión, el PO pidió separar el frontend y el backend en carpetas:
- **`app/`:** todo el proyecto Angular se movió aquí con `git mv`, así que el historial se conserva.
- **`api/`:** queda reservada para V2.
- **Ajustes:**
  - el job `web` de la CI trabaja en `app/`;
  - `tools/check-financial-cases.mjs` resuelve `docs/` desde la raíz del repo;
  - la documentación indica que las rutas de código son relativas a `app/`.
- **Lockfile:** no cambia de contenido, solo de ubicación.
- **Efecto en el CSS:**
  - Tailwind v4 detecta las clases en el directorio desde el que se ejecuta. Desde la raíz recorría también `legacy/index.html` y `docs/`, y generaba utilidades que la app no usa.
  - Desde `app/`, el CSS baja de 124,8 kB a 61,7 kB. El JavaScript queda idéntico.
  - El build inicial baja de 536,6 kB a 473,6 kB, y desaparece el aviso de presupuesto.

## 7. Recomendación para S02

- Empezar con la mini-ronda del PO prevista: T-Q11, F-Q9, breadcrumb y F-Q7 (notas de TV1-015, TV1-017 y TV1-018).
- Instalar los componentes de Zard de S02 (informe 03 §5) con `npx zard-cli@1.13.1 add …`.
- Construir el shell definitivo y el onboarding sobre la plantilla de `profile`: perfil del Viajero en Dexie a partir de S03.
