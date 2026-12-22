# Checklist de Release Beta (`v0.1.0`) y puerta hacia el backend

> Desde `ADR-025` (`D-78`) esta versión es la **Beta** y se etiqueta `v0.1.0`. Las casillas ya marcadas citan `1.0.0` porque así se ejecutaron.

> Referencias: `D-58`, `D-59`, `D-60`, `D-61`, `D-62`, `ADR-004`, `ADR-016`, `ADR-023`.

---

## 1. Pre-release automático (completado antes de la preview)

- [x] `app/package.json` y `app/package-lock.json` en versión `1.0.0`.
- [x] Versión `1.0.0` visible en **Mi perfil → Acerca de** (`data-testid="app-version"`).
- [x] `CHANGELOG.md` en raíz con historias `TV1-001`..`TV1-040`, ronda 11 (`D-63`..`D-73`), privacidad y limitaciones `D-56` (sin `P05`, que entra en V1 por `D-67`).
- [x] `netlify.toml` en raíz sincronizado con `app/tools/csp.mjs` (`node app/tools/check-netlify-csp.mjs` OK).
- [x] `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run arch`, `npm run arch:selftest`, `npm run check:cases` — todos OK.
- [x] `npm run test:ci` — 168 archivos / 1264 tests en verde (13-dic-2026, candidata `V1.0.0` en `chore/S07-cierre` / `development` / `staging`).
- [x] `npm run build` — bundle inicial **588,67 kB** raw / **139,02 kB** transferido, dentro de `ADR-023` (≤ 650 kB raw / ≤ 180 kB transferido).
- [x] `npm run e2e` — suite completa en verde previa a la retirada de la variante `recent` en `trip-card` (`136 ok / 8 omitidos` por proyecto, `0` fallos) + E2E `trips`, `smoke` y `photos` en verde tras la limpieza (`42 ok / 2 omitidos` por proyecto, `0` fallos; sin `skip` incondicionales).
- [x] `npm audit --omit=dev` — `0` vulnerabilidades en runtime (re-verificado 13-dic-2026).

---

## 2. Preview HTTPS y entornos de verificación (`D-59`, antes del tag `v0.1.0`)

- [x] Desplegar los 3 entornos HTTPS en Coolify (`traveler-dev.apps.serbaros.com`, `traveler-staging.apps.serbaros.com`, `traveler.apps.serbaros.com`) sin pisar el dominio productivo (`traveler.serbaros.com`), manteniendo `netlify.toml` sincronizado como configuración declarativa.
- [x] Verificar mediante cabeceras y navegación sobre las URLs desplegadas:
  - Cabecera `Content-Security-Policy` activa y sin errores en consola.
  - `Cache-Control: no-cache, no-store, must-revalidate` en `/index.html`, `/ngsw.json`, `/ngsw-worker.js`, `/manifest.webmanifest` (`application/manifest+json`) y `/config/features.json`.
  - Cero peticiones externas pasivas (`D-61`).

---

## 3. Prueba física móvil (`D-60`, ejecutada por el PO sobre la preview)

Registrar dispositivo(s) y resultado antes de etiquetar `v0.1.0`:

- **Dispositivo / SO / Navegador:** Samsung Galaxy S24 FE · Android · Chrome (10-dic-2026, sobre `staging`)
- [x] Instalación PWA («Añadir a pantalla de inicio» / instalar app) y apertura en modo `standalone`.
- [x] Navegación offline tras la primera carga (activar modo avión y recorrer Inicio, Mis viajes, Planificador, Agenda y Balance).
- [x] Globo D3 en dispositivo físico: giro táctil con un dedo y **pellizco con dos dedos** (zoom) + rotación fluida sin bloqueos.

---

## 4. Guion UAT (`D-62`, ejecutado por el PO sobre la preview)

Criterio de aceptación: **0 defectos críticos abiertos**. Son **defectos críticos**:

1. Pérdida, corrupción o sobrescritura silenciosa de datos o fallo de restore.
2. Descuadre financiero (`Σ netos ≠ 0,00`).
3. Exposición de PII por defecto o fallo XSS/CSP.
4. Pantalla en blanco al actualizar SW o rotura offline core.
5. Bloqueo crítico de accesibilidad o layout móvil.

