# S01: revisión independiente y segunda opinión (`second-reviewer`)

> **Agente:** `second-reviewer`. Trabajó en modo solo lectura sobre el repositorio. Las pruebas negativas se hicieron en una copia en el scratchpad, nunca en el repo.
> **Fecha:** 25-nov-2026
> **Alcance auditado:** cierre del Sprint 1: TV1-009 a TV1-014, TVA-004 y TVA-005. Rama `feature/S01-fundaciones`, HEAD `120a69c`, PR #14 contra `main`.
> **Skills de referencia:** `code-review`, `hexagonal-architecture` y `ddd-light-modeling`.

---

## 1. Resumen ejecutivo

**Veredicto:** **APROBAR CON CAMBIOS**. El sprint está listo para S02 con observaciones.

S01 deja un esqueleto sólido y verificable:
- Angular 22.3.0 con TypeScript strict y versiones exactas con lockfile (ADR-021).
- Zard 1.13.1 fijado. Solo se instaló el set mínimo, sin `dark-mode` ni `map`.
- `profile` es una referencia hexagonal real: puerto `ThemePreferenceStore`, adaptador sustituible probado con un test de contrato y composición DI explícita.
- La CSP está verificada de verdad con E2E. La reproduje y la detección funciona.
- La CI está en verde sobre el HEAD.
- Las cifras del informe coinciden con lo que medí: 115 módulos y 324 dependencias, 28 tests, 8 E2E, 473,57 kB y 18 casos con 17 bloques `net`.

Pero los guardarraíles de TVA-004 tienen **huecos verificables**:
- **`[innerHtml]` se salta DR-12.** Angular lo remapea a `innerHTML`, y DR-12 es justo la mitigación en la que ADR-016 se apoya para aceptar `style-src 'unsafe-inline'`.
- **Fuera de `features/*/<capa>` no hay límites.** `src/app/core/` y `app.ts` pueden importar cualquier parte interna de una feature, y `app.ts` ya lo hace.
- **DR-13 está implementado a medias.** No hay ninguna regla para «Dexie solo en `shared/infrastructure`», y las exenciones de almacenamiento son más amplias que la regla.

Además hay varios desfases documentales menores: la evidencia de CI apunta a un commit anterior a ADR-022, un pendiente ya resuelto, una referencia a un spec que no existe y una guía o prompt con `zard-cli@latest`.

**Antes de fusionar** hay que corregir **M1** (minutos) y los desfases de **m1**. **M2 y M3** entran en el primer PR de S02, y en todo caso antes de S03.

---

## 2. Comprobaciones realizadas (evidencia verificada)

Entorno: Windows 11, Node 24.22.3 y npm 11.19.1.

