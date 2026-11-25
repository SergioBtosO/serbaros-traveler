# S00 — Registro de decisiones del Product Owner

> Sprint 0 de Traveler by Serbaros. Este registro recoge lo que decide el PO sobre las preguntas abiertas de los informes 01 (F-Qn) y 02 (T-Qn) y sobre las decisiones marcadas en `docs/architecture/architecture-overview.md` §9.
> Cada decisión cambia la línea base: se refleja en el ADR o en el modelo de dominio afectado y, cuando toca reglas, en los casos de referencia de TV1-004.
> Notación: **RN-xx** = regla del informe 01 §6. **Paridad** = el legacy (`legacy/index.html`) se comporta así hoy.

## Ronda 1 — Reglas financieras (TV1-004), 25-nov-2026

| ID | Pregunta | Decisión del PO | Cambia respecto al legacy | Afecta a |
|---|---|---|---|---|
| D-01 | F-Q2 · ¿Qué número de personas manda en cada cálculo? | **Unificar.** Regla única en todo el producto: confirmados; si no hay, registrados; si no, el mínimo del viaje (`HeadcountPolicy`). El Balance reparte entre los integrantes registrados, porque son quienes pagan. | Sí. Hoy el Dashboard y Reservas usan confirmados → registrados → mínimo, el Balance usa registrados y la meta de grupo usa el máximo (RN-36, RN-06). La meta de grupo deja de usar el máximo. | domain-model §4.1 (`HeadcountPolicy`), S04, S05, S06 |
| D-02 | F-Q3 · ¿Comida por noche o por día? | **Por día de estancia** (noches + 1), que es lo que muestra la pantalla. | Sí. Hoy se multiplica por noches (RN-34). Las cifras del presupuesto estimado suben. | Planning (presupuesto estimado), S04 |
| D-03 | F-Q4 · ¿Las reservas pendientes cuentan como gasto en el Balance? | **Separar gasto real y gasto previsto.** El Balance muestra dos cifras: real (reservas confirmadas o pagadas) y previsto (pendientes). Los saldos y la liquidación se calculan solo con el gasto real. | Sí. Hoy toda reserva cuenta como gasto sea cual sea su estado (RN-54). | Finance (ACL Booking → Expense), domain-model §4.3–4.5, S06 |
| D-04 | F-Q5 · ¿Cómo se integran el fondo común y los saldos individuales? | **Integrar.** Aportar al fondo cuenta como pago de esa persona. Los gastos pagados por el fondo se reparten entre los participantes. Todo cuadra en un único saldo por persona. | Sí. Hoy los gastos del fondo no se reparten y los aportes no modifican el saldo individual (RN-56). Se revisa el reparto del sobrante al cerrar el fondo (RN-62) para que no se cuente dos veces. | Agregado `CommonFund` (se confirma como agregado), domain-model §4.5, S06 |

### Consecuencias para S00
- TV1-004: los casos financieros de referencia se escriben con D-01 a D-04, no con la paridad. Cada caso indica el resultado del legacy y el resultado esperado en V1 para dejar constancia de la diferencia.
- TVA-002: `CommonFund` deja de ser candidato y pasa a agregado con invariante (aportes y gastos del fondo dentro de un único saldo).
- La matriz de paridad marca estas cuatro reglas como **cambio aprobado**, no como regresión.

## Ronda 2 — Contextos, importación, privacidad y PWA, 25-nov-2026

