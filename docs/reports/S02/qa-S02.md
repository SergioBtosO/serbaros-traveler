# S02: informe de QA

> Informe de `docs/reports/S02/`, comprometido en la segunda opinión de S02 (`m9`, ver `docs/second-reviews/S02/s02-resolucion.md`).
> Recoge la evidencia de calidad del cierre de S02 (PR #16, fusionado en `96cf3e3` el 25-nov-2026). El detalle por historia está en `docs/agent-work/S02-informe.md`.

## 1. Ejecución

Comprobaciones ejecutadas en `app/` (ADR-022) sobre el commit de fusión `96cf3e3`:

| Comprobación | Entorno / origen | Resultado |
|---|---|---|
| `npm run lint` | Local (Windows 11) | 0 errores; 4 avisos locales conocidos «Unused eslint-disable directive» (`e2e/smoke.spec.ts:12`, `dropdown.component.ts:251`, `tabs.component.ts:240`, `main.ts:5`). ESLint directo y CI sin avisos |
| `npm run format:check` | Local (Windows 11) y CI (`45700167566`) | Sin diferencias |
| `npm run typecheck` | Local (Windows 11) y CI (`45700167566`) | Sin errores (`tsconfig.app.json`, `tsconfig.spec.json` y `tsconfig.e2e.json`) |
| `npm run arch` | Local (Windows 11) y CI (`45700167566`) | Sin violaciones (`211 modules, 699 dependencies cruised`) |
| `npm run arch:selftest` | Local (Windows 11) y CI (`45700167566`) | 49 infracciones sembradas detectadas en 22 reglas y ningún falso positivo |
| `npm run check:cases` | Local (Windows 11) y CI (`45700167566`) | 18 casos con esquema válido; 17 bloques `net` suman `0.00` |
| `npm run test:ci` | Local (Windows 11) y CI (`45700167566`) | 14 archivos y 87 tests pasan (incluye contrato de `TravelerProfileRepository` en memoria y Dexie con `fake-indexeddb`, y fallo de lectura `failReads`) |
| `npm run build` | Local (Windows 11) | **Aviso de presupuesto:** `619.42 kB` iniciales (`main` `529.46 kB` + `styles` `89.96 kB`; `153.47 kB` transferidos), frente al aviso de `500 kB` |
| `npm run e2e` | CI Ubuntu (`45700167566`, `96cf3e3`) | 19 pasan y 1 se omite (teclado en móvil) de 20 (`21.0s`), con la CSP de ADR-016 |
| CI del PR #16 | GitHub Actions (`45699629597`, `3fafba6`) | Ambos jobs (`Guardarraíles del repositorio` y `App web`) en `SUCCESS` |
| CI del merge en `main` | GitHub Actions (`45700167566`, `96cf3e3`) | Ambos jobs (`Guardarraíles del repositorio` y `App web`) en `SUCCESS` |

Nota local de esta sesión: `npx playwright test --workers=1` no pudo ejecutarse en local porque el binario `chromium_headless_shell-1255` no estaba descargado en `%LOCALAPPDATA%\ms-playwright`; la cobertura E2E de `96cf3e3` queda acreditada en el run `45700167566` de la CI (y en el `45699629597` del PR #16).

## 2. Pruebas negativas y guardarraíles (M1, M2 y autoprueba)

- **DR-12b (`alert-dialog` de Zard, M1):** tras `3fafba6`, `npm run arch:selftest` siembra 49 infracciones en 22 reglas (frente a 43 en 21 reglas antes de M1), incluyendo import relativo, `/index` e import directo del contenedor de `alert-dialog`, así como `setProperty`, `setAttribute('srcdoc', …)` y `Object.assign` con `innerHTML`/`outerHTML`, comprobando además que `setAttribute('title', …)` sigue permitido.
- **Resiliencia ante fallo de lectura de IndexedDB (M2):** los tres casos de uso de `profile` (`StartAsTraveler`, `RenameTraveler`, `MarkNotificationsSeen`) envuelven `get()` en `try` devolviendo `PROFILE_UNAVAILABLE`, probado con `failReads` en `profile.use-cases.spec.ts` y en `onboarding.page.spec.ts` (aviso al usuario y liberación de `busy`).
- **CSP (ADR-016):** la suite E2E verifica en CI la ausencia de violaciones de CSP y errores de consola en los 10 escenarios (escritorio y Pixel 7).

## 3. Marca y accesibilidad

- Activos de marca verificados byte a byte respecto a `docs/brand/assets/web/*` (`favicon.svg`, `favicon.ico`, `apple-touch-icon.png`) sin scripts ni referencias externas.
- Contraste del badge de notificaciones en tema `obsidian`: identificado en la segunda opinión (`m3`, `bg-destructive` da ~2,9:1 frente al 4,5:1 requerido). Planificado en el primer PR técnico de S03 con `#E11D48` y texto blanco (4,70:1 según manual §10).

## 4. Pendientes de QA transferidos a S03

Según `docs/second-reviews/S02/s02-resolucion.md`:

- **Regla de arquitectura M4:** lista blanca para `application` y kernel + prohibición `features/** → core/**` + sondas en `tools/arch-selftest` (primer PR técnico de S03).
- **Tablas Dexie por feature (`m11`):** interfaz por feature sobre `TravelerDb` antes del ACL de `trips`.
- **Paridad y accesibilidad (`m1`, `m3`, `m4`, `m6`):** saludo `Hola, {nombre}`, dos iniciales (`getInitials`), badge `#E11D48` en campana y barra inferior, fecha relativa en actividad, título visible en móvil y encabezados `h3` en perfil.
- **Cobertura (`m8`) y limpieza (`m10`, `O3`):** tests de `NotificationsStore`, `ProfileSeenNotificationsStore`, errores de `DashboardStore` y `ConfirmDialogComponent`; retirar `tabs`, registrar el fallo de `SetTheme` y limpiar código muerto en `ProfileStore`.
- **Alcance aplazado de `TV1-017` y `TV1-019` (M3):** crear/abrir/editar viajes y destino real de notificaciones al introducir `trips` y sus ACL (`TV1-020`/`TV1-021`).
- **Decisión de bundle (`m7`):** decidir en S03 entre `import('dexie')` diferido (y revisar CDK en el arranque) o un ADR de presupuesto frente al aviso actual de `619.42 kB`.
- **Verificaciones diferidas (`O5`, `O6`, `O7`):** foco al cerrar el diálogo abierto desde menú en E2E, regex de `.spec.ts` en `.dependency-cruiser.cjs` y escaneo de PII en `app/src/**/testing`.