| Comprobación | Comando / archivo | Resultado |
|---|---|---|
| Árbol de trabajo y rama | `git status`, `git rev-parse HEAD` | **OK.** Limpio, HEAD en `120a69c` |
| Fuente legacy intacta | `cd legacy && sha256sum -c SHA256SUMS` | **OK.** `index.html: OK` y `reference/index-diseno.html: OK`. El diff de la rama no toca `legacy/` |
| Lint | `npm run lint` | **OK.** «All files pass linting» |
| Typecheck | `npm run typecheck` | **OK.** Sin errores |
| Límites | `npm run arch` | **OK.** «no dependency violations found (115 modules, 324 dependencies cruised)» |
| Casos financieros | `npm run check:cases` | **OK.** «18 casos con esquema válido; 17 bloques "net" suman 0.00» |
| Unit, contrato y componentes | `npm run test:ci` | **OK.** 6 archivos y 28 tests pasan |
| Build de producción (copia en el scratchpad) | `ng build` | **OK.** 473,57 kB iniciales (116,56 kB transferidos), sin aviso de presupuesto |
| E2E (copia en el scratchpad) | `playwright test` | **OK.** 8 de 8 pasan (escritorio y Pixel 7) |
| La E2E detecta una CSP estricta (prueba negativa) | Copia con `style-src 'self'` | **OK.** 3 tests fallan por `style-src-elem` y `style-src-attr` bloqueados. Confirma que `'unsafe-inline'` es necesario y que el detector funciona |
| CI del PR #14 | `gh pr view 14`, `gh run view` | **OK.** Run `45680270451` sobre `120a69c`: los dos jobs en `SUCCESS`. El run citado en el informe (`45646213687`) es de `3a5c095`, anterior a ADR-022 (ver m1) |
| Licencia OFL de las fuentes | `node_modules/@fontsource-variable/{inter,rubik}/package.json` y `LICENSE` | **OK.** `"license": "OFL-1.1"` y `LICENSE` presente. `dist/3rdpartylicenses.txt` no menciona OFL (está previsto como pendiente para S07) |
| Clave y valores legacy del tema | `legacy/index.html` l. 5952–5959 y 13341 | **OK.** `serbaros_traveler_theme_v1` con `obsidian`/`daylight`, y obsidian por defecto. `parseTheme` y `theme-boot.js` reproducen ese comportamiento |
| Contraste (TV1-013) | Cálculo WCAG sobre `traveler-tokens.css` | **OK.** Daylight: tinta 14,32, muted 7,0, blanco sobre teal 5,47 y oro 3,5 (solo uso gráfico). Obsidian: tinta 17,64, muted 7,76 y turquesa 10,69. Cuadra con `docs/brand/manual-de-marca.md` l. 68–72 |
| `.gitignore` tras ADR-022 | `git check-ignore -v app/out-tsc/x app/tmp/x …` | **Hueco.** `app/out-tsc` y `app/tmp` no están ignorados (ver m5) |
| Sondas de reglas (copia en el scratchpad) | Archivos sembrados más `depcruise` y `eslint` | Ver M1–M3 y m2: 7 de 8 sondas de dependency-cruiser no se detectan, y `[innerHtml]` no se detecta |

---

## 3. Validación de historias de S01 y Definition of Done

| ID | Criterio de aceptación (backlog) | Estado verificado | Evidencia principal |
|---|---|---|---|
| `TV1-009` | Build base y lockfile; versión soportada por Zard fijada | **Cumplido** | `app/package.json` (versiones exactas, `packageManager`, `engines`), `.npmrc` (`save-exact`, `engine-strict`), `.nvmrc`, `tsconfig.json` (`strict`, `strictTemplates`, `typeCheckHostBindings`) y ADR-021 |
| `TV1-010` | `components.json`, `provideZard`, aliases, tokens y Tailwind v4 | **Cumplido** | `app/components.json`, `app.config.ts:13`, `.postcssrc.json`, `styles.css:1-8` y alias `@/*` en `tsconfig.json` |
| `TV1-011` | Componentes Zard solo si se usan; el build pasa | **Cumplido con nota** | Se instalaron `button sidebar dropdown tabs` y las transitivas `tooltip skeleton separator`. **`tabs` no se usa en ningún archivo de la app** (ver m7) |
| `TV1-012` | Rutas lazy, dominio independiente y sin ciclos | **Cumplido** | `app.routes.ts` (`loadComponent`), `withComponentInputBinding`, DR-09 en verde y RxJS solo para eventos del router (`app.ts:46-51`) |
| `TV1-013` | Contraste revisado, sin override global masivo y persistencia de tema diseñada | **Cumplido con nota** | `styles/traveler-tokens.css` y `theme-boot.js`. El contraste es correcto (lo calculé), pero el informe no deja evidencia de esa revisión (m6) |
| `TV1-014` | Build, lint, typecheck, unit y Playwright smoke en CI | **Cumplido** | `.github/workflows/ci.yml:60-113` y run `45680270451` |
| `TVA-004` | La CI falla ante imports prohibidos o ciclos; excepciones documentadas | **Parcial** | Las reglas existen y funcionan dentro de `features/*/<capa>`, pero hay huecos en DR-12 (M1), en `core/` y la raíz (M2) y en DR-13 (M3). Las pruebas negativas no se conservan (m3) |
| `TVA-005` | Feature de ejemplo con 4 capas y adaptador sustituible probado | **Cumplido** | `features/profile/*`, `testing/theme-preference-store.contract.ts` (lo pasan el doble en memoria y `LocalStorageThemeStore`) y `docs/architecture/feature-template.md` |

### Checklist de la DoD de S01 (guía S01 §6 y `Traveler_Prompts_Agentes.md` l. 133)

