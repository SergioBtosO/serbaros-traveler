# S02: revisión independiente y segunda opinión (`second-reviewer`)

> **Agente:** `second-reviewer`, en modo solo lectura. Las sondas, el build y la E2E se hicieron en una copia en el scratchpad de la sesión, con una unión NTFS hacia `app/node_modules` que se retiró con `rmdir` al terminar. Al acabar, `git status` del repo sigue limpio (0 cambios) y no queda `app/.arch-selftest/`.
> **Fecha:** 25-nov-2026
> **Alcance auditado:** TV1-015 a TV1-019 en la rama `feature/S02-shell-perfil-dashboard`, HEAD `4537e83`, PR #16. También lo que el PR #15 (fusionado como `9669689`) aportó a S02: D-20 a D-23 y los guardarraíles de la segunda opinión de S01.
> **Skills de referencia:** `code-review`, `hexagonal-architecture` y `ddd-light-modeling`.

---

## 1. Resumen ejecutivo

**Veredicto:** **APROBAR CON CAMBIOS**. No hay bloqueantes. S03 puede empezar con observaciones, pero hay que cerrar M1, M2 y M4 antes de que S03 escriba código de persistencia o de migración.

S02 deja un shell sólido y bien desacoplado:
- Las cuatro capas se respetan en `profile`, `notifications` y `reporting`.
- Los nuevos puertos (`TravelerProfileRepository`, `TripMetricsSource`, `TripAlertSource` y `SeenNotificationsStore`) tienen adaptadores provisionales sustituibles.
- Hay un ACL real hacia la public-api de profile.
- Dexie está tras un repositorio que valida lo que lee, y lo prueba un contrato compartido entre memoria y fake-indexeddb.
- DR-15 y DR-13b se hacen cumplir, y la autoprueba corre en la CI.
- Las decisiones D-20, D-21 y D-22 se cumplen con fidelidad. El texto de cerrar sesión es literal del legacy (l. 14432).
- Las claves RN-66 (`start_`, `pend_`, `nohome_`, `trvpend_`) y la sustitución de las vistas de RN-67 coinciden con `buildNotifications` (l. 14540–14621).
- Todas las cifras del informe coinciden con lo medido, salvo los módulos (207 frente a 209).

Lo que hay que corregir:
1. **La excepción de DR-12 para el `alert-dialog` de Zard se puede saltar.** La prohibición de importar el servicio solo cubre dos rutas literales. Con una ruta relativa, con `/index` o importando el contenedor directamente, ESLint no dice nada.
2. **El onboarding se queda bloqueado sin salida si IndexedDB falla.** El botón se queda desactivado y no se muestra ningún mensaje.
3. **TV1-017 y TV1-019 constan como «Hecho» sin cumplir criterios del backlog** («Crear/abrir/editar» y «destino correcto»), y no hay ninguna decisión registrada que lo justifique.
4. **Las reglas de arquitectura tienen un hueco transitivo.** `application` (también la del kernel) puede importar `shared/ui` y `core/`, y a través de ellos Angular.

Además hay varias desviaciones menores de fidelidad que no constan como decisión: «Hola, {nombre}», iniciales del avatar, secciones de la portada, tarjeta de viaje y badge en la barra inferior. También quedan desfases documentales, como la matriz de paridad y §3/§4 de `hexagonal-architecture.md`.

---

## 2. Comprobaciones realizadas (evidencia verificada)

Entorno: Windows 11 y Node 24.22.3.

