# Arquitectura del backend de la V1 (`1.0.0`)

> **Estado:** Aceptado por el PO el 22-dic-2026 (`TV2-001`, S08, `D-95`). Revisado en el cierre de S08 (`D-111` a `D-116`). `P-10` se cerró en S12 (`D-181`). Los documentos 07 y 08, y lo marcado «ADR-026» en los demás, son de `TV2-003` (`D-101`). El 09 y el contrato [`traveler-v1.yaml`](../../../api/openapi/traveler-v1.yaml) son de `TV2-002` (`D-110`).
> Decisión principal: [ADR-010](../decisions/ADR-010-arquitectura-backend-v1.md), con el stack de [ADR-027](../decisions/ADR-027-stack-backend-spring-boot.md) (`D-117`). Decisiones de partida: `D-82` a `D-88` en [S08-decisiones-po.md](../../agent-work/S08-decisiones-po.md).

| Documento                                                                       | Contenido                                                                           |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [01 · Módulos y ownership](01-modulos-y-ownership.md)                           | Módulos, dependencias, dueño de cada tabla, transacciones y permisos                |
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

### Resueltas en el cierre de S08

El PO las aprobó el 22-dic-2026, con la [resolución de la segunda opinión](../../second-reviews/S08/s08-cierre-resolucion.md).

| Decisión | Antes  | Resumen                                                                                                    |
| -------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| `D-111`  | `P-7`  | Auditoría 12 meses, logs 14 días, backups 28 días                                                          |
| `D-112`  | `P-9`  | Garage en un solo nodo, sin redundancia y con backup externo obligatorio                                   |
| `D-113`  | `P-11` | Backend de `development` apagado por defecto (cambiado por `D-117`); imágenes compiladas en GitHub Actions |
| `D-114`  | `P-12` | El documento de identidad no se cifra aparte en la `1.0.0`; los backups, sí                                |
| `D-115`  | —      | Correcciones de la segunda opinión al modelo y al contrato                                                 |
| `D-116`  | —      | Seis añadidos derivados de esas correcciones (A1 a A6)                                                     |

### Resueltas en S09

El PO las aprobó el 23-dic-2026. El texto completo está en [S09-decisiones-po.md](../../agent-work/S09-decisiones-po.md).

| Decisión | Resumen                                                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `D-117`  | Java 25 y Spring Boot en lugar de NestJS y Prisma. Tres entornos activos en el VPS actual: cambia la parte de `D-113` que apagaba el backend de `development` |
| `D-118`  | `production` se despliega a mano, tras una copia y con los backends de prueba apagados                                                                        |
| `D-119`  | La imagen de la web se publica, pero Coolify sigue compilándola hasta cambiar cada recurso                                                                    |
| `D-120`  | Garage se despliega con `TV2-016`                                                                                                                             |
| `D-121`  | Solo las vulnerabilidades críticas con arreglo detienen la CI                                                                                                 |
| `D-122`  | Aprobada la resolución de la segunda opinión de cierre de S09                                                                                                 |

### Resueltas en S10

El PO las aprobó entre el 23 y el 25-dic-2026. El texto completo está en [S10-decisiones-po.md](../../agent-work/S10-decisiones-po.md).

| Decisión | Resumen                                                                                            |
| -------- | -------------------------------------------------------------------------------------------------- |
| `D-123`  | El borrado de cuenta se implementa después de los viajes                                           |
| `D-124`  | `BR-6` y la auditoría de los `403` pasan a `TV2-008`; el límite general de peticiones, a `TV2-009` |
| `D-125`  | Inicio de sesión: 30 inicios y 30 vueltas cada 10 minutos por IP                                   |
| `D-126`  | Límite de invitaciones, qué `403` se auditan y registro de accesos retirados (`TV2-008`)           |
| `D-127`  | Límite general de peticiones, bloqueo por viaje, auditoría y endpoints aplazados (`TV2-009`)       |
| `D-128`  | Al pasar a gasto real una partida sin tasa, toma la del viaje (`P-18`)                             |
| `D-129`  | Recibos y fotos a `TV2-016`, tasa de lo previsto, bloqueo por viaje y ruta sin aprobar (`TV2-010`) |
| `D-130`  | Adaptadores HTTP de la app, sin activar hasta `TV2-020` (`TV2-011`)                                |
| `D-131`  | Historias nuevas de S10 para usar la cuenta en la web, y límites de los adaptadores (`TV2-011`)    |
| `D-132`  | Con sesión, un viaje nuevo va a la cuenta salvo que se elija el dispositivo (`TV2-020`)            |
| `D-133`  | «Cerrar sesión» cierra la cuenta y borra el Viajero del dispositivo (`TV2-020`)                    |
| `D-134`  | «Entrar» se activa por entorno con `ACCOUNT_ENABLED` (`TV2-020`)                                   |
| `D-135`  | Límite práctico de viajes por cuenta (`TV2-020`). Resuelto con la lectura en bloque (`TV2-024`)    |
| `D-136`  | Nombres de los roles en la app y qué se oculta (`TV2-021`)                                         |
| `D-137`  | El token de invitación se guarda en `sessionStorage` hasta usarlo (`TV2-021`)                      |
| `D-138`  | Un cambio ajeno de rol o acceso se nota al volver a leer el viaje (`TV2-021`)                      |
| `D-139`  | Sin conexión, los viajes de la cuenta son de solo lectura hasta actualizar (`TV2-022`)             |
| `D-140`  | La app descarga en segundo plano todos los viajes de la cuenta (`TV2-022`)                         |
| `D-141`  | «Borrar todos los datos» también vacía la copia (`TV2-022`)                                        |
| `D-142`  | Una sola base para la copia, no una por cuenta (`TV2-022`)                                         |
| `D-143`  | Casillas marcadas al subir: localizadores y adjuntos sí, datos personales no (`TV2-023`)           |
| `D-144`  | La subida sale sin adjuntos; llegan con `TV2-016` (`TV2-023`)                                      |
| `D-145`  | Un viaje subido se ve solo en la cuenta; el original queda en solo lectura (`TV2-023`)             |
| `D-146`  | El respaldo de un viaje subido guarda el original del dispositivo (`TV2-023`)                      |
| `D-147`  | Borrar el viaje en la cuenta no borra el original (`TV2-023`)                                      |
| `D-148`  | Lo que impide subir un viaje se arregla antes, en el propio viaje (`TV2-023`)                      |
| `D-149`  | Un envío sin respuesta avisa, pero no bloquea el viaje (`TV2-023`)                                 |
| `D-150`  | La cuenta se abre en `production` con adjuntos y backups (`TV2-016`, `TV2-027`, `TV2-018`)         |
| `D-151`  | El contrato admite una lectura nueva, `getTripSnapshots` (`TV2-024`)                               |
| `D-152`  | Esa lectura devuelve los datos en bloque, no cifras calculadas (`TV2-024`)                         |
| `D-153`  | Quien entra decide si borra la copia sin conexión que dejó otra cuenta en ese navegador            |
| `D-154`  | `searchPlaces` va en una historia nueva de S12, `TV2-025`                                          |
| `D-155`  | El borrado de cuenta va en una historia nueva de S12, `TV2-026`, después de `TV2-016`              |