- [x] Build, lint, typecheck, tests y Playwright pasan (en local y en la CI del HEAD).
- [x] Dominio en TypeScript puro: `features/profile/domain` y `shared/kernel/domain` no tienen imports externos.
- [x] Sin ciclos (DR-09).
- [~] Dependencias comprobadas por tests: sí dentro de las features, pero con huecos fuera de ellas (M2), en DR-12 (M1) y en DR-13 (M3).
- [x] Presentation sin persistencia: `ThemeStore` solo invoca casos de uso.
- [x] Puertos y adaptadores con composición en `*.providers.ts` y `app.config.ts`.
- [~] Límites documentados: `hexagonal-architecture.md` §9 y `feature-template.md` existen, pero no dicen cómo consume features el shell (`core/` y `app.ts`) (M2).

### Seguimiento de lo que S00 pidió para S01 (`s00-resolucion.md` §3, #3 y #4, y la observación sobre DR-13)

| Compromiso | Estado | Evidencia |
|---|---|---|
| Versión exacta de `zard-cli` | **Cumplido** | ADR-021: `zard-cli@1.13.1`, siempre con versión fija |
| Transitivas reales de `add sidebar` | **Cumplido** | ADR-021: `tooltip`, `skeleton` y `separator` |
| OFL en Fontsource | **Cumplido** | `package.json` (`OFL-1.1`) y `LICENSE`. La atribución en el build queda para S07 |
| Compatibilidad real de la CSP | **Cumplido** | ADR-016 §«Verificación en S01» y `tools/csp.mjs`. Lo reproduje en negativo |
| Test de esquema y suma 0,00 de `casos-financieros-S00.json` en CI | **Cumplido** | `tools/check-financial-cases.mjs` y `ci.yml:92-93` |
| «Validación JSON ampliada en CI» | **Parcial** | `ci.yml:39-45` sigue validando solo `docs/testing/**`. Los JSON de `app/` se validan de forma implícita, porque las herramientas los cargan |
| Import boundaries DR-01..DR-14 | **Parcial** | Ver M1–M3 |
| Excepción de DR-13 para el arranque del tema | **Cumplido** | `theme-boot.js` vive en `profile/infrastructure/theme/` y se copia desde `angular.json` (assets). Es JS, así que ESLint no lo analiza: la excepción se cumple por ubicación, no por configuración |
| Primer informe QA en `docs/reports/` (resolución de M3 en S00) | **No cumplido** | `docs/reports/` está vacío (ver m8) |

---

## 4. Hallazgos por severidad

### Bloqueantes

*(Ninguno.)*

### Mayores

**[M1] DR-12 en plantillas se salta con `[innerHtml]`.**
- **Evidencia:**
  - La regla está en `app/eslint.config.js:107`: `BoundAttribute[name=/^(innerHTML|outerHTML)$/]`, que distingue mayúsculas y minúsculas.
  - Angular remapea `innerHtml` a `innerHTML` en `node_modules/@angular/compiler/fesm2022/compiler.mjs:14875` y `:17040` (`DOM_PROPERTY_REMAPPING … ['innerHtml','innerHTML']`).
  - Sonda en el scratchpad: un componente con `` template: `<div [innerHtml]="h"></div>` `` pasa ESLint sin errores; el mismo con `[innerHTML]` falla.
  - Tampoco se detectan `el['innerHTML'] = …` (acceso computado), `Object.assign(el, { innerHTML })` ni `[srcdoc]`.
- **Impacto:**
  - ADR-016 («Riesgo aceptado») justifica `style-src 'unsafe-inline'` diciendo que «la mitigación principal sigue siendo DR-12».
  - La forma `[innerHtml]` es la que más aparece en ejemplos y en código de IA. El sanitizador de Angular mitiga el XSS de scripts, pero no la inyección de HTML y CSS.
- **Recomendación (antes de fusionar, unos 10 min):**
  - cambiar a `name=/^(inner|outer)html$/i`;
  - añadir `srcdoc` y el selector `AssignmentExpression > MemberExpression[computed=true][property.value=/^(innerHTML|outerHTML)$/]`;
  - y conservar la sonda como fixture negativo (m3).