| Comprobación | Comando / archivo | Resultado |
|---|---|---|
| Árbol y rama | `git status`, `git log main..HEAD` | **OK.** Limpio. Siete commits, de `c84f4ae` a `4537e83` |
| Legacy intacto | `cd legacy && sha256sum -c SHA256SUMS`; `git diff main...HEAD --stat -- legacy` | **OK.** `index.html: OK` y `reference/index-diseno.html: OK`. El diff no toca `legacy/` |
| Lint | `npm run lint` (ng lint) | **OK.** 0 errores y 4 avisos «Unused eslint-disable directive» (`e2e/smoke.spec.ts:12`, `dropdown.component.ts:251`, `tabs.component.ts:240`, `main.ts:5`). `npx eslint src e2e` directo da 0 avisos, como dice el informe |
| Formato | `npm run format:check` | **OK** |
| Typecheck | `npm run typecheck` (app, spec y e2e) | **OK** |
| Límites | `npm run arch` | **OK.** «no dependency violations found (**209** modules, 688 dependencies)». El informe dice 207: está desfasado tras `4537e83` |
| Autoprueba | `npm run arch:selftest` | **OK.** «43 infracciones sembradas detectadas (21 reglas) y ningún falso positivo» |
| Casos financieros | `npm run check:cases` | **OK.** 18 casos; 17 bloques `net` suman 0,00 |
| Unit, contrato y componentes | `npm run test:ci` | **OK.** 12 archivos y 80 tests |
| Build (copia) | `ng build` | **Aviso de presupuesto.** 619,19 kB iniciales (153,30 kB transferidos). `main` pesa 529,23 kB. Por paquete (`--stats-json`): `@angular/core` 174,9 kB, **`dexie` 134,2 kB**, `@angular/router` 97,4 kB, `@angular/cdk` 69,4 kB y `tailwind-merge` 40,6 kB |
| E2E (copia) | `playwright test --workers=1` | **OK.** 19 pasan y 1 se omite (teclado en móvil) de 20 |
| CI del PR #16 | `gh pr view 16` | **OK.** Run `45696201673` sobre `4537e83`: los dos jobs en `SUCCESS` |
| Activos de marca | `sha256sum app/public/* docs/brand/assets/web/*` | **OK.** `favicon.svg`, `favicon.ico` y `apple-touch-icon.png` son idénticos byte a byte a los del paquete. Sin `script`, `href` ni `on*=` |
| Colores del logo | `traveler-tokens.css` frente a `logo/svg/traveler-logo-compact-{light,dark}.svg` | **OK.** `--tr-*` coincide con los colores del paquete. Oro sobre el sidebar claro (`#FBFAF6`): 3,65:1, válido para un gráfico |
| PII | `SAMPLE_PROFILE`, E2E y grep de patrones | **OK.** Solo hay datos sintéticos («Viajera de prueba», «Viajera E2E») |
| Sondas de reglas (copia) | 10 archivos sembrados más depcruise y eslint | Ver M1 y M4: **0 de 7** sondas de depcruise detectadas y **2 de 5** variantes de import del servicio de Zard detectadas |

---

## 3. Validación por historia y DoD

| ID | Criterio (backlog) | Estado verificado | Evidencia |
|---|---|---|---|
| `TV1-015` | Responsive, teclado y focus states; componentes Zard reales | **Cumplido con notas** | `core/shell/shell.component.{html,ts}`: sidebar Zard, cajón en móvil, barra inferior, skip link, `aria-current` y foco en el `h1` tras navegar. Lo cubren E2E y `app.spec.ts`. Notas: el `h1` es `sr-only` en móvil (m6) y la barra inferior no tiene badge (m3) |
| `TV1-016` | CTA y transición al dashboard probados | **Cumplido con notas** | `onboarding.page.ts`, guards y E2E J01. Faltan secciones y textos del legacy (m2), y falta el saludo «Hola, {nombre}» (m1) |
| `TV1-017` | **Crear/abrir/editar**; estados vacío, carga y error | **Parcial** | Están los estados y los KPI. «Nuevo viaje» lleva a un placeholder y no existen editar ni duplicar. El informe dice «Hecho con alcance S02» sin decisión registrada (M3) |
| `TV1-018` | Campos protegidos; el tema persiste y se aplica antes del primer render | **Cumplido con notas** | Perfil Dexie, D-20, D-21, `theme-color` y E2E del tema con el bundle bloqueado. Nota: los errores de lectura de IndexedDB bloquean el onboarding (M2) |
| `TV1-019` | Badge, leído y no leído, y **destino correcto** | **Parcial** | La política y las claves son correctas y tienen tests de dominio. Sin viajes no se puede verificar el destino. El E2E «J24» navega por URL y no desde una notificación. `notificationLink` y el badge «9+» no tienen ningún test (m8) |

### Checklist de la DoD de S02 (guía S02 §6 y §7)

- [~] **Flujos globales completos:** J01 y la parte de J25 de S02 están completos. En J24 y en «crear/editar» falta la parte que depende de trips (M3).
- [x] **UI desacoplada:** los stores solo invocan casos de uso. No hay `localStorage` ni Dexie en presentation (DR-05, DR-13 y DR-13b en verde).
- [x] **Pruebas de navegación:** E2E de navegación, foco, `aria-current` y skip link.
- [~] **Responsive y accesible:** cumple en lo esencial. Las excepciones están en m3 (contraste del badge en obsidian) y m6 (`h1` oculto en móvil, títulos de tarjeta que no son encabezados).
- [x] El dominio no importa Angular, Zard ni Dexie de forma directa. Hay un hueco transitivo vía `application` (M4).
- [x] Los tests unitarios y de contrato cubren las invariantes del perfil y de RN-66. Faltan los caminos de error de lectura (M2).

