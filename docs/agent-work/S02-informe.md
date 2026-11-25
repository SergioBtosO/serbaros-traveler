# Sprint 2: informe de cierre técnico

> Shell, onboarding y experiencia global. Rama `feature/S02-shell-perfil-dashboard`, 25-nov-2026.
> Estado: **segunda opinión hecha** (aprobar con cambios, sin bloqueantes). Los cambios previos a la fusión están aplicados; ver `docs/second-reviews/S02/`. Falta la aprobación del PO para fusionar.
> El primer PR del sprint (#15, ya fusionado) recogió la mini-ronda del PO (D-20 a D-23) y los guardarraíles de la segunda opinión de S01.

## 1. Estado por historia

| ID | Historia | Estado | Evidencia |
|---|---|---|---|
| TV1-015 | Shell, cabecera, barra lateral y navegación móvil | Hecho | `core/shell`: barra lateral flotante (`zVariant="floating"`, replegable a icono con símbolo T) con las secciones del dashboard del legacy y cajón en móvil; barra inferior en móvil (Inicio, Viajes, Notificaciones, Perfil); cabecera de `80 px` en escritorio (D-22, sin breadcrumb) con controles `h-10 rounded-xl`, «Nuevo viaje», campana, tema y menú del Viajero. Accesibilidad: «Saltar al contenido», `aria-current` y foco en el título tras navegar (ver §5) |
| TV1-016 | Onboarding y bienvenida | Hecho | Portada `/bienvenida` (P01) con los textos del legacy y el formulario dos veces; guards `requireTraveler` y `requireNoTraveler`; transición al inicio |
| TV1-017 | Dashboard: recientes, lista y tabs | **Parcial** | Inicio (5 KPI con el cálculo del legacy, recientes y módulos), Mis viajes (buscador, rejilla y estados vacío, sin coincidencias, carga y error), Finanzas y Estadísticas en estado vacío. Sin viajes hasta S03: crear abre una página provisional, y editar, duplicar y eliminar (con confirmación, D-21) llegan con trips **Aplazado a S03 (segunda opinión S02, M3):** «crear/abrir/editar» pasa a TV1-020/TV1-021, con los casos de uso de creación y edición de viajes. |
| TV1-018 | Perfil local y apariencia | Hecho | Perfil en IndexedDB (Dexie) tras `TravelerProfileRepository`; renombrar (RN-65), tema y cerrar sesión con confirmación (D-20, D-21); `theme-color` según el tema elegido (m6). Pendiente de S03: KPI del Viajero, respaldo JSON y «Borrar todos los datos» (F-Q11) |
| TV1-019 | Pendientes, actividad y enlaces internos | **Parcial** | Política RN-66 con las claves del legacy (`start_`, `pend_`, `nohome_`, `trvpend_`), vistas en el perfil (RN-67), badge «9+», enlaces internos al espacio del viaje (J24). Sin viajes hasta S03: estados vacíos **Aplazado a S03 (M3):** «destino correcto» con viajes reales, cuando el ACL de trips de TV1-021 sustituya a `NoTripsYetAlertSource`. El enlace de cada destino ya tiene test (`notification-target.spec.ts`). |

## 2. Decisiones técnicas del sprint

1. **Dexie entra en S02, solo para el perfil.** Sin persistencia, la portada saldría en cada recarga. `TravelerDb` v1 solo tiene la tabla `profile`; S03 añade viajes y la migración del legacy en una versión nueva del esquema.
2. **M3, dónde vive Dexie (DR-13b):** el esquema `TravelerDb` está en `shared/infrastructure/db/`, y los repositorios de cada feature en `features/<x>/infrastructure/dexie/`. Lo hace cumplir dependency-cruiser y lo prueba la autoprueba.
3. **El perfil legacy no se migra todavía.** Con la clave `serbaros_traveler_profile_v1` el Viajero vuelve a escribir su nombre. La migración (T-Q3) es de S03.
4. **Puertos de lectura de viajes con adaptadores provisionales:** `TripMetricsSource` (reporting) y `TripAlertSource` (notifications) devuelven listas vacías (`NoTripsYet*`). S03 los sustituye por ACL sobre la public-api de trips sin tocar dominio ni presentación.
5. **Notificaciones vistas por ACL:** notifications lee y marca las vistas mediante la public-api de profile (`GetProfileQuery`, `MarkNotificationsSeen`), porque viven en el perfil (C1).
6. **Confirmación única (D-21):** `shared/ui/confirm-dialog` envuelve el `alert-dialog` declarativo de Zard. Su servicio pinta la descripción con `[innerHTML]`. DR-12 lo detectó al instalarlo, así que ESLint prohíbe importar el servicio, y la plantilla del contenedor queda como excepción documentada.
7. **Ciclo interno de Zard:** `alert-dialog-ref` ↔ contenedor. DR-09 excluye el código copiado de Zard.
8. **Marca (manual §7 y §9):** el componente `shared/ui/brand-logo` soporta las variantes `compact`, `full`, `mark` y `mark-small` alineadas con los tamaños de producción (`legacy/index.html`): `46 px` compacto en cabecera móvil, `48 px` completo en sidebar flotante expandido / símbolo T `mark-small` de `26 px` al replegarse, `36 px` completo en pies de app, `52 px` / `60 px` completo en cabecera de portada y `40 px` compacto en pie de portada con «© 2026 Serbaros Developing Technology». El favicon (SVG e ICO) y el icono de iPhone salen del paquete de marca.
   - **Un solo SVG para los dos temas:** el componente `shared/ui/brand-logo` es el SVG del paquete con los colores cambiados por las variables `--tr-*`.
   - **Revisión de seguridad:** los SVG solo contienen trazados, sin scripts ni referencias externas.
   - **Para S07:** el `manifest.json`, los iconos de la PWA y las imágenes para redes; los marcadores del mapa, para S04.
9. **El espacio del viaje** (`/viajes/:tripId/planificador|reservas|agenda|balance`) existe como destino de los enlaces internos, con páginas provisionales hasta S04–S06.

## 3. Comandos y resultados (en local, 25-nov-2026, dentro de `app/`)

| Paso | Resultado |
|---|---|
| `npm run lint` | Sin errores |
| `npm run format:check` | Sin diferencias |
| `npm run typecheck` | Sin errores (app, tests y E2E) |
| `npm run arch` | Sin violaciones (211 módulos) |
| `npm run arch:selftest` | 49 infracciones sembradas en 22 reglas, sin falsos positivos (tras la segunda opinión) |
| `npm run check:cases` | 18 casos; 17 bloques `net` suman 0,00 |
| `npm run test:ci` | 14 archivos y 87 tests, incluido el contrato de `TravelerProfileRepository` en memoria y en Dexie con fake-indexeddb |
| `npm run build` | **Aviso de presupuesto:** 619 kB iniciales (153 kB transferidos) frente al aviso de 500 kB (ver §4) |
| `npm run e2e` | 20 pruebas (incluyen el logo y el favicon de la marca) (10 escenarios en escritorio y móvil): 19 pasan y 1 se omite en móvil a propósito (teclado). Cubren portada, onboarding con persistencia, navegación y foco, «Saltar al contenido», cerrar sesión (cancelar y confirmar), renombrar, notificaciones vacías, enlace interno, tema con `theme-color` y ausencia de cookies |

**Avisos locales de `ng lint`:** en este equipo `ng lint` muestra 4 avisos «Unused eslint-disable directive» en líneas sin ninguna directiva. ESLint directo y la CI no dan ninguno. No vienen de los cambios del sprint.

**Memoria del equipo local:** con la memoria virtual del equipo casi agotada por otras aplicaciones, el build y la E2E en paralelo fallaron una vez por falta de heap. Con `--workers=1` pasan todas. En la CI no aplica.

## 4. Riesgos y pendientes

| Tipo | Descripción | Cuándo |
|---|---|---|
| Riesgo | Bundle inicial de 619 kB, por encima del aviso. Dexie entra en el arranque porque los guards necesitan el perfil antes de la primera pantalla | S07 (rendimiento): separar Dexie del bundle inicial, o medir y ajustar el presupuesto con ADR |
| Pendiente | ACL de trips para `TripMetricsSource` y `TripAlertSource`; acciones de la tarjeta de viaje; «Nuevo viaje» real (M02) | S03 |
| Pendiente | Migración del perfil legacy (T-Q3), respaldo JSON, «Borrar todos los datos» (F-Q11), KPI del perfil (RN-69) | S03 |
| Pendiente | Propagar el nombre a las fichas de integrante (RN-65, `LinkedMemberRenamer`) | S03 |
| Pendiente | Finanzas y Estadísticas del dashboard | S06 |
| Pendiente | Segunda opinión de S02 y aprobación del PO | Antes de fusionar |

## 5. Ajuste visual post-cierre de `TV1-015` y marca (26-nov-2026)

> Rama `fix/S03-brand-logo-sizes` (posterior a los PR #16–#18). Validado visualmente por el usuario.

- **Variantes y tamaños del logo (`shared/ui/brand-logo`, `shell`, `onboarding`):** alineados con producción (`legacy/index.html`) e incorporada la firma `--tr-muted` en `full` y el símbolo T aislado (`mark`, `mark-small` desde `docs/brand/assets/simbolo/svg/`).
- **Menú lateral flotante (`shell.component.html`):** `<z-sidebar zVariant="floating" zCollapsible="icon">` con cabecera de `72 px` (`80 px` totales con el margen flotante `p-2`) y separador inferior; al replegar muestra el símbolo T (`26 px`) centrado y separa verticalmente los iconos (`pt-3`, `gap-1.5`).
- **Cabecera global y controles (`shell`, `notification-bell`, `theme-toggle`):** altura `md:h-20` (`80 px`), `bg-background/95 backdrop-blur-md shadow-sm`, y acciones unificadas a `h-10 rounded-xl` con borde y fondo `bg-card/70`.
- **Verificación tras el último cambio en `app/`:** `npm run lint` (0 errores; 3 warnings preexistentes), `npm run format:check`, `npm run typecheck`, `npm run arch` (218 módulos, 735 dependencias), `npm run arch:selftest` (59 infracciones en 27 reglas), `npm run check:cases` (18 casos), `npm run test:ci` (**21 ficheros / 112 tests pasados**, incluidos `brand-logo.component.spec.ts` y el test del sidebar flotante/replegado en `app.spec.ts`) y `npm run build` (`dist/serbaros-traveler`). E2E Playwright pendiente de ejecución en CI por falta de binario local de Chromium.
