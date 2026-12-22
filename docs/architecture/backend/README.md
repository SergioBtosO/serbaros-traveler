# Arquitectura del backend de la V1 (`1.0.0`)

> **Estado:** Aceptado por el PO el 22-dic-2026 (`TV2-001`, S08, `D-95`). Siguen abiertas `P-6`, `P-7` y `P-9` a `P-12`. Los documentos 07 y 08, y lo marcado «ADR-026» en los demás, son de `TV2-003` (`D-101`). El 09 y el contrato [`traveler-v1.yaml`](../../../api/openapi/traveler-v1.yaml) son de `TV2-002` (`D-110`).
> Decisión principal: [ADR-010](../decisions/ADR-010-arquitectura-backend-v1.md). Decisiones de partida: `D-82` a `D-88` en [S08-decisiones-po.md](../../agent-work/S08-decisiones-po.md).

| Documento                                                                       | Contenido                                                                           |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [01 · Módulos y ownership](01-modulos-y-ownership.md)                           | Módulos NestJS, dependencias, dueño de cada tabla, transacciones y permisos         |
| [02 · Modelo relacional](02-modelo-relacional.md)                               | Tablas, claves, restricciones, índices y versiones                                  |
| [03 · Mapping y subida única](03-mapping-y-subida-unica.md)                     | Agregado local ↔ tablas ↔ API, y paso de `0.1.x` a `1.0.0`                          |
| [04 · Datos, privacidad y retención](04-datos-privacidad-y-retencion.md)        | Clasificación, PII, plazos, borrado y logs                                          |
| [05 · Threat model](05-threat-model.md)                                         | Amenazas priorizadas, archivos y Nominatim                                          |
| [06 · Despliegue, backup y auditoría](06-despliegue-backup-y-auditoria.md)      | Coolify, memoria, copias, restauración y auditoría                                  |
| [07 · Identidad y sesiones](07-identidad-y-sesiones.md)                         | Login, sesión, cierre, invitaciones y borrado de cuenta (`TV2-003`)                 |
| [08 · Matriz de permisos](08-matriz-de-permisos.md)                             | Qué puede hacer cada rol, operación a operación (`TV2-003`)                         |
| [09 · Convenciones de la API y transición](09-convenciones-api-y-transicion.md) | Reglas HTTP, errores, trazabilidad, límites y paso de `0.1.x` a `1.0.0` (`TV2-002`) |

## Decisiones abiertas para el PO

Las etiquetas `P-n` son provisionales. Al aprobarlas reciben su número `D-…` en `S08-decisiones-po.md`.

### Resueltas antes de `TV2-003`

El PO las aprobó el 22-dic-2026. El texto completo está en [S08-decisiones-po.md](../../agent-work/S08-decisiones-po.md).