### Decisiones del PO

| ID | Estado | Evidencia |
|---|---|---|
| D-20 | **Cumplido** | `sign-out.use-case.ts` borra solo el perfil. El texto del diálogo es idéntico al de legacy l. 14432. E2E de cancelar y confirmar |
| D-21 | **Cumplido (patrón)** | `shared/ui/confirm-dialog.component.ts` es la variante declarativa (`role=alertdialog`, focus trap, Escape). Cancelar no emite nada. No tiene test de componente |
| D-22 | **Cumplido** | No se instala breadcrumb. El título está en la cabecera y hay «Volver a Mis viajes» en el espacio del viaje |
| D-23 | **N/A (S03)** | RN-12 sigue «Pendiente», como corresponde |

---

## 4. Seguimiento de lo planificado en S01 (`s01-resolucion.md`)

| Compromiso | Estado | Evidencia |
|---|---|---|
| M2 → DR-15 y canal `ui.ts` | **Cumplido** | `.dependency-cruiser.cjs:165-189`, `features/*/ui.ts`, `feature-template.md:32,56`. `app.ts:3` importa de `profile/ui`. Desfase: DR-15b dice «solo reexporta componentes», pero `profile/ui.ts` exporta stores y guards (m9) |
| m3 → autoprueba en la CI | **Cumplido con huecos** | `tools/arch-selftest/run.mjs` y `ci.yml:96`. No siembra variantes de import del servicio de Zard (M1), ni `Object.assign(el,{innerHTML})`, que la resolución prometía para la autoprueba, ni `no-resolubles` |
| m2 → endurecer las reglas | **Cumplido** | DR-01b, DR-02b (lista blanca vacía), `testing-fuera-de-produccion`, alias `services` y `blocks`, `Math.random` |
| m4 → alcance de la calidad | **Cumplido** | `tsconfig.e2e.json` en `typecheck`, `e2e/**` en `lintFilePatterns`, `format:check` en la CI y `retries: 0`. `tools/*.mjs` sigue sin lint (menor) |
| O3 → locale | **Cumplido** | `app.config.ts:1-2,25-27`: `LOCALE_ID 'es'` y `provideZardI18n('es-ES')` |
| m6 → `theme-color` | **Cumplido** | `theme-boot.js:19-20` y `theme.store.ts:45-47`, con E2E |
| m8 → `docs/reports/S01` y matriz | **Cumplido** | `docs/reports/S01/qa-S01.md`; RN-70 y D1c-7 actualizados. **No existe `docs/reports/S02/`** (m9) |
| M3 → Dexie (DR-13b) | **Cumplido** | `.dependency-cruiser.cjs:152-164`, exenciones de ESLint por global (`eslint.config.js:77-83,150-152`), §9 y `feature-template.md:21` |
| m9 → `ThemeStore` registra el fallo de `SetTheme` | **No cumplido** | `theme.store.ts:35` descarta el `Result` |
| m7 → retirar `tabs` si no se usa al cerrar S02 | **No cumplido** | No se importa en ningún archivo de la app |
| O4 → cuándo envolver Zard | **Parcial** | Hay un caso (`confirm-dialog`), pero la regla no está documentada |
| O5 → nota `core/` frente a `shared/core/` | **Cumplido** | `feature-template.md:6` |
| O7 → un commit por ID | **Mayormente** | `7b196f2` agrupa TV1-016 y TV1-018 |

---

## 5. Hallazgos por severidad

### Bloqueantes

*(Ninguno.)*

### Mayores

**[M1] La excepción de DR-12 para el `alert-dialog` de Zard se puede saltar: la prohibición del servicio solo cubre dos rutas literales.**
- **Evidencia:**
  - `eslint.config.js:135-146` usa `no-restricted-imports.paths` con `@/shared/components/alert-dialog` y `…/alert-dialog.service`. La excepción de plantilla (`eslint.config.js:237-243`) se justifica precisamente con esa prohibición.
  - Sondas en la copia, en `features/reporting/presentation/`: **pasan sin error** los imports de `ZardAlertDialogService` desde `'../../../shared/components/alert-dialog'`, desde `'@/shared/components/alert-dialog/index'` y el de `ZardAlertDialogContainerComponent` desde `'@/shared/components/alert-dialog/alert-dialog-container.component'`. Solo se detectan el alias literal y `import *`.
  - Tampoco se detectan otras variantes de DR-12: `Renderer2.setProperty(el,'innerHTML',h)`, `Object.assign(el,{innerHTML:h})`, `el.setAttribute('srcdoc',h)` y `el[k]=h` con `k='innerHTML'`.
  - La autoprueba solo siembra el alias literal (`fixtures/.../bad-zard-alert.ts`).
