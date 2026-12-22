# Sprint 8: informe de cierre técnico

> Descubrimiento y contratos del backend de la V1 (`1.0.0`). 22-dic-2026.
> Estado: **se cierra con el PR de `chore/S08-cierre`** a `development`. Solo hay diseño y documentación: `app/` y `legacy/` no cambian.
> Segunda opinión y resolución: [docs/second-reviews/S08/](../second-reviews/S08/s08-cierre-resolucion.md). Decisiones: [S08-decisiones-po.md](S08-decisiones-po.md) (`D-82` a `D-116`).

## 1. Cómo se trabajó

En serie, con una rama y un PR a `development` por tarea. `TV2-003` se hizo antes que `TV2-002` para que el contrato naciera con los permisos definidos. El PO revisó cada entrega antes del commit.

## 2. Estado por historia y PR

| ID        | Historia                                                      | Estado                             | Entregables                                                                              | PR               |
| --------- | ------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------- | ---------------- |
| `T0`      | Arranque y decisiones de partida                              | **Hecho**                          | [S08-arranque.md](S08-arranque.md), `domain-model.md` al día                             | #115 (`3b8603e`) |
| `TV2-001` | Módulos, modelo relacional, privacidad, amenazas y despliegue | **Hecho**                          | ADR-010; documentos 01 a 06                                                              | #116 (`124b4aa`) |
| `TV2-003` | Identidad, sesiones y permisos                                | **Hecho**                          | ADR-026; documentos 07 y 08                                                              | #117 (`fffb2d4`) |
| `TV2-002` | Contrato REST y transición                                    | **Hecho**                          | [`traveler-v1.yaml`](../../api/openapi/traveler-v1.yaml) (115 operaciones); documento 09 | #118 (`a074cba`) |
| Cierre    | Segunda opinión, correcciones e informe                       | **En el PR de `chore/S08-cierre`** | Este informe y `docs/second-reviews/S08/`                                                | —                |

## 3. Decisiones del sprint

| Decisiones        | Tema                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| `D-82` a `D-88`   | Punto de partida: cuentas sin sync, roles, modo sin cuenta, alojamiento y código compartido                 |
| `D-89` a `D-95`   | Permisos concretos, copia offline, borrado de cuenta y ADR-010                                              |
| `D-96` a `D-101`  | Formas de entrar, Logto, sesiones, invitaciones y ADR-026                                                   |
| `D-102` a `D-110` | Rutas, límites, errores y contrato                                                                          |
| `D-111` a `D-116` | Retención, Garage, memoria del VPS, documento de identidad, resolución de la segunda opinión y sus añadidos |

Siguen abiertas `P-6` (`TV2-011`), `P-10` (`TV2-018`) y `P-18` (`TV2-010`), en el [índice del backend](../architecture/backend/README.md#pueden-esperar-a-s09s12). Ninguna impide empezar S09.

## 4. Comprobaciones reales

Ejecutadas en `chore/S08-cierre` el 22-dic-2026, después de aplicar la resolución. Las herramientas del contrato se usaron fuera del repositorio.

| Comprobación                                                                                   | Resultado                                                                                           |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Redocly sobre el YAML                                                                          | Válido, con 3 avisos ya aceptados (`license` y las dos redirecciones del login, sin `2XX`)          |
| Script propio: contrato, ejemplos, 08, 09 y casos de uso de `app/`                             | 115 operaciones, 2.130 `$ref`, 1.344 ejemplos válidos, 27 casos que deben fallar y fallan, 0 fallos |
| Tipos con `openapi-typescript` 7.13.0, compilados en modo estricto con el TypeScript de `app/` | Sin errores                                                                                         |
| Tablas de 02 con dueño en 01, y columnas de usuario de 02 presentes en 04                      | Completo                                                                                            |
| `npm run arch`                                                                                 | 899 módulos y 5.248 dependencias, 0 infracciones                                                    |
| `npm run check:cases`                                                                          | 18 casos; 17 bloques `net` suman 0,00                                                               |
| `legacy/SHA256SUMS`                                                                            | 2 de 2 correctos                                                                                    |
| Prettier, `git diff --check` y enlaces internos                                                | Sin errores; 106 enlaces, 0 rotos                                                                   |

**No se ha comprobado**, porque todavía no hay backend: nada contra NestJS, PostgreSQL, Garage ni Logto. Tampoco se ejecutaron en local los tests unitarios ni los E2E, ya que `app/` no cambia; los ejecuta la CI del PR.

## 5. Riesgos y pendientes

| Riesgo o pendiente                                                                                                                   | Qué hacer                                                                                                    | Cuándo                          |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| **`M10`: importar un respaldo pierde partidas** si una parada tiene varias. Está en la Beta publicada (`v0.1.0`) y también en `main` | Corrección en el PR #119, abierto a `development`. Después, llevarla a `main`. **Afecta a respaldos reales** | Cuanto antes, sin esperar a S09 |
| Memoria y disco reales del VPS sin medir                                                                                             | [Comandos en 06, §3](../architecture/backend/06-despliegue-backup-y-auditoria.md#3-memoria)                  | Antes de desplegar en S09       |
| Copiar archivos en Garage puede tardar                                                                                               | Medir al duplicar un viaje con muchos adjuntos                                                               | S09                             |
| El plan gratuito de Logto debe bloquear por intentos                                                                                 | Si no lo hace, cambia el proveedor (ADR-026)                                                                 | S10                             |
| Sin backup externo no se abre la V1                                                                                                  | Cerrar `P-10` y ensayar una restauración                                                                     | S12                             |
| Las reglas financieras existen en `app/` y en `api/`                                                                                 | Ampliar los fixtures (reparto desigual e ingresos)                                                           | Antes de `TV2-010`              |

## 6. Preparación para S09

S09 puede empezar por `TV2-004`: su última duda, los plazos de retención, está cerrada (`D-111`). `TV2-005` parte del modelo ya corregido.