| Decisión | Antes | Resumen                                                                                                          |
| -------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| `D-89`   | `P-1` | Cualquier miembro, también `viewer`, puede duplicar un viaje                                                     |
| `D-90`   | `P-1` | Reparto entre `owner` y `editor` de lo que `D-84` no citaba ([01, §5](01-modulos-y-ownership.md#5-autorización)) |
| `D-91`   | `P-2` | Solo un `owner` vincula una cuenta con su integrante                                                             |
| `D-92`   | `P-3` | La copia offline se borra al cerrar sesión, no lleva PII y se bloquea a los 30 días sin conexión                 |
| `D-93`   | `P-4` | El único `owner` nombra a otro antes de borrar su cuenta; si está solo, el viaje se borra con aviso              |
| `D-94`   | `P-5` | El viaje local ya subido se conserva en solo lectura                                                             |

### Resueltas antes de `TV2-002`

El PO las aprobó el 22-dic-2026 con [ADR-026](../decisions/ADR-026-identidad-sesiones-y-permisos.md) (`D-101`).

| Decisión | Antes  | Resumen                                                                                      |
| -------- | ------ | -------------------------------------------------------------------------------------------- |
| `D-96`   | `P-14` | Varias formas de entrar por etapas y una sola cuenta por persona                             |
| `D-97`   | `P-13` | Logto Cloud gratuito, **si S10 confirma el bloqueo por intentos**. Sin segundo factor propio |
| `D-98`   | `P-15` | Sesión de 30 días sin uso y 90 como máximo                                                   |
| `D-99`   | `P-16` | Invitación por enlace; el `owner` confirma el vínculo al ver el correo verificado            |
| `D-100`  | `P-17` | Lo que faltaba en la [matriz de permisos](08-matriz-de-permisos.md)                          |

### Resueltas en `TV2-002`

El PO aprobó `D-102` a `D-109` el 22-dic-2026, antes de redactar el contrato.

| Decisión | Antes | Resumen                                                                                          |
| -------- | ----- | ------------------------------------------------------------------------------------------------ |
| `D-102`  | —     | Todo en `/api/v1`, también `/me`; `/api/auth/*` sin versión                                      |
| `D-103`  | `P-8` | La ruta en edición es de cada persona y se guarda en el servidor. Si no hay, se usa la de agenda |
| `D-104`  | —     | Límites de textos, listas y tamaños ([09, §6](09-convenciones-api-y-transicion.md#6-límites))    |
| `D-105`  | —     | OpenAPI 3.1.0; tipos generados con una herramienta aislada y guardados en `app/`                 |
| `D-106`  | —     | Errores RFC 9457 con `code` estable                                                              |
| `D-107`  | —     | Un `owner` puede borrar la ruta de agenda; un `editor`, no                                       |
| `D-108`  | —     | `D-70` se aplica en la API; exportar no tiene operación                                          |
| `D-109`  | —     | Consulta previa al borrado de la cuenta                                                          |
| `D-110`  | —     | Contrato y guía 09 aceptados, con sus añadidos                                                   |

El PO aceptó el contrato y sus [añadidos](09-convenciones-api-y-transicion.md#9-añadidos-aceptados-en-la-revisión) el mismo día (`D-110`).

### Pueden esperar a S09–S12

| ID     | Pregunta                                                                               | Propuesta                                                                                                                                                                                                                                                                    | Antes de  |
| ------ | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `P-6`  | ¿Qué casillas vienen marcadas al subir un viaje?                                       | Localizadores y adjuntos, sí. Datos personales, no                                                                                                                                                                                                                           | `TV2-011` |
| `P-7`  | Plazos de retención                                                                    | Los de [04, §4](04-datos-privacidad-y-retencion.md#4-retención-y-borrado): auditoría 12 meses, logs 14 días, backups 28 días                                                                                                                                                 | `TV2-004` |
| `P-9`  | ¿Garage como almacén S3?                                                               | Sí, **aceptando un riesgo**: su guía desaconseja en producción el despliegue de un solo nodo, porque no hay redundancia. Tampoco tiene versionado ni políticas de bucket. Solo es aceptable con el backup externo de `P-10`. MinIO, la otra opción de `D-86`, está archivado | `TV2-006` |
| `P-10` | ¿Dónde se guarda el backup externo, sin tarjeta?                                       | Un equipo del PO por SFTP, o un proveedor con plan gratuito. **Sin él no se abre la V1**                                                                                                                                                                                     | `TV2-018` |
| `P-11` | ¿Backend de `development` apagado por defecto e imágenes compiladas en GitHub Actions? | Sí a las dos: los tres entornos completos no caben en el VPS                                                                                                                                                                                                                 | `TV2-006` |
| `P-12` | ¿Se cifra el campo del documento de identidad?                                         | No en la `1.0.0`, con los backups cifrados                                                                                                                                                                                                                                   | `TV2-005` |

## Datos que faltan

- Memoria y disco reales del VPS ([comandos](06-despliegue-backup-y-auditoria.md#3-memoria)).
- Contrato de tratamiento de datos con el proveedor del VPS. El país ya se conoce: **España** (panel del proveedor, 22-dic-2026). El proveedor de identidad guarda los suyos en Países Bajos (`D-97`).

## Riesgos principales

| Riesgo                                                    | Respuesta                                                         |
| --------------------------------------------------------- | ----------------------------------------------------------------- |
| El VPS se queda sin memoria, sobre todo al compilar       | Medir, compilar fuera y limitar cada contenedor                   |
| Un solo VPS y un solo nodo de Garage                      | Backup externo y restore ensayado                                 |
| Las reglas financieras divergen entre `app/` y `api/`     | Ampliar los fixtures antes de `TV2-010`; comparar saldos al subir |
| Dos personas pagan la misma deuda a la vez                | `balanceRevision`                                                 |
| El modo sin cuenta agota el límite de Nominatim           | Interruptor remoto; no hay control total                          |
| Archivos y backups llegan en S12, después de la API (S10) | No abrir a usuarios reales antes de S12                           |