| ID | Pregunta | Decisión del PO | Cambia respecto al legacy | Afecta a |
|---|---|---|---|---|
| D-05 | TVA-001 · ¿Se aprueban contextos, fusiones y glosario? | **Aprobado.** 6 contextos: Viaje y grupo (Trip Management), Planificador (Planning), Reservas (Booking), Agenda y experiencias, Balance (Finance) y Perfil (Profile). Identity se fusiona con Profile. Informes y Notificaciones son módulos. El glosario de `domain-model.md` §2 es la base, con "ruta de agenda" y "ruta en edición". Se podrá ajustar con ADR si aparece algo en S01–S03. | — (es diseño nuevo) | TVA-001 → Hecho. ADR-006. `architecture-overview` §3 |
| D-06 | F-Q10, T-Q1, T-Q2 · Política de importación y formatos | **Importar como copia + vista previa** (ADR-014). Por defecto importa como copia con IDs nuevos. Reemplazar (uno a uno o todo) es opcional, con confirmación y backup automático previo. El título nunca identifica un viaje. Se leen todos los formatos legacy: un viaje v3, multi-viaje v4 y el export unificado. | Sí. Hoy reemplaza todos los viajes sin backup, o sobrescribe por título (D1c / ADR-013). | ADR-014 → Aceptado. S03 (TV1-022, TV1-024) |
| D-07 | T-Q4 · PII de los integrantes y localizadores | **Opcionales; el export las excluye por defecto.** Documento, fecha de nacimiento, teléfono y correo se mantienen, pero ninguno es obligatorio. El respaldo JSON los excluye por defecto, con una casilla para incluirlos y un aviso. Sin cifrado local en V1 (se reevalúa en V3). | Sí. Hoy el respaldo los incluye siempre. | ADR-007 → Aceptado (F-Q7 "Líder" sigue abierta). S03, S06 |
| D-08 | T-Q9 · ¿PWA instalable y offline en V1? | **Sí, PWA offline.** Instalable, con service worker y todo autoalojado. Todo funciona sin red salvo la búsqueda de ciudades por Nominatim, que se degrada a una lista local. | Sí. Producción no es PWA (manifest 404, sin SW). | ADR-008 → Aceptado. TV1-007 → Hecho. S07 |

## Informes de apoyo incorporados en S00

- `docs/analysis/03-zard-component-matrix.md` (TV1-005): matriz de componentes Zard, conjunto mínimo de S01 (`button sidebar dropdown tabs`) y riesgos. Propone no instalar `dark-mode` de Zard y usar un `ThemePort` propio.
- `docs/analysis/04-dependencias-licencias.md` (TV1-006): versiones exactas, licencias y atribuciones. Incluye la política de Nominatim: el legacy incumple el límite de 1 petición/s, la caché, la atribución y el kill switch.
  - **Hallazgo:** `@ng-icons` 36.x, que es una dependencia base de Zard, y `ng-mapcn` exigen **Angular ≥ 22**.

## Ronda 3 — Angular, mapa, tema y geocodificación, 25-nov-2026

| ID | Pregunta | Decisión del PO | Afecta a |
|---|---|---|---|
| D-09 | Informe 04 P1 · ¿Versión de Angular? | **Angular 22.** Es la última activa y la única compatible con `@ng-icons` 36.x, dependencia base de Zard. La versión exacta, junto con Node, el gestor de paquetes, zard-cli y Tailwind v4, se fija en el ADR de versiones de S01. | S01 (TV1-009, ADR de versiones) |
| D-10 | ADR-004 · Motor del mapa | **D3 sin spike.** V1 usa solo D3 encapsulado tras el puerto `WorldMapRenderer`, con las 3 proyecciones. No se evalúa Zard Map en V1. Queda para mapas de calle futuros, con su propio ADR. Sin mapa base de teselas. | ADR-004 → Aceptado con modificación (renombrado a `ADR-004-motor-mapa-d3-encapsulado.md`). ADR-002 (excepción justificada). S04 sin spike |
| D-11 | Informe 03 R1 · ¿Tema con `dark-mode` de Zard? | **`ThemePort` propio.** No se instala `dark-mode` de Zard. Un puerto propio lee y migra `serbaros_traveler_theme_v1`, aplica el tema antes del primer render y mapea obsidian → `.dark` y daylight → claro. Obsidian se mantiene como tema por defecto, igual que el legacy. | S01 (TV1-013), S02 (TV1-018), ADR-009 (`ThemePreferenceStore`) |
| D-12 | T-Q10, informe 04 P2 · ¿Nominatim directo? | **Directo, cumpliendo la política.** Límite de 1 petición/s, caché de 30 días, búsqueda solo al pulsar Buscar, atribución "© OpenStreetMap contributors" visible e interruptor remoto (`/config/features.json`). El proxy propio llega en V2. | ADR-015 → Aceptado. S04 |

### Consecuencias para S01
- Conjunto mínimo de Zard para S01 según el informe 03: `button sidebar dropdown tabs`, sin `dark-mode`. Hay que ajustar la guía, S01 paso 5 y TV1-011.
- Iconos `@ng-icons/core` + `@ng-icons/lucide` 36.1.0, y fuentes `@fontsource-variable/inter` y `/rubik` 5.3.0, todo autoalojado (informe 04 §5).
- No se instala ningún motor de mapa en S01.