- **Impacto:** se repite el patrón de S01 M1. ADR-016 acepta `style-src 'unsafe-inline'` apoyándose en DR-12, y la plantilla con `[innerHTML]` queda alcanzable desde cualquier feature con un import relativo, que es lo que generan por defecto los IDE y los agentes. S03, S05 y S06 añaden muchas confirmaciones (D-21).
- **Recomendación (antes de fusionar, 30–45 min):**
  - Pasar la prohibición a una regla de dependency-cruiser basada en ruta, independiente de alias y de rutas relativas: `from pathNot ^src/app/shared/components/alert-dialog/` → `to ^src/app/shared/components/alert-dialog/(alert-dialog\.service|alert-dialog-container\.component)\.ts$`.
  - Mantener ESLint para el `index`, con `patterns` e `importNames`.
  - Añadir `CallExpression[callee.property.name='setProperty'][arguments.1.value=/^(inner|outer)HTML$/i]` y `Object.assign` con la propiedad `innerHTML`.
  - Sembrar las tres variantes en la autoprueba.

**[M2] Si IndexedDB falla en la lectura, el onboarding se queda sin salida: el botón queda desactivado y no aparece ningún mensaje.**
- **Evidencia:**
  - `start-as-traveler.use-case.ts:22` ejecuta `await this.profiles.get()` fuera del `try`, y lo mismo hacen `rename-traveler.use-case.ts:15` y `mark-notifications-seen.use-case.ts:12`.
  - `onboarding.page.ts:180-182` pone `busy` a `true`, hace `await this.store.start(name)` y solo después vuelve a `false`. Si `start` rechaza, `busy` se queda en `true`, el botón queda `disabled` y no hay mensaje.
  - `profile.store.ts:33-41` convierte el fallo de `load()` en «sin perfil» y lo cachea para toda la sesión. El usuario va a la portada y ahí se bloquea.
  - El texto previsto para este caso («…modo privado del navegador», `profile-messages.ts:15`) nunca se muestra para fallos de lectura.
  - Los contratos y los tests solo simulan fallos de escritura (`failWrites`).
- **Impacto:** el primer recorrido (J01) queda inutilizable si IndexedDB no está disponible (navegadores o modos que lo bloquean, cuota corrupta) o si se abre con `VersionError` (vuelta atrás de un despliegue con el esquema v2 de S03 o S07). Es justo el escenario de rollback de una PWA.
- **Recomendación (antes de fusionar, unos 20 min):**
  - Mover `get()` dentro del `try` en los tres casos de uso y devolver `PROFILE_NOT_PERSISTED` (o un código `PROFILE_UNAVAILABLE`).
  - En presentation, `try/finally` para `busy`.
  - Añadir un `failReads` al doble y un caso al contrato y a los tests de casos de uso.

**[M3] TV1-017 y TV1-019 constan como «Hecho» sin cumplir criterios del backlog, sin ninguna decisión registrada.**
- **Evidencia:**
  - Backlog: TV1-017 «Crear/abrir/editar; estados vacío/carga/error» y TV1-019 «Badge, leído/no leído y **destino correcto**».
  - `S02-informe.md:13,15`: «Hecho con alcance S02». `trip-workspace.routes.ts:6-16` deja «Nuevo viaje» como placeholder, y no hay editar.
  - El E2E «J24» (`e2e/smoke.spec.ts:197-208`) hace `page.goto('/viajes/demo/agenda')` y no prueba que una notificación lleve a su destino. `notificationLink` (`notification-target.ts`) no tiene ningún test.
  - La guía S02 §3 pide además «acciones de crear/abrir/editar».
- **Impacto:** el seguimiento y el backlog dirán «Hecho» para historias cuyos criterios van a S03, y S03 puede no presupuestarlos. Va contra AGENTS.md («No afirmar… sin evidencia») y la guía («no declarar Done sin evidencia»).
- **Recomendación (10 min):**
  - Marcar TV1-017 y TV1-019 como **Parcial**, o registrar el aplazamiento de «crear/editar» y «destino correcto» a S03 en el informe y en el backlog o seguimiento, con el ID de la historia de S03 que los absorbe.
  - Añadir ya el test unitario de `notificationLink`.

