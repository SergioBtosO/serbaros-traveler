# api/: backend de Traveler (V1 `1.0.0`)

Carpeta reservada para el backend de la V1 `1.0.0` (ADR-022; «V2» en los documentos del 17-nov, ver ADR-025). Todavía no tiene código.

Lo que llegará, según `AGENTS.md` y ADR-006:
- NestJS como monolito modular, con REST/OpenAPI;
- PostgreSQL con Prisma;
- OIDC/OAuth 2.0;
- en la `1.1` («V2.x» en los documentos antiguos), el Sync Engine (outbox/inbox, idempotencia y conflictos por agregado).

Será un proyecto Node independiente de `app/`: con su propio `package.json`, su lockfile (generado con npm de Linux, ADR-021) y su job en la CI. Si hace falta compartir código con `app/`, se decide en un ADR nuevo (ADR-022, alternativa 2).

Skills de referencia: `nestjs-backend-architecture`, `postgres-prisma-data-modeling` y `offline-sync-engine` (en `.claude/skills/`).
