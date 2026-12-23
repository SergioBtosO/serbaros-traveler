# serbaros-traveler

Repositorio de **Traveler by Serbaros**: la reconstrucción en Angular + Zard UI del prototipo publicado en traveler.serbaros.com, con arquitectura Hexagonal, DDD ligero y enfoque local-first (V1 → V3).

- Documentación: empieza por [`docs/README.md`](docs/README.md) (orden de lectura) y [`AGENTS.md`](AGENTS.md).
- Agentes de IA: las reglas comunes están en [`AGENTS.md`](AGENTS.md). Cada herramienta tiene su archivo de entrada, que lo importa: [`CLAUDE.md`](CLAUDE.md) para Claude Code y [`GEMINI.md`](GEMINI.md) para Gemini CLI.
- Estructura (ADR-022): [`app/`](app/) es el frontend Angular (V1 y base de V3) y [`api/`](api/) es el backend de la V1 `1.0.0` (Spring Boot).
- Fuente funcional legacy: [`legacy/`](legacy/).
- Prompts para agentes: [`docs/prompts/`](docs/prompts/).
- Seguimiento del plan: https://claude.ai/artifact/L4seNSuQotkWGN9nCkU8ak
- El material de trabajo y el histórico están en la carpeta local `planning/`, que no está en Git.

## Desarrollo

Requisitos: Node 24 (`app/.nvmrc`) y npm 11. Los comandos se ejecutan dentro de `app/`.

```sh
cd app
npm ci                 # dependencias exactas del lockfile
npm start              # servidor de desarrollo en http://localhost:4200
npm run verify         # lint, formato, typecheck, arquitectura y su autoprueba, casos financieros, tests, build y E2E
```

| Script | Qué comprueba |
|---|---|
| `npm run lint` | ESLint, incluidas las reglas DR-03, DR-12 y DR-13 |
| `npm run typecheck` | TypeScript strict (app, tests y E2E) |
| `npm run format:check` | Formato con Prettier (excluye el código de Zard) |
| `npm run arch` | Límites hexagonales DR-01, 02, 04–11, 15, 17 y ciclos (dependency-cruiser) |
| `npm run arch:selftest` | Autoprueba de las reglas: infracciones sembradas en `tools/arch-selftest/` |
| `npm run check:cases` | Esquema y suma 0,00 de `docs/testing/casos-financieros-S00.json` |
| `npm run test:ci` | Tests unitarios, de contrato y de componentes (Vitest) |
| `npm run api:types` | Regenera los tipos de la API desde `api/openapi/traveler-v1.yaml` |
| `npm run e2e` | Playwright contra el build de producción servido con la CSP de ADR-016 (antes, `npm run build` y `npx playwright install chromium`) |

Estructura del repositorio: [ADR-022](docs/architecture/decisions/ADR-022-estructura-repositorio-app-api.md). Versiones fijadas: [ADR-021](docs/architecture/decisions/ADR-021-versiones-stack-v1.md). Cómo crear una feature: [plantilla hexagonal](docs/architecture/feature-template.md).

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
