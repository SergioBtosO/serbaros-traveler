# serbaros-traveler

Repositorio de **Traveler by Serbaros**: la reconstrucción en Angular + Zard UI del prototipo publicado en traveler.serbaros.com, con arquitectura Hexagonal, DDD ligero y enfoque local-first (V1 → V3).

- La planificación está fuera de Git, en `planning/`. Empieza por `planning/00_guia_consolidada/`.
- Seguimiento del plan: https://claude.ai/artifact/L4seNSuQotkWGN9nCkU8ak
- Prompts para agentes: `planning/06_prompts/`.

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