Aceptado por el PO el 13-dic-2026 (`D-77`) sobre la ejecución automatizada en `staging` (compilación `1ef506a5`); el pintado de países se retiró (`D-68b`). Las correcciones posteriores (PR #96) no se repitieron en `staging`.

Pasos de validación UAT:

- [x] Onboarding, creación de perfil y cambio de tema (`obsidian` / `daylight`).
- [x] Creación de viaje con portada, pintado de países, paradas (lista rápida + búsqueda Nominatim con atribución OSM) y hasta 3 rutas (`activeRouteId` vs `agendaRouteId`).
- [x] Integrantes (con PII sintética), grupos y presupuesto.
- [x] Reservas (puerta, gastos individuales y del fondo) + Agenda (calificación con foto).
- [x] Balance + Fondo común + Registro de pago parcial (`Σ netos = 0,00`) + Exportación (Word / HTML / PDF / PNG).
- [x] Respaldo JSON completo → Borrar todos los datos → Restaurar respaldo → Verificar viajes, fotos y balances idénticos.
- [x] Comprobar versión `1.0.0` visible en **Mi perfil → Acerca de**.

---

## 4b. Comprobación de la Beta tras la candidata (14 al 21-dic-2026)

Cubre los commits posteriores a `662e4af` (`main`): Balance, 12 monedas, exportación selectiva, sincronización de Reservas y botones táctiles.

- [x] `npm run test:ci` — 178 archivos / 1339 tests en verde (21-dic-2026).
- [x] `npm run build` — bundle inicial **595,86 kB** raw / **139,63 kB** transferido, dentro de `ADR-023`; `styles` 166,43 kB (umbral de vigilancia: 170 kB).
- [x] `npm run check:cases` — 18 casos válidos, 17 bloques `net` suman 0,00.
- [x] `npm audit --omit=dev` — 0 vulnerabilidades (21-dic-2026).
- [x] CI de `development` (`4197d8f`, PR #101–#104 + cierre `chore/S07-d79-cierre-beta`): guardarraíles y «App web (lint, typecheck, arquitectura, tests, build, E2E)» en verde.
- [x] Recorrido en `staging` con datos sintéticos (21-dic-2026): validación manual del PO sobre `a46a766` (versión `0.1.0`, exportación selectiva, gasto rápido USD con reparto por partes y comprobante, devolución, saldos `0,00` y sync de Reservas) complementada con recorrido automatizado 7/7 en Chromium escritorio/móvil `390×844` sobre `1307ae0` (SW `1797894323149`: reparto «Por importes», `12` monedas, selector unificado de fechas, `0 px` de desborde y botones táctiles WCAG en `/agenda` y `/reservas`, con `0` errores de consola/red).
- [x] Aceptación del PO de esa comprobación (decisión `D-79`, 21-dic-2026).
- [x] Comprobación en Chrome de escritorio sobre producción (22-dic-2026): Service Worker `activated` con control de la página, actualización de la versión anterior a `main-IDTOPYQQ.js` tras una recarga, «Acerca de» muestra `0.1.0` y `0` errores o avisos en consola. Prueba en móvil físico confirmada por el PO (22-dic-2026): «Acerca de» muestra `0.1.0` y Agenda y Reservas sin desborde lateral; modelo y navegador no registrados.

---

## 5. Publicación y Puerta `V1 → V2` (solo tras aprobación explícita del PO)

- [x] Ronda 11 del PO (`D-63`..`D-73`) aprobada el 10-dic-2026 y sus condiciones aplicadas en `chore/S07-release-v1`: E2E de `TV1-027` reactivado (`D-68`), E2E de `P05` (`D-67`), tests de `RN-27` (`D-65`), fixtures `D-66` y puerta única `D-70`.
- [x] PR #66 (`fix/onboarding-anclas`) fusionado con CI en verde antes del tag (`D-72`, `91b6c3f`).
- [x] Luz verde explícita del PO para etiquetar, tras `D-60` (✔) y `D-62` (✔, `D-77`). Aprobada por el PO el 22-dic-2026.
- [x] Merge de `chore/S07-release-v1` en `main` (`bc729e4`), `#83` y `#85` (`675e42a`), y candidata `V1.0.0` integrada en `development` y `staging` (`#86`–`#92`, `2802caa`, limpieza `trip-card` y cierre `T9` en `chore/S07-cierre`, pendiente de UAT y PR `staging → main`).
- [x] Crear tag anotado `git tag -a v0.1.0 -m "Release Traveler Beta 0.1.0"` y GitHub Release (22-dic-2026, sobre `main` en `ad339b9`; release marcada como prerelease).
- [x] Promover a producción la Beta `0.1.0`: PR #106 (`staging → main`) fusionado el 22-dic-2026 (`b49d74b`).
- [x] Promover a producción: PR #99 (`staging → main`) fusionado el 14-dic-2026 (`662e4af`); `traveler.apps.serbaros.com` (dominio provisional) sirve los cambios. El tag `v0.1.0` (`ADR-025`) se creó el 22-dic-2026.
- [x] Puerta Beta → V1 (backend) cumplida, 5 de 5 (22-dic-2026): Beta aceptada (`D-77`, `D-79`), backup y restore probados, dominio documentado (PR #115), seguridad y privacidad revisadas para la app sin servidor, y fixtures financieros aprobados. Evidencia en `docs/agent-work/S08-arranque.md` §1.
