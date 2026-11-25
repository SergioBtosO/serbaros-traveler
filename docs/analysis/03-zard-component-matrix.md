# 03 — Matriz de componentes Zard UI (TV1-005)

> Agente: subagente de auditoría, solo lectura, 25-nov-2026. Incorporado al repositorio por el coordinador de S00, pendiente de revisión del PO en el PR.
> Entrada: `01-functional-inventory.md` (P01–P28, M01–M12, §8), Guía consolidada §5 S00 paso 5 y S01–S07, ADR-002, ADR-004, skill `zard-ui-angular` y AGENTS.md.
> Etiquetas:
> - **verificado**: leído en la doc oficial de zardui.com el 25-nov-2026;
> - **inferido**: deducido de los imports del código fuente que publica la página (la doc no lo lista como dependencia);
> - **pendiente**: hay que comprobarlo en S01 (`zard-cli add` real + diff) o lo tiene que decidir el PO.

## 1. Fuentes (consultadas el 25-nov-2026)
- Índice: https://zardui.com/docs/components · Versiones: https://zardui.com/docs/version-support · CLI: https://zardui.com/docs/cli
- Instalación: https://zardui.com/docs/installation y https://zardui.com/docs/installation/angular · Dark mode: https://zardui.com/docs/dark-mode · Changelog: https://zardui.com/docs/changelog
- Página de cada componente de la tabla §3 (`https://zardui.com/docs/components/<nombre>`).
- Mapa: lo evaluó el coordinador en ADR-004 y no se ha vuelto a revisar aquí.

## 2. Versiones
| Dato | Valor | Estado |
|---|---|---|
| Angular soportado | 20+ ("backward compatibility with Angular 20 and above"). Angular 20 es el mínimo | verificado |
| Angular recomendado | 21 o superior. La 22 aparece como "Latest version", activa | verificado |
| Node / gestor de paquetes | No lo indica ninguna página | pendiente (ADR de versiones en S01) |
| Tailwind | La doc no da versión. La sintaxis de `styles.css` (`@theme inline`, `@custom-variant`) es de v4 | inferido |
| TypeScript | La nota de tsconfig dice que `baseUrl` da error "from TypeScript 6 on": no usar `baseUrl` | verificado |
| Zard UI | v1.0.0 (sept-2026). Las entradas de nov-2026 (Create; Data Table/Map) no tienen versión. Desde la 1.0, los cambios incompatibles solo llegan con una versión mayor | verificado |
| zard-cli | Se usa `npx zard-cli@latest`. La doc no publica número de versión (`--version` para consultarlo). `update` está "Coming Soon" | verificado; versión exacta pendiente (fijarla en S01) |
| `init` | Escribe `components.json`, instala dependencias de runtime y de Tailwind, registra `provideZard()`, crea `.postcssrc.json`, escribe los tokens en el stylesheet global, el alias en `tsconfig.json` y copia `shared/core` y `shared/utils` (incluye i18n con locale `es-es`) | verificado |
| Dependencias base (setup manual) | `@angular/cdk class-variance-authority clsx tailwind-merge @ng-icons/core @ng-icons/lucide` + `-D tailwindcss-animate` | verificado |
| `add` | Resuelve dependencias entre componentes. Opciones `-y`, `-o`, `-p`, `-a` (todo el catálogo: **prohibido**, ADR-002) | verificado |

> Nota del coordinador: el informe 04 verifica que `@ng-icons/core` y `@ng-icons/lucide` 36.x (dependencia base de Zard) exigen `@angular/core >=22`. Ver la decisión de versión de Angular en `docs/agent-work/S00-decisiones-po.md`.

## 3. Componentes propuestos
Comando de todos: `npx zard-cli@latest add <nombre>`, **verificado** en cada página. Por defecto se copian en `shared/components/<nombre>/`. Todos importan `class-variance-authority`, `clsx` y `mergeClasses` (inferido). La columna Dependencias recoge solo lo que añade cada uno.

