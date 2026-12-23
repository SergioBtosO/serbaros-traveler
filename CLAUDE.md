# CLAUDE.md — Traveler by Serbaros

Las reglas del proyecto están en `AGENTS.md`, que es la fuente única para cualquier agente (Claude Code, Codex u otros). Claude Code lo carga mediante este import:

@AGENTS.md

## Específico de Claude Code

- **Subagentes:** `.claude/agents/`. Son `repository-auditor`, `functional-analyst`, `technical-analyst`, `solution-architect`, `qa-engineer` y `second-reviewer`. Invócalos por su nombre, por ejemplo: "Usa el subagente functional-analyst…".
- **Skills:** `.claude/skills/<nombre>/SKILL.md`, 20 en total. Lee la skill asignada antes de una tarea. Para `api/`, `spring-boot-backend-architecture`.
- **Prompts listos para usar:** `docs/prompts/Traveler_Prompts_Agentes.md` (arranque 01–04, coordinador S00–S16, roles y plantilla de tarea).
- **Seguimiento del plan:** https://claude.ai/artifact/L4seNSuQotkWGN9nCkU8ak
- **Hooks de Git:** después de clonar, ejecuta `git config core.hooksPath .githooks`. Nunca uses `--no-verify`.
- **Carpeta `planning/`:** es local y está ignorada por Git. Es material de trabajo e histórico. La referencia vigente está en `docs/`, `legacy/` y `AGENTS.md`.
