# S00 · Casos financieros de referencia (TV1-004)

> **Estado:** **aprobado por el PO el 25-nov-2026**. Criterio de aceptación de TV1-004: "Casos de referencia y resultados esperados aprobados por producto". Decisiones aplicadas: D-01 a D-04 y D-13 a D-18 (ver §5).
> **Fuentes:** `docs/analysis/01-functional-inventory.md` §6, `docs/architecture/domain-model.md` §4, `docs/agent-work/S00-decisiones-po.md`, ADR-018 y el código de `legacy/index.html` (SHA-256 `5279957d…b228001`, solo lectura).
> **Versión máquina:** [`casos-financieros-S00.json`](casos-financieros-S00.json). Tiene los mismos 18 casos, con `{id, title, rules[], decisions[], input, legacy, v1Expected, difference, notes}`, y alimentará los tests unitarios del dominio en S04 y S06.
> Datos 100 % sintéticos: Persona A, B, C y D, Ciudad A, B y C, y País Sintético.

## Índice

1. [Convenciones](#1-convenciones)
2. [Reglas de redondeo y de cálculo](#2-reglas-de-redondeo-y-de-cálculo)
3. [Tabla resumen](#3-tabla-resumen)
4. [Detalle de los casos](#4-detalle-de-los-casos)
   - Presupuesto: [PRE-01](#pre-01), [PRE-02](#pre-02), [PRE-03](#pre-03), [PRE-04](#pre-04)
   - Personas efectivas: [PER-01](#per-01)
   - Reservas: [RES-01](#res-01), [RES-02](#res-02)
   - Balance: [BAL-01](#bal-01), [BAL-02](#bal-02), [BAL-03](#bal-03)
   - Fondo común: [FON-01](#fon-01), [FON-02](#fon-02), [FON-03](#fon-03), [FON-04](#fon-04)
   - Presencia por ruta: [PRS-01](#prs-01)
   - Casos límite: [LIM-01](#lim-01), [LIM-02](#lim-02), [LIM-03](#lim-03)
5. [Decisiones del PO aplicadas (D-13 a D-18)](#5-decisiones-del-po-aplicadas-d-13-a-d-18)

## 1. Convenciones

- **Tasas fijas desde EUR** (`CURRENCY_RATES`, l. 5435): EUR 1, USD 1,08 y COP 4650.
- **Integrantes:** los ids `A`, `B`, `C` y `D` corresponden a Persona A, B, C y D. El **orden de alta** es el orden en que aparecen en `travelers`. Lo usan el reparto de céntimos en V1 y los empates del algoritmo *greedy*.
- **Saldo (net):** positivo, le deben; negativo, debe. En V1, saldo = pagado + aporte imputado − cuota + enviados − recibidos (RN-57, D-04 y D-15).
- **Legacy:** el legacy guarda valores internos en coma flotante y en EUR; aquí se escriben con 4 decimales. Lo que muestra la pantalla es un entero (`Math.round` en la moneda de presupuesto, l. 5985).
- **V1, valores:** importes exactos con 2 decimales y su moneda (`Money` en unidades menores, ADR-018).
- **V1, pantalla (D-13):** EUR y USD con 2 decimales y coma decimal (`es-ES`, sin separador de miles en 4 cifras: `€2019,00`); COP con 0 decimales y separador de miles (`$298.716 COP`). El prefijo de símbolo sigue al legacy; S06 puede cambiar su posición, y los tests comprueban el número y los decimales.
- **Etiquetas de saldo (paridad):** "Le deben X" si el saldo es ≥ 0,50; "Debe X" si es ≤ −0,50; "Saldado" en otro caso.
- **Gasto real frente a previsto (D-03 y D-14):**
  - Real: partida `reserved` o `paid` **con pagador** (un integrante o el fondo).
  - Previsto: partida `pending` **o sin pagador**.
  - Solo el gasto real entra en los saldos, en la liquidación y en el KPI "Real" de Reservas.
- **Ruta:** las ciudades y el país no están en las tablas de tarifas, así que se usa `COUNTRY_NIGHTLY_FALLBACK_EUR.default` (l. 5398–5410): mid 77/38 y comfort 148/67 EUR por persona, para hospedaje/comida. También se usan tarifas personalizadas, y tramos cortados o personalizados, para no depender de las coordenadas.
- **Una sola ruta:** el legacy calcula la presencia con `state.pinnedCities`. Con una sola ruta, la de agenda y la de edición coinciden.

## 2. Reglas de redondeo y de cálculo

### 2.1 Legacy (observado en el código)

| # | Dónde | Regla | Evidencia |
|---|---|---|---|
| L1 | Cálculo interno | Coma flotante sin redondeo: `cost / rate`, `cost / n` | l. 9483–9487; l. 10214–10218; l. 10316 |
| L2 | Pantalla | `Math.round(eur × rate)`, sin decimales en ninguna moneda; los .5 se redondean hacia +∞ | l. 5435–5438, 5985–5992 |
| L3 | Tarifa personalizada escrita en pantalla | Se guarda en **EUR entero** (`Math.round(valor / rate)`) | l. 5999–6002; l. 7193, 7207, 7221 |
| L4 | Coste de las reservas generadas | Entero en la moneda de presupuesto | l. 9518, 9544, 9570 |
| L5 | Tramo por fórmula o tabla | `Math.round(base × estilo)`; la tarifa personalizada no se multiplica | l. 5880–5933 |
| L6 | Medias y porcentajes | `Math.round` | l. 6037–6038, 8360, 10768 |
| L7 | Importe pre-rellenado del pago "total" | `Math.round(pendiente × rate)`, que deja residuos | l. 10927 |
| L8 | Umbrales | Deudor si el saldo es < −0,5; acreedor si es > 0,5; transferencia si es ≥ 0,5; banner si el pendiente es < 0,5; devolución si el sobrante es > 0,5 | l. 10344–10364, 10466, 10760 |

### 2.2 V1 (ADR-018, **aprobado: D-13**)

| # | Regla |
|---|---|
| R1 | `Money` en unidades menores con escala 2 para EUR, USD y COP. |
| R2 | Cada importe guarda su moneda. La conversión se hace **una sola vez por importe**, con **half-even** a céntimos, y **antes de repartir**. En el presupuesto estimado se multiplica en la moneda original y se convierte el subtotal al final. Las tarifas personalizadas se guardan en la moneda en que se escriben. |
| R3 | Reparto entre n participantes: cada uno recibe `floor(importe/n)` céntimos, y los céntimos sobrantes se asignan de uno en uno en orden de alta. |
| R4 | Devolución del sobrante o reparto del déficit del fondo: método del mayor resto sobre céntimos, con los empates por orden de alta. |
| R5 | Porcentajes en pantalla: entero redondeado half-up. |
| R6 | `SettlementTolerance` = 0,50 EUR, con los mismos umbrales que L8. |
| R7 | El importe pre-rellenado del pago "total" es el pendiente exacto. |
| R8 | Pantalla: 2 decimales en EUR y USD y 0 en COP. El redondeo de COP a unidades al mostrarlo es half-even. |

### 2.3 Otras reglas de cálculo de V1 aprobadas

- **D-15 (fondo):** aporte imputado = aporte − parte proporcional del sobrante (R4), con sobrante = aportado − gastado real del fondo. Se aplica **con el fondo abierto o cerrado**. Si el sobrante es negativo (déficit), la parte es negativa: cada aportante cubre su proporción del déficit y la UI avisa.
- **D-17 (comida):** días = noches + 1. El día extra se cobra con la tarifa de comida de la **última parada** de la ruta, aunque tenga 0 noches. Un viaje de 0 noches cuenta 1 día.
- **D-18 (reservas generadas):** el coste y el reparto usan las **mismas personas**: confirmados presentes en la parada o el tramo; si no hay, registrados presentes; si no, el mínimo del viaje.

## 3. Tabla resumen

"Difiere" = el resultado esperado en V1 no coincide con el legacy. **Regla** = el cambio lo causa una decisión del PO. **Precisión** = solo cambian el redondeo y el formato (D-13).

| Caso | Tema | Reglas | Legacy | V1 esperado | Difiere | Decisión |
|---|---|---|---|---|---|---|
| [PRE-01](#pre-01) | Comida por noche frente a por día | RN-33, RN-34, RN-35 | 635 €/pers. (mid), 1135 (comfort) | €673,00 / €1202,00 | Regla | D-02, D-17 |
| [PRE-02](#pre-02) | Conversión y tarifas en COP | RN-04, RN-34 | 460 350 COP/pers. | $500.000 COP (€107,53 / $116,13) | Regla + precisión | D-02, D-13 |
| [PRE-03](#pre-03) | Meta de grupo y por persona | RN-06, RN-36 | Grupo ×6 (máximo), 127 %; persona 98 % | Grupo ×3, 67 %; persona 104 % | Regla | D-01, D-02 |
| [PRE-04](#pre-04) | Día extra: 0 noches y tarifas distintas | RN-34 | 0 / 70 / 60 | €38,00 / €100,00 / €90,00 | Regla | D-02, D-17 |
| [PER-01](#per-01) | Personas efectivas por pantalla | RN-36, RN-06 | Meta = máximo | Una sola regla en todas | Regla (meta) | D-01, D-18 |
| [RES-01](#res-01) | Estados de reserva en el Balance y en Reservas | RN-54, RN-44 | Gasto 450 (Balance y KPI Real) | Real €400,00 + previsto €50,00 en ambos | Regla | D-03, D-14 |
| [RES-02](#res-02) | Reserva generada con un pendiente presente | RN-41, RN-36 | 180 € entre A, B y C; C −60 | 180 € entre A y B; C 0 | Regla + precisión | D-18, D-13 |
| [BAL-01](#bal-01) | Reparto, participantes parciales, greedy frente a uno a uno | RN-53, RN-57, RN-58 | A +51,6667 (muestra 52) | A +51,66 (`€51,66`) | Precisión | D-13 |
| [BAL-02](#bal-02) | Pagos, umbral de 0,5 y pre-rellenado | RN-57–RN-60 | Residuos; banner y "Le deben 1" a la vez | Todo en 0,00 | Precisión | D-13 |
| [BAL-03](#bal-03) | Gastos y pagos en EUR y COP | RN-04, RN-60 | B→A 298 750 COP | B→A $298.716 COP | Precisión | D-13 |
| [FON-01](#fon-01) | Fondo integrado en el saldo | RN-56, RN-61, RN-62 | B −30, C −30 | B −25,00, C −40,00 | Regla | D-04, D-15 |
| [FON-02](#fon-02) | Fondo sin gastos individuales | RN-56, RN-59, RN-62 | "¡Cuentas saldadas!" | C −16,33, B −2,33 | Regla | D-04, D-15 |
| [FON-03](#fon-03) | Devolución en tercios | RN-62, RN-58 | Muestra 33+33+33 | 33,34+33,33+33,33; "Saldado" | Regla + precisión (sin efecto visible) | D-04, D-13 |
| [FON-04](#fon-04) | Fondo con déficit | RN-56, RN-62 | Fondo −30, sin aviso, "saldadas" | Déficit 18/12; C −43,33; aviso | Regla | D-04, D-15 |
| [PRS-01](#prs-01) | Unión y salida a mitad de ruta | RN-18, RN-41, RN-42 | A +335 / B −200 / C −135 | Igual | No | — |
| [LIM-01](#lim-01) | Integrante borrado (huérfano) | RN-20 | Pierde 30 €; "saldadas" | B de baja, +30,00; C→B €30,00 | Regla | D-16 |
| [LIM-02](#lim-02) | Importe 0 y gasto sin pagador | RN-53, RN-55, RN-60 | Gasto 50; A −10 / B +10 | Real €20,00 + previsto €30,00; mismos saldos | Regla | D-14 |
| [LIM-03](#lim-03) | Una sola persona | RN-59–RN-62 | Saldo 0; devolución 60 | Saldo 0; +€60,00 | No | D-04 (control) |

**Recuento:** 18 casos. 13 difieren por una regla del PO (PRE-01 a PRE-04, PER-01, RES-01, RES-02, FON-01 a FON-04, LIM-01 y LIM-02). 3 solo por precisión y formato (BAL-01, BAL-02 y BAL-03). 2 son iguales (PRS-01 y LIM-03). Todos los saldos V1 suman 0,00 (comprobado con el JSON).

## 4. Detalle de los casos

### PRE-01
**Presupuesto estimado: comida por noche (legacy) frente a por día, y estilo de presupuesto.** Reglas RN-33 a RN-35 · Decisiones D-02 y D-17.

**Entrada:** EUR, estilo `mid` (y variante `comfort`). Ruta: S0 Ciudad A con 0 noches; S1 Ciudad B con 3 noches, en tren y `customLegCostEur` 60; S2 Ciudad C con 2 noches y `connectFromPrev:false`.

| Concepto | Legacy mid | V1 mid | Legacy comfort | V1 comfort |
|---|---|---|---|---|
| Noches / días mostrados | 5 / **5** | 5 / **6** | 5 / 5 | 5 / 6 |
| Hospedaje | 5×77 = 385 | 385,00 | 5×148 = 740 | 740,00 |
| Comida | 5×38 = **190** | 5×38 + 1×38 (S2) = **228,00** | 5×67 = 335 | 402,00 |
| Transporte | 60 | 60,00 | 60 | 60,00 |
| **Total por persona** | **635** | **€673,00** | **1135** | **€1202,00** |

**Legacy:** `totalFoodEur += nights * foodRateEur` (l. 6018), y la casilla "días" muestra `totalNights` (l. 7046). La tarifa personalizada de tramo no aplica el multiplicador de estilo (l. 5880–5885).

**V1:** el día extra usa la tarifa de la última parada, S2 (D-17).

### PRE-02
**Conversión EUR/USD/COP con tarifas personalizadas escritas en COP.** Reglas RN-04, RN-33 y RN-34 · Decisiones D-02 y D-13.

**Entrada:** moneda de presupuesto COP. Una parada con 3 noches. El usuario escribe un hospedaje de 100 000 COP por noche y una comida de 50 000 COP por día.

| | Legacy | V1 |
|---|---|---|
| Tarifa guardada | 22 € y 11 € (l. 5999–6002) | 100 000,00 COP y 50 000,00 COP (D-13) |
| Cómo se vuelve a mostrar | 102 300 y 51 150 COP | `$100.000 COP` y `$50.000 COP` |
| Hospedaje | 3×22 = 66 € | 300 000,00 COP |
| Comida | 3×11 = 33 € | 4 × 50 000 = 200 000,00 COP (el día extra es de la única parada) |
| Total por persona | 99 € → muestra **460 350 COP** / 107 USD | **`$500.000 COP`** = `€107,53` = `$116,13` |

**Cálculo V1:** 500 000 / 4650 = 107,526881 → 107,53 EUR; × 1,08 = 116,129032 → 116,13 USD (half-even, una sola conversión).

### PRE-03
**Meta de presupuesto por grupo y por persona.** Reglas RN-06 y RN-36 · Decisiones D-01 y D-02.

**Entrada:** la ruta de PRE-01 (mid). `membersMin` 2 y `membersMax` 6. A, B y C confirmados; D pendiente. Meta de grupo: 3240 USD (= 3000 €). Variante con meta por persona de 650 €.

| | Legacy | V1 |
|---|---|---|
| Personas de la meta de grupo | **6** (`membersMax`, l. 8339–8340) | **3** (HeadcountPolicy) → "Meta del grupo (3 pers.)" |
| Meta de grupo | 3810 / 3000 → **127 %**, "Excede … por 810" | `€2019,00 / €3000,00 (67 %)`, "Disponible dentro de tu meta: €981,00" |
| Meta por persona | 635 / 650 → **98 %**, disponible 15 | `€673,00 / €650,00 (104 %)`, "Excede tu meta estimada por €23,00" |
| Tarjeta "Total grupo" | 1905 (3 confirmados, l. 8410–8416) | `€2019,00` |

### PRE-04
**Día extra de comida: viaje de 0 noches y tarifas de comida distintas por parada.** Regla RN-34 · Decisiones D-02 y D-17 · *Caso nuevo.*

**Entrada:** EUR, mid, hospedaje a 0 para aislar la comida.

| Variante | Ruta | Legacy (comida = total) | V1 |
|---|---|---|---|
| a | S0 con 0 noches (tarifa default de 38) | 0 | 1 día × 38 = **`€38,00`** |
| b | S0 con 2 noches y comida de 20; S1 con 1 noche y comida de 30 | 2×20 + 1×30 = 70 | 70 + 1×30 (S1) = **`€100,00`** |
| c | S0 con 3 noches y comida de 20; S1 con **0 noches** y comida de 30 | 3×20 + 0 = 60 | 60 + 1×30 (S1, aunque tenga 0 noches) = **`€90,00`** |

### PER-01
**Personas efectivas en Dashboard, Presupuesto, Reservas, meta de grupo y Balance.** Reglas RN-36, RN-06, RN-41 y RN-53 · Decisiones D-01 y D-18.

**Entrada:** `membersMin` 2, `membersMax` 5. Una parada con 2 noches, hospedaje personalizado de 50 y comida de 0: presupuesto de 100 € por persona. Escenarios: (a) A confirmado, B y C pendientes; (b) los tres pendientes; (c) sin integrantes.

| Pantalla (evidencia legacy) | (a) legacy | (a) V1 | (b) legacy | (b) V1 | (c) legacy | (c) V1 |
|---|---|---|---|---|---|---|
| Dashboard (l. 8677, 9095) | 1 | 1 | 3 | 3 | 2 | 2 |
| Presupuesto, "Total grupo" (l. 8410) | 1 | 1 | 3 | 3 | 2 | 2 |
| Reservas (l. 9671, 10012) | 1 | 1 | 3 | 3 | 2 | 2 |
| **Meta de grupo** (l. 8340, 8358) | **5** | **1** | **5** | **3** | **5** | **2** |
| Balance: reparto (l. 10316–10317) | 3 registrados | 3 | 3 | 3 | sin saldos | sin saldos |
| Estimado de grupo | 100 | `€100,00` | 300 | `€300,00` | 200 | `€200,00` |

**Reservas generadas (D-18), escenario a:** el alojamiento cuesta 100,00 € (1 confirmado presente) y se reparte **solo entre A**. En el legacy cuesta 100 y se reparte entre A, B y C.

**Observación:** el `effPeople` del Balance (l. 10431) se declara pero no se usa.

### RES-01
**Estados de reserva y su efecto en el Balance y en Reservas.** Reglas RN-43, RN-44, RN-53 y RN-54 · Decisiones D-03 y D-14.

**Entrada:** A, B y C confirmados, EUR, reparto entre todos:

| Partida | Estado | Coste | Pagador |
|---|---|---|---|
| I1 | `paid` | 300,00 | A |
| I2 | `reserved` | 100,00 | B |
| I3 | `pending` | 50,00 | C |

| | Legacy | V1 |
|---|---|---|
| Avance de Reservas | 2/3 = 67 % | 67 % |
| KPI "Real" de Reservas (l. 9737) | 450 (todas) | **`€400,00`** · previsto `€50,00` · `~€133,33 / persona` (D-14) |
| Gasto del Balance | 450 (l. 10301–10304) | Real `€400,00` · previsto `€50,00` |
| Saldos | A +150 / B −50 / C −100 | "Le deben €166,66" / "Debe €33,33" / "Debe €133,33" |
| Transferencias | C→A 100; B→A 50 | C→A €133,33; B→A €33,33 |

El céntimo sobrante de 400/3 va a A (R3).

### RES-02
**Reserva generada desde la ruta con un integrante pendiente presente.** Reglas RN-36, RN-41, RN-42 y RN-53 · Decisiones D-18 y D-13.

**Entrada:** A y B confirmados, C pendiente; los tres presentes. Una parada con 2 noches y hospedaje personalizado de 45. Se sincroniza la ruta y A marca la reserva como `paid`. Variante con presupuesto en USD.

| | Legacy EUR | V1 EUR | Legacy USD | V1 USD |
|---|---|---|---|---|
| Personas para el coste | 2 (l. 9497–9500) | 2 | 2 | 2 |
| Coste | 180 | `€180,00` | `Math.round(194,4)` = 194 | `$194,40` |
| Participantes | A, B, **C** (l. 9521) | **A, B** (D-18) | A, B, C | A, B |
| Saldos (EUR) | A +120 / B −60 / C −60 | A +90,00 / B −90,00 / C 0,00 | A +119,7531 / B −59,8765 / C −59,8765 | A +90,00 / B −90,00 / C 0,00 |
| Pantalla | 120 / −60 / −60 | "Le deben €90,00" / "Debe €90,00" / "Saldado" | 129 / −65 / −65 | "Le deben $97,20" / "Debe $97,20" / "Saldado" |

### BAL-01
**Reparto a partes iguales, participantes parciales y pagador que no participa; liquidación simplificada frente a uno a uno.** Reglas RN-53, RN-57 y RN-58 · Decisión D-13.

**Entrada:** A, B, C y D, EUR, todo `reserved`.

| Gasto | Coste | Pagador | Participantes |
|---|---|---|---|
| G1 | 100,00 | A | A, B, C (manual) |
| G2 | 25,00 | D | A, B (D no participa) |
| G3 | 10,00 | B | todos |

| | A | B | C | D |
|---|---|---|---|---|
| Saldo legacy (muestra) | +51,6667 (52) | −38,3333 (−38) | −35,8333 (−36) | +22,5 (23) |
| Cuota V1 | 48,34 | 48,33 | 35,83 | 2,50 |
| **Saldo V1** (pantalla) | +51,66 ("Le deben €51,66") | −38,33 | −35,83 | +22,50 |

**Simplificada** (greedy, l. 10344–10364):
- Legacy: B→A 38,3333; C→A 13,3333; C→D 22,5.
- V1: B→A €38,33; C→A €13,33; C→D €22,50. Pendiente €74,16.

**Uno a uno** (l. 10367–10394):
- Legacy: B→A 30,8333; C→A 33,3333; A→D 12,5; C→B 2,5; B→D 10.
- V1: 30,83; 33,33; 12,50; 2,50; 10,00.

### BAL-02
**Pagos registrados, umbral de 0,50 € e importe pre-rellenado.** Reglas RN-57 a RN-60 · Decisión D-13.

**Entrada:** A, B y C. G1 de 100,00 €, pagado por A, entre los tres. Pasos: (1) sin pagos; (2) B paga a A con el tipo "total"; (3) C paga a A con el tipo "total".

| Paso | Legacy | V1 |
|---|---|---|
| 1 | A +66,6667 / B −33,3333 / C −33,3333 | A +66,66 / B −33,33 / C −33,33 |
| 2 | Pre-rellenado **33** (l. 10927). B −0,3333; solo queda C→A | Pre-rellenado **33,33**. B 0,00 |
| 3 | A **+0,6667**: banner "¡Cuentas saldadas!" y, a la vez, "Le deben 1" (l. 10474–10485) | Todos 0,00: banner y "Saldado" en los tres |

### BAL-03
**Gastos y pagos en EUR y COP, con presupuesto en COP.** Reglas RN-04, RN-53 y RN-60 · Decisión D-13.

**Entrada:** A y B.
- G1: 150,00 EUR, pagado por A, entre los dos.
- G2: 100 000 COP, pagado por B, entre los dos.

Después, B registra un pago "total" a A en COP.

| | Legacy | V1 |
|---|---|---|
| G2 en EUR | 21,5054 | 21,51 (half-even, antes de repartir) |
| Saldos | A +64,2473 / B −64,2473 | A +64,24 / B −64,24 |
| Transferencia en pantalla | 298 750 COP | **`$298.716 COP`** |
| Tras el pago pre-rellenado | ≈ 0 | 298 716 COP = 64,24 € → 0,00 |

La diferencia de 34 COP (≈ 0,007 €) queda aprobada por D-13 (convertir antes de repartir).

### FON-01
**Fondo común con aportes, gastos del fondo con participantes parciales, gasto individual y cierre con sobrante.** Reglas RN-56, RN-61 y RN-62 · Decisiones D-04 y D-15.

**Entrada:** A, B y C, EUR. Aportes: A 100, B 100, C 50. Gastos:

| Gasto | Coste | Pagador | Participantes |
|---|---|---|---|
| F1 | 120 | fondo | A, B, C |
| F2 | 30 | fondo | A, B |
| G1 | 90 | A | A, B, C |

El fondo está cerrado; el resultado es el mismo con el fondo abierto (D-15).

**Legacy:**
- Saldos A +60 / B −30 / C −30, que ignoran el fondo (l. 10295–10309).
- Devolución, solo en pantalla: 40/40/20 (l. 10760–10774).
- Descuadre que queda sin liquidar: A +5, B +5, C −10.

**V1:**

| | A | B | C | Suma |
|---|---|---|---|---|
| Aporte | 100,00 | 100,00 | 50,00 | 250,00 |
| Devolución del sobrante (R4) | 40,00 | 40,00 | 20,00 | 100,00 |
| Aporte imputado | 60,00 | 60,00 | 30,00 | 150,00 = gastado |
| Pagó | 90,00 | 0 | 0 | |
| Cuota (G1 + F1 + F2) | 85,00 | 85,00 | 70,00 | 240,00 |
| **Saldo** | **"Le deben €65,00"** | **"Debe €25,00"** | **"Debe €40,00"** | 0 |

Transferencias: C→A €40,00 y B→A €25,00. Devolución del fondo: +€40,00, +€40,00 y +€20,00.

**Comprobación:** A 90 + 100 − 40 − 65 = 85; B 100 + 25 − 40 = 85; C 50 + 40 − 20 = 70.

**Sin doble conteo:** el sobrante nunca entra en la liquidación entre personas, porque lo devuelve el fondo. Contar el aporte completo como pago y además acreditar la devolución pagaría el sobrante dos veces.

### FON-02
**Fondo sin gastos individuales.** Reglas RN-56, RN-59 y RN-62 · Decisiones D-04 y D-15.

**Entrada:** A, B y C. Aportes: A 60, B 30, C 10. F1 de 70 € pagado por el fondo, entre los tres. Fondo cerrado y variante con el fondo abierto.

| | Legacy | V1 (cerrado **o abierto**, D-15) |
|---|---|---|
| Devolución | 18/9/3 (solo con el fondo cerrado) | +€18,00 / +€9,00 / +€3,00 (con el fondo abierto, "por devolver") |
| Aporte imputado | — | 42,00 / 21,00 / 7,00 |
| Cuota de F1 | (no se reparte) | 23,34 / 23,33 / 23,33 |
| Saldos | 0/0/0 → "¡Cuentas saldadas!" | "Le deben €18,66" / "Debe €2,33" / "Debe €16,33" |
| Transferencias | ninguna | C→A €16,33; B→A €2,33 |

### FON-03
**Devolución del sobrante en tercios.** Reglas RN-62 y RN-58 · Decisiones D-04 y D-13.

**Entrada:** A, B y C aportan 100 € cada uno. F1 de 200 € pagado por el fondo, entre los tres. Fondo cerrado.

| | Legacy | V1 |
|---|---|---|
| Devolución | +33 cada uno (suma mostrada: 99) | +€33,34 / +€33,33 / +€33,33 = 100,00 |
| Aporte imputado / cuota | — | 66,66 / 66,67 / 66,67 frente a 66,67 / 66,67 / 66,66 |
| Saldos | 0/0/0 | −0,01 / 0,00 / +0,01 → "Saldado" en los tres |

El residuo de ±0,01 queda por debajo de la tolerancia aprobada.

### FON-04
**Fondo con déficit: gasta más de lo aportado.** Reglas RN-56, RN-61 y RN-62 · Decisiones D-04 y D-15 · *Caso nuevo.*

**Entrada:** A, B y C. Aportes: A 60, B 40 (C no aporta). F1 de 130 € pagado por el fondo, entre los tres. Fondo abierto, con una variante con el fondo cerrado que da el mismo resultado.

| | Legacy | V1 |
|---|---|---|
| Fondo | aportado 100, gastado 130, disponible **−30** (muestra "€-30", l. 10408), sin aviso | Saldo del fondo `−€30,00` y **aviso**: "El fondo ha gastado €30,00 más de lo aportado. El déficit se reparte entre quienes aportaron: Persona A €18,00 y Persona B €12,00." |
| Parte del déficit (R4) | — | A 18,00 (60 %), B 12,00 (40 %) |
| Aporte imputado | — | A 78,00 / B 52,00 / C 0,00 (suma 130 = gastado) |
| Cuota de F1 | (no se reparte) | 43,34 / 43,33 / 43,33 |
| Saldos | 0/0/0 → "¡Cuentas saldadas!" | "Le deben €34,66" / "Le deben €8,67" / "Debe €43,33" |
| Transferencias | ninguna | C→A €34,66; C→B €8,67 |
| Reintegro pendiente al fondo | — | A €18,00, B €12,00 (se registran como aportes) |

**Comprobación:** A 60 + 18 − 34,66 = 43,34; B 40 + 12 − 8,67 = 43,33; C 43,33.

### PRS-01
**Presencia por ruta: una persona se une a mitad de ruta y otra sale antes.** Reglas RN-18, RN-41, RN-42 y RN-53 · Sin cambio.

**Entrada:** todos confirmados. B tiene `leaveCity` Ciudad B y C tiene `joinCity` Ciudad B. Ruta:

| Parada | Noches | Hospedaje | Tramo |
|---|---|---|---|
| S0 | 2 | 50 | — |
| S1 | 2 | 40 | 20 |
| S2 | 1 | 30 | 25 |

Se sincroniza la ruta y las 5 reservas se marcan como `paid` (pagador A).

**Tramos de presencia** (l. 13741–13768): A 0–2, B 0–1, C 1–2.

| Reserva | Coste | Participantes |
|---|---|---|
| lodging_S0 | 200 | A, B |
| lodging_S1 | 240 | A, B, C |
| lodging_S2 | 60 | A, C |
| transport_S0_S1 | 40 | A, B |
| transport_S1_S2 | 50 | A, C |

**Legacy y V1:**
- Cuotas: A 255, B 200, C 135.
- Saldos: "Le deben €335,00" / "Debe €200,00" / "Debe €135,00".
- Transferencias: B→A €200,00 y C→A €135,00.

**Notas:** si las reservas siguieran `pending`, todo sería previsto (D-14). El V1 calcula la presencia sobre la ruta de agenda (C2).

### LIM-01
**Integrante borrado que sigue como pagador y participante.** Reglas RN-20, RN-53 y RN-59 · Decisión D-16.

**Entrada:** A, B y C.
- G1: 90 €, pagado por B, entre todos.
- G2: 60 €, pagado por A, entre A y B (manual).

Después se borra B.

| | Legacy (tras el borrado, l. 9015–9027) | V1 (D-16: B pasa a **baja**) |
|---|---|---|
| B | desaparece; G1 suma al total pero ni se abona ni se reparte (l. 10310); "Sin pagador" (l. 10707) | se conserva con estado `baja`; G1 muestra "Pagó: Persona B (baja)" |
| G2 | participantes filtrados → solo A | A y B (historial conservado) |
| Saldos | A 0 / C 0 | A 0,00 / **B +30,00** / **C −30,00** |
| Pantalla | "¡Cuentas saldadas!" | "Saldado" / "Le deben €30,00" / "Debe €30,00"; transferencia C→B €30,00 |
| Asignaciones nuevas | — | B no sale como pagador ni como participante, ni en aportes nuevos |
| Pagos de liquidación | — | Se puede registrar C→B para dejar a B en 0 |

### LIM-02
**Importe 0, gasto sin pagador y pagos o aportes de 0.** Reglas RN-53, RN-55, RN-60 y RN-61 · Decisión D-14.

**Entrada:** A y B, todo `reserved`, todos los gastos entre los dos.
- G1: 0 €, pagado por A.
- G2: 20 €, pagado por B.
- G3: 30 €, **sin pagador**.

Además, se intenta un pago de 0 y un aporte de 0.

| | Legacy | V1 |
|---|---|---|
| Gasto | 50 (G3 suma pero no se reparte, l. 10310) | Real **`€20,00`** · previsto **`€30,00`** (G3 hasta que alguien lo pague) |
| Saldos | A −10 / B +10 | "Debe €10,00" / "Le deben €10,00" |
| Transferencias | A→B 10 | A→B €10,00 |
| Pago o aporte de 0 | se rechaza sin aviso (l. 10967, 11024) | se rechaza (importe > 0) |

### LIM-03
**Viaje con una sola persona.** Reglas RN-59 a RN-62 · Decisión D-04 (control).

**Entrada:** solo A.
- G1: 50 €, pagado por A.
- F1: 40 €, pagado por el fondo.
- Aporte de A al fondo: 100. Fondo cerrado.

**Legacy:** saldo 0; devolución +60; registrar un pago está bloqueado (l. 10915–10918).

**V1:** aporte imputado 40,00; saldo 50 + 40 − 90 = 0,00, "Saldado"; devolución +€60,00; registrar un pago, bloqueado.

## 5. Decisiones del PO aplicadas (D-13 a D-18)

| ID | Decisión | Casos afectados |
|---|---|---|
| D-13 | Se aprueban las reglas R1 a R7 de ADR-018 (half-even, céntimo por orden de alta, convertir antes de repartir, tolerancia de 0,50, tarifas en la moneda en que se escriben). En pantalla: 2 decimales en EUR y USD y 0 en COP (R8) | Todos los `display` de V1; PRE-02, RES-02, BAL-01, BAL-02, BAL-03 y FON-03 |
| D-14 | La separación real/previsto (D-03) aplica en todo el producto, también en el KPI "Real" de Reservas. Un gasto sin pagador cuenta como previsto hasta que alguien lo paga | RES-01 y LIM-02 |
| D-15 | Con el fondo abierto, los saldos ya usan el aporte imputado. Si el fondo tiene déficit, se reparte entre los aportantes en proporción a lo aportado, y la UI avisa | FON-01, FON-02 y FON-04 (nuevo) |
| D-16 | Borrar un integrante con referencias lo da de **baja**: no aparece en asignaciones nuevas y conserva su historial y su saldo hasta que se liquida | LIM-01 (cerrado) |
| D-17 | El día extra de comida se cobra con la tarifa de la última parada. Un viaje de 0 noches cuenta 1 día | PRE-01, PRE-02 y PRE-04 (nuevo) |
| D-18 | Las reservas generadas usan las mismas personas para el coste y para el reparto, según D-01 aplicada a los presentes | RES-02, PER-01 (y PRS-01, sin cambio) |

### Puntos que conviene precisar al implementar (no bloquean los casos)

1. **D-15, quién adelantó el déficit.** En FON-04 el fondo "gasta" 30 € que no tiene, así que alguien los adelantó fuera de la app. El caso supone que el reintegro de A y B al fondo queda pendiente y se registra como aporte. Si lo adelantó una persona concreta, el modelo necesitaría registrarlo como un pago de esa persona por cuenta del fondo.
2. **D-16 frente a los pagos de liquidación.** "Desaparece de nuevas asignaciones" no debe impedir registrar pagos hacia o desde el integrante de baja; si no, su saldo no podría liquidarse. LIM-01 lo permite.
3. **D-18 frente a la sincronización idempotente (RN-40).** Si un pendiente se confirma después de generar la reserva, la sincronización no recalcula su coste. El reparto automático por presencia (`getItemParticipantIds`) tendría que seguir la misma regla de D-18 para que el coste y el reparto no vuelvan a separarse; si no, se reproduce la incoherencia de RES-02. Hay que decidir en S05 si al confirmarse alguien se recalculan las reservas generadas.
4. **R8 frente a la tolerancia.** Con 2 decimales en pantalla, un saldo de ±0,01 a ±0,49 se muestra como "Saldado" y no con su importe (FON-03). Es coherente con la tolerancia aprobada, pero conviene que la ficha de cada integrante no muestre el residuo como "Debe €0,01".