**[M4] Las reglas de arquitectura tienen un hueco transitivo: `application` (también la del kernel) y `presentation` pueden importar `shared/ui` y `core/`, y a través de ellos Angular.**
- **Evidencia:**
  - DR-02 (`.dependency-cruiser.cjs:42-48`) solo mira el destino directo (`node_modules/@angular…` o `ZARD`).
  - DR-04 (`:70-74`) solo prohíbe `/(infrastructure|presentation)/`.
  - DR-08b (`:111-115`) solo mira paquetes directos.
  - Sondas en la copia, todas con **0 violaciones** (`219 modules, 700 dependencies`):
    - `features/reporting/application/probe-app-ui.ts` importa `@/shared/ui/confirm-dialog.component` y `@/core/shell/nav-items`;
    - `shared/kernel/application/probe-kernel-ui.ts` importa `@/shared/ui/brand-logo.component`, un componente Angular;
    - `features/reporting/presentation/probe-core.ts` importa `@/core/shell/nav-items` (feature → shell, al revés de DR-15).
- **Impacto:** «application sin Angular» y «kernel sin Angular» se pueden saltar con un solo import intermedio. Es la misma clase de hueco que S01 M2. S03 crea la mayor parte de los casos de uso (trips, migración).
- **Recomendación (antes de S03, unos 45 min):**
  - Definir `application` por lista blanca: solo su `domain` y su `application`, `shared/kernel/**` y nada más.
  - Añadir `features/** → core/**` prohibido.
  - Sembrar las tres sondas en la autoprueba.

### Menores

**[m1] Falta «Hola, {nombre}» y faltan los avisos de bienvenida y de renombrado del legacy.**
- **Evidencia:**
  - El legacy fija el `h1` de Inicio a `Hola, ${name}` (l. 14352), y el manual §9 lo marca «Aplicado» («Bienvenida dentro de la app»). `home.page.ts:28-30` deja el texto estático «Bienvenido a Traveler by Serbaros», que el legacy solo muestra sin perfil, algo imposible tras `requireTraveler`.
  - Falta el aviso «Hola, {name}. Crea tu primer viaje cuando quieras.» (l. 14401).
  - Al renombrar, el legacy muestra «Nombre actualizado» (l. 14664) y el código muestra «Nombre guardado.» (`profile.page.ts:74`).
- **Recomendación:** usar `ProfileStore.profile()` en el saludo y registrar si se omite el aviso. Unos 15 min.

**[m2] La portada omite contenido del legacy, aunque el informe dice «con los textos del legacy».**
- **Evidencia:**
  - Falta la maqueta del itinerario («Eurotrip · 10 viajeros · 18 paradas…», legacy l. ~3889-4060).
  - Falta la sección «Tu itinerario y tu mapa en una sola vista» con sus tres puntos.
  - Faltan las cifras de «Para grupos» (Orígenes 3, Viajeros 10, Cuentas 1). El manual §12 las enumera en los puntos 2, 3 y 6.
  - «Empezar» es un ancla a `#land-start`. En el legacy (l. 14403-14407) desplaza la página y pone el foco en el campo del nombre.
- **Recomendación:** completarlo o registrarlo como decisión. Aporta valor de producto, pero no bloquea.

**[m3] Notificaciones: la barra inferior no tiene badge, y el contraste del badge en obsidian es insuficiente.**
- **Evidencia:**
  - El legacy actualiza `app-nav-notif-badge` y el `aria-label` del destino de la barra inferior (l. 14573-14582). `shell.component.html:114-135` no los tiene.
  - El badge usa `bg-destructive text-white` (`notification-bell.component.ts:23`). En obsidian, `--destructive` es `oklch(0.704 0.191 22.216)` (`styles.css:61`), aproximadamente #FF6467. El blanco sobre ese color da unos 2,9:1, cuando el texto necesita 4,5:1. El manual §10 pide #E11D48 con blanco (4,70:1).
  - La actividad usa `date:'short'` y no el formato relativo `fmtWhen` («hace 5 min», l. 14531-14539), y no lleva iconos por categoría.
- **Recomendación:** badge con el color de marca fijo y en las dos navegaciones; registrar el formato de la fecha.

**[m4] Iniciales del avatar: el código usa una letra y el legacy y el manual usan dos.**
- **Evidencia:** `profile.store.ts:28-29` dice «como el legacy: primera letra», pero el legacy usa `getInitials` (l. 8535-8537), con dos iniciales o los dos primeros caracteres. El manual §10 dice «Dos iniciales».
- **Recomendación:** llevar `getInitials` a una función pura con test.

