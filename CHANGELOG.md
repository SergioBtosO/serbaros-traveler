# Registro de cambios (CHANGELOG)

Todos los cambios notables de **Traveler by Serbaros** se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Versionado Semántico](https://semver.org/lang/es/).

## [Sin publicar]

### Corregido

- **Importar o restaurar un respaldo ya no pierde reservas.** Si varias reservas de una misma parada compartían clave de origen (por ejemplo, dos actividades añadidas desde «Por destino»), al importar un respaldo `v6` o restaurar una copia local solo se conservaba la primera, y los gastos bajaban. Ahora se conservan todas. Los respaldos hechos antes de esa pérdida conservan todas las reservas: basta con volver a importarlos o restaurarlos.

## [0.1.0] - 2026-12-22

> Release del 22-dic-2026 (UAT `D-62` aceptada en `D-77` sobre la candidata del 13-dic, con el trabajo posterior listado abajo; recorrido en staging aceptado en `D-79`; numeración según `ADR-025`). En producción desde el PR #106 (`staging → main`).

Primera versión **Beta (Local-First Web/PWA)** construida con Angular 22, TypeScript strict, Zard UI, Tailwind CSS v4, Dexie/IndexedDB, D3/TopoJSON y arquitectura Hexagonal + DDD ligero (`TV1-001`..`TV1-040`, `TVA-001`..`TVA-005`).

### Añadido

- **Fundaciones, marca y arquitectura (`S00`–`S01`, `TV1-001`..`TV1-014`, `TVA-001`..`TVA-005`):**
  - Fuente legacy inmutable en `legacy/index.html` con verificación SHA-256 en `pre-commit` y CI.
  - Arquitectura Hexagonal (`domain`, `application`, `infrastructure`, `presentation`) verificada automáticamente con `dependency-cruiser` y autoprueba de 29 reglas (`arch:selftest`).
  - Identidad visual de Traveler con temas `obsidian` (oscuro) y `daylight` (claro) aplicados antes del primer pintado (`theme-boot.js`, `ThemePort`), fuentes autoalojadas (`Inter` y `Rubik`) e iconos `@ng-icons/lucide` sin CDNs externos.
- **Shell, onboarding, perfil y notificaciones (`S02`, `TV1-015`..`TV1-019`):**
  - Navegación responsiva (barra lateral en escritorio, barra inferior en móvil), enlace «Saltar al contenido», perfil local (`serbaros_traveler_profile_v1`), centro de notificaciones interno y enlace directo a fases del viaje.
- **Dominio de viajes y portabilidad segura (`S03`, `TV1-020`..`TV1-024`, `D-20`..`D-37`):**
  - Alta, edición, duplicado, confirmación al borrar (`D-21`), portada comprimida (`1280×800` JPEG en `FileStorage` / IndexedDB) sin borrado silencioso por cuota (`D1c-1`).
  - Detección no destructiva de claves `LocalStorage` legacy (`v4`, `v3`, `v2`), exportación previa con aviso de PII y respaldo JSON `v6` con vista previa sin sobrescrituras silenciosas.
- **Planificador, mapa del mundo y rutas (`S04`, `TV1-025`..`TV1-030`, `D-38`..`D-42`):**
  - Globo interactivo D3 + TopoJSON (`world-atlas` 110m autoalojado) con zoom, rotación, pellizco táctil, pintado de países, búsqueda de ciudades (lista rápida + Nominatim bajo acción explícita con atribución OSM), hasta 3 rutas alternativas (`activeRouteId` / `agendaRouteId`), orígenes, grupos, integrantes y presupuesto por persona/grupo.
  - Resumen del viaje (`P08`) y bitácora (`ActivityLog`).
- **Reservas, agenda, experiencias y adjuntos (`S05`, `TV1-031`..`TV1-034`, `D-43`..`D-47`):**
  - Puerta de reservas, partidas vinculadas a la ruta de agenda (`agendaRouteId`), calendario de agenda, calificación de experiencias con foto en `FileStorage` y visor lightbox accesible.
- **Finanzas, fondo común, informes y exportación (`S06`, `TV1-035`..`TV1-037`, `D-48`..`D-55`):**
  - Balance y liquidación exacta (`Σ netos = 0,00`), pagos totales/parciales con comprobante por _magic bytes_, tasas propias del viaje, Control de gastos, Fondo común (`P27`/`M06`) y Grupos (`P28`).
  - Exportación a Word (`.doc`), Página web (`.html`), PDF imprimible y Mapa (`PNG`) con saneamiento estricto sin `innerHTML`.
- **PWA, accesibilidad, restore y release V1 (`S07`, `TV1-038`..`TV1-040`, `D-56`..`D-62`):**
  - Service Worker Angular (`@angular/service-worker`), `manifest.webmanifest`, aviso no intrusivo de actualización (`AppUpdatePort`, `D-57`), caché IndexedDB de 30 días para Nominatim (`Dexie v7`) y _kill switch_ `/config/features.json`.
  - Auditoría WCAG 2.1 AA (`@axe-core/playwright`) en `obsidian` y `daylight`, navegación por teclado y responsive (`360`, `768`, `1280` px).
  - E2E de recorrido completo (online, móvil y offline SW), restore/upgrades (`IndexedDB v6 → v7`, `SW N → N+1`), runbook de restore, configuración Netlify + CSP (`netlify.toml`) y versión `0.1.0` visible en Perfil / _Acerca de_.
- **Rediseño UX, marca 2027, estado borrador y candidata de la Beta (`S07`, `D-63`..`D-73`, `#81`–`#92`):**
  - Rediseño UX S07-1 (`D-63`): «Mis viajes» como inicio (sin pantalla `Inicio` separada ni variante `recent` en la tarjeta), dock de acciones contextuales, cabecera plegable, combobox de ciudades, Planificador por pestañas (Resumen, Rutas, Mapa, Integrantes, Grupos, Presupuesto) y avatares en las tarjetas de viaje.
  - Mapa del Planificador a pantalla completa con panel de Paradas/Orígenes y selector compartido de rutas, zoom hasta ×300, etiquetas sin solapes y países derivados de las paradas (`RN-30`) visibles en `P05` Estadísticas (`ADR-004`, `#86`–`#90`).
  - Lista de rutas rediseñada (línea de tiempo, km con miles, tiempo estimado por tramo y selector compartido de rutas) y rediseño de Presupuesto (tarjeta resumen jerárquica, hospedaje gratuito «Casa 0 €» por parada y en bloque, edición en línea de meta y desglose maestro-detalle, `#91`/`#92` + `2802caa`).
  - Marca 2027: isotipos y paleta nuevos, precacheados para uso offline (`D-64`).
  - `P05` Estadísticas: países visitados y por visitar, KPIs globales y mapa (`D-67`).
  - Puerta de aprobación única (3/3) en Reservas, Agenda y Balance; en «Borrador provisional» el Balance solo simula y no registra pagos, aportes ni liquidaciones (`D-70`).
  - Importes con separador de miles siempre: `1.202,00 €` (`D-66`).
  - Despliegue Coolify en 3 entornos (`development`, `staging`, `production`), `lazy-chunks` en `prefetch` (`#84`/`#85`) para evitar pantallas en blanco al desplegar y recuperación ante `TRAVELER_ALREADY_STARTED` en portada (`#81`/`#83`).

### Añadido tras la candidata del 13-dic (14 al 21-dic-2026)

- **Balance:**
  - Gasto rápido con comprobante desde Balance: se guarda como partida de Reservas y entra en el respaldo `v6` (`cd90ab2`).
  - Reparto desigual por partes o por importes en Balance y Reservas (`fe57dc6`).
  - Ingresos y devoluciones en Balance y Reservas (`f868790`).
  - Catálogo de 12 monedas y tasas editables por viaje (`ADR-024`, `d036848`).
- **Exportación selectiva:** se pueden exportar uno o varios viajes elegidos, desde `/respaldo` y desde la tarjeta del viaje (`c4e4151`).
- **Reservas:** al abrir y al sincronizar la ruta se actualizan título, notas, noches y transporte; se retiran las partidas `pending` obsoletas sin edición manual y se muestra el contador de pendientes (`99268fd`).
- **Planificador:** Presupuesto lee siempre lo último que se escribió en el plan (`c1e4e1d`); al reordenar paradas o elegir «Sale desde» se conservan los residentes del destino (`fb05f4b`).
- **Interfaz y accesibilidad:** botones y áreas táctiles unificados según WCAG 2.2 AAA (`f444299`, `13b061d`), noches y días con iconos de luna y sol (`3209f2c`), selector único de rango de fechas sin solapes en Safari (`327cd55`) y aviso de itinerario completado de Agenda plegado a una línea (`cdf2ca6`, `#100`).

### Corregido (UAT del ciclo de viaje, 13-dic-2026)

- Restaurar o importar un respaldo conserva los países de las paradas (`#94`).
- Dar de baja a un integrante ya no reescribe los gastos pagados: conserva su parte y su saldo (`D-16`, `#94`).
- La liquidación «Uno a uno» cuadra con los saldos (`#94`).
- La meta del presupuesto se guarda en la moneda elegida (`#94`).
- Las reservas de Comida y Otros sin ciudad se pueden editar y eliminar desde «Por destino» (`D-47`, `#94`).
- Los orígenes se pueden editar y quitar en Rutas; se retira la conversión de parada en origen (`D-74`, `#94`).
- Balance → Grupos muestra los tipos en español (`#96`).
- La nota de una calificación muestra sus etiquetas, de «Malo» a «Imperdible» (`RN-49`, `D-76`, `#96`).
- En borrador provisional tampoco se puede eliminar un pago, igual que registrarlo (`D-70`).

### Privacidad y seguridad

- **Local-first sin telemetría (`D-07`, `D-52`, `D-61`):** cero analítica, cero cookies, cero peticiones de red pasivas; única salida de red opcional a `https://nominatim.openstreetmap.org` al pulsar «Buscar» en el Planificador.
- **CSP estricta (`ADR-016`):** `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, sin CDNs ni scripts de terceros.
- **PII protegida:** los datos personales de integrantes viven únicamente en `IndexedDB` local y solo se exportan si el usuario marca explícitamente «Incluir datos personales» en `/respaldo`.

### Limitaciones conocidas y hoja de ruta (`D-56`, `ADR-025`)

- **Pospuesto a próximas versiones Beta (`0.x`):** desglose por persona en la sección financiera de informes (`D-54`), tarjetas de hospedaje/comida/transporte en `P04`, actividad reciente en `P06` Notificaciones y trayectos propios `ownleg_*` en reservas.
- **Pospuesto a fases posteriores:** backend NestJS + PostgreSQL + OIDC, sincronización multi-dispositivo y app móvil nativa Capacitor.
