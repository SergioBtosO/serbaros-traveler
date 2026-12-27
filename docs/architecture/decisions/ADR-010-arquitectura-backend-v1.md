# ADR-010: Arquitectura del backend de la V1 (`1.0.0`)

- **Estado:** Aceptado por el PO el 22-dic-2026 (`TV2-001`, S08, decisión `D-95` en `docs/agent-work/S08-decisiones-po.md`).
- **Relacionado con:** ADR-006 (hexagonal y DDD ligero), ADR-007 (PII), ADR-015 (Nominatim), ADR-017 (adjuntos), ADR-018 y ADR-024 (dinero y monedas), ADR-019 (IDs y versiones), ADR-020 (integración entre contextos), ADR-022 (`app/` y `api/`), ADR-025 (fases). Decisiones del PO `D-82` a `D-95`.
- **Detalle:** [`docs/architecture/backend/`](../backend/README.md).

> **Enmendado por [ADR-027](ADR-027-stack-backend-spring-boot.md) el 23-dic-2026 (`D-117`).** Cambia solo el stack: Java 25, Spring Boot, jOOQ y Flyway sustituyen a NestJS, TypeScript y Prisma en los puntos 1, 2 y 3 y en las consecuencias. La arquitectura, los límites y el resto de decisiones siguen vigentes. El texto de abajo se conserva como se aprobó.

## Contexto

La Beta `0.1.0` es local-first y no tiene servidor. La V1 añade cuentas, viajes compartidos por invitación y respaldo en la nube, y mantiene el uso sin cuenta (`D-85`). El PO ya ha decidido:

- el servidor es la fuente de verdad de los viajes con cuenta, con control de versión por agregado y sin last-write-wins (`D-82`);
- los permisos por rol (`D-84`);
- el alojamiento en el VPS de Coolify, con 3,8 GB de RAM (`D-86`);
- el proxy de Nominatim (`D-87`);
- que `app/` y `api/` no comparten código (`D-88`).

Falta fijar la forma del backend. Tres hechos la condicionan:

1. **Los permisos de `D-84` cortan por dentro de los agregados.** Un `editor` puede editar rutas, pero no `agendaRouteId`; puede registrar aportes, pero no cerrar el fondo; y puede ver el viaje, pero no la PII de sus integrantes. Un `PUT` del agregado completo dejaría saltarse los permisos o borrar datos que el cliente no ha recibido.
2. **El VPS es pequeño** y ya aloja Coolify y tres entornos web.
3. **MinIO ya no se mantiene.** Su repositorio está archivado desde el 25-abr-2026 y avisa de que no publica binarios nuevos. `D-86` lo citaba como ejemplo, junto a Garage.

## Decisión

1. **Monolito modular NestJS en `api/`.** Un proceso, un despliegue y una base de datos por entorno. Los módulos siguen los bounded contexts de la Beta y se añaden los de identidad, acceso y soporte ([módulos](../backend/01-modulos-y-ownership.md)). Sin microservicios, colas, Redis, CQRS completo ni Event Sourcing.
2. **Hexagonal, con las cuatro capas de ADR-006.** `domain` y `application` son TypeScript puro: no importan NestJS, Prisma, HTTP ni el SDK de S3. Los controladores NestJS son la capa `presentation`. **Prisma vive solo en `infrastructure`**: sus tipos no salen de los repositorios. Un test de límites lo comprueba en la CI desde S09.
3. **PostgreSQL con esquema relacional.** Cada raíz tiene su tabla y su `version`, y sus entidades hijas van en tablas propias. El dinero se guarda en `BIGINT` de unidades menores con escala 2, y las tasas, como fracción exacta. Se propone la versión 18; la 19 salió el 19-nov-2026. S09 confirma la versión junto con la de Prisma ([modelo](../backend/02-modelo-relacional.md)).
4. **REST + OpenAPI con comandos, no con sustitución de agregados.** Las operaciones reservadas a `owner` tienen su propia operación en la API. La **PII es un recurso aparte**, con tabla y `version` propias.
5. **Control optimista por agregado.** El cliente envía la versión base en `If-Match` y el servidor la incrementa. Si no coincide, responde `409 Conflict` con la versión actual y no guarda nada. Las altas llevan `Idempotency-Key`. Registrar un pago exige además la revisión del balance que vio la persona, porque dos pagos nuevos no chocan por `version`.
6. **Autorización en `application`, por caso de uso.** El rol sale de `TripMembership`, nunca de `Member.role` ni de `travelerProfileId`. Quien no es miembro recibe `404`; quien es miembro sin permiso, `403`.
7. **Identidad detrás de un puerto.** El backend verifica la identidad de un proveedor OIDC externo y reconoce al usuario por `issuer` + `subject`. El proveedor, las sesiones y la revocación se deciden en `TV2-003` (ADR-026).
8. **Archivos detrás de `FileStorage`, en un S3 autoalojado.** Se propone **Garage** en lugar de MinIO. Bucket privado, URL firmadas de vida corta y verificación en el servidor antes de dar un archivo por válido. No se usa ninguna función propia de Garage, para poder cambiar de proveedor.
9. **Proxy de Nominatim en `api/`** detrás del puerto `Geocoder`, con caché en PostgreSQL, límite global de 1 petición por segundo e interruptor.
10. **Subida única por viaje** desde los agregados locales ya validados. El servidor no lee formatos legacy ni el respaldo `v6`: un `v6` se importa antes en la app, que ya sabe hacerlo ([mapping](../backend/03-mapping-y-subida-unica.md)).
11. **Sin código compartido (`D-88`).** Las reglas se reimplementan en `api/` y se comprueban con los mismos fixtures financieros. Antes de `TV2-010` hay que ampliar los fixtures: hoy no cubren el reparto desigual ni los ingresos.