**[M2] Las reglas no cubren el shell (`src/app/core/**`, `app.ts`, `app.config.ts`): pueden importar cualquier parte interna de una feature.**
- **Evidencia:**
  - `app/src/app/app.ts:18` importa `@/features/profile/presentation/theme-toggle.component`, sin pasar por `public-api.ts`.
  - En `.dependency-cruiser.cjs:48-61`, DR-07a y DR-07b solo tienen `from: features/...`.
  - Sonda: `core/shell/probe-core.ts`, que importa `features/profile/application/set-theme.use-case` y `features/profile/domain/theme`, da **0 violaciones**.
  - `features/profile/public-api.ts:1-5` declara «Solo tipos de lectura», así que no hay un canal previsto para exponer componentes al shell.
  - `hexagonal-architecture.md` §2 (l. 24-25) coloca en `core/` el arranque, los guards y el bus de eventos, sin ninguna regla en §9.
- **Impacto:** S02 (TV1-015 a TV1-018) construye el shell, el onboarding y el perfil precisamente en `core/` y el shell. Sin regla, el acoplamiento del shell con el interior de las features crece sin control, y DR-07 pierde sentido.
- **Recomendación (primer PR de S02, sin ADR nuevo: basta con actualizar §9):**
  - Añadir una regla **DR-15**: lo que no es feature (`^src/app/(core/|app\.)`) solo puede importar de `features/<x>/` su `public-api.ts`, `<x>.providers.ts`, `<x>.routes.ts` y un punto de entrada de UI explícito.
  - Para ese punto de entrada de UI, elegir entre ampliar `public-api.ts` o crear un `presentation/index.ts`, y documentarlo en `feature-template.md`.
  - Impedir también que `core/` importe `dexie`.

**[M3] DR-13 está implementado a medias: «Dexie solo en `shared/infrastructure`» no tiene regla, y las exenciones de almacenamiento son más amplias que la regla.**
- **Evidencia:**
  - `hexagonal-architecture.md:204` (DR-13): «`indexedDB` y Dexie solo en `shared/infrastructure`». En `.dependency-cruiser.cjs`, `dexie` solo aparece en DR-02 (núcleo), DR-05 (presentation) y DR-08b (kernel). Nada impide importarlo desde `features/*/infrastructure`, `core/` o `shared/components`.
  - `eslint.config.js:31-36` desactiva a la vez las tres globales (`localStorage`, `sessionStorage` e `indexedDB`) en cada ruta permitida. Sonda: `sessionStorage` e `indexedDB` en `profile/infrastructure/theme/` y `localStorage` en `shared/infrastructure/` dan 0 errores.
  - **Contradicción documental:** `hexagonal-architecture.md:74-79` asigna `DexieTripRepository`, etc. a cada feature, y §7 l. 138 dice que «cada repositorio mapea…». Eso implica Dexie en `features/*/infrastructure`, en contra de DR-13.
  - El informe (§1, TVA-004) y el README dan DR-13 por implementado «en ESLint».
- **Impacto:** S03 introduce Dexie y los repositorios. Si no se aclara antes dónde viven y qué pueden importar, o se incumple DR-13 o se fuerza a meter todos los repositorios en `shared/infrastructure`, lo que rompe el feature-first.
- **Recomendación (antes de S03; decisión técnica, sin PO):**
  - Precisar DR-13 de una de dos formas:
    - (a) `TravelerDb` y el import de `dexie` solo en `shared/infrastructure`, y los repositorios de cada feature usan un tipo propio que no importa `dexie`;
    - o (b) `dexie` permitido en `features/*/infrastructure/dexie/**`.
  - Implementar la variante elegida en dependency-cruiser.
  - Separar las exenciones de ESLint por global: `localStorage` → theme y legacy-storage; `indexedDB` → `shared/infrastructure`.

### Menores

