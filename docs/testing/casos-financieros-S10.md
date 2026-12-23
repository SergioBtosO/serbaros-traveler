# S10 · Casos compartidos de finanzas y reservas (`TV2-010`)

> Amplían los [casos de S00](casos-financieros-S00.md), como pide `D-88` ([ADR-010, §11](../architecture/decisions/ADR-010-arquitectura-backend-v1.md)). **Los esperados salen de ejecutar el código de la Beta** (`app/`), no de calcularlos a mano. Si `api/` no cuadra, no se cambia el caso: se avisa al PO.
> Datos 100 % sintéticos. Todos los importes van en unidades menores.

| Archivo                                                                          | Casos | Qué comprueba                                                                                                          | Prueba en `api/`     |
| -------------------------------------------------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------- | -------------------- |
| [`casos-financieros-S10.json`](casos-financieros-S10.json)                       | 24    | Reparto desigual (`REP`), ingresos (`ING`), tasas (`TAS`), fondo (`FON`) y pagos                                       | `FinancialCasesTest` |
| [`casos-financieros-S10-aleatorios.json`](casos-financieros-S10-aleatorios.json) | 150   | Lo mismo, con viajes generados al azar                                                                                 | `FinancialCasesTest` |
| [`casos-reservas-S10.json`](casos-reservas-S10.json)                             | 60    | Coste por persona, quién está en cada parada y sincronización con la ruta, con una segunda vuelta tras cambiar el plan | `RouteSyncCasesTest` |

De los 18 casos de S00, `api/` comprueba 14:

- `FinancialCasesTest`: `RES-01`, `BAL-01` a `BAL-03`, `FON-01` a `FON-04` y `LIM-01` a `LIM-03`. Comprueba saldos, transferencias y devoluciones, no los textos de pantalla.
- `RouteSyncCasesTest`: `RES-02`, `PRS-01` y, de `PER-01`, el coste del grupo.

`PRE-01` a `PRE-04` son del presupuesto estimado, que calcula la app: la API no lo ofrece. El coste por persona que sí usa `api/` lo cubren los casos de reservas.

En `app/` los ejecutan `settlement-shared-cases.spec.ts` y `s10-casos-reservas.integration.spec.ts` (`TV2-011`).

**La tasa al cambiar de estado (`P-18`, `D-128`) no está en estos archivos.** La cubren `BookingItemTest` y `FinanceHttpTest` en `api/`, y `booking-item.spec.ts` en `app/`.

## Casos financieros

Entrada: `rates` (tasas propias del viaje o `null`), `members` en orden de alta, `expenses`, `payments` y `contributions`. `payer` es un integrante, `fund` o `null`.

Esperado (`expected`):

| Campo                                     | Contenido                                                                   |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| `balances`                                | `[integrante, pagado, aporte imputado, cuota, enviado, recibido, saldo]`    |
| `simplified`, `pairwise`                  | `[de, a, importe, ya pagado]`                                               |
| `pending`, `settled`                      | Lo que falta por pagar, y si está saldado                                   |
| `actual`, `planned`, `refunds`            | Gasto real, previsto y devoluciones                                         |
| `categories`                              | `[categoría, importe, porcentaje]`                                          |
| `fund.positions`                          | `[integrante, aportado, pendiente, devolución, imputado]`                   |
| `fund.balance`, `fund.unallocatedDeficit` | Saldo del fondo y déficit que no se puede repartir porque nadie ha aportado |

## Casos de reservas

- `first` y `second`: el viaje antes y después del cambio, con estilo, moneda, mínimo de integrantes, paradas, origen e integrantes. `lodging` y `leg` son tarifas propias o `null`. La parada propia de un integrante prevalece sobre la de su origen.
- `added`: las partidas de la primera sincronización, en orden.
- `changes[i]`: lo que se hace con la partida `i` antes de repetir: reservarla, editarla a mano, cambiar título o notas, adjuntar un recibo, borrarla o nada (`null`).
- `again`: lo que hace la segunda sincronización con `addMissing`: añadidas, recalculadas y retiradas (`sourceKey`).