| Nombre (`add`) | Existe | Dependencias adicionales | Notas de API / a11y (verificado) | Sprint |
|---|---|---|---|---|
| `button` | sí | `@ng-icons` | `z-button, button[z-button], a[z-button]`; `zType`, `zSize`, `zLoading` | S01 |
| `sidebar` | sí | `@angular/cdk` (a11y, overlay, layout), `@ng-icons`; importa `button`, `separator`, `skeleton` y `tooltip` | `z-sidebar-provider` + `ZardSidebarService` (signals `isMobile`, `openMobile`). Por debajo de 768px es un drawer con `role=dialog`, `aria-modal`, focus trap, `inert` al cerrarse y Esc. Atajo Ctrl/Cmd+B. Tiene tokens `--sidebar-*` con bloque `.dark` | S01 |
| `dropdown` | sí | `@angular/cdk`, `@ng-icons` | `[z-dropdown]` + `z-dropdown-menu-content`. `role=menu`, flechas, Home/End, typeahead, Esc devuelve el foco | S01 |
| `tabs` | sí | `@angular/cdk/bidi`, `@ng-icons` | `z-tab-group`/`z-tab`. `tablist`/`tab`/`tabpanel`, roving tabindex, activación automática. No tiene input `position` | S01 |
| `separator`, `tooltip`, `skeleton` | sí | `tooltip`: `@angular/cdk` overlay | Llegan con `sidebar`. Tooltip: `[zTooltip]`, abre con hover y foco, añade `aria-describedby` | S01 (transitivo) |
| `card` | sí | — | `z-card` + header/title/description/content/footer | S02 |
| `field` | sí | — | `z-field`, `z-field-label`, `z-field-error` (`role=alert`). La doc **no** documenta el vínculo `aria-describedby` | S02 |
| `input` | sí | `@angular/forms` | `input[z-input]`, admite `type=file`. La doc no documenta `zSize`/`zStatus` | S02 |
| `textarea` | sí | `@angular/forms` | `textarea[z-textarea]` | S02 |
| `input-group` | sí | — | Addons `inline-start`/`inline-end` (buscador, moneda) | S02 |
| `dialog` | sí | `@angular/cdk`, `@ng-icons` | `z-dialog` declarativo o `ZardDialogService.create()`. `role=dialog`, `aria-modal`, focus trap, Esc, devuelve el foco, bloquea el scroll | S02 |
| `alert-dialog` | sí | `@angular/cdk` | `ZardAlertDialogService.confirm()`, `zOkDestructive`. `role=alertdialog`, focus trap. La máscara no cierra por defecto | S02 |
| `sonner` | sí | **`ngx-sonner`** (versión no indicada) | `<z-sonner />` una vez + `ZardSonnerService`. `theme` light/dark/system. `aria-live=assertive` solo con `important` | S02 |
| `toast` | **deprecado** | — | La página dice: "deprecated. Use the sonner component instead". **No usar** | — |
| `avatar` | sí | `@angular/platform-browser`, `@ng-icons` | `zSrc`, `zFallback` | S02 |
| `badge` | sí | — | `zType` default/secondary/destructive/outline | S02 |
| `empty` | sí | `@ng-icons` | `zTitle`, `zDescription`, `zIcon`, `zActions` | S02 |
| `spinner` | sí | — | `role=status`, `zAriaLabel` | S02 |
| `switch` | sí | `@angular/forms` | `z-switch`, CVA, `role=switch` | S02 (perfil) |
| `alert` | sí | `@ng-icons` | `zType` default/destructive; `zRole` alert/status | S02 |
| `select` | sí | `@angular/cdk`, `@angular/forms`; importa `badge` | CVA, `zMultiple`. `combobox`/`listbox`. **Sin typeahead** | S04 |
| `native-select` | sí | — | `select[z-native-select]`, picker nativo (mejor en móvil) | S04 |
| `combobox` | sí | `@angular/cdk`, `@angular/forms`; importa `input`, `input-group` | CVA, `zQueryChange`. La búsqueda remota la tenemos que cablear nosotros (Nominatim, ADR-015) | S04 |
| `checkbox` | sí | `@angular/forms`, `@ng-icons` | CVA | S04 |
| `radio-group` | sí | `@angular/cdk/bidi`, `@angular/forms` | CVA, flechas | S04 |
| `toggle-group` | sí | `@angular/forms`; usa `toggle.variants` | `zMode` single/multiple, `aria-pressed`. Las opciones solo con icono necesitan `ariaLabel` | S04 |
| `color-picker` | sí | `@angular/cdk/bidi`; importa `button`, `input`, `popover` | CVA, `zPresets`, sliders con `role=slider` | S04 (color propio J04) |
| `progress` | sí | `@angular/cdk/bidi` | `role=progressbar` | S04 (preparación 0/3) |
| `accordion` / `collapsible` | sí | `@ng-icons` / — | Accordion: `zType` single/multiple, `role=region`. Collapsible: `aria-expanded` | S05 |
| `popover` | sí | `@angular/cdk` | `[zPopover]`, `role=dialog`, Esc. **Sin focus trap** documentado | S05 |
| `calendar` | sí | `@angular/cdk`, `@angular/forms`; usa i18n de core | `zMode` single/multiple/range, `zLocale`, `zDayTemplate`, `role=grid`. Primer día de la semana según el locale. **No es una agenda** | S05 |
| `date-picker` | sí | `@angular/forms` (DatePipe); importa `calendar`, `popover`, `button` | CVA, `zMode=range`, `minDate`/`maxDate`, `zFormat`. **No usa date-fns** ni documenta el teclado del trigger | S02/S04 (fechas M02) |
| `sheet` | sí | `@angular/cdk`, `@ng-icons` | `zSide` top/right/bottom/left. `role=dialog`, focus trap, Esc, devuelve el foco | S04 |
| `drawer` | sí | `@angular/cdk` (sin vaul) | Arrastre para cerrar y snap points. El modo no modal no atrapa el foco | pendiente (vista previa móvil del mapa) |
| `table` | sí | — | Presentacional, sin ordenar ni paginar | S02/S06 |
| `data-table` | sí | **`@tanstack/angular-table@^9`** (9.3.1) | Ordenación, filtro y paginación. Arrastra table, dropdown, select, command, popover… | Solo si hace falta (P04/P26) |
| `chart` | sí | **`ngx-echarts` + `echarts`** (~1 MB según un comentario del código) + `provideZardCharts()` | Tipos area/bar/line/pie/radar/radial. `role=img`, respeta reduced motion, redibuja al cambiar de tema | S06 (pendiente de decidir) |
| `attachment` | sí | `@ng-icons`; importa `button` | Solo visualización y estado. **No es un uploader**: no tiene `accept`, límite de tamaño ni drag&drop | S05/S06 (pendiente) |
| `breadcrumb` | sí | `@angular/router`, `@ng-icons` | `aria-current=page` | S02 (opcional) |
| `navigation-menu` | sí | `@angular/cdk/menu` | Menú de navegación con popups. El shell no lo necesita (es para megamenús) | **No usar** |
| `dark-mode` | sí (utilidad) | Inyecta un script en `index.html` y un initializer | `ZardDarkMode`: clase `.dark` + `data-theme` en `<html>`; **guarda en `localStorage['theme']`** | **No instalar**, ver R1 |
| `map` | sí | `ng-mapcn` beta + `maplibre-gl` | Fuera de S01; se decide en el spike de S04 (ADR-004) | spike S04 |
| Rating, Timeline, File upload/Dropzone, Stepper, Lightbox, Bottom nav, Stat/KPI | **no** existen en el índice | — | Hay que componerlos en `shared/ui` (ver §4) | — |