**[m1] Desfases entre el informe, los ADR, la guía y el código.**
- `docs/agent-work/S01-informe.md:37` cita el run `45646213687`, que corresponde a `3a5c095`, anterior al traslado a `app/`. El run del HEAD es `45680270451` (`120a69c`).
- `S01-informe.md:75` deja como pendiente «`.gitattributes` para normalizar finales de línea», pero ya existe: `.gitattributes:1` contiene `* text=auto eol=lf`. Los avisos CRLF vienen de archivos creados con CRLF por las CLI, no de que falte el archivo.
- `app/tools/csp.mjs:4` dice «(e2e/csp.spec.ts)», pero el archivo real es `e2e/smoke.spec.ts`.
- ADR-021, l. 3, dice «Propuesto… pendiente de la revisión del PO», mientras que la sección final dice «Requiere aprobación del PO: No». Hay que unificarlo (por ejemplo, «Aceptado; se informa al PO»).
- `S01-informe.md:62` y ADR-021 dicen que a Zard «ESLint le aplica solo las reglas de seguridad». En realidad, `eslint.config.js:81-99` solo desactiva 14 reglas de estilo, y el resto (recomendadas y accesibilidad de plantillas) sigue activo. Es una inexactitud inocua, pero conviene corregirla.
- `ADR-002-angular-zard-ui-real.md:13` sigue diciendo «ADR-0xx».
- `docs/Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md:626` (§6) no incluye ADR-021 ni ADR-022.
- La guía (l. 376 y 383) y `docs/prompts/Traveler_Prompts_Agentes.md:131` siguen con `npx zard-cli@latest`, en contra de ADR-021 (`@1.13.1`). Esto afecta directamente a S02, que instala más componentes.
- `hexagonal-architecture.md:188` sigue diciendo «Herramienta propuesta… Se valida en S01».
- **Recomendación:** un commit de documentación antes de fusionar (unos 20 min).

**[m2] Otros huecos de las reglas (endurecimiento).**

Sondas en el scratchpad, todas con 0 violaciones:
- `shared/kernel/domain` importa `../application/clock` y `../testing/fixed-clock`. DR-01 solo cubre `features/*/domain`.
- `features/profile/presentation` importa `../testing/in-memory-theme-store`. `tsconfig.app.json` excluye `testing/`, pero un import lo metería en el build igualmente.
- `features/profile/domain` importa `tailwind-merge`, `clsx` y `node:fs`. DR-02 es una lista de prohibidos (`.dependency-cruiser.cjs:10`), no de permitidos.
- `components.json:18-19` declara los alias `@/shared/services` y `@/shared/blocks`, que no están ni en `ZARD` (`.dependency-cruiser.cjs:9`) ni en `ZARD_VENDORED` (`eslint.config.js:11`).
- En el núcleo no están restringidos `Math.random()`, `Date()` sin `new`, `performance.now()`, `setTimeout` ni `console`.

**Recomendación (S02):**
- regla `kernel-domain-solo-kernel-domain`;
- regla `no-testing-en-produccion` (`from pathNot \.spec\.ts$|/testing/` → `to /testing/`);
- DR-02 con `dependencyTypes: ['npm','core']` y una lista blanca explícita (por ejemplo, para una futura librería decimal de `Money`, con ADR-018);
- añadir `services` y `blocks` a los dos patrones;
- y `Math.random` a DR-03 (ADR-019).

**[m3] Las pruebas negativas de las reglas no se conservan.**
- **Evidencia:** el informe §2 (l. 33-35) dice «archivos temporales, ya borrados». Las 13 infracciones sembradas cubren DR-01, 02, 04, 05, 07a, 07b, 09 y 10; DR-06, DR-08a/b y DR-11 no se probaron en negativo.
- **Impacto:** una regresión en la configuración, o un hueco como el de M1, no se detecta.
- **Recomendación:** fixtures negativos permanentes (por ejemplo, `app/tools/arch-fixtures/` fuera de `src/`) y un script `npm run arch:selftest` que ejecute depcruise y ESLint sobre ellos y exija exactamente las violaciones esperadas, una por regla. Coste: unas 2 h.

**[m4] Alcance de la calidad incompleto.**
- `angular.json:89-92` solo lintea `src/**`, y `tsconfig.spec.json` solo incluye `src/**`. Por tanto, `e2e/*.ts`, `playwright.config.ts` y `tools/*.mjs` no se lintean ni pasan el typecheck, porque Playwright transpila sin comprobar tipos.
- Prettier está configurado (`.prettierrc`), pero no se comprueba en la CI.
- `playwright.config.ts:13` usa `retries: 1` en la CI, lo que puede ocultar tests inestables.
- **Recomendación:** un `tsconfig.e2e.json` en `typecheck`, `e2e/**` en `lintFilePatterns`, `prettier --check` en la CI y publicar los reintentos como aviso, o `retries: 0` en el smoke.