## Ronda 4 — Aprobación de casos financieros, redondeo y ADR, 25-nov-2026

| ID | Pregunta | Decisión del PO | Afecta a |
|---|---|---|---|
| D-13 | ADR-018 · Redondeo del dinero (casos §5 P6) | **Aprobado R1–R7.** Céntimos exactos con redondeo half-even. El céntimo sobrante de un reparto va a los participantes por orden de alta. Se convierte de moneda antes de repartir. Tolerancia de 0,50 € para dar las cuentas por saldadas. Las tarifas personalizadas se guardan en la moneda en que se escriben. **Pantalla:** 2 decimales en EUR y USD, 0 en COP. | ADR-018 → Aceptado. S04, S06 |
| D-14 | Casos P2, P3 · Alcance de D-03 y gasto sin pagador | La separación real/previsto aplica **en todo**, también al KPI "Real" de Reservas. Un gasto **sin pagador cuenta como previsto** hasta que alguien lo pague. | Booking, Finance. S05, S06 |
| D-15 | Casos P5 · Fondo abierto y déficit | **Saldo en vivo:** con el fondo abierto, los saldos ya descuentan el sobrante previsto. Si el fondo gasta más de lo aportado, el déficit se reparte entre los aportantes en proporción a lo aportado, y la UI avisa. | `CommonFund`. S06 |
| D-16 | F-Q6 · Borrar un integrante con referencias | **Dar de baja.** No se borra: pasa a estado "baja", desaparece de las nuevas asignaciones y conserva su historial y su saldo hasta que se liquide. | `Member` (Trip Management). S03, S06 |
| D-17 | Casos P1 · Día extra de comida | El día extra (noches + 1) se cobra con la tarifa de la **última parada**, que es el día de regreso. Un viaje de 0 noches cuenta 1 día de comida. | `BudgetEstimator`. S04 |
| D-18 | Casos P4 · Reparto de reservas generadas | Coste y reparto usan **las mismas personas**: la regla única de D-01 aplicada a quienes están presentes en ese tramo. | Booking. S05 |
| D-19 | ADR en estado Propuesto | **Aprobados todos:** 001, 002, 003, 005, 006, 009, 013, 016, 017, 018, 019 y 020. Las preguntas abiertas que contienen siguen marcadas y se cierran antes del sprint que las necesita. | TVA-003 → Hecho |

Los casos de `docs/testing/casos-financieros-S00.*` se recalcularon con D-13 a D-18 y quedan aprobados (TV1-004). Son 18 casos, y en todos los de V1 los saldos suman 0,00.

**Precisiones de implementación** que salen al aplicar las decisiones. No son decisiones nuevas; se concretan en el sprint indicado (detalle en los casos §5):
- D-15 (S06): el déficit del fondo lo adelantó alguien fuera de la app. Por defecto, el reintegro de los aportantes se registra como aporte pendiente. Si lo adelantó una persona concreta, se registra como pago suyo por cuenta del fondo.
- D-16 (S03/S06): un integrante de baja no recibe nuevas asignaciones, pero sí puede recibir o hacer pagos para liquidar su saldo.
- D-18 (S05): si un integrante pendiente se confirma después, hay que decidir si la reserva ya generada se recalcula (choca con la sincronización idempotente, RN-40). El reparto automático por presencia sigue la misma regla.
- D-13 (S06): los residuos por debajo de la tolerancia de 0,50 € se muestran como "Saldado", no como "Debe 0,01 €".

## Pendientes para rondas siguientes

Ver `docs/architecture/architecture-overview.md` §9 y las preguntas de los informes 03 y 04:
- **S02/S03:** quién es el "Líder" (F-Q7), cerrar sesión (T-Q11), borrar integrante con referencias (F-Q6), confirmaciones de borrado (F-Q9), claves v3/v2 y "Borrar todo" (F-Q11, T-Q3), adjuntos (F-Q12, T-Q5), moneda en borrador (F-Q8).
- **S04 en adelante:** aprobación 3/3 (F-Q1), preset Eurotrip (F-Q16, T-Q6), tasas (F-Q14, T-Q7), informes y Word (F-Q13, T-Q8), fin del calendario (F-Q15), gráficas y data-table (informe 03), volumen y uso comercial (informe 04 P3).

Ninguna de estas bloquea el cierre de S00 ni el inicio de S01. Se resuelven antes del sprint que las necesita.