**[m5] El contrato `TripMetrics` y la tarjeta de viaje no reproducen el legacy, y S03 implementará el ACL contra ese contrato.**
- **Evidencia:**
  - La tarjeta reciente del legacy (l. 9166-9189) muestra «Fechas por definir», «N países • N paradas», «€/p» en la moneda del viaje y los botones «Agenda» y «Abrir viaje». `trip-card.component.ts` muestra paradas, noches, km e integrantes.
  - `TripMetrics` no tiene moneda del viaje.
  - En el estado vacío de Mis viajes, el legacy dice «Define título, fechas, integrantes y presupuesto…» y tiene un botón (l. 9209-9216). El código lo cambia (`trips.page.ts:58,62`).
  - El buscador se oculta sin viajes, y su placeholder es «Buscar viajes» donde el legacy dice «Buscar viaje...».
  - El formato del dinero es «0 €» (CurrencyPipe `es`) donde el legacy usa «€0» (l. 8697). Tampoco está la barra de progreso de «% del mundo».
- **Recomendación:** ajustar el contrato antes de S03 (moneda, `countriesCount`) y registrar los cambios de formato.

**[m6] Accesibilidad de títulos.**
- **Evidencia:**
  - En móvil, el único `h1` es `max-md:sr-only` (`shell.component.html:63`), así que no hay título visible en Finanzas, Estadísticas y Notificaciones. Tras navegar, el foco va a un elemento invisible y el usuario vidente con teclado o con switch no ve dónde está.
  - Los títulos de tarjeta del perfil («Tus datos», «Apariencia», «Sesión») no son encabezados (`z-card-title` no lleva rol).
  - El logo no decorativo usa `aria-label="Traveler"`, mientras que §9 pide «Traveler by Serbaros» en la primera mención.
- **Recomendación:** título visible en móvil o foco en `main` en móvil, y encabezados `h3` en las tarjetas.

**[m7] El bundle inicial pasa de 500 kB, y Dexie (134 kB) va en el `main`.**
- **Evidencia:** build de la copia: 619,19 kB. Desglose: `dexie` 134,2 kB y `@angular/cdk` 69,4 kB en `main`. S01 recomendaba medir en cada PR (riesgo 3).
- **Recomendación:**
  - Decidir en S03, no en S07: cargar `TravelerDb` con `import('dexie')` diferido dentro del adaptador (los guards ya son asíncronos), o un ADR que suba el presupuesto con una cifra objetivo.
  - Revisar por qué `cdk` y 17 kB de `shared/components` entran en el arranque.

**[m8] Huecos de cobertura de tests.**
- **Evidencia:** no hay tests de:
  - `NotificationsStore` (`badge` «9+», `open()` que deja `unseen` a 0);
  - `notificationLink`;
  - `ProfileSeenNotificationsStore` (el ACL);
  - los caminos de error de `ProfileStore` y `DashboardStore`;
  - `ConfirmDialogComponent` (cancelar no emite).

  El informe y el commit `08b8ca0` citan el «badge 9+» como entregado.
- **Recomendación:** de 6 a 8 tests unitarios y de componente, unas 2 h.

**[m9] Desfases documentales.**
- `S02-informe.md:39` dice «207 módulos» y el real es 209.
- `parity-matrix.md:108-111`: RN-65–67 y RN-68 siguen «Pendiente», y RN-70 no recoge la UI del perfil de S02.
- `hexagonal-architecture.md:68` dice que notifications no tiene comandos, pero existe `MarkPendingAsSeen`. Las tablas §4 (puertos y ACL) no incluyen `TripMetricsSource`, `TripAlertSource` ni `SeenNotificationsStore`.
- DR-15b (`:210` y `feature-template.md:32`) habla de «componentes», pero `profile/ui.ts` exporta stores y guards.
- No existe `docs/reports/S02/`, el convenio iniciado en S01.

**[m10] Compromisos de S01 sin cerrar.** `ThemeStore` no registra el fallo de `SetTheme` (m9 de S01), y `tabs` sigue instalado sin uso (m7 de S01).

**[m11] DR-13b deja que el repositorio Dexie de cualquier feature lea o escriba cualquier tabla de `TravelerDb`.**
- **Evidencia:** sonda `features/notifications/infrastructure/dexie/probe-table.ts`, que lee `db.profile`: 0 violaciones.
- **Impacto en S03:** reporting o notifications podrían leer las tablas de trips directamente y saltarse el ACL de la public-api, que el informe §2.4 da por hecho.
- **Recomendación:** convención documentada más un tipo por feature (por ejemplo, `TravelerDb` expone las tablas por interfaz de feature), o una revisión explícita en S03.

### Observaciones