**[m5] `.gitignore` no se adaptó del todo a ADR-022.**
- **Evidencia:** las líneas 29-30 de `.gitignore` (`/out-tsc/` y `/tmp/`) están ancladas a la raíz. `git check-ignore` no devuelve nada para `app/out-tsc/x` ni para `app/tmp/x`.
- **Recomendación:** cambiarlas por `out-tsc/` y `tmp/`, o por `app/out-tsc/` y `app/tmp/`.

**[m6] TV1-013 «Contraste revisado» no tiene evidencia registrada, y `theme-color` sigue al sistema operativo en vez de al tema elegido.**
- **Evidencia:** el informe no menciona el contraste. Lo calculé yo (§2) y cumple.
- **Evidencia:** `app/src/index.html:8-9` usa `media="(prefers-color-scheme: …)"`. Si el usuario elige daylight con el sistema en oscuro, la barra del navegador móvil queda oscura. Según `manual-de-marca.md:136`, la barra debe llevar el «color de fondo del tema».
- **Recomendación:** añadir la tabla de contraste al informe. En S02 (TV1-018), que `theme-boot.js` y `ThemeStore` actualicen `<meta name="theme-color">` según el tema.

**[m7] Diferencias con la guía en la navegación placeholder y un componente sin usar.**
- **Evidencia:**
  - La guía consolidada (§S01, paso 10) pide navegación placeholder para *dashboard, profile, notifications, trip-workspace, planner, bookings, agenda, balance y reports*. `core/shell/nav-items.ts:8-15` tiene 6 secciones: no están notifications, trip-workspace ni reports. No consta como decisión.
  - `tabs` está instalado pero no se usa. El backlog dice «solo si se usan». No pesa en el bundle porque no se importa.
- **Recomendación:** registrar la decisión en el informe (por ejemplo: «se alinea con la navegación legacy; el resto llega en S02») y justificar `tabs` como uso previsto en S02, o retirarlo.

**[m8] Compromisos de trazabilidad pendientes de S00.**
- **Evidencia:** `s00-second-review.md:149` y `s00-resolucion.md:25` dicen que «el primer informe QA en `docs/reports/` corresponderá a S01», pero `docs/reports/` está vacío. Además, `docs/functional-specification/parity-matrix.md:111` (RN-70, tema) y `:125` (D1c-7, DR-12 y CSP) siguen en «Pendiente», aunque S01 implementa parte.
- **Recomendación:** crear `docs/reports/S01/` (aunque sea con la evidencia de `qa-engineer` del §2 del informe), o registrar que el informe de agent-work lo sustituye. Marcar RN-70 como «Parcial (S01: ThemePort y arranque; S02: UI de perfil)».

**[m9] La convención de casos de uso y la plantilla no coinciden, y el puerto síncrono choca con su adaptador futuro.**
- **Evidencia:**
  - `hexagonal-architecture.md:56` dice que «Los comandos devuelven `Promise<Result<…>>`». `SetTheme.execute` es síncrono (`set-theme.use-case.ts:10`), y `feature-template.md:13` dice «devuelve valores o Promise».
  - `hexagonal-architecture.md:80` prevé Capacitor Preferences como adaptador futuro, pero esa API es asíncrona y el puerto `read(): string | null` es síncrono.
  - `theme.store.ts:29` descarta el `Result` de `SetTheme`: si no se puede persistir, no hay aviso ni registro.
  - `theme.store.ts:4` y `:24` ejecutan la regla `toggleTheme` del dominio desde presentation. Es aceptable, pero no es el patrón «solo invoca casos de uso».
- **Recomendación:**
  - documentar en §3 la excepción «puertos síncronos para arranque previo al primer pintado (tema)»;
  - anotar en el puerto que en V3 se mantendrá el espejo síncrono en `localStorage`, que también funciona en el WebView;
  - y que `ThemeStore` registre el fallo (sin PII) o muestre un aviso no intrusivo en S02.

### Observaciones

- **[O1] `'unsafe-inline'` en `style-src`:** queda justificado y verificado. Para S07 conviene evaluar dos cosas:
  - `require-trusted-types-for 'script'`, que Angular soporta con la política `angular` y que refuerza DR-12 a nivel de navegador;
  - separar `style-src-elem` y `style-src-attr`.
