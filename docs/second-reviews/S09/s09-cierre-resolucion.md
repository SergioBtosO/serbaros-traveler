# S09: resolución de la segunda opinión de cierre

> **Coordinación:** Tech Lead (Claude Code), rama `chore/S09-cierre`, desde `development` en `6d77b37`.
> **Documento evaluado:** [s09-cierre-second-review.md](s09-cierre-second-review.md). Veredicto: **LISTO CON OBSERVACIONES**, con 0 bloqueantes, 2 mayores y 8 menores.
> **Aprobación:** aprobada por el PO el 23-dic-2026 (`D-122`).

## 1. Verificación independiente

- **`M1` se reprodujo** en `postgres:18`: el log del servidor escribió la fila rechazada. La corrección propuesta (`log_error_verbosity=terse`) **no bastaba**, porque la línea `STATEMENT` conserva los datos.
- **`M2` se confirmó** en el código de Coolify `v4.7.13`, que añade su `.env` a cada servicio. No se ha comprobado qué versión hay en el VPS.
- **`m3` se contrastó** con `payment.ts` y `contribution.ts`: la app ya sella así las tasas, así que la regla no rechaza datos válidos de la Beta.
- El resto se comprobó en los archivos citados.

## 2. Resolución de los hallazgos

| ID     | Resolución                    | Qué se ha hecho                                                                                                                                                                                                                                  | Dónde                                                    |
| ------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| **M1** | ACEPTADO, con otra corrección | `log_error_verbosity=terse` y `log_min_error_statement=panic` como ajustes de los dos usuarios. Así valen en local, en las pruebas y en Coolify, sin un paso manual. Flyway tampoco recibe el detalle. Prueba nueva que lee el log de PostgreSQL | `01-roles.sh`, `migration.yml`, `PersistenceTest`, 04 §5 |
| **M2** | ACEPTADO                      | La imagen quita a Java la contraseña que no usa, en la API y en `migrate`. Comprobación en el runbook                                                                                                                                            | `Dockerfile`, runbook                                    |
| **m1** | ACEPTADO                      | Puerto en `shared/application`, adaptador en `trips` y conexión en `bootstrap`                                                                                                                                                                   | 01                                                       |
| **m2** | ACEPTADO, en dos partes       | Ahora: JDBC solo en `persistence`, y `getProperty` con valor por defecto. En `TV2-007`: puertos de salida que un controlador no pueda inyectar, API pública de cada módulo y prueba de `BR-6`                                                    | `ArchitectureRules`, 01                                  |
| **m3** | ACEPTADO                      | Migración `V9`: la tasa de pagos y aportes es la de la moneda del importe hacia EUR                                                                                                                                                              | `V9`, 02 §7                                              |
| **m4** | ACEPTADO                      | `curl` para comprobar, elegir un SHA con imagen al volver atrás, y siempre un SHA en `production`                                                                                                                                                | Runbook, `env.api.example`                               |
| **m5** | DIFERIDO a `TV2-018`          | Fijar los 14 días de logs, también en el proxy, antes de abrir a usuarios                                                                                                                                                                        | —                                                        |
| **m6** | DIFERIDO a `TV2-016`          | Clave temporal y `sha256` obligatorio en `ready`. Se puede añadir sin romper nada                                                                                                                                                                | —                                                        |
| **m7** | ACEPTADO                      | Textos al día. Comparar el YAML con el de `main` pasa a `TV2-011`                                                                                                                                                                                | 01, 09, README                                           |
| **m8** | ACEPTADO                      | Rotación de secretos, con el cambio de contraseña ensayado en local                                                                                                                                                                              | Runbook                                                  |

## 3. Mejoras opcionales

| Mejora                                   | Resolución                                         |
| ---------------------------------------- | -------------------------------------------------- |
| Una red de Docker por entorno en Coolify | Decisión del PO **antes de crear los recursos**    |
| Escaneo semanal de la imagen publicada   | DIFERIDO a `TV2-018`                               |
| Control de PII en `api/src/test`         | DIFERIDO a la primera historia de S10 con fixtures |

## 4. Evidencia

Las comprobaciones están en el [informe de S09](../../agent-work/S09-informe.md#4-comprobaciones-reales).
