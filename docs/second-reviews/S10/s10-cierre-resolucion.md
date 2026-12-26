# S10: resolución de la segunda opinión de cierre

> **Coordinación:** Tech Lead (Claude Code), rama `chore/S10-cierre`, desde `development` en `3d6bf53`.
> **Documento evaluado:** [s10-cierre-second-review.md](s10-cierre-second-review.md). Veredicto: **LISTO CON OBSERVACIONES**, con 0 bloqueantes, 2 mayores y 6 menores.
> **Aprobación:** el PO decidió los puntos del §4 el 26-dic-2026 (`D-153` a `D-155`).

## 1. Verificación independiente

- **`M1` y `M2` se confirmaron** en el código, y las pruebas nuevas fallaban antes de corregir.
- **`M2` afectaba también a las tasas de cambio del viaje**, algo que la revisión no miró. Quien repetía «Guardar» tras un conflicto deshacía las tasas de la otra persona, y las tasas mueven saldos.
- **`m1` se reprodujo:** con el viaje bloqueado desde otra conexión, la petición seguía esperando a los 20 s. La sospecha también era cierta: al poner los límites, la API respondía `500`.
- El resto se comprobó en los archivos citados.

## 2. Resolución de los hallazgos

| ID     | Resolución                         | Qué se ha hecho                                                                                                                                                                                                                                                                                                                                                | Dónde                                                                      |
| ------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **M1** | ACEPTADO                           | Tras un envío sin respuesta, un `401`, `403`, `429` o `TRIP_NOT_FOUND` ya no se toma por un rechazo: se conservan la clave, los ids y la marca `sending`. Vale para el reintento automático y el manual, y en la subida. A la primera, esos mismos códigos siguen siendo una respuesta clara                                                                   | `api-error.ts`, `traveler-api.ts`, `account-api.ts`, `trip-upload`, 09 §5  |
| **M2** | ACEPTADO, y ampliado               | Reservas, gastos y tasas se guardan sobre la versión que enseñaba el formulario. Tras un conflicto, el formulario pasa a enseñar los datos de ahora. Vale igual en el dispositivo, entre pestañas. **Mismo patrón, a `TV2-014`:** agenda y experiencias; ficha, campos, grupos y orígenes; paradas y rutas. Ninguno mueve dinero: pagos y aportes no se editan | `bookings`, `finance`, 09 §5                                               |
| **m1** | ACEPTADO                           | `lock_timeout` de 5 s y `statement_timeout` de 15 s en las conexiones de la API, por debajo de los 20 s que espera la app. Ambos responden `503`. La migración no los hereda                                                                                                                                                                                   | `application.yml`, `ProblemExceptionHandler`, `DatabaseTimeoutTest`, 01 §4 |
| **m2** | ACEPTADO, para `TV2-018`           | Se añade a su alcance: borrar lo que supera los plazos de `D-111`                                                                                                                                                                                                                                                                                              | 04 §4                                                                      |
| **m3** | ACEPTADO                           | El control cubre las pruebas de `app/` y `api/` y los E2E. Comprobado con un correo y un DNI plantados                                                                                                                                                                                                                                                         | `ci.yml`                                                                   |
| **m4** | ACEPTADO, según `D-153`            | Quien entra decide si borra o conserva la copia de la otra cuenta. No se dice de quién es                                                                                                                                                                                                                                                                      | `account-session.ts`, `other-copy-dialog`, 09 §5                           |
| **m5** | ACEPTADO, para `TV2-025` (`D-154`) | Historia nueva en S12. Hasta entonces, la búsqueda sigue yendo a Nominatim                                                                                                                                                                                                                                                                                     | 09 §5                                                                      |
| **m6** | ACEPTADO, salvo el backlog         | README del backend, 07 §9, `AGENTS.md` y `api/README.md` al día. El `.xlsx` es la línea base del 17-nov y no se reescribe: `TV2-020` a `TV2-024` constan en las [decisiones](../../agent-work/S10-decisiones-po.md) y en el seguimiento                                                                                                                        | README, `AGENTS.md`, `api/README.md`                                       |

**Lo que `M1` no cubre:** la clave de un alta está en memoria. Si la persona guarda un gasto sin recibir respuesta y luego recarga la app o vuelve a entrar, repetirlo crea otro. Cuando falla la red, la app pide comprobar si el cambio aparece antes de repetirlo. Lo resuelve el outbox de `1.1` (`TV2-012`). La marca de la subida sí se guarda en el dispositivo.

## 3. Mejoras opcionales

| Mejora                                                               | Resolución                                                      |
| -------------------------------------------------------------------- | --------------------------------------------------------------- |
| Prueba común de «guardado sin respuesta y luego `429`»               | HECHA en el cliente que usan todas las altas                    |
| Enseñar en el conflicto qué valor cambió                             | DIFERIDA a `TV2-014`                                            |
| Que la CI falle si una operación del contrato no tiene quien la haga | DIFERIDA a `TV2-016`, que construye ocho de las once que faltan |

## 4. Decisiones del PO

| Punto                 | Pregunta                                                                                                     | Recomendación                                                                                                                         | Decisión                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **m4**                | A Ana le caduca la sesión y Luis entra en el mismo navegador. ¿Qué pasa con la copia sin conexión de Ana?    | Borrarla en ese momento. Hoy queda hasta 30 días: la app no la enseña, pero sigue en el navegador. Ana la recupera al volver a entrar | `D-153`: no se borra sola; se pregunta a quien entra |
| **m5**                | `searchPlaces` (búsqueda por el servidor, `D-87`) no tiene historia. ¿Entra en la `1.0.0`?                   | Una historia en S12, antes de abrir a usuarios. Mientras tanto la búsqueda funciona como en la Beta                                   | `D-154`: `TV2-025`, como se recomendó                |
| **Borrado de cuenta** | `deleteMe` y `getAccountDeletionImpact` tampoco tienen historia (`D-123` los sacó de `TV2-007`). ¿Dónde van? | Una historia en S12, después de `TV2-016`, que ya borra archivos, y antes de abrir a usuarios                                         | `D-155`: `TV2-026`, como se recomendó                |

## 5. Evidencia

Las comprobaciones están en el [informe de S10](../../agent-work/S10-informe.md#4-comprobaciones-reales).