- **[O2] Caché de `theme-boot.js`:** se copia sin hash (`angular.json`, assets). Cuando llegue el service worker (S07), revisar su política de caché o versionarlo.
- **[O3] Locale:** no se configura `LOCALE_ID` ni `provideZardI18n`. Zard deja textos en inglés, como `sidebar.component.ts:233` («Toggle Sidebar», sr-only, aunque el shell lo tapa con `aria-label`). Hay que fijar `es` en S02, antes de formatear fechas y dinero.
- **[O4] Wrappers de Zard:** ADR-002 mitiga los cambios de API de Zard con «wrappers», y `hexagonal-architecture.md:35` prevé `shared/ui`, pero `app.html` usa Zard directamente. Hay que decidir en S02 cuándo se envuelve un componente (por ejemplo, solo cuando se componga con la marca).
- **[O5] Nombres parecidos:** `src/app/core/` (cross-cutting Angular) y `src/app/shared/core/` (Zard) se confunden fácilmente. Conviene dejarlo indicado en `feature-template.md`.
- **[O6] Lockfile:** la política de generarlo con npm de Linux depende de la disciplina manual. Un script `npm run lock:linux` (docker `node:24`) reduciría la fricción en Windows.
- **[O7] Trazabilidad de commits:** el commit `95ab166` agrupa TV1-012, TV1-013, TV1-014, TVA-004 y TVA-005. En S02, mejor un commit por ID.
- **[O8] Acciones de la CI:** están fijadas por tag (`actions/checkout@v4`, `setup-node@v4`). Valorar fijarlas por SHA cuando llegue Renovate o Dependabot (S07).

---

## 5. Segunda opinión: mejoras recomendadas (priorizadas)

| # | Mejora propuesta | Por qué aporta valor | Impacto / esfuerzo | Cuándo |
|---|---|---|---|---|
| **1** | Cerrar M1: regex de DR-12 sin distinguir mayúsculas, más `srcdoc` y el acceso computado | Restaura la mitigación en la que se apoya ADR-016 | Alto / muy bajo (10 min) | **Antes de fusionar** |
| **2** | Corregir los desfases de m1 (run de CI, `.gitattributes`, `csp.spec.ts`, estado de ADR-021, ADR-002, guía §6, `zard-cli@1.13.1` en la guía y el prompt) | Evita que S02 instale Zard con `@latest` y deja una evidencia fiel | Medio / bajo (20 min) | **Antes de fusionar** |
| **3** | DR-15 para el shell (`core/`, `app.*`) y un canal de UI documentado en `feature-template.md` (M2) | S02 construye el shell: es el momento de fijar el contrato | Alto / bajo (1 h) | **Primer PR de S02** |
| **4** | Autoprueba de arquitectura con fixtures negativos permanentes (m3), incluidas las sondas de M1, M2 y m2 | Evita regresiones silenciosas de los guardarraíles | Medio-alto / bajo (2 h) | **S02** |
| **5** | Endurecer las reglas: lista blanca de npm en el núcleo, `testing/` fuera de producción, kernel/domain y alias `services`/`blocks` (m2) | Cumple de verdad «dominio TypeScript puro» sin depender de una lista de prohibidos | Medio / bajo | **S02** |
| **6** | Precisar DR-13 (dónde viven Dexie y los repositorios) e implementarlo (M3) | Desbloquea S03 sin contradicción documental | Alto / bajo (1 h, más la decisión técnica) | **Antes de S03** (idealmente al cerrar S02) |
| **7** | Ampliar el alcance de calidad: typecheck y lint de `e2e/`, `prettier --check` y reintentos visibles (m4); `.gitignore` (m5) | Cierra los puntos ciegos de la CI | Medio / bajo | **S02** |
| **8** | Configurar el locale (`es`), `provideZardI18n('es-ES')` y `theme-color` según el tema (O3, m6) | Afecta a la accesibilidad y a la marca del shell y el perfil de S02 | Medio / bajo | **S02 (TV1-015 / TV1-018)** |
| **9** | Crear `docs/reports/S01/` y actualizar la matriz de paridad (RN-70, D1c-7) (m8) | Cumple lo acordado en S00 y mantiene viva la trazabilidad | Bajo / muy bajo | **Al cerrar S01 o al abrir S02** |
| **10** | Documentar la excepción de puertos síncronos y gestionar el `Result` en `ThemeStore` (m9) | Evita que la plantilla induzca a usar comandos síncronos donde §3 pide `Promise` | Bajo / muy bajo | **S02** |