## Alternativas

1. **Microservicios.** Descartado: un equipo pequeño, un VPS y transacciones que cruzan contextos (`SetAgendaRoute`).
2. **Guardar cada agregado como un documento `jsonb`.** Es lo más parecido a Dexie y simplifica el mapping. Se descarta porque PostgreSQL no podría impedir referencias a integrantes inexistentes ni validar importes, y porque la PII quedaría mezclada con el viaje. `jsonb` se reserva para datos sin referencias, como el estilo visual de las rutas.
3. **`PUT` del agregado completo con filtrado por rol en el servidor.** Descartado por el hecho 1 del contexto: obliga a comparar campo a campo y un olvido abre un fallo de permisos.
4. **Servir los archivos a través de la API, sin URL firmadas.** Evita exponer el S3 y simplifica CSP y CORS, y el volumen esperado lo permitiría. No se elige porque el criterio de aceptación de `TV2-016` pide URL firmadas. Queda como plan B: el puerto lo admite.
5. **MinIO.** Descartado por falta de mantenimiento.
6. **S3 gestionado desde el principio.** Más fiable que un nodo único, pero `D-86` lo descarta por coste y tarjeta. El puerto permite pasar a él más adelante.
7. **`packages/` con el dominio compartido.** Descartado por `D-88`. Se puede reconsiderar si los fixtures detectan divergencias repetidas.

## Consecuencias

- (+) Los permisos y la PII se protegen por diseño, no con filtros en cada respuesta.
- (+) La base de datos impide referencias entre viajes distintos y a integrantes que no existen.
- (+) Cada proveedor (OIDC, S3, Nominatim) se cambia en un adaptador.
- (−) Las reglas de dominio existen dos veces y pueden divergir.
- (−) Hay más operaciones en la API que con un `PUT` por agregado.
- (−) Prisma no expresa los `CHECK`, las claves foráneas diferibles, el `SET NULL` por columna ni los índices parciales: van en SQL dentro de las migraciones.
- (−) Un solo VPS y un nodo único de Garage no dan redundancia. **La propia guía de Garage desaconseja ese despliegue en producción**, y Garage no tiene versionado ni políticas de bucket. El PO aceptó este riesgo el 22-dic-2026 (`D-112`); la recuperación depende de los backups externos (`P-10`).

## Fuera de este ADR

- El contrato OpenAPI: rutas definitivas, DTO, errores, paginación y versionado (`TV2-002`).
- Proveedor OIDC, sesiones y matriz completa de permisos (`TV2-003`, ADR-026).
- Código, esquema Prisma, Dockerfiles y pipeline (S09).
- Sync Engine: outbox, tombstones y cursor (`1.1`, ADR-011).

## Aprobación del PO

El PO aceptó esta arquitectura el 22-dic-2026 (`D-95`) y resolvió `P-1` a `P-5` (`D-89` a `D-94`). La aceptación **no cierra `P-6` a `P-12`**, que se deciden entre S09 y S12 ([`backend/README.md`](../backend/README.md#pueden-esperar-a-s09s12)). En particular, Garage en un solo nodo (`P-9`) y el destino del backup externo (`P-10`) siguen siendo propuestas.

**Actualización del 22-dic-2026, cierre de S08.** El PO cerró `P-7`, `P-9`, `P-11` y `P-12` (`D-111` a `D-114`). `P-8` se había cerrado con `D-103`. Siguen abiertas `P-6`, `P-10` y la nueva `P-18`, que se cerró con `D-128` (23-dic-2026). `P-10` se cerró con `D-181` (27-dic-2026): Google Drive.

## Fuentes externas (consultadas el 22-dic-2026)

- [Repositorio de MinIO](https://github.com/minio/minio): archivado.
- [Compatibilidad S3 de Garage](https://garagehq.deuxfleurs.fr/documentation/reference-manual/s3-compatibility/) y [guía de inicio](https://garagehq.deuxfleurs.fr/documentation/quick-start/).
- [Política de uso de Nominatim](https://operations.osmfoundation.org/policies/nominatim/).
- [Versiones de PostgreSQL](https://www.postgresql.org/support/versioning/).
- [Backups de bases de datos en Coolify](https://coolify.io/docs/databases/backups).
