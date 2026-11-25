# serbaros-traveler

Repositorio de **Traveler by Serbaros**: la reconstrucción en Angular + Zard UI del prototipo publicado en traveler.serbaros.com, con arquitectura Hexagonal, DDD ligero y enfoque local-first (V1 → V3).

- Documentación: empieza por [`docs/README.md`](docs/README.md) (orden de lectura) y [`AGENTS.md`](AGENTS.md).
- Agentes de IA: las reglas comunes están en [`AGENTS.md`](AGENTS.md). Cada herramienta tiene su archivo de entrada, que lo importa: [`CLAUDE.md`](CLAUDE.md) para Claude Code y [`GEMINI.md`](GEMINI.md) para Gemini CLI.
- Fuente funcional legacy: [`legacy/`](legacy/).
- Prompts para agentes: [`docs/prompts/`](docs/prompts/).
- Seguimiento del plan: https://claude.ai/artifact/L4seNSuQotkWGN9nCkU8ak
- El material de trabajo y el histórico están en la carpeta local `planning/`, que no está en Git.

## Flujo de trabajo

`main` está protegida en local mediante hooks versionados en `.githooks/`:

- **No** se hacen commits directos en `main` (`pre-commit`).
- **No** se hace push a `main` (`pre-push`).
- Se trabaja en una rama por tarea (`feature/TV1-001-…`), con commits claros y PR pequeño revisado por otra persona o agente.

Activar los hooks después de clonar:

```sh
git config core.hooksPath .githooks
```

Esta protección local se puede saltar con `--no-verify`. La protección real llega al configurar las reglas de rama en GitHub.
