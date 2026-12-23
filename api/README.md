# api/: backend de Traveler (V1 `1.0.0`)

Carpeta reservada para el backend de la V1 `1.0.0` (ADR-022; «V2» en los documentos del 17-nov, ver ADR-025). Todavía no tiene código: solo el contrato, [`openapi/traveler-v1.yaml`](openapi/traveler-v1.yaml) (`TV2-002`), que es la fuente de verdad de la API. El diseño está en [`docs/architecture/backend/`](../docs/architecture/backend/README.md).

Lo que llegará, según ADR-010 y [ADR-027](../docs/architecture/decisions/ADR-027-stack-backend-spring-boot.md) (`D-117`):

- Java 25 LTS y Spring Boot 4.2 como monolito modular, con REST/OpenAPI;
- PostgreSQL 18, con migraciones Flyway en SQL y acceso con jOOQ, sin Hibernate/JPA;
- OIDC/OAuth 2.0;
- en la `1.1` («V2.x» en los documentos antiguos), el Sync Engine (outbox/inbox, idempotencia y conflictos por agregado).

Será un proyecto Maven independiente de `app/`, con su wrapper (`./mvnw`) y su job en la CI. Para compilarlo hacen falta **JDK 25** (Eclipse Temurin) y **Docker en marcha**: el código de jOOQ se genera contra un PostgreSQL 18 real. Con `app/` solo comparte el contrato y los fixtures financieros, sin `packages/` (`D-88`).

Skills de referencia: `spring-boot-backend-architecture` y `offline-sync-engine` (en `.claude/skills/`).
