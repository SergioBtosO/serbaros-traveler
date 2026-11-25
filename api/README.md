# api/: backend de Traveler (V2)

Carpeta reservada para el backend de V2 (ADR-022). Todavía no tiene código.

Lo que llegará, según `AGENTS.md` y ADR-006:
- NestJS como monolito modular, con REST/OpenAPI;
- PostgreSQL con Prisma;
- OIDC/OAuth 2.0;
- en V2.x, el Sync Engine (outbox/inbox, idempotencia y conflictos por agregado).

Será un proyecto Node independiente de `app/`: con su propio `package.json`, su lockfile (generado con npm de Linux, ADR-021) y su job en la CI. Si hace falta compartir código con `app/`, se decide en un ADR nuevo (ADR-022, alternativa 2).

Skills de referencia: `nestjs-backend-architecture`, `postgres-prisma-data-modeling` y `offline-sync-engine` (en `.claude/skills/`).