- **O1, migración S03 (T-Q3, ADR-005):** `DexieTravelerProfileRepository` exige un UUID (`dexie-traveler-profile-repository.ts:46`). El id legacy es `vjr_<epoch>_<rand4>` (`02-technical-inventory.md:219`), y `tripMeta.travelers[].viajeroId` apunta a él (RN-65).
  - Si se copia el id, el perfil se tratará como corrupto y el usuario volverá a la portada. `StartAsTraveler` lo sobrescribirá sin respaldo.
  - El migrador tiene que remapear `vjr_…` → UUID de forma determinista en el perfil y en los integrantes, y conservar `legacyId`.
  - Las claves `seenNotifications` llevan el `tripId`: si los ids de viaje cambian, las notificaciones reaparecen una vez como nuevas.
  - Hay que decidir qué perfil gana si ya existe uno creado en V1 antes de migrar.
- **O2:** `RenameTraveler` y `MarkNotificationsSeen` hacen leer-modificar-escribir del perfil completo, así que es posible perder una actualización entre pestañas. Conviene usar `update` parcial o `TransactionRunner` cuando llegue (S03).
- **O3:** `ProfileStore.markNotificationsSeen` y `seenNotifications` (`profile.store.ts:30,52-54`) son código muerto. Además, la señal del perfil queda obsoleta cuando notifications marca las vistas por el ACL.
- **O4:** para el esquema v2 de S03, hay que prever `versionchange` y bloqueo con varias pestañas abiertas en Dexie.
- **O5:** el foco al cerrar el diálogo abierto desde un `z-dropdown-menu-item` vuelve a un elemento destruido. No está verificado; conviene comprobarlo en el E2E de D-21.
- **O6:** en `.dependency-cruiser.cjs`, `'\.spec\.ts$'` entre comillas simples se queda en `.spec.ts$` (el `.` es comodín). Es inocuo, pero impreciso.
- **O7:** el escaneo de PII de la CI solo cubre `docs/testing/**`. Los dobles de `app/src/**/testing` no se escanean.

---

## 6. Segunda opinión: mejoras priorizadas

| # | Mejora | Por qué | Impacto / esfuerzo | Cuándo |
|---|---|---|---|---|
| 1 | M1: prohibir por ruta en depcruise el servicio y el contenedor del `alert-dialog`; `setProperty`/`Object.assign` en DR-12; fixtures en la autoprueba | Restituye la condición en la que se apoya la excepción de DR-12 y ADR-016 | Alto / bajo (45 min) | **Antes de fusionar** |
| 2 | M2: `get()` dentro del `try`, `busy` con `finally`, `failReads` en el doble y el contrato | Evita que J01 quede sin salida | Alto / muy bajo (20 min) | **Antes de fusionar** |
| 3 | M3: reclasificar TV1-017 y TV1-019 como Parcial o registrar el aplazamiento; test de `notificationLink` | Trazabilidad fiel al backlog | Medio / muy bajo | **Antes de fusionar** |
| 4 | M4: `application` por lista blanca; `features → core` prohibido; sondas en la autoprueba | Cierra el hueco transitivo antes de los casos de uso de S03 | Alto / bajo (45 min) | **Antes de S03** |
| 5 | m1, m3 y m4: «Hola, {nombre}», badge en la barra inferior con #E11D48, dos iniciales | Paridad visible y contraste | Medio / bajo (1 h) | S02 si hay margen; si no, al inicio de S03 |
| 6 | m5: ajustar `TripMetrics` (moneda, países) antes de implementar el ACL de trips | Evita rehacer el ACL en S03 | Medio / bajo | **Antes del ACL de S03** |
| 7 | O1: diseño del remapeo `vjr_…` → UUID y `viajeroId`, y del conflicto de perfiles, en ADR-005 o en el plan de migración | El validador actual haría fallar una migración ingenua sin avisar | Alto / bajo (decisión técnica) | **Al planificar S03** |
| 8 | m7: Dexie con import diferido, o ADR de presupuesto | La tendencia del bundle empeora con cada sprint | Medio / bajo-medio | S03 |
| 9 | m8: tests de stores, ACL y `ConfirmDialog` | Cubre lo que el informe da por hecho | Medio / bajo (2 h) | S03 (primer PR) |
| 10 | m9 y m10: matriz de paridad, §3/§4, `docs/reports/S02/`, módulos, retirar `tabs`, log de `SetTheme` | Coherencia documental y compromisos de S01 | Bajo / muy bajo | Al cerrar S02 |
| 11 | m11: tablas Dexie por feature | Protege los ACL de S03 | Medio / bajo | S03 |
| 12 | m2 y m6: portada completa y títulos visibles o encabezados en móvil | Producto y accesibilidad | Bajo-medio / medio | S03–S07 (TV1-039) |

Ninguna mejora requiere la aprobación del PO, salvo si se decide **no** reproducir alguna de las desviaciones de fidelidad (m1–m5). En ese caso hay que registrarlo como decisión (D-24 y siguientes) o como cambio en la matriz.

