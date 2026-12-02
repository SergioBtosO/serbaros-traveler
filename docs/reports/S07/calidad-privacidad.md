# S07 · Auditoría de calidad, rendimiento móvil, privacidad y seguridad cliente (`TV1-040b`)

> Fecha: 03-dic-2026 · Rama: `chore/TV1-040b-calidad-privacidad` · Build de producción: `ng build` (`app/dist/serbaros-traveler/browser`).

---

## 1. Presupuesto de bundle (`ADR-023`)

| Métrica (`ng build` producción) | Medido | Límite `ADR-023` | Estado |
|---|---|---|---|
| Bundle inicial (`main` + `styles`, raw) | **539,32 kB** (`main`: 428,80 kB, `styles`: 110,52 kB) | ≤ 650 kB (`warning`) / 850 kB (`error`) | Cumple |
| Bundle inicial (transferido estimado) | **133,67 kB** (`main`: 118,88 kB, `styles`: 14,80 kB) | ≤ 180 kB | Cumple |
| Chunks diferidos principales | `shell-routes` 215,44 kB · `planner-page` 132,37 kB · `balance-page` 80,24 kB · `data-portability-routes` 63,89 kB | Carga diferida por ruta (`loadChildren` / `loadComponent`) | Cumple |

> Nota: `main` queda en `428,80 kB` raw (< ~560 kB), por lo que no ha sido necesario diferir `CanvasImageCompressor` (`[O2]`).

---

## 2. Rendimiento móvil (emulación `Pixel 7`, `serve-dist.mjs` con CSP activa)

Medición real con `PerformanceObserver` sobre el build de producción servido con `serve-dist.mjs` (puerto `4406`, 03-dic-2026):

| Indicador | Valor medido | Umbral objetivo | Estado |
|---|---|---|---|
| `LCP` en `/bienvenida` y `/` | **344 ms** | ≤ 2.500 ms | Cumple |
| `CLS` en `/bienvenida` y `/` | **0** | ≤ 0,1 | Cumple |
| Latencia de interacción (`Acercar mapa`, proxy `INP`) | **184 ms** | ≤ 200 ms | Cumple |
| Carga de onboarding → `/` (IndexedDB + navegación) | **405 ms** | — | Fluido |
| Renderizado completo del globo D3 + TopoJSON (`177` países) | **835 ms** | — | Fluido |

---

## 3. Privacidad, telemetría, Cache API y logs (`D-07`, `D-52`, `D-61`)

- **Cero telemetría pasiva (`D-61`):** verificadas `0` peticiones externas salientes al navegar sin acción explícita de búsqueda (`externalRequests = []`). La única salida de red permitida sigue siendo `https://nominatim.openstreetmap.org` cuando el usuario pulsa «Buscar» en el Planificador (`ADR-015`).
- **Cache API limpia (`e2e/pwa.spec.ts`):** `ngsw-config.json` excluye `/config/**` y no define `dataGroups`; no se almacenan datos de usuario ni respuestas de Nominatim en Cache API.
- **PII fuera de logs y caché (`D-07`, `D-52`):**
  - El perfil (`serbaros_traveler_profile_v1`) guarda únicamente `id`, `name`, `createdAt` y `seenNotificationIds`.
  - `geocodeCache` (Dexie `v7`, TTL 30 días) guarda solo consultas de ciudades normalizadas y coordenadas públicas, sin PII, y se limpia en «Borrar todos los datos».
  - Los fixtures y E2E usan exclusivamente datos sintéticos (`@example.com`, `X000000nT`), verificado por el job `Guardarraíles del repositorio` en CI.
- **Sin cookies:** verificado en `e2e/smoke.spec.ts` (`context.cookies() === []`).

---

## 4. CSP y cabeceras de hosting Netlify (`D-59`, `ADR-016`)

- Creado [`netlify.toml`](../../../netlify.toml) en raíz con:
  - `publish = "app/dist/serbaros-traveler/browser"` y fallback SPA `/* -> /index.html` (`200`).
  - Cabeceras de seguridad en `/*`: `Content-Security-Policy` idéntica a [`app/tools/csp.mjs`](../../../app/tools/csp.mjs), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` y `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
  - `Cache-Control: no-cache, no-store, must-revalidate` en `/index.html`, `/ngsw.json`, `/ngsw-worker.js`, `/manifest.webmanifest` y `/config/features.json`.
  - Caché larga `immutable` (`max-age=31536000`) para bundles con hash (`main-*.js`, `chunk-*.js`, `styles-*.css`) y fuentes `.woff2`.
- Verificación automática de sincronización mediante [`app/tools/check-netlify-csp.mjs`](../../../app/tools/check-netlify-csp.mjs): **OK** (`netlify.toml` coincide exactamente con `app/tools/csp.mjs`).

---

## 5. Auditoría de dependencias (`npm audit`)

- **Dependencias de producción (`npm audit --omit=dev`):** **`0` vulnerabilidades** (`found 0 vulnerabilities`).
- **Dependencias de desarrollo (`npm audit`):** `8` vulnerabilidades (`1` critical en `cross-spawn` 7.0.0–7.0.6, solo Windows batch spawning en tooling local; `7` moderate en `minimatch` bajo `@typescript-eslint/*` ≤ 8.72.2). Ninguna entra en el bundle de producción ni en el runtime del navegador.
