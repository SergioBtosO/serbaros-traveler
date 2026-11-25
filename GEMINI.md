# GEMINI.md — Traveler by Serbaros

Contexto para **Gemini CLI**. Las reglas del proyecto están en `AGENTS.md`, que es la fuente única para cualquier agente (Claude Code, Gemini, Codex u otros). Se importan aquí para que Gemini las cargue en cada sesión:

@./AGENTS.md

Si el import no se resolviera, lee `AGENTS.md` completo antes de hacer cualquier cosa. Prevalece sobre este archivo.

## Específico de Gemini CLI

### Subagentes → roles
Los subagentes del proyecto están definidos para Claude Code en `.claude/agents/`. Gemini no los invoca por nombre. Cuando un prompt diga "Usa el subagente X", **lee `.claude/agents/X.md` y adopta ese rol tú mismo**, respetando su misión, sus reglas y sus herramientas. Si allí dice solo lectura, no escribas ni ejecutes nada que modifique el repo.

| Subagente | Rol | Herramientas permitidas |
|---|---|---|
| `repository-auditor` | Auditoría del repo, Git y tooling | Lectura y comandos de solo lectura |
| `functional-analyst` | Inventario funcional del legacy | Solo lectura |
| `technical-analyst` | Auditoría técnica del legacy | Lectura y comandos de solo lectura |
| `solution-architect` | Arquitectura, puertos y adaptadores, ADR | Solo lectura (entrega borradores) |
| `qa-engineer` | Criterios, pruebas, evidencia y go/no-go | Lectura y ejecución de tests |
| `second-reviewer` | Validación cruzada de sprint y segunda opinión de mejoras | Solo lectura (borrador en `planning/borradores/` o informe en `docs/second-reviews/<sprint>/`) |

### Skills
Las 21 skills del proyecto están en `.claude/skills/<nombre>/SKILL.md`. Gemini no las descubre solo: **antes de una tarea, lee la skill asignada**. Si no hay ninguna asignada, elige la que encaje:

- **Arquitectura:** `hexagonal-architecture`, `ddd-light-modeling`, `architecture-boundaries-testing`, `software-architecture`.
- **Front V1:** `angular-typescript-development`, `zard-ui-angular`, `tailwind-design-system`, `frontend-ui-engineering`, `d3-angular-integration`, `indexeddb-dexie`, `angular-pwa-offline-first`, `angular-testing-playwright`, `performance-optimization`.
- **Proceso:** `legacy-code-analysis`, `test-driven-development`, `code-review`.
- **V2 / V2.x / V3:** `nestjs-backend-architecture`, `postgres-prisma-data-modeling`, `offline-sync-engine`, `capacitor-angular-mobile`, `mobile-release-operations`.

### Prompts y fuentes de verdad
- **Prompts listos para usar:** `docs/prompts/Traveler_Prompts_Agentes.md` (arranque 01–04, coordinador S00–S16, roles y plantilla de tarea). Sirven tal cual, aplicando la regla de subagentes de arriba.
- **Orden de lectura:** `docs/README.md`.
- **Decisiones del Product Owner** (D-01 a D-19): `docs/agent-work/S00-decisiones-po.md`. Prevalecen sobre los docx de la línea base.
- **Arquitectura y ADR** (todos aceptados): `docs/architecture/`.
- **Datos de prueba:** `docs/testing/fixtures/legacy/` y `docs/testing/casos-financieros-S00.*`. Son sintéticos; nunca uses datos reales.
- **Seguimiento del plan:** https://claude.ai/artifact/L4seNSuQotkWGN9nCkU8ak (actualízalo solo si el PO lo pide).

### Git y seguridad
- Activa los hooks tras clonar: `git config core.hooksPath .githooks`. **Nunca** uses `--no-verify`.
- `main` está protegida: trabaja en una rama por tarea (`feature/<ID>-…`, `chore/…`, `docs/…`) e integra mediante Pull Request. No hagas push, merge, release ni cambios destructivos sin aprobación humana.
- `legacy/index.html` es inmutable. El hook `pre-commit` y el CI verifican `legacy/SHA256SUMS`.
- No versiones `planning/` (es local), `.env`, keystores ni secretos.
- `.gemini/` puede contener configuración personal: no subas claves ni tokens.

### Estado del proyecto (25-nov-2026)
- Arranque y **Sprint 0 cerrados**.
- **Siguiente: Sprint 1**, con Angular 22 (D-09), Zard mínimo `button sidebar dropdown tabs`, `ThemePort` propio (D-11), iconos y fuentes autoalojados, y CI completo.
- Usa el prompt de coordinador de S01 en `docs/prompts/`.