---

## 7. Riesgos para S03

1. **La migración del perfil y de `viajeroId` (O1)** es el riesgo principal. El repositorio actual rechaza los ids legacy y sobrescribe el registro sin respaldo, lo que va contra el principio de ADR-005.
2. **Hueco transitivo en `application` (M4)**, justo cuando S03 crea la mayoría de los casos de uso.
3. **ACL frente a acceso directo a tablas Dexie (m11):** reporting y notifications podrían leer las tablas de trips directamente.
4. **Esquema v2 de Dexie:** varias pestañas, `VersionError` y vuelta atrás. Agrava M2 si no se corrige.
5. **Bundle (m7):** S03 añade el dominio de trips, el migrador y el respaldo. Sin una decisión, el aviso de presupuesto se normaliza.
6. **Criterios de S02 que pasan a S03 (M3):** «crear/editar», acciones de tarjeta con D-21 y destino correcto de J24.

---

## 8. Recomendación final

- **S02 se puede fusionar tras aplicar las mejoras #1, #2 y #3.** Son cambios acotados, sin impacto en el diseño. Basta con la CI en verde y con reproducir las sondas de M1 y un test de M2, sin otra revisión completa.
- **#4 y #7 deben estar cerrados antes de que S03 escriba código** de casos de uso o de migración. #6 y #11, antes del ACL de trips.
- **Veredicto de preparación para S03:** **Ready with observations**.

---

### Anexo A: archivos inspeccionados

- `AGENTS.md`, `CLAUDE.md`, `README.md`, `.github/workflows/ci.yml`; `docs/agent-work/{S02-informe.md, S02-decisiones-po.md}`; `docs/second-reviews/S01/{s01-second-review.md, s01-resolucion.md}`; `docs/reports/S01/qa-S01.md`.
- `docs/architecture/{hexagonal-architecture.md §3, §4 y §9, feature-template.md}`, el diff de ADR-021 y el directorio de ADR. ADR-005 §T-Q3 y ADR-016 se consultaron a través de las referencias en la arquitectura y en la configuración de las reglas (el `.dependency-cruiser.cjs` y el `eslint.config.js`). `docs/functional-specification/parity-matrix.md`, `docs/analysis/01-functional-inventory.md` (J01, J24, J25 y RN-65–70), `02-technical-inventory.md:219` y `domain-model.md`.
- `docs/brand/manual-de-marca.md` §2–§12 y `docs/brand/assets/{web, logo/svg}`.
- La sección S02 de la guía consolidada, `guias_sprint/Traveler_Guia_S02_….docx` y el backlog `.xlsx` (filas TV1-015 a TV1-019).
- `app/`: `package.json`, `angular.json`, `playwright.config.ts`, `.dependency-cruiser.cjs`, `eslint.config.js`, `tools/arch-selftest/{run.mjs, expected.json, fixtures}`, `tools/csp.mjs`, `e2e/smoke.spec.ts`, `src/index.html`, `src/styles.css`, `src/styles/traveler-tokens.css`, `app.{ts, config.ts, routes.ts, spec.ts}`, `core/shell/*`, `core/trip-workspace/*`, `features/{profile, notifications, reporting}/**`, `shared/infrastructure/**`, `shared/kernel/{domain/time.ts, domain/id.ts, application/clock.ts}`, `shared/ui/*` y `shared/components/alert-dialog/*`.
- `legacy/index.html` (solo lectura): l. 1895-1975, 2049, 3889-4060, 8535-8538, 8693-8698, 9115-9224, 14334-14402, 14431-14438, 14530-14681.

### Anexo B: método de las sondas

Se hizo `git archive HEAD app` a la copia del scratchpad, con una unión NTFS hacia `app/node_modules`, que se retiró con `rmdir`, que no borra el destino. Se sembraron diez archivos en la copia y se ejecutaron `depcruise` y `eslint` con la configuración del repo sin modificar:
- cuatro variantes de import del servicio y del contenedor de Zard;
- variantes de DR-12 en TypeScript;
- `application`, kernel y `presentation` importando `shared/ui` o `core`;
- una tabla Dexie ajena.

Después se borraron las sondas y se hicieron en la copia `ng build`, `ng build --stats-json` y `playwright test --workers=1`. En el repo solo se ejecutaron comandos de verificación: `lint`, `arch`, `arch:selftest` (crea y borra `app/.arch-selftest/`), `test:ci`, `format:check`, `typecheck`, `check:cases` y `sha256sum -c`. Al terminar, `git status` sigue limpio.
