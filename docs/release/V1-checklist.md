# Checklist de Release V1 (`v1.0.0`) y Puerta `V1 → V2`

> Referencias: `D-58`, `D-59`, `D-60`, `D-61`, `D-62`, `ADR-004`, `ADR-016`, `ADR-023`.

---

## 1. Pre-release automático (completado antes de la preview)

- [x] `app/package.json` y `app/package-lock.json` en versión `1.0.0`.
- [x] Versión `1.0.0` visible en **Mi perfil → Acerca de** (`data-testid="app-version"`).
- [x] `CHANGELOG.md` en raíz con historias `TV1-001`..`TV1-040`, privacidad y limitaciones `D-56`.
- [x] `netlify.toml` en raíz sincronizado con `app/tools/csp.mjs` (`node app/tools/check-netlify-csp.mjs` OK).
- [x] `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run arch`, `npm run arch:selftest`, `npm run check:cases` — todos OK.
- [x] `npm run test:ci` — 158 archivos / 1193 tests en verde.
- [x] `npm run build` — bundle inicial dentro de `ADR-023` (≤ 650 kB raw / ≤ 180 kB transferido).
- [x] `npm run e2e` — suite completa en verde (incluye recorrido integrado offline, `@axe-core/playwright`, responsive `360`/`768`/`1280` px y upgrade `IndexedDB` + `SW N → N+1`).
- [x] `npm audit --omit=dev` — `0` vulnerabilidades en runtime.

---

## 2. Preview HTTPS en Netlify (`D-59`, antes del tag `v1.0.0`)

- [ ] Desplegar preview en Netlify desde `main` (o rama de release) sin pisar producción (`traveler.serbaros.com`).
- [ ] Verificar en Network/DevTools sobre la URL de preview:
  - Cabecera `Content-Security-Policy` activa y sin errores en consola.
  - `Cache-Control: no-cache, no-store, must-revalidate` en `/index.html`, `/ngsw.json`, `/ngsw-worker.js`, `/manifest.webmanifest` y `/config/features.json`.
  - Cero peticiones externas pasivas (`D-61`).

---

## 3. Prueba física móvil (`D-60`, ejecutada por el PO sobre la preview)

Registrar dispositivo(s) y resultado antes de etiquetar `v1.0.0`:

- **Dispositivo / SO / Navegador:** *(completar por el PO, p. ej. Android / iOS)*
- [ ] Instalación PWA («Añadir a pantalla de inicio» / instalar app) y apertura en modo `standalone`.
- [ ] Navegación offline tras la primera carga (activar modo avión y recorrer Inicio, Mis viajes, Planificador, Agenda y Balance).
- [ ] Globo D3 en dispositivo físico: giro táctil con un dedo y **pellizco con dos dedos** (zoom) + rotación fluida sin bloqueos.

---

## 4. Guion UAT (`D-62`, ejecutado por el PO sobre la preview)

Criterio de aceptación: **0 defectos críticos abiertos**. Son **defectos críticos**:
1. Pérdida, corrupción o sobrescritura silenciosa de datos o fallo de restore.
2. Descuadre financiero (`Σ netos ≠ 0,00`).
3. Exposición de PII por defecto o fallo XSS/CSP.
4. Pantalla en blanco al actualizar SW o rotura offline core.
5. Bloqueo crítico de accesibilidad o layout móvil.

Pasos de validación UAT:
- [ ] Onboarding, creación de perfil y cambio de tema (`obsidian` / `daylight`).
- [ ] Creación de viaje con portada, pintado de países, paradas (lista rápida + búsqueda Nominatim con atribución OSM) y hasta 3 rutas (`activeRouteId` vs `agendaRouteId`).
- [ ] Integrantes (con PII sintética), grupos y presupuesto.
- [ ] Reservas (puerta, gastos individuales y del fondo) + Agenda (calificación con foto).
- [ ] Balance + Fondo común + Registro de pago parcial (`Σ netos = 0,00`) + Exportación (Word / HTML / PDF / PNG).
- [ ] Respaldo JSON completo → Borrar todos los datos → Restaurar respaldo → Verificar viajes, fotos y balances idénticos.
- [ ] Comprobar versión `1.0.0` visible en **Mi perfil → Acerca de**.

---

## 5. Publicación y Puerta `V1 → V2` (solo tras aprobación explícita del PO)

- [ ] Luz verde explícita del PO tras `D-60` y `D-62`.
- [ ] Merge de `chore/S07-release-v1` en `main` y ejecución de cierre `T9` (`chore/S07-cierre`).
- [ ] Crear tag anotado `git tag -a v1.0.0 -m "Release Traveler V1.0.0"` y GitHub Release.
- [ ] Promover a producción cuando el PO lo autorice.