Ninguna de estas mejoras necesita la aprobación del PO. M3 (#6) es una decisión técnica que debe quedar registrada en `hexagonal-architecture.md` §9, y en un ADR solo si cambia el reparto de responsabilidades de ADR-009.

---

## 6. Riesgos a vigilar en S02

1. **Crecimiento del shell sin regla (M2):** TV1-015 a TV1-018 son justo el código de `core/` y del shell.
2. **Instalar Zard con `@latest`:** la guía y el prompt lo siguen indicando. Hay que usar `npx zard-cli@1.13.1 add …` y revisar el diff de `shared/components`.
3. **Presupuesto inicial:** 473,57 kB frente al aviso de 500 kB. Los componentes de S02 (dialog, sheet, select, sonner…) pueden superarlo. Conviene medirlo en cada PR, no solo en S07.
4. **Mini-ronda del PO** (T-Q11, F-Q9, breadcrumb y F-Q7), tal como se acordó en S00 #5, antes de diseñar el shell definitivo.

---

## 7. Recomendación final

- **S01 se puede fusionar después de aplicar las mejoras #1 y #2.** Son cambios pequeños, sin impacto en la arquitectura, que no requieren otra revisión completa: basta con la CI en verde y la comprobación de la sonda `[innerHtml]`.
- **S02 puede empezar** con las mejoras #3, #4, #5, #7, #8 y #10 como parte de su primer PR técnico. La #6 tiene que estar cerrada antes de que empiece S03.
- **Veredicto de preparación para S02:** **Ready with observations**.

---

### Anexo A: archivos inspeccionados

- `AGENTS.md`, `README.md`, `api/README.md`, `.gitignore`, `.gitattributes`, `.editorconfig`, `.githooks/pre-commit` y `.github/workflows/ci.yml`.
- `docs/agent-work/S01-informe.md` y `docs/second-reviews/S00/{s00-second-review.md, s00-resolucion.md}`.
- ADR-002, 003, 016, 021 y 022; `docs/architecture/{hexagonal-architecture.md, feature-template.md}`; `docs/functional-specification/parity-matrix.md`; `docs/brand/manual-de-marca.md` §5.
- Guía S01 (`.docx`), `docs/Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md` (§S01 y §6), `docs/prompts/Traveler_Prompts_Agentes.md` (S01) y backlog (`.xlsx`, filas TV1-009 a TV1-014, TVA-004 y TVA-005).
- `app/`:
  - configuración: `package.json`, `.npmrc`, `.nvmrc`, `angular.json`, `components.json`, `tsconfig*.json`, `.dependency-cruiser.cjs`, `eslint.config.js` y `playwright.config.ts`;
  - herramientas y pruebas: `tools/{csp,serve-dist,check-financial-cases}.mjs` y `e2e/smoke.spec.ts`;
  - fuente: `src/index.html`, `src/styles.css`, `src/styles/{fonts,traveler-tokens}.css` y `src/main.ts`;
  - aplicación: `src/app/{app.ts, app.html, app.config.ts, app.routes.ts, app.spec.ts}`, `core/shell/*`, `features/profile/**`, `shared/kernel/**` y `shared/infrastructure/**`;
  - Zard: `shared/core/provider/providezard.ts`, `shared/core/i18n/*` y `shared/components/sidebar/{sidebar.component.ts, sidebar.service.ts}`.
- `legacy/index.html`: solo lectura, l. 5949–5960 y 13338–13343.

### Anexo B: método de las sondas

Copió la configuración y `src/` de `app/` en el scratchpad de la sesión, con una unión NTFS hacia `app/node_modules` que retiró al terminar con `rmdir`, que no borra el destino. Sembró archivos de prueba y ejecutó `depcruise` y `eslint` con la configuración del repo sin modificar. Para la prueba negativa de la CSP, cambió `style-src` solo en la copia. Al terminar, `git status` del repositorio seguía limpio (0 cambios).
