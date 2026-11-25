# S00 · Casos financieros de referencia (TV1-004)

> **Estado:** propuesta pendiente de aprobación del PO. Criterio de aceptación de TV1-004: "Casos de referencia y resultados esperados aprobados por producto".
> **Fuentes:** `docs/analysis/01-functional-inventory.md` §6, `docs/architecture/domain-model.md` §4, `docs/agent-work/S00-decisiones-po.md` (D-01 a D-04), ADR-018 y el código de `legacy/index.html` (SHA-256 `5279957d…b228001`, solo lectura).
> **Versión máquina:** [`casos-financieros-S00.json`](casos-financieros-S00.json). Tiene los mismos 16 casos, con `{id, title, rules[], decisions[], input, legacy, v1Expected, difference, notes}`, y alimentará los tests unitarios del dominio en S04 y S06.
> Datos 100 % sintéticos: Persona A, B, C, D, Ciudad A, B, C y País Sintético.

## Índice

1. [Convenciones](#1-convenciones)
2. [Reglas de redondeo](#2-reglas-de-redondeo)
3. [Tabla resumen](#3-tabla-resumen)
4. [Detalle de los casos](#4-detalle-de-los-casos)
   - Presupuesto: [PRE-01](#pre-01), [PRE-02](#pre-02), [PRE-03](#pre-03)
   - Personas efectivas: [PER-01](#per-01)
   - Reservas: [RES-01](#res-01), [RES-02](#res-02)
   - Balance: [BAL-01](#bal-01), [BAL-02](#bal-02), [BAL-03](#bal-03)
   - Fondo común: [FON-01](#fon-01), [FON-02](#fon-02), [FON-03](#fon-03)
   - Presencia por ruta: [PRS-01](#prs-01)
   - Casos límite: [LIM-01](#lim-01), [LIM-02](#lim-02), [LIM-03](#lim-03)
5. [Preguntas para el PO](#5-preguntas-para-el-po)

## 1. Convenciones

- **Tasas fijas desde EUR** (`CURRENCY_RATES`, l. 5435): EUR 1, USD 1,08, COP 4650. Para convertir a EUR se divide entre la tasa y para mostrar se multiplica por ella.
- **Integrantes:** los ids `A`, `B`, `C` y `D` corresponden a Persona A, B, C y D. El **orden de alta** es el orden en que aparecen en `travelers`. Lo usan el reparto de céntimos en V1 y los empates del algoritmo *greedy*.
- **Saldo (net):** positivo, le deben; negativo, debe. Saldo = pagó − cuota + pagos enviados − pagos recibidos (RN-57). En V1 se añade el aporte imputado al fondo (D-04).
- **Legacy:** el legacy guarda valores internos en coma flotante y en EUR; aquí se escriben con 4 decimales (33.3333). Lo que muestra la pantalla es un entero (`Math.round` en la moneda de presupuesto, `formatCurrencyFromEur` l. 5985) y aquí se escribe como "muestra 52".
- **V1:** importes exactos con 2 decimales y su moneda (`Money` en unidades menores, ADR-018).
- **Ruta:** las ciudades y el país no están en las tablas de tarifas, así que se usa `COUNTRY_NIGHTLY_FALLBACK_EUR.default` (l. 5398–5410): mid 77/38 y comfort 148/67 EUR por persona, para hospedaje/comida. También se usan tarifas personalizadas, y tramos cortados (`connectFromPrev:false`) o con `customLegCostEur`, para no depender de las coordenadas.
- **Estado de las partidas:** en los casos de Balance que no tratan D-03, las partidas están en `reserved` o `paid` para aislar el efecto de cada decisión.
- **Una sola ruta:** el legacy calcula la presencia con `state.pinnedCities`. Con una sola ruta, la de agenda y la de edición coinciden.

## 2. Reglas de redondeo

### 2.1 Legacy (observado en el código)

| # | Dónde | Regla | Evidencia |
|---|---|---|---|
| L1 | Cálculo interno (saldos, repartos, conversión de gastos y pagos) | Coma flotante sin redondeo: `cost / rate`, `cost / n` | `getBookingCostEur` l. 9483–9487; `getAmountInEur` l. 10214–10218; l. 10316 |
| L2 | Presentación de cualquier importe | `Math.round(eur × rate)`, sin decimales en EUR, USD ni COP (`decimals: 0`). `Math.round` redondea los .5 hacia +∞ | l. 5435–5438, 5985–5992 |
| L3 | Tarifa personalizada escrita en pantalla (hospedaje, comida, tramo) | Se convierte a **EUR entero**: `Math.round(valor / rate)`. Al volver a mostrarla cambia (100 000 COP se guarda como 22 € y se muestra como 102 300 COP) | `convertDisplayNumberToEur` l. 5999–6002; l. 7193, 7207, 7221 |
| L4 | Coste de las reservas generadas desde la ruta | Entero en la moneda de presupuesto: `Math.round(est × personas × rate)` | l. 9518, 9544, 9570 |
| L5 | Tramo por fórmula o tabla | `Math.round(base × multiplicador de estilo)` en EUR. La tarifa personalizada no se multiplica | l. 5880–5933 |
| L6 | Medias por noche y por día, % de meta y % de devolución | `Math.round` | l. 6037–6038, 8360, 10768 |
| L7 | Importe pre-rellenado del pago "total" | `Math.round(pendiente × rate)`: deja residuos (33,33 € se pre-rellena como 33) | l. 10927 |
| L8 | Umbrales | Deudor si el saldo es < −0,5; acreedor si es > 0,5; transferencia si es ≥ 0,5; banner si el pendiente es < 0,5; devolución si el sobrante es > 0,5 | l. 10344–10364, 10466, 10760 |

### 2.2 Propuesta para V1 (ADR-018; requiere aprobación del PO)

| # | Regla |
|---|---|
| R1 | `Money` en unidades menores con escala 2 para EUR, USD y COP. La forma de mostrarlo (decimales en pantalla) está pendiente; la de COP, sin decimales según ADR-018. |
| R2 | Cada importe guarda su moneda. La conversión con `ExchangeRateTable` se hace **una sola vez por importe**, con redondeo **half-even** a céntimos. En el presupuesto estimado se multiplica en la moneda original y se convierte el subtotal al final. Las tarifas personalizadas se guardan en la moneda en que se escribieron (evita L3). |
| R3 | **Reparto de un gasto entre n participantes:** cada uno recibe `floor(importe/n)` céntimos y los céntimos sobrantes se asignan de uno en uno a los participantes en orden de alta. La suma de las cuotas es siempre el importe exacto. |
| R4 | **Devolución proporcional del sobrante del fondo:** método del mayor resto (Hamilton) sobre céntimos; los empates se resuelven por orden de alta. La suma es exactamente el sobrante. |
| R5 | Porcentajes de pantalla: entero redondeado half-up (paridad). |
| R6 | `SettlementTolerance` = 0,50 EUR, con los mismos umbrales que L8 (paridad). |
| R7 | El importe pre-rellenado del pago "total" es el pendiente exacto en céntimos (evita L7). |

## 3. Tabla resumen

"Difiere" = el resultado esperado en V1 no coincide con el legacy. **Regla** = el cambio lo causa una decisión del PO (D-xx). **Precisión** = solo cambia el redondeo (ADR-018, pendiente de aprobar).

| Caso | Tema | Reglas | Legacy | V1 esperado | Difiere | Decisión |
|---|---|---|---|---|---|---|
| [PRE-01](#pre-01) | Comida por noche frente a por día | RN-33, RN-34, RN-35 | 635 €/pers. (mid), 1135 (comfort) | 673,00 / 1202,00 | Regla | D-02 |
| [PRE-02](#pre-02) | Conversión y tarifas en COP | RN-04, RN-34 | 460 350 COP/pers. | 500 000,00 COP (450 000 sin D-02) | Regla + precisión | D-02, ADR-018 |
| [PRE-03](#pre-03) | Meta de grupo y por persona | RN-06, RN-36 | Grupo: ×6 (máx.), 127 %; persona: 98 % | Grupo: ×3 (confirmados), 67 %; persona: 104 % | Regla | D-01, D-02 |
| [PER-01](#per-01) | Personas efectivas por pantalla | RN-36, RN-06 | Meta = máximo; el resto, confirmados → registrados → mínimo | Una sola regla en todas | Regla (solo la meta) | D-01 |
| [RES-01](#res-01) | Estados de reserva en el Balance | RN-54, RN-44 | Gasto 450; A +150 / B −50 / C −100 | Real 400 + previsto 50; A +166,66 / B −33,33 / C −133,33 | Regla | D-03 |
| [RES-02](#res-02) | Reserva generada con un pendiente presente | RN-41, RN-36 | 180 € (USD: 194) entre 3 | 180,00 € (USD: 194,40) entre 3 | Precisión (USD) | ADR-018 · pregunta |
| [BAL-01](#bal-01) | Reparto, participantes parciales, pagador que no participa, greedy frente a uno a uno | RN-53, RN-57, RN-58 | 3 transferencias frente a 5; A +51,6667 | Las mismas transferencias; A +51,66 | No (solo céntimos) | — |
| [BAL-02](#bal-02) | Pagos, umbral de 0,5 y pre-rellenado | RN-57–RN-60 | Residuos de 0,33/0,67; banner "saldadas" con A "le deben 1" | Saldos exactos en 0,00 | Precisión | ADR-018 |
| [BAL-03](#bal-03) | Gastos y pagos en EUR y COP | RN-04, RN-60 | B→A 298 750 COP | B→A 64,24 € = 298 716 COP | Precisión | ADR-018 |
| [FON-01](#fon-01) | Fondo integrado en el saldo | RN-56, RN-61, RN-62 | B −30, C −30; devolución 40/40/20 solo en pantalla | B −25, C −40; devolución 40/40/20 | Regla | D-04 |
| [FON-02](#fon-02) | Fondo sin gastos individuales | RN-56, RN-59, RN-62 | "¡Cuentas saldadas!" | C −16,33, B −2,33 | Regla | D-04 |
| [FON-03](#fon-03) | Devolución en tercios | RN-62, RN-58 | Muestra 33+33+33 = 99 | 33,34+33,33+33,33 = 100,00; residuo ±0,01 | Regla + precisión (sin efecto visible) | D-04, ADR-018 |
| [PRS-01](#prs-01) | Unión y salida a mitad de ruta | RN-18, RN-41, RN-42 | A +335 / B −200 / C −135 | Igual | No | — |
| [LIM-01](#lim-01) | Integrante borrado (huérfano) | RN-20 | Pierde 30 €; "saldadas" | **Pendiente del PO** | Pendiente | F-Q6 |
| [LIM-02](#lim-02) | Importe 0 y gasto sin pagador | RN-53, RN-55, RN-60, RN-61 | A −10 / B +10 | Igual | No | — · pregunta |
| [LIM-03](#lim-03) | Una sola persona | RN-59–RN-62 | Saldo 0; devolución 60 | Saldo 0; devolución 60,00 | No | D-04 (control) |

**Recuento:** 16 casos. 8 difieren por regla (D-01: PRE-03 y PER-01; D-02: PRE-01, PRE-02 y PRE-03; D-03: RES-01; D-04: FON-01, FON-02 y FON-03). 4 solo por precisión (RES-02, BAL-01, BAL-02 y BAL-03). 3 son iguales (PRS-01, LIM-02 y LIM-03). 1 queda pendiente (LIM-01, F-Q6).

## 4. Detalle de los casos

### PRE-01
**Presupuesto estimado: comida por noche (legacy) frente a por día (D-02), y estilo de presupuesto.** Reglas RN-33 a RN-35 · Decisión D-02.

**Entrada:** EUR, estilo `mid` (y variante `comfort`). Ruta: S0 Ciudad A con 0 noches; S1 Ciudad B con 3 noches, en tren y con `customLegCostEur` 60; S2 Ciudad C con 2 noches y `connectFromPrev:false`. Tarifas por defecto: mid 77/38 y comfort 148/67.

| Concepto | Legacy mid | V1 mid | Legacy comfort | V1 comfort |
|---|---|---|---|---|
| Noches / días mostrados | 5 / **5** | 5 / **6** | 5 / 5 | 5 / 6 |
| Hospedaje | 5×77 = 385 | 385,00 | 5×148 = 740 | 740,00 |
| Comida | 5×38 = **190** | 6×38 = **228,00** | 5×67 = 335 | 6×67 = 402,00 |
| Transporte | 60 | 60,00 | 60 | 60,00 |
| **Total por persona** | **635** | **673,00** | **1135** | **1202,00** |

**Legacy:** `totalFoodEur += nights * foodRateEur` (l. 6018), y la casilla "días" muestra `totalNights` (l. 7046). La tarifa personalizada de tramo no se multiplica por el estilo (l. 5880–5885).

**Diferencia (D-02):** +1 día de comida.

**Pendiente del PO:** cuando cada parada tiene una tarifa de comida distinta, ¿en qué parada cae el día extra? ¿Y un viaje de 0 noches cuenta 1 día? Este caso no depende de la respuesta porque todas las paradas usan la misma tarifa.

### PRE-02
**Conversión EUR/USD/COP con tasas fijas y tarifas personalizadas escritas en COP.** Reglas RN-04, RN-33 y RN-34 · Decisiones D-02 y ADR-018.

**Entrada:** moneda de presupuesto COP. Una parada con 3 noches. El usuario escribe un hospedaje de 100 000 COP por noche y una comida de 50 000 COP por día.

| | Legacy | V1 |
|---|---|---|
| Tarifa guardada | 22 € y 11 € (`Math.round(21,5054)` y `Math.round(10,7527)`, l. 5999–6002) | 100 000,00 COP y 50 000,00 COP |
| Cómo se vuelve a mostrar la tarifa | 102 300 COP y 51 150 COP | 100 000 y 50 000 |
| Hospedaje | 3×22 = 66 € | 3 × 100 000 = 300 000,00 COP |
| Comida | 3×11 = 33 € | 4 × 50 000 = 200 000,00 COP |
| Total por persona | 99 € → muestra **460 350 COP** / 107 USD / 99 EUR | **500 000,00 COP** = 107,53 EUR = 116,13 USD |
| Sin D-02 (solo precisión) | — | 450 000,00 COP = 96,77 EUR = 104,52 USD |

**Cálculo V1:** 500 000 / 4650 = 107,526881 → 107,53 EUR; × 1,08 = 116,129032 → 116,13 USD (R2, half-even y una sola conversión).

**Diferencia:** en el legacy, lo que el usuario escribe no es lo que se guarda: un 2,3 % de deriva en COP y hasta 0,5 € por tarifa en cualquier moneda. La propuesta R2 guarda la tarifa en la moneda original, y el PO tiene que aprobarla.

### PRE-03
**Meta de presupuesto por grupo y por persona.** Reglas RN-06 y RN-36 · Decisiones D-01 y D-02.

**Entrada:** la ruta de PRE-01 (mid). `membersMin` 2 y `membersMax` 6. A, B y C confirmados; D pendiente. Meta de grupo: 3240 USD (= 3000 €). Variante con meta por persona de 650 €.

| | Legacy | V1 |
|---|---|---|
| Personas de la meta de grupo | **6** (`maxM = membersMax`, l. 8339–8340) | **3** (HeadcountPolicy: confirmados) |
| Gasto frente a meta de grupo | 635 × 6 = 3810 / 3000 → **127 %**, "Excede tu meta estimada por 810" (barra roja) | 673 × 3 = 2019,00 / 3000,00 → **67 %**, disponible 981,00 |
| Meta por persona | 635 / 650 → **98 %**, disponible 15 (barra ámbar) | 673 / 650 → **104 %**, excede 23,00 |
| Tarjeta "Total grupo" | 635 × 3 = 1905, "3 confirmados" (l. 8410–8416) | 2019,00 |

**Legacy:** `targetEur = amount / rate` y `actualEur = grandTotal × maxM` (l. 8357–8359). En la misma pantalla, la tarjeta usa 3 personas y la meta usa 6.

**Diferencia:** D-01 (la meta de grupo usa la regla única) y D-02 (el total por persona sube).

### PER-01
**Personas efectivas en Dashboard, Presupuesto, Reservas, meta de grupo y Balance.** Reglas RN-36, RN-06, RN-41 y RN-53 · Decisión D-01.

**Entrada:** `membersMin` 2, `membersMax` 5. Una parada con 2 noches, hospedaje personalizado de 50 y comida de 0: presupuesto de 100 € por persona en legacy y en V1. Escenarios: (a) A confirmado, B y C pendientes; (b) A, B y C pendientes; (c) sin integrantes.

| Pantalla (evidencia legacy) | (a) legacy | (a) V1 | (b) legacy | (b) V1 | (c) legacy | (c) V1 |
|---|---|---|---|---|---|---|
| Dashboard (l. 8677, l. 9095) | 1 | 1 | 3 | 3 | 2 | 2 |
| Presupuesto, "Total grupo" (l. 8410) | 1 | 1 | 3 | 3 | 2 | 2 |
| Reservas, estimado y real por persona (l. 9671, l. 10012) | 1 | 1 | 3 | 3 | 2 | 2 |
| **Meta de grupo** (l. 8340, l. 8358) | **5** | **1** | **5** | **3** | **5** | **2** |
| Balance: reparto (l. 10316–10317) | 3 registrados | 3 | 3 | 3 | sin saldos | sin saldos |
| Estimado de grupo frente a meta | 100 / 500 | 100,00 / 100,00 | 300 / 500 | 300,00 / 300,00 | 200 / 500 | 200,00 / 200,00 |

**Observaciones:** el `effPeople` del Balance (l. 10431) se declara pero no se usa. El Balance reparte entre los participantes o, si no hay, entre todos los registrados, y D-01 lo mantiene. La generación de reservas usa una tercera variante (confirmados presentes → presentes → mínimo, l. 9497–9500; ver RES-02).

**Diferencia (D-01):** solo cambia la meta de grupo.

### RES-01
**Estados de reserva y su efecto en el Balance.** Reglas RN-43, RN-44, RN-53 y RN-54 · Decisión D-03.

**Entrada:** A, B y C confirmados, EUR. Reparto entre todos:

| Partida | Estado | Coste | Pagador |
|---|---|---|---|
| I1 | `paid` | 300,00 | A |
| I2 | `reserved` | 100,00 | B |
| I3 | `pending` | 50,00 | C |

| | Legacy | V1 |
|---|---|---|
| Avance de Reservas | 2/3 = 67 % (l. 9591–9594) | 67 % (igual) |
| Gasto del Balance | 450 (todas, l. 10301–10304) | **Real 400,00** · **Previsto 50,00** |
| Cuotas | 150 c/u | 133,34 (A) / 133,33 / 133,33 (R3) |
| Saldos | A +150 / B −50 / C −100 | A **+166,66** / B **−33,33** / C **−133,33** |
| Transferencias (greedy) | C→A 100; B→A 50 | C→A 133,33; B→A 33,33 |

**Diferencia (D-03):** la reserva pendiente sale de los saldos.

**Pregunta:** el KPI "Real" de Reservas (`realTotalEur`, l. 9737) suma también las pendientes. ¿Debe seguir D-03?

### RES-02
**Reserva generada desde la ruta con un integrante pendiente presente.** Reglas RN-36, RN-41, RN-42 y RN-53 · Decisiones D-01 y ADR-018.

**Entrada:** A y B confirmados, C pendiente; los tres presentes. Una parada con 2 noches y hospedaje personalizado de 45. Se sincroniza la ruta y A marca la reserva como `paid`. Variante con presupuesto en USD.

| | Legacy EUR | V1 EUR | Legacy USD | V1 USD |
|---|---|---|---|---|
| Personas para el coste (`effCount`, l. 9497–9500) | 2 (confirmados presentes) | 2 | 2 | 2 |
| Coste de la reserva | 2×45×2 = 180 | 180,00 € | `Math.round(194,4)` = **194 USD** (l. 9518) | **194,40 USD** |
| Participantes (l. 9521) | A, B, C | A, B, C | A, B, C | A, B, C |
| Saldos (EUR) | A +120 / B −60 / C −60 | +120,00 / −60,00 / −60,00 | A +119,7531 / B −59,8765 / C −59,8765 | +120,00 / −60,00 / −60,00 |
| Saldos en pantalla (USD) | — | — | 129 / −65 / −65 | 129,60 / −64,80 / −64,80 |

**Diferencia:** solo de precisión en USD (L4 frente a R1).

**Pregunta para el PO:** el coste se calcula para 2 personas y se reparte entre 3, así que C carga con 60 € de un coste que no lo contaba. ¿Participa C? ¿O el coste se calcula con los presentes (270)?

### BAL-01
**Reparto a partes iguales, participantes parciales y pagador que no participa; liquidación simplificada frente a uno a uno.** Reglas RN-53, RN-57 y RN-58 · Sin decisión.

**Entrada:** A, B, C y D, EUR, todo `reserved`.

| Gasto | Coste | Pagador | Participantes |
|---|---|---|---|
| G1 cena | 100,00 | A | A, B, C (manual) |
| G2 taxi | 25,00 | D | A, B (manual; D no participa) |
| G3 museo | 10,00 | B | todos |

| | A | B | C | D |
|---|---|---|---|---|
| Pagó | 100 | 10 | 0 | 25 |
| Cuota legacy | 48,3333 | 48,3333 | 35,8333 | 2,5 |
| **Saldo legacy** (muestra) | +51,6667 (52) | −38,3333 (−38) | −35,8333 (−36) | +22,5 (**23**, `Math.round(22,5)`) |
| Cuota V1 | 48,34 | 48,33 | 35,83 | 2,50 |
| **Saldo V1** | +51,66 | −38,33 | −35,83 | +22,50 |

**Simplificada** (greedy, l. 10344–10364: deudores y acreedores en orden descendente, empates por orden de alta porque `sort` es estable):
- Legacy: B→A 38,3333; C→A 13,3333; C→D 22,5. Pendiente 74,1667.
- V1: B→A 38,33; C→A 13,33; C→D 22,50. Pendiente 74,16.

**Uno a uno** (l. 10367–10394, por pares en orden de alta, neto bilateral menos lo ya pagado):
- Legacy: B→A 30,8333; C→A 33,3333; A→D 12,5; C→B 2,5; B→D 10.
- V1: 30,83; 33,33; 12,50; 2,50; 10,00.

**Sin diferencia de regla.** El céntimo de 100/3 va a A (R3). La simplificada usa 3 transferencias y la uno a uno, 5.

### BAL-02
**Pagos registrados, umbral de 0,50 € e importe pre-rellenado redondeado.** Reglas RN-57 a RN-60 · Decisión ADR-018.

**Entrada:** A, B y C. G1 de 100,00 €, pagado por A, entre los tres. Pasos: (1) sin pagos; (2) B paga a A con el tipo "total"; (3) C paga a A con el tipo "total".

| Paso | Legacy | V1 |
|---|---|---|
| 1 | A +66,6667 / B −33,3333 / C −33,3333. B→A y C→A 33,3333 | A +66,66 / B −33,33 / C −33,33. B→A y C→A 33,33 |
| 2 | Pre-rellenado **33** (l. 10927). A +33,6667 / B −0,3333 / C −33,3333. Solo C→A 33,3333 | Pre-rellenado 33,33. A +33,33 / B 0,00 / C −33,33 |
| 3 | Pre-rellenado 33. A **+0,6667** / B −0,3333 / C −0,3333. Sin transferencias. **Banner "¡Cuentas saldadas!"**, pero la píldora de A dice **"Le deben 1"** (0,6667 ≥ 0,5, l. 10474–10485) | Todos 0,00, banner y "Saldado" |

**Diferencia (precisión):** en el legacy quedan residuos y la pantalla se contradice. V1 conserva la tolerancia de 0,50 (R6), pero con céntimos exactos no quedan residuos.

### BAL-03
**Gastos y pagos en EUR y COP, con presupuesto en COP.** Reglas RN-04, RN-53 y RN-60 · Decisión ADR-018.

**Entrada:** A y B.
- G1: 150,00 EUR, pagado por A, entre los dos.
- G2: 100 000 COP, pagado por B, entre los dos.

Después, B registra un pago "total" a A en COP.

| | Legacy | V1 |
|---|---|---|
| G2 en EUR | 21,5054 (sin redondeo, l. 9483–9487) | 21,51 (half-even, R2) |
| Cuotas de G2 | 10,7527 c/u | A 10,76 / B 10,75 (R3) |
| Saldos | A +64,2473 / B −64,2473 | A +64,24 / B −64,24 |
| Transferencia mostrada | B→A **298 750 COP** | B→A 64,24 € = **298 716 COP** |
| Tras el pago pre-rellenado | 298 750 COP → saldos ≈ 0, saldado | 298 716,00 COP = 64,24 € → 0,00, saldado |

**Diferencia (precisión):** 34 COP (≈ 0,007 €), porque se redondea a céntimos de EUR antes de repartir. Repartir en COP y convertir cada cuota (10,75 + 10,75 = 21,50) descuadraría el total del gasto. Se recomienda convertir primero y repartir después, y el PO tiene que aprobarlo.

### FON-01
**Fondo común con aportes, gastos del fondo con participantes parciales, gasto individual y cierre con sobrante.** Reglas RN-56, RN-61 y RN-62 · Decisión D-04.

**Entrada:** A, B y C, EUR, fondo cerrado. Aportes: A 100, B 100, C 50. Gastos:

| Gasto | Coste | Pagador | Participantes |
|---|---|---|---|
| F1 supermercado | 120 | fondo | A, B, C |
| F2 museo | 30 | fondo | A, B |
| G1 cena | 90 | A | A, B, C |

**Legacy:**
- Total de gastos 240.
- Fondo: aportado 250, gastado 150, disponible 100.
- Saldos (el fondo se ignora: l. 10295–10299 y l. 10306–10309): A +60 / B −30 / C −30. Transferencias B→A 30 y C→A 30.
- Devolución, solo en pantalla y con el fondo cerrado (l. 10760–10774): A 40 % +40, B 40 % +40, C 20 % +20.
- Descuadre que queda sin liquidar: A +5, B +5, C −10. C consumió 40 € del fondo y aportó 30 € netos.

**V1 (D-04):**

| | A | B | C | Suma |
|---|---|---|---|---|
| Aporte | 100,00 | 100,00 | 50,00 | 250,00 |
| Devolución del sobrante (R4) | 40,00 | 40,00 | 20,00 | 100,00 |
| **Aporte imputado** = aporte − devolución | 60,00 | 60,00 | 30,00 | 150,00 = gastado |
| Pagó (gastos individuales) | 90,00 | 0 | 0 | |
| Cuota (G1 + F1 + F2) | 30+40+15 = 85,00 | 85,00 | 30+40 = 70,00 | 240,00 |
| **Saldo** | **+65,00** | **−25,00** | **−40,00** | 0 |

Transferencias: C→A 40,00 y B→A 25,00. Además, el fondo devuelve 40/40/20.

**Comprobación:** cada persona acaba pagando lo que consumió. A: 90 + 100 − 40 − 65 = 85. B: 100 + 25 − 40 = 85. C: 50 + 40 − 20 = 70.

**Cómo se evita el doble conteo del sobrante (propuesta):**
- Saldo = pagado + **aporte imputado** − cuota + enviados − recibidos. El aporte imputado es el aporte menos su parte proporcional del sobrante.
- El sobrante nunca entra en la liquidación entre personas: lo devuelve el propio fondo.
- Si se contara el aporte completo como pago y además se acreditara la devolución, el sobrante se pagaría dos veces. Visto de otra forma: o el aporte completo cuenta como pago y la devolución es un movimiento fondo → persona que lo resta, o se usa el aporte imputado. Las dos formulaciones dan el mismo saldo; lo que no puede hacerse es sumar el aporte completo e ignorar la devolución.

### FON-02
**Fondo sin gastos individuales: el legacy da "¡Cuentas saldadas!" aunque los consumos no cuadran.** Reglas RN-56, RN-59 y RN-62 · Decisión D-04.

**Entrada:** A, B y C. Aportes: A 60, B 30, C 10. F1 de 70 € pagado por el fondo, entre los tres. Fondo cerrado, con una variante con el fondo abierto.

| | Legacy | V1 |
|---|---|---|
| Fondo | aportado 100, gastado 70, disponible 30 | igual |
| Devolución | A 60 % +18, B 30 % +9, C 10 % +3 (con el fondo abierto no se muestra, l. 10760) | 18,00 / 9,00 / 3,00 |
| Aporte imputado | — | 42,00 / 21,00 / 7,00 |
| Cuota de F1 | (no se reparte) | 23,34 / 23,33 / 23,33 |
| Saldos | 0 / 0 / 0 → **"¡Cuentas saldadas!"** (l. 10466) | A **+18,66** / B **−2,33** / C **−16,33** |
| Transferencias | ninguna | C→A 16,33; B→A 2,33 |

**Con el fondo abierto (propuesta):** los saldos son los mismos y el sobrante de 30,00 se muestra "por devolver" con el reparto 18/9/3. El PO tiene que confirmarlo.

### FON-03
**Devolución del sobrante en tercios.** Reglas RN-62 y RN-58 · Decisiones D-04 y ADR-018.

**Entrada:** A, B y C aportan 100 € cada uno. F1 de 200 € pagado por el fondo, entre los tres. Fondo cerrado.

| | Legacy | V1 |
|---|---|---|
| Devolución | 33 % → muestra +33 cada uno (la suma mostrada es 99; interno 33,3333 c/u) | 33,34 (A) / 33,33 / 33,33 = 100,00 (R4) |
| Aporte imputado | — | 66,66 / 66,67 / 66,67 |
| Cuota de F1 | — | 66,67 (A) / 66,67 (B) / 66,66 (R3) |
| Saldos | 0 / 0 / 0, saldado | A −0,01 / B 0,00 / C +0,01, saldado (por debajo de la tolerancia) |

**Sin efecto visible.** El residuo de ±0,01 sale de que los céntimos de R3 y R4 caen en personas distintas. El PO tiene que aceptarlo o pedir que se compense.

### PRS-01
**Presencia por ruta: una persona se une a mitad de ruta y otra sale antes.** Reglas RN-18, RN-41, RN-42 y RN-53 · Sin decisión.

**Entrada:** todos confirmados. B tiene `leaveCity` Ciudad B y C tiene `joinCity` Ciudad B, sin orígenes (así no hay trayectos propios). Ruta:

| Parada | Noches | Hospedaje personalizado | Tramo personalizado |
|---|---|---|---|
| S0 Ciudad A | 2 | 50 | — |
| S1 Ciudad B | 2 | 40 | 20 |
| S2 Ciudad C | 1 | 30 | 25 |

Se sincroniza la ruta y las 5 reservas se marcan después como `paid` (pagador por defecto: A, l. 9496).

**Tramos de presencia** (`getTravelerSpan` l. 13741–13759; la salida es la última aparición desde la unión): A 0–2, B 0–1, C 1–2.

| Reserva generada | Personas | Coste | Participantes |
|---|---|---|---|
| lodging_S0 | 2×50 × 2 | 200 | A, B |
| lodging_S1 | 2×40 × 3 | 240 | A, B, C |
| lodging_S2 | 1×30 × 2 | 60 | A, C |
| transport_S0_S1 | 20 × 2 | 40 | A, B (`onLeg`) |
| transport_S1_S2 | 25 × 2 | 50 | A, C |

**Legacy y V1 (iguales):**
- Total 590. Cuotas: A 255, B 200, C 135.
- Saldos: A +335 / B −200 / C −135.
- Transferencias: B→A 200 y C→A 135.

**Notas:**
- Si las reservas siguen `pending`, en V1 el gasto real es 0 y todo pasa a previsto (D-03).
- El estimado de grupo (255 × 3 = 765) supone que todos hacen la ruta completa (paridad).
- El V1 debe calcular la presencia sobre la ruta de agenda (C2), no sobre `pinnedCities`.

### LIM-01
**Integrante borrado que sigue como pagador y participante (referencias huérfanas).** Reglas RN-20, RN-53 y RN-59 · F-Q6 abierta.

**Entrada:** A, B y C.
- G1: 90 €, pagado por B, entre todos.
- G2: 60 €, pagado por A, entre A y B (manual).

Después se borra B (l. 9015–9027 no limpia las referencias).

| | Legacy antes del borrado | Legacy después del borrado | V1 |
|---|---|---|---|
| Saldos | A 0 / B +30 / C −30 | A 0 / C 0 | **Pendiente del PO** |
| G1 | se reparte | suma al total (150), pero B no existe → ni se abona ni se reparte (l. 10310); en Control aparece "Sin pagador" (l. 10707) | — |
| G2 | A y B | participantes filtrados → solo A (l. 13830–13832) | — |
| Banner | — | **"¡Cuentas saldadas!"**; la deuda de C con B (30) desaparece | — |

**Opciones para el PO:** (a) impedir el borrado mientras haya referencias; (b) baja lógica (archivado, el integrante sigue en los saldos); (c) reasignar las referencias antes de borrar. No se replica sin decisión (domain-model §4.1).

### LIM-02
**Importe 0, gasto sin pagador y pagos o aportes de 0.** Reglas RN-53, RN-55, RN-60 y RN-61.

**Entrada:** A y B, todo `reserved`.
- G1: 0 €, pagado por A.
- G2: 20 €, pagado por B.
- G3: 30 €, sin pagador.

Todos entre los dos. Además, se intenta un pago de 0 y un aporte de 0.

**Legacy:**
- Total 50. G1 suma 0 y sale (l. 10303–10304). G3 suma al total pero no se reparte (l. 10310).
- Saldos: A −10 / B +10. Transferencia A→B 10. Avance de Reservas 3/3.
- El pago de 0 y el aporte de 0 se rechazan sin aviso (l. 10967 y l. 11024; además, `min 0.01` en el HTML).

**V1:** igual (A −10,00 / B +10,00; el pago y el aporte de 0 se rechazan).

**Pregunta:** con D-03, ¿un gasto sin pagador es gasto real o previsto?

### LIM-03
**Viaje con una sola persona.** Reglas RN-59 a RN-62 · Decisión D-04 (control).

**Entrada:** solo A.
- G1: 50 €, pagado por A.
- F1: 40 €, pagado por el fondo.
- Aporte de A al fondo: 100. Fondo cerrado.

**Legacy:** total 90; saldo de A 0; banner de saldado; devolución 100 % = +60; registrar un pago está bloqueado ("Necesitas al menos 2 integrantes", l. 10915–10918).

**V1:** aporte imputado 40,00; saldo = 50 + 40 − (50 + 40) = 0,00; devolución 60,00; registrar un pago, bloqueado. Igual que el legacy.

## 5. Preguntas para el PO

1. **D-02 con tarifas distintas por parada:** ¿en qué parada cae el día extra (noches + 1)? ¿Un viaje de 0 noches cuenta 1 día de comida? (PRE-01)
2. **D-03 en Reservas:** el KPI "Real" de Reservas, ¿también excluye las pendientes, o solo el Balance? (RES-01)
3. **D-03 y gastos sin pagador:** ¿un gasto sin pagador es gasto real, previsto o se excluye? (LIM-02)
4. **Reservas generadas con integrantes pendientes:** el coste se calcula con los confirmados presentes, pero el reparto incluye a los pendientes. ¿Se alinea? (RES-02)
5. **D-04 con el fondo abierto:** ¿los saldos usan ya el aporte imputado (liquidación virtual del sobrante), como se propone? ¿Y qué pasa si el fondo gasta más de lo aportado (sobrante negativo)? (FON-01, FON-02)
6. **ADR-018:** aprobar R1 a R7, en concreto:
   - el céntimo sobrante va por orden de alta;
   - convertir y después repartir (diferencia de 34 COP en BAL-03);
   - el residuo de ±0,01 por debajo de la tolerancia (FON-03);
   - las tarifas personalizadas se guardan en la moneda en que se escriben (PRE-02);
   - los decimales en pantalla.
7. **F-Q6:** política de borrado de integrantes con referencias (LIM-01).

**Casos pendientes de verificar ejecutando el legacy:** ninguno. Todos los resultados del legacy se han obtenido leyendo el código citado y se han contrastado con una réplica en Python del algoritmo de liquidación (l. 10264–10411). Las cadenas exactas de pantalla, como la agrupación de miles con `toLocaleString`, no se fijan aquí: se da el entero redondeado.
