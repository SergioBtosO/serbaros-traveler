# S01: resolución de la segunda opinión (`second-reviewer`)

> **Coordinación:** Tech Lead (Claude Code), con la aprobación del PO para aplicar los cambios previos a la fusión (25-nov-2026).
> **Documento evaluado:** `s01-second-review.md` (la copia del borrador está en `planning/borradores/S01-second-review.md`). Veredicto: **aprobar con cambios**, sin bloqueantes.
> **Alcance de esta etapa:** se aplican en el PR #14 las mejoras #1 y #2, más m5. El resto se planifica para S02 o para antes de S03. Ningún punto requiere la aprobación del PO.

## 1. Verificación independiente

- **M1, reproducido antes de corregir:** una sonda temporal con `[innerHtml]` y `[innerHTML]` dio un único error, en `[innerHTML]`. Tras la corrección, una sonda con siete infracciones da 7 de 7 errores:
  - `[innerHtml]`, `[innerHTML]`, `[outerHtml]` y `[srcdoc]` como propiedades enlazadas;
  - `srcdoc` como atributo estático;
  - `el['innerHTML'] =` y `el.innerHTML =` en TypeScript.

  `[innerText]` y `textContent` siguen permitidos. La sonda se borró después.
- **m5, reproducido:** `git check-ignore` no ignoraba `app/out-tsc/x` ni `app/tmp/x`. Después de la corrección, los dos se ignoran.
- **Cifras:** las del informe (28 tests, 8 E2E, 473,6 kB y 18 casos) coinciden con las del revisor.

## 2. Resolución de los hallazgos

| ID | Resolución | Qué se hace | Cuándo |
|---|---|---|---|
| **M1** | **ACEPTADO, aplicado** | DR-12 en plantillas sin distinguir mayúsculas (`innerhtml`, `outerhtml` y `srcdoc`, enlazados o estáticos), y en TypeScript también el acceso computado `el['innerHTML'] =`. `Object.assign(el, { innerHTML })` queda para la autoprueba de m3 | PR #14 |
| **M2** | **ACEPTADO** | Regla DR-15: el shell (`core/` y `app.*`) solo importa de cada feature `public-api.ts`, `*.providers.ts`, `*.routes.ts` y un punto de entrada de UI explícito, que se documenta en `feature-template.md`. Se corrige `app.ts`, que hoy importa `presentation/theme-toggle.component` directamente | Primer PR de S02 |
| **M3** | **ACEPTADO** | Precisar DR-13 en `hexagonal-architecture.md` §9 (variante a o b del informe), implementarla en dependency-cruiser y separar las exenciones de ESLint por global. Es una decisión técnica; habrá ADR solo si cambia el reparto de ADR-009 | Antes de S03 (al cerrar S02) |
| **m1** | **ACEPTADO, aplicado (con matiz)** | Ver §3. **Matiz:** `docs/analysis/03-zard-component-matrix.md` conserva `zard-cli@latest` porque es un informe histórico de S00, igual que se resolvió en S00 (m3) | PR #14 |
| **m2** | **ACEPTADO** | Reglas `kernel-domain-solo-kernel-domain` y `no-testing-en-produccion`; lista blanca de npm en el núcleo (DR-02); alias `services` y `blocks` en los patrones de Zard; `Math.random` en DR-03 | S02 |
| **m3** | **ACEPTADO** | Fixtures negativos permanentes y `npm run arch:selftest` en la CI, una infracción esperada por regla, incluidas las sondas de M1, M2 y m2 | S02 |
| **m4** | **ACEPTADO** | `tsconfig.e2e.json` en `typecheck`; `e2e/**` en el lint; `prettier --check` en la CI; `retries: 0` en el smoke, o que los reintentos se publiquen como aviso | S02 |
| **m5** | **ACEPTADO, aplicado** | `.gitignore`: `out-tsc/` y `tmp/` sin anclar a la raíz | PR #14 |
| **m6** | **ACEPTADO** | La tabla de contraste del revisor pasa a la evidencia de TV1-013 en `docs/reports/S01/` (m8). Que `theme-color` siga al tema elegido entra en TV1-018 | S02 |
| **m7** | **MATIZADO** | La navegación de S01 replica la del legacy (Inicio, Planner, Reservas, Agenda, Balance y Perfil). El resto de secciones de la guía (notifications, trip-workspace y reports) llega con sus historias. `tabs` se mantiene porque lo usan las pantallas de S02 (perfil y espacio del viaje); si no se usa al cerrar S02, se retira | Registrado aquí |
| **m8** | **ACEPTADO** | Crear `docs/reports/S01/` con la evidencia de QA del informe, más la tabla de contraste. En la matriz de paridad: RN-70 → «Parcial (S01: ThemePort y arranque; S02: UI de perfil)», y D1c-7 → «Parcial (S01: DR-12 y CSP verificadas)» | Apertura de S02 |
| **m9** | **ACEPTADO** | Documentar en §3 la excepción de puertos síncronos para el arranque previo al primer pintado (tema), y anotar en el puerto que en V3 se mantiene el espejo síncrono en `localStorage`. `ThemeStore` registrará, sin PII, el fallo de `SetTheme` | S02 |

**Observaciones:**
- **O3** (locale `es` y `provideZardI18n`), **O4** (cuándo envolver Zard en `shared/ui`) y **O5** (nota sobre `core/` frente a `shared/core/` en `feature-template.md`) se aceptan para S02.
- **O6** (script `lock:linux`) se acepta como opcional en S02.
- **O7** (un commit por ID) se adopta desde S02.
- **O1** (Trusted Types y `style-src-elem`/`style-src-attr`), **O2** (caché de `theme-boot.js` con el service worker) y **O8** (acciones fijadas por SHA) se acotan a S07.

## 3. Cambios aplicados en el PR #14

**DR-12 (M1):**
- `app/eslint.config.js`: la regla de plantillas no distingue mayúsculas y cubre `srcdoc`; se añade el acceso computado; se corrige el comentario sobre el código de Zard.

**Desfases de documentación (m1):**
- `docs/agent-work/S01-informe.md`: run de CI del commit con ADR-022 (`45680270451`); se retira el pendiente de `.gitattributes`, que ya existía; se corrige la frase sobre ESLint y Zard.
- `app/tools/csp.mjs`: la referencia pasa a `e2e/smoke.spec.ts`.
- `ADR-021`: estado «Aceptado» (decisión técnica que se informa al PO); se corrige la frase sobre ESLint y Zard.
- `ADR-002`: cita ADR-021 en lugar de «ADR-0xx».
- `docs/Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md`: §6 incluye ADR-021 y ADR-022, y los comandos usan `zard-cli@1.13.1`.
- `zard-cli@1.13.1` en lugar de `@latest` también en `docs/prompts/Traveler_Prompts_Agentes.md` (S01), `ADR-004` y la skill `zard-ui-angular`.
- `hexagonal-architecture.md` §9: las reglas constan como implementadas en S01, con los huecos M2 y M3 y la fecha prevista para cerrarlos.

**`.gitignore` (m5).**

## 4. Estado del sprint

- Con estos cambios y la CI en verde, S01 cumple la condición de fusión del informe (§7).
- **Pendiente de la decisión del PO:** fusionar el PR #14.
- **Al fusionar:** las 8 historias pasan a Hecho, y en el seguimiento se marca `sr` completo.
- Las acciones de S02 de la tabla anterior se incorporan al plan de S02.
