# S08: resolución de la segunda opinión de cierre

> **Coordinación:** Tech Lead (Claude Code), rama `chore/S08-cierre`, desde `development` en `a074cba`.
> **Documento evaluado:** [s08-cierre-second-review.md](s08-cierre-second-review.md) (`second-reviewer`, en solo lectura). Veredicto: **LISTO CON OBSERVACIONES**, con 0 bloqueantes, 10 mayores y 8 menores.
> **Aprobación:** el PO aceptó la resolución completa el 22-dic-2026 (`D-115`) y cerró `P-7`, `P-9`, `P-11` y `P-12` (`D-111` a `D-114`). Después aprobó los añadidos de §3 (`D-116`).

## 1. Verificación independiente

- Los diez mayores se contrastaron con los documentos, el contrato o el código. **Se confirman todos.**
- **`M10` se reprodujo** con un test temporal, ya borrado: se exportaron 2 partidas con la misma clave de parada y al importar quedó 1.

## 2. Resolución de los hallazgos

Los números son los documentos de [`docs/architecture/backend/`](../../architecture/backend/README.md); «YAML» es [`traveler-v1.yaml`](../../../api/openapi/traveler-v1.yaml).

| ID            | Resolución                 | Qué se ha hecho                                                                                                                                                                                                   | Dónde                                      |
| ------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| **M1**        | ACEPTADO                   | Se retira `BOOKING_SOURCE_DUPLICATED`: una parada admite varias partidas, como en la Beta                                                                                                                         | YAML, 09                                   |
| **M2**        | ACEPTADO                   | Quitar a un integrante no quita el acceso a su cuenta, que queda sin ficha. `RemoveMember` llama al puerto de `access`, que desvincula membresía e invitación y sube versiones. `SET NULL` es la red de seguridad | 01 §4, 02 §1 y §3, YAML                    |
| **M3**        | ACEPTADO                   | `file_object.purpose` con los cuatro valores del contrato, `trip_import.created_at`, `user_seen_notification.seen_at` y `display_name` anulable                                                                   | 02                                         |
| **M4**        | ACEPTADO                   | Un archivo, un solo enlace: índices únicos parciales y comprobación de `purpose`. Error: `FILE_NOT_ALLOWED`                                                                                                       | 02 §1, 05 `T-10`, 09, YAML                 |
| **M5**        | ACEPTADO                   | Al duplicar, los archivos se copian antes de la transacción. Si falla, `503` y no se crea nada. **Falta medir en S09 cuánto tarda en Garage**                                                                     | 01 §4, 09, YAML                            |
| **M6**        | ACEPTADO                   | Campo opcional `commonFund.legacyOrphans` en el paquete de subida, que pasa a un aviso                                                                                                                            | 03, 09, YAML                               |
| **M7**        | ACEPTADO                   | Al editar solo se validan las referencias a paradas que cambian. La subida acepta las rotas, con aviso                                                                                                            | 02 §9, 09, YAML                            |
| **M8**        | ACEPTADO                   | Quien deja de ser `owner`, sale o es expulsado pierde sus invitaciones pendientes en la misma transacción                                                                                                         | 01, 02, 05 `T-12`, 07 §5, YAML             |
| **M9**        | ACEPTADO                   | Tabla `removal_log`, con dueño (`platform`), estado de envío y salidas voluntarias. Se reaplica solo lo posterior al dump                                                                                         | 01 §3, 02 §8, 04 §4, 06 §4 y §5            |
| **M10**       | ACEPTADO, **fuera de S08** | Es un fallo de la Beta publicada, no del diseño de S08. Se corrige en el PR #119                                                                                                                                  | `app/`                                     |
| **m1**        | ACEPTADO                   | `429` puede darse en cualquier operación. Tope de 500 MB por cuenta, configurable                                                                                                                                 | 05 `T-16`, 09 §6, YAML                     |
| **m2**        | ACEPTADO                   | Tabla `revoked_session`: hash y caducidad, sin datos de la persona                                                                                                                                                | 01, 02, 04, 07 §4                          |
| **m3**        | ACEPTADO                   | Tabla con cada columna de usuario y qué pasa al borrar la cuenta                                                                                                                                                  | 04 §4                                      |
| **m4**        | ACEPTADO                   | `TripLock` también al aprobar la puerta                                                                                                                                                                           | 01 §4                                      |
| **m5**        | ACEPTADO                   | Los archivos verificados sin enlazar se borran a las 24 h                                                                                                                                                         | 02 §8, 04 §4                               |
| **m6**        | ACEPTADO                   | Las comprobaciones de estado son internas y no están en el contrato                                                                                                                                               | 06 §7, 09 §1                               |
| **m7**        | ACEPTADO                   | Título opcional al duplicar; la app propone « (Copia)»                                                                                                                                                            | YAML                                       |
| **m8**        | ACEPTADO                   | Textos al día                                                                                                                                                                                                     | 01, 02, `S08-arranque.md`, `api/README.md` |
| Etiqueta      | ACEPTADO                   | La duda de la tasa al cambiar de estado es `P-18`                                                                                                                                                                 | README, 09 §8                              |
| Otras mejoras | DIFERIDO                   | Comparar YAML, 08 y 09 en la CI (`TV2-006`); fixtures de reparto desigual e ingresos (`TV2-010`); aviso si el contenido subido es distinto (`TV2-011`)                                                            | Backlog                                    |

## 3. Añadidos derivados, aprobados por el PO

Surgieron al aplicar la resolución. No formaban parte de lo aprobado en `D-115`; el PO los aceptó aparte (`D-116`).

| #   | Añadido                                                                                                                                                                                                       | Por qué                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| A1  | El tope de 500 MB cuenta también al duplicar y al subir un viaje, incluye los archivos pendientes y tolera un pequeño exceso si hay dos subidas a la vez                                                      | Si duplicar no contara, bastaría con duplicar para saltárselo                                                                    |
| A2  | Borrar la cuenta también revoca las invitaciones pendientes que creó                                                                                                                                          | Mismo riesgo que `M8`                                                                                                            |
| A3  | Tras restaurar, un viaje puede quedar sin `owner` (nombró a otro después de la copia y se fue). Se resuelve a mano **antes de abrir**                                                                         | La lista guarda pérdidas de acceso, no ascensos                                                                                  |
| A4  | Se reaplica desde 15 minutos antes del inicio de la copia, sin tocar lo que la copia ya refleja. Un viaje solo se borra si consta su propio borrado. Quien entró después de la copia necesita otra invitación | Una transacción puede empezar antes de la copia y confirmarse después. Sin estas reglas, restaurar podría borrar un viaje válido |
| A5  | Un paquete de subida que cita dos veces el mismo archivo se rechaza (`IMPORT_BUNDLE_INCONSISTENT`)                                                                                                            | Consecuencia de `M4`. En la Beta, cada recibo o foto se guarda como un archivo propio                                            |
| A6  | Si al duplicar no llega título, se usa el del original                                                                                                                                                        | El campo es opcional                                                                                                             |

## 4. Evidencia

Las comprobaciones están en el [informe de S08](../../agent-work/S08-informe.md#4-comprobaciones-reales).
