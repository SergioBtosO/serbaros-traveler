# S04: resolución de la segunda opinión parcial (PR #27 y #28)

> **Coordinación:** Tech Lead (Claude Code). El 27-nov-2026 el PO aprobó corregir los hallazgos y abrir PR.
> **Documento evaluado:** `s04-pr27-28-second-review.md`, elaborado por Gemini CLI con el rol `second-reviewer` sobre `main` en `f36e8ed`. Veredicto: **listo con observaciones**, sin bloqueantes.
> **Alcance:** lo fusionado de S04 hasta el momento. TV1-027 a TV1-030 y el geocoder quedan fuera y sus riesgos (§6 del informe) se tienen en cuenta en sus historias.

## 1. Verificación independiente

Antes de resolver, el coordinador comprobó cada hallazgo en el código:

- **M1, confirmado:** `profile.store.ts:45-50` usaba por defecto el `RenameTraveler` de la raíz (`profile.providers.ts:61-65`), que no propaga el nombre. Hoy no fallaba, porque el único que renombra (`ProfilePage`) pasa el del shell. Era una trampa para llamadores futuros.
- **m1, confirmado:** `d3-world-map-renderer.ts:253-256` recalculaba los `d` de los 177 países en cada evento de zoom, también en las proyecciones planas, donde basta con el `transform` de las capas.
- **m2, confirmado:** `d3-world-map-renderer.ts:168-169` ponía el giro a `[0, 0]` antes de que empezase la animación del zoom.
- **m3, confirmado en sus cuatro puntos:**
  - la nota de `S04-T0-entrega.md` sobre `ChangeMemberStatus` era falsa: ni ese caso de uso ni `SetMemberStatusCommand` existen;
  - a la tabla §3 de `hexagonal-architecture.md` le faltaba `EraseLegacyStorage`;
  - ADR-023 tenía la medición anterior a fusionar el #28;
  - la licencia de `world-atlas` no aparece en `3rdpartylicenses.txt`.
- **Matiz de severidad:** M1 es un riesgo latente sin fallo observable hoy. Se trata como mayor por la regla que protege (RN-65), aunque su impacto actual sea nulo.
- **§6.3 (Money en COP):** no es un hallazgo. ADR-018 ya fija escala 2 en COP y COP sin decimales en la interfaz. Se queda como recordatorio para TV1-030.

## 2. Resolución de los hallazgos

| ID | Resolución | Qué se hace | Dónde |
|---|---|---|---|
| **M1** | **ACEPTADO, aplicado** | La raíz deja de proveer `RenameTraveler`: solo lo compone el shell, con `TripsLinkedMemberRenamer` (`provideProfileShellIntegration`). `ProfileStore.rename(name, useCase)` exige el caso de uso, así que olvidarlo es un error de compilación y, fuera del shell, un `NullInjectorError` en lugar de un renombrado sin propagar. Test: la raíz no provee `RenameTraveler` | `profile.providers.ts`, `profile.store.ts`, `profile.store.spec.ts` |
| **m1** | **ACEPTADO, aplicado** | `refresh(redrawPaths)`: los trazados se recalculan al cambiar de proyección o de tamaño y en cada paso del globo, pero no al hacer zoom o desplazar las proyecciones planas. Test con espía de `setAttribute('d')` | `d3-world-map-renderer.ts` y su spec |
| **m2** | **ACEPTADO, aplicado** | `resetView` interpola el giro hacia `[0, 0]` en la misma transición que el zoom (tween registrado antes que el del zoom). Sin animación, el comportamiento no cambia. Test: el dibujo no cambia al instante y acaba en giro `[0, 0]` | `d3-world-map-renderer.ts` y su spec |
| **m3** | **ACEPTADO, aplicado** | `EraseLegacyStorage` en la tabla §3 y nota de que `RenameTraveler` solo vive en el shell; medición de ADR-023 tras fusionar #27 y #28; nota sobre el aviso ISC de `world-atlas` en `04-dependencias-licencias.md` (se resuelve en la pantalla de licencias de S07); nota de la entrega corregida (borrador local en `planning/`) | Documentación |
| **m4 (5b)** | **ACEPTADO como riesgo conocido** | El navegador no confirma que el usuario conserve el archivo descargado. Lo mitiga la confirmación explícita antes de borrar | Sin cambio |
| **m4 (5c)** | **PENDIENTE** | D-32 llega a aplicación y UI con las historias de integrantes | S04 / S05 |
| **m4 (5d)** | **PENDIENTE** | Pellizco en un dispositivo físico y medición de memoria en 20 ciclos de montaje y desmontaje (ADR-004, S8 y S10) | Cierre de S04 o S07 |

## 3. Riesgos que se trasladan a las historias siguientes

- **TV1-027:**
  - la clave de país del atlas (id con ceros a la izquierda) debe coincidir con la del catálogo de nombres en español y con los datos legacy;
  - tooltip accesible en táctil sin `innerHTML`;
  - contraste del borde de país pintado en los dos temas.
- **TV1-028 / Nominatim:**
  - en los E2E, interceptar `nominatim.openstreetmap.org` con `page.route`;
  - revisar `Referrer-Policy` del hosting;
  - interruptor de desactivación sin release.
- **TV1-030 / D-33:**
  - formato por moneda sin suponer dos decimales visibles en COP;
  - avisar del redondeo al convertir la meta de un lado a otro.

## 4. Evidencia de la corrección

Rama `chore/S04-second-review`:
- `lint`, `format:check`, `typecheck`, `arch` (438 módulos y 1840 dependencias, sin infracciones), `arch:selftest` (66 infracciones sembradas en 29 reglas) y `check:cases`: correctos;
- `test:ci`: 52 archivos y 420 tests en verde (3 nuevos: M1, m1 y m2);
- `build`: bundle inicial de 506,34 kB raw (127,15 kB transferidos) y `planner-page` de 93,30 kB;
- E2E (`--workers=1`): 46 pasan y 2 se omiten a propósito.