## 4. Matriz feature → componentes → huecos
| Feature (inventario 01) | Zard | Hueco → composición propia en `shared/ui` y por qué |
|---|---|---|
| **Shell y navegación** (cabecera, campana, menú del viajero, menú "…", menú móvil, selector de fases, barras inferiores, iPad) | sidebar, button, dropdown, tabs, tooltip, badge (contador), avatar | `BottomNav`: Zard no tiene barra inferior móvil (`#app-bottom-nav` y las `*-bottom-nav` por sección). `PhaseSwitcher`: tabs con insignia de % o "Nuevo". La barra Completa/Dividida/Mapa de iPad se resuelve con toggle-group |
| **Onboarding** P01 | card, field, input, button | `LandingHero`/secciones de marca: contenido estático con tokens `--tr-*` |
| **Dashboard** P02–P05 | card, tabs, input-group (buscador), dropdown (acciones de tarjeta), empty, skeleton, table, native-select (moneda); chart (barras de transporte) | `KpiTile`: no hay componente de KPI/estadística. `TripCard` (portada + acciones) compuesto sobre card. Ranking y barras: chart o barras CSS propias (ver R4) |
| **Perfil** P07 | avatar, card, field, input, toggle-group/switch (tema), button, alert-dialog (cerrar sesión, borrar todo) | Exportar e importar JSON: botón con `input[type=file]` oculto; la lógica va en casos de uso (ADR-014) |
| **Notificaciones** P06, J24 | card/item, badge, empty, button | `NotificationList` con deep link y estado leído/no leído: composición propia |
| **Workspace/viaje** M02, M03, M07, M08, P09, P11, P12 | dialog, field, input, textarea, date-picker (rango), select/native-select, checkbox, radio-group (Obligatorio/Opcional), badge, avatar, empty | Portada: `input[type=file]` + vista previa propia (attachment no sube archivos). Recorrido por persona: lista propia |
| **Planner** (sin mapa) P08, P10, P13; J04–J07, J11 | tabs (modos), combobox (buscador de ciudades), toggle-group (Parada/Origen, categoría, transporte por tramo), color-picker (color propio), progress (preparación), native-select (estilo y moneda), input numérico, sheet (panel móvil), alert-dialog | `CountdownCard`, `ChangeHistoryList`. `StopList` reordenable: Zard no tiene drag&drop, usar CDK DragDrop + botones subir/bajar. `RouteSwitcher` (máx. 3). El mapa va aparte (ADR-004) |
| **Reservas** P15–P20, M04, J12–J15 | tabs/sidebar de sección, card, badge (estado), progress, checkbox (checks de la puerta y checklist), accordion/collapsible (Por destino), dialog (M04), field, select, date-picker, empty | `ApprovalGate` (3 checks + CTA). Comprobante: subida propia (ADR-017) + attachment para mostrarlo |
| **Agenda/calendario** P21–P24, M09–M11 | calendar (mes con `zDayTemplate`), tabs, dialog (M09, M10, M11), date-picker, toggle-group (filtro de categoría), empty | **`DayTimeline`** (Hoy/Día) y **`WeekGrid`** (semana): no existen en Zard. **Franjas por destino** en el mes: `zDayTemplate` solo pinta cada celda, no rangos continuos. **`StarRating` 1–5**: no hay rating (radio-group accesible con estilo de estrella). **Lightbox** M11: dialog + imagen |
| **Balance/finanzas** P25–P28, M05, M06, J18–J20 | tabs, card, table, select (pagador, categoría), dialog (M05, M06), field, input-group (importe + moneda), switch (simplificado/uno a uno), empty, chart (distribución por categoría) | `MoneyInput` (Money/Currency, ADR-018). `SettlementList`. Saldos con signo y color accesible (no basta el color) |
| **Informes e import/export** J21–J23, P14 PNG | dropdown (menú de export), button, sonner (progreso y resultado), alert-dialog (confirmar importación) | La generación de Word/PDF/HTML/PNG va en infraestructura; no es UI. `ImportPreviewDialog` con resumen y backup previo (ADR-014; no se replica la sobrescritura sin aviso del legacy) |
| **Feedback y confirmaciones** M01, M12, `#toast`, §8 | sonner, alert-dialog, alert, empty, skeleton, spinner, progress | Wrapper `ConfirmService` sobre `ZardAlertDialogService.confirm` con textos de marca y `zOkDestructive`. Corrige los casos del legacy que eliminaban sin confirmar (J03, J08, J14, J19): pendiente PO |