### Resueltas en S12

El PO las aprobó el 26-dic-2026. El texto completo está en [S12-decisiones-po.md](../../agent-work/S12-decisiones-po.md).

| Decisión | Resumen                                                        |
| -------- | -------------------------------------------------------------- |
| `D-156`  | `TV2-016` es la API y Garage; la app los usará con `TV2-027`   |
| `D-157`  | El servidor no quita EXIF ni GPS                               |
| `D-158`  | Límites propios de las subidas                                 |
| `D-159`  | Quien duplica sigue siendo el mismo integrante en la copia     |
| `D-160`  | Garage, recurso propio en Coolify y clave limitada para la API |
| `D-161`  | Descargas sin `nosniff`: S3 no lo permite en una URL firmada   |
| `D-175`  | La app quita la ubicación a los recibos en imagen              |
| `D-176`  | Los recibos de pagos solo suben con el viaje                   |
| `D-177`  | Duplicar en la cuenta copia también los datos personales       |
| `D-178`  | Los recibos en imagen quedan en JPEG, con nombre `.jpg`        |
| `D-179`  | Si falla el recibo, el formulario se cierra y la app avisa     |
| `D-180`  | Añadir adjuntos nunca sustituye los de la cuenta               |
| `D-181`  | Copias externas cifradas en Google Drive                       |
| `D-182`  | `TV2-018` en dos entregas                                      |
| `D-183`  | Healthchecks.io avisa si falta una copia                       |
| `D-184`  | Al restaurar, los borrados van antes que los archivos          |
| `D-185`  | Quien controle el VPS podría borrar las copias: aceptado       |
| `D-186`  | La purga, con plazos fijos y sin que la API pueda llamarla     |
| `D-187`  | Un borrado sin enviar no se purga                              |
| `D-188`  | Registros de 14 días con `journald`, en todo el VPS            |
| `D-189`  | Qué se vigila y con qué límites                                |
| `D-190`  | Escaneo semanal; solo falla por las críticas propias           |
| `D-162`  | `V10` elimina una columna sin los dos pasos, como excepción    |

### Pueden esperar a S09–S12

Ninguna: `P-10`, la última, se cerró con `D-181`.

## Datos que faltan

- Memoria y disco reales del VPS ([comandos](../../runbooks/deploy-api.md#medir-el-vps)).
- Contrato de tratamiento de datos con el proveedor del VPS. El país ya se conoce: **España** (panel del proveedor, 22-dic-2026). El proveedor de identidad guarda los suyos en Países Bajos (`D-97`).

## Riesgos principales

| Riesgo                                                    | Respuesta                                                                                                  |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| El VPS se queda sin memoria con los tres backends activos | Medir con los backends desplegados, compilar fuera, limitar cada contenedor y ampliar a 8 GB si hace falta |
| Un solo VPS y un solo nodo de Garage                      | Backup externo y restore ensayado                                                                          |
| Las reglas financieras divergen entre `app/` y `api/`     | [Casos compartidos](../../testing/casos-financieros-S10.md) (`TV2-010`); comparar saldos al subir          |
| Dos personas pagan la misma deuda a la vez                | `balanceRevision`                                                                                          |
| El modo sin cuenta agota el límite de Nominatim           | Interruptor remoto; no hay control total                                                                   |
| Archivos y backups llegan en S12, después de la API (S10) | No abrir a usuarios reales antes de S12                                                                    |
