---
name: spring-boot-backend-architecture
description: "V1 1.0.0: construir el backend de Traveler en api/ con Java 25, Spring Boot, jOOQ, Flyway y PostgreSQL 18, como monolito modular hexagonal."
---

# Spring Boot Backend Architecture

## Cuándo usar
Al crear o modificar cualquier cosa en `api/`: módulos, casos de uso, persistencia, migraciones, seguridad, API o imagen.

## Leer antes
- `ADR-027` (stack), `ADR-010` (arquitectura) y `ADR-026` (identidad).
- El documento del tema en `docs/architecture/backend/`. El contrato es `api/openapi/traveler-v1.yaml` y manda sobre el código.

## Capas
- `domain` y `application`: Java puro. Prohibido `org.springframework`, `java.sql`, `org.jooq`, `software.amazon.awssdk` y `jakarta`. Sin `@Service`, `@Transactional` ni Bean Validation.
- Los casos de uso se crean en clases `@Configuration`. Las transacciones van por el puerto `TransactionRunner`.
- `infrastructure`: adaptadores. jOOQ solo en `infrastructure/persistence`; convierte `Record` en entidades y al revés.
- `presentation`: controladores y DTO. Invocan casos de uso, sin reglas ni repositorios.
- Los puertos de salida van en `application/port`; ni los controladores ni otros módulos los usan.
- Un módulo usa otro por un puerto que declara él mismo y nunca toca sus tablas.

## Datos
- Sin Hibernate, JPA ni Spring Data JDBC.
- Migraciones Flyway solo en SQL. La API **no** migra al arrancar: es un paso previo, con otro usuario.
- Código de jOOQ generado contra `postgres:18` con Testcontainers. Prohibido `DDLDatabase` y H2. Dialecto: `SQLDialect.POSTGRES`.
- Dinero en `BIGINT` y `long`; nunca `float` ni `double`. Un importe que no quepa en un entero seguro de JavaScript es un error.
- Toda consulta de un viaje lleva `trip_id`. Se escribe con `WHERE version = ?`: cero filas es un conflicto.
- `TripLock` es `SELECT … FOR UPDATE` dentro de la transacción. Nunca llamar a S3, Logto o Nominatim con una transacción abierta.
- `uuidv7()` solo donde lo permite `02`, §1. Nunca en tokens, claves de objetos ni cuentas.

## Seguridad y API
- Sesión propia (`auth_session`, `revoked_session`, `login_attempt`). Sin `HttpSession` ni Spring Session. Los tokens de Logto se descartan.
- CSRF propio: `Origin`, `Sec-Fetch-Site` y `X-Traveler-Client`.
- Cada caso de uso con `tripId` declara su capacidad (`BR-6`).
- Jackson rechaza campos desconocidos. Un campo ausente no es lo mismo que uno `null`.
- Errores RFC 9457 con `code` y `correlationId`, también los que salen de los filtros. Nunca con valores recibidos.
- Límite de cuerpo con filtro propio: 256 KB, y 5 MB solo en `importTrip`.
- `Cache-Control: no-store`, exacto. Actuator, solo en el puerto interno.

## Pruebas
- JUnit 6 para dominio y aplicación, sin levantar Spring.
- Testcontainers con `postgres:18` para repositorios, migraciones y carreras.
- ArchUnit (`archunit-junit6`) para capas, ciclos y dueño de cada tabla.
- Contrato: respuestas reales comparadas con el YAML. Permisos: rol × operación.
- Logs: enviar PII sintética y comprobar que no aparece.

## Imagen
- GitHub Actions genera, prueba y empaqueta el JAR. El Dockerfile solo extrae las capas (`-Djarmode=tools`) y monta la imagen. No se compila en el VPS.

## No hacer
- Microservicios, colas, Redis, CQRS completo o Event Sourcing sin ADR.
- Cambiar el contrato para adaptarlo a Spring.
- Dar por buena una versión o una API sin mirar la documentación oficial.

## Entrega
Indicar puerto, adaptador, caso de uso, migración, pruebas ejecutadas con su resultado y dependencias nuevas.