## 5. Conjunto mínimo para S01 (shell + navegación placeholder)
```powershell
npx zard-cli@latest init
```
```powershell
npx zard-cli@latest add button sidebar dropdown tabs
```
- `sidebar` arrastra `separator`, `skeleton` y `tooltip` (lo importa su código: verificado; que la CLI los instale sola: **pendiente**, revisar el diff).
- El sidebar ya trae su drawer móvil (`openMobile`), así que S01 no necesita `sheet`.
- **Diferencia con la guía** (S01 paso 5: `button card field input dialog sheet tabs sidebar sonner`): `card field input dialog sheet sonner` pasan a S02, porque S01 no tiene formularios, modales ni toasts (fuera de alcance: dashboard real, perfil, persistencia). Requiere actualizar la guía y TV1-011.
- **No** se instalan en S01: `dark-mode` (R1), `map` (ADR-004), `chart`, `data-table`.
- S02 añadirá: `card field input textarea input-group dialog alert-dialog sonner avatar badge empty spinner switch alert` (+ `breadcrumb` si se aprueba) (+ `date-picker` cuando M02 lo necesite).

## 6. Riesgos
| # | Riesgo | Mitigación |
|---|---|---|
| R1 | **Tema.** `dark-mode` escribe `localStorage['theme']` desde un servicio de UI. Choca con AGENTS.md ("Ningún componente accede a LocalStorage"), con TV1-018 (tema detrás de casos de uso) y con la clave legacy `serbaros_traveler_theme_v1`. Además, solo maneja light/dark/system con `.dark` fijo (verificado) | No instalar `dark-mode`. Crear `ThemePort` + script anti-flash propio que lea la clave legacy o IndexedDB. Mapear obsidian → `.dark` y daylight → claro. Mantener `@custom-variant dark (&:is(.dark *))` |
| R2 | **Modo oscuro por clase en overlays.** Los overlays de CDK se montan en `body`, pero `.dark` está en `<html>`, así que heredan la clase. Sonner usa `theme=system` por defecto | Pasar a `<z-sonner [theme]>` el tema efectivo de la app. Probar contraste de dialog, sheet, select y sidebar en los dos temas (TV1-013) |
| R3 | **Accesibilidad.** Dialog, Sheet y AlertDialog tienen focus trap, Esc y devolución del foco (verificado). Lagunas: Select sin typeahead; Date Picker sin teclado documentado en el trigger y con `aria-label` "Choose date" en inglés; Popover sin focus trap; Field no documenta `aria-describedby`; ToggleGroup solo con icono sin nombre accesible; textos de sr-only en inglés ("Close", "Toggle Sidebar") | Usar `native-select` en móvil y en listas largas. Probar con Playwright + axe. Revisar en el diff de S01 la i18n `es-es` de core para los textos de sr-only. Wrappers en `shared/ui` que fuercen `aria-describedby` y `ariaLabel` |
| R4 | **Dependencias pesadas.** `chart` → ECharts (~1 MB, comentario del código); `data-table` → TanStack; `map` → MapLibre (~1 MB) + `ng-mapcn` beta | Chart solo en rutas lazy y con decisión explícita (alternativa: barras CSS o D3, que ya está en el stack). Data-table solo si se necesita ordenar o paginar. Medir los chunks (S07) |
| R5 | **Beta/deprecado.** Ningún componente lleva etiqueta beta (verificado). `toast` está deprecado, aunque el changelog no lo recoge. `map` depende de `ng-mapcn@22.0.0-beta.9` (ADR-004). Muchos componentes nuevos de nov-2026 (Native Select, Color Picker, Data Table) aún sin versión | Fijar la versión de zard-cli en el ADR de S01. Como el código se copia al repo, no hay actualizaciones automáticas (`update` "Coming Soon") |
| R6 | **Dependencias inferidas.** Casi ninguna página lista las dependencias npm; aquí salen de sus imports. `ngx-sonner` sin versión | Revisar `package.json` y el lockfile tras cada `add` |
| R7 | **Conflicto de `styles.css`.** `init` sustituye `styles.css` e inyecta tokens propios | Revisar el diff (paso 4 de S01). Los tokens `--tr-*` se superponen sin overrides masivos (ADR-003) |

## 7. Preguntas abiertas
1. ¿El PO aprueba sacar `dark-mode` de Zard y usar un `ThemePort` propio (R1)? ¿Daylight es el tema por defecto?
2. ¿Gráficas con `chart` (ECharts) o con barras CSS/D3 ligeras? Afecta a P04, P05 y P26.
3. ¿Hace falta `data-table` (ordenar/paginar) en "Presupuesto por Viaje" y en Control de gastos, o basta con `table`?
4. Vista previa móvil del mapa: ¿`sheet` (bottom) o `drawer` (arrastre)? Se decide con el spike de ADR-004.
5. ¿Se añaden confirmaciones donde el legacy elimina sin preguntar (J03, J08, J14, J19)?
6. ¿Versiones exactas de Node, gestor de paquetes, zard-cli y Tailwind? → ADR de versiones en S01 (**pendiente**).
7. ¿Se mantiene `breadcrumb` en el shell (lo menciona S02) aunque el legacy no lo tenga?
