# docs/ — documentación de Traveler

> **Nombres de fase (ADR-025, `D-81`):** Beta `0.x`, V1 `1.0.0` (backend), `1.1` (sync) y Mobile. Los documentos anteriores al 22-dic-2026 usan «V1» = Beta, «V2» = V1, «V2.x» = 1.1 y «V3» = Mobile; no se reescriben.

**Orden de lectura obligatorio:**

1. [`roadmap/`](roadmap/): roadmap y arquitectura Hexagonal + DDD ligero, V1 a V3. Es normativo.
2. [`migration/`](migration/): inventario funcional y plan de migración.
3. [`../AGENTS.md`](../AGENTS.md): reglas para agentes.
4. [`backlog/`](backlog/): backlog de 75 ítems (TV1, TV2, TV3 y TVA).
5. [`sprints/`](sprints/): manual de todos los sprints y las 17 guías individuales (`guias_sprint/`, S00–S16).
6. La guía del sprint en curso.

Además:

| Ruta | Contenido |
|---|---|
| [`Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md`](Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md) | Guía única que resume y unifica todo lo anterior: decisiones, discrepancias resueltas (D1–D5), reglas transversales, sprints, ADRs y riesgos |
| [`prompts/`](prompts/) | Prompts para agentes: arranque 01–04, coordinador por sprint, roles, plantilla de tarea |
| [`brand/`](brand/) | Manual de marca y `assets/`: logos, favicon, iconos de app, og-images y marcadores del mapa |
| `analysis/` | Informes de los subagentes: `00-repository-assessment.md`, `01-functional-inventory.md`, `02-technical-inventory.md` |
| `architecture/` | `architecture-overview.md`, `hexagonal-architecture.md`, `domain-model.md`, `feature-template.md` (S01) y `decisions/ADR-NNN-*.md` |
| `functional-specification/` | Matriz de paridad con `legacy/index.html` y glosario español–inglés de la interfaz (`TV2-028`) |
| `testing/` | Estrategia de pruebas, casos críticos y evidencias |
| `reports/<sprint>/` | Informes de QA por sprint (`qa-engineer`) |
| `second-reviews/<sprint>/` | Revisiones independientes y segunda opinión por sprint (`second-reviewer`) |
| `agent-work/` | Asignaciones, prompts usados, estado de tareas, bloqueos |

## Precedencia

Un **ADR aprobado** y el **backlog actualizado** prevalecen sobre cualquier otro documento. Toda modificación se registra.

Los `.docx` y `.xlsx` son la línea base del 17-nov-2026. **No contemplan** la nueva fuente legacy: en ellos aparece `traveler-zardui-v33.html` con el hash `8fd7003c…`. La fuente vigente es `legacy/index.html` (`5279957d…`), según `AGENTS.md` y la guía consolidada (D1 y D1c). Los cambios a la línea base se registran en ADRs y en el backlog, no editando los docx.

Copias tomadas el 25-nov-2026 desde la carpeta local `planning/`, que no está en Git. **A partir de ahora la versión de referencia es la de este repositorio.**

Seguimiento del plan: https://claude.ai/artifact/L4seNSuQotkWGN9nCkU8ak
