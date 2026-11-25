# 00 — Evaluación inicial del repositorio Traveler

> Agente: `repository-auditor` (Prompt 01, solo lectura), 25-nov-2026. Informe revisado y aprobado por el Product Owner antes de escribirse.
> Etiquetas: **verificado** (comprobado con un comando o leyendo el archivo), **hipótesis** (deducción sin confirmar), **pregunta** (necesita respuesta humana).
> Estado al cerrar la auditoría: HEAD `e4243de`. En el mismo PR de este informe ya se corrigen dos puntos: el mensaje de `pre-commit` (riesgo 2) y la verificación del hash de `legacy/` (riesgo 4). Ver §12.

## 1. Línea base

| Campo | Valor |
|---|---|
| Fecha | 2026-11-25 |
| Repositorio | `C:\Serbaros\SERBAROS\serbaros-traveler` → `https://github.com/SergioBtosO/serbaros-traveler.git` (privado) |
| Rama | `main` (sigue a `origin/main`, ni por delante ni por detrás) |
| HEAD | `e4243de93c7ba2efa79ad1f05799fa30da4a7bc2`, "Merge #3: documentación normativa en docs/" (2026-11-25 01:43 +01:00) |
| Git | 2.56.0.windows.4; `core.autocrlf=false` |

Todo lo anterior está **verificado**.

## 2. Estado Git

- **verificado**: el árbol de trabajo está limpio. `git status --porcelain` no muestra cambios ni archivos sin seguimiento, y no hay stash.
- **verificado**: el único elemento ignorado presente es `planning/`.
- **verificado**: ramas locales: solo `main`. Ramas remotas: solo `origin/main` (y `origin/HEAD` apuntando a ella). Las ramas de trabajo de los PR ya se borraron.
- **verificado**: hay 10 commits. Los PR #1, #2 y #3 se integraron con merge commits creados por GitHub.
  - `5c1bbb6`: inicializar el repositorio. Es el commit raíz, hecho directamente en `main`.
  - `e5548e6` / `0141645`: ajuste de `pre-push` para la primera publicación de `main`. Este merge no tiene PR.
  - `8945bd3` / `3794553`: TV1-001, versionar la fuente legacy (PR #1).
  - `15b450b`, `8bc8a07` / `0277b65`: Starter Kit, 21 skills y AGENTS.md (PR #2).
  - `06c4313` / `e4243de`: documentación normativa en `docs/` (PR #3).
- **verificado**: hay 152 archivos versionados.

## 3. Estructura (dos niveles, sin `.git`)

```
serbaros-traveler/
├── .agents/skills/        21 SKILL.md (35 KB)
├── .claude/agents/        5 subagentes (24 KB); no hay settings.json
├── .githooks/             pre-commit, pre-push (modo 100755)
├── .gitattributes         252 B
├── .gitignore             336 B
├── AGENTS.md              7,5 KB
├── README.md              1,2 KB
├── docs/                  115 archivos versionados, 2,7 MB
│   ├── README.md, Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md (52 KB)
│   ├── roadmap/ (1 docx)  migration/ (1 docx)  backlog/ (1 xlsx)
│   ├── sprints/ (1 manual docx + guias_sprint/ con 17 docx, S00–S16; 740 KB)
│   ├── prompts/ (Traveler_Prompts_Agentes.md)
│   ├── brand/ (manual-de-marca.md + assets/: SVG, PNG, ICO, manifest.json; 1,8 MB)
│   └── analysis/, architecture/decisions/, functional-specification/,
│       testing/, reports/, agent-work/  → solo tienen .gitkeep
├── legacy/                5 archivos, 2,3 MB
│   ├── index.html (1.175.237 B), SHA256SUMS, README.md, PROVENANCE-headers.txt
│   └── reference/index-diseno.html (1.170.227 B)
└── planning/              ignorado por Git (24 MB, 99 archivos, 9 .zip); su contenido no se inventaría
```

`.git` ocupa 2,9 MB. Todo lo anterior está **verificado**.

## 4. Tecnologías verificadas

- **verificado**: no existen `package.json`, `angular.json`, `tsconfig*.json` ni lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`). Tampoco existen `components.json`, `.nvmrc`, `.npmrc`, `src/` ni `node_modules/`.
- **verificado**: Angular, Zard UI, Tailwind, Dexie, D3, Playwright, NestJS y Capacitor no están instalados ni configurados. Solo aparecen en la documentación y en las skills como stack objetivo.
- **verificado**: el único código del repositorio es `legacy/index.html`, un HTML monolítico de 14.773 líneas en UTF-8 que usa Custom Elements nativos (según `AGENTS.md` y `legacy/README.md`). No hay versiones de framework que reportar.

## 5. Quality gates

| Gate | Estado |
|---|---|
| Tests (unit, E2E, `*.spec.*`, `playwright.config.*`) | Ausente (**verificado**) |
| CI (`.github/`) | Ausente: el directorio no existe y la API de GitHub devuelve 0 workflows (**verificado**) |
| Lint (`eslint.config.*`, `.eslintrc*`) | Ausente (**verificado**) |
| Formato (`.prettierrc*`, `.editorconfig`) | Ausente (**verificado**) |
| Build / typecheck | Ausente: no hay manifiesto (**verificado**) |
| Hooks Git | `pre-commit` y `pre-push`, que solo protegen `main` (ver §7) (**verificado**) |

## 6. Fuente legacy

- **verificado**: `legacy/index.html` existe. Su SHA-256 es `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001` y coincide con el esperado.
- **verificado**: `cd legacy && sha256sum -c SHA256SUMS` da `index.html: OK` y `reference/index-diseno.html: OK`.
- **verificado**: el blob de `index.html` en HEAD da el mismo SHA-256 (`git show HEAD:legacy/index.html | sha256sum`). Lo que hay en disco y lo versionado coinciden.
- **verificado**: `.gitattributes` contiene `legacy/** -text -diff`. `git check-attr` confirma que los cinco archivos de `legacy/` tienen `text: unset` y `diff: unset`.
- **verificado**: `index.html` tiene finales de línea LF (0 CR). `PROVENANCE-headers.txt` usa CRLF, propio de cabeceras HTTP; `-text` lo conserva tal cual.
- **verificado**: el tamaño (1.175.237 B) y el ETag documentados en `legacy/README.md` coinciden con `PROVENANCE-headers.txt`.
- **hipótesis**: `reference/index-diseno.html` es otra versión, con un hash distinto. Solo sirve como referencia de diseño, como ya documenta el repositorio.

## 7. Protección de main

**Local**
- **verificado**: `core.hooksPath = .githooks`. Es configuración local de este clon y no se versiona.
- **verificado**: ambos hooks están en el índice con modo `100755` (ejecutables).
  - `pre-commit`: rechaza un commit si la rama actual es `main`.
  - `pre-push`: rechaza el push a `refs/heads/main` salvo cuando la rama aún no existe en el remoto (sha remoto todo ceros).
- **verificado**: la protección se puede saltar con `--no-verify`, como reconoce el README. Un clon nuevo no tiene los hooks activos hasta ejecutar `git config core.hooksPath .githooks`.
- **verificado** (prueba del 25-nov durante la creación del repo): `git merge` no ejecuta `pre-commit`, así que un merge local sobre `main` no se bloquea. El mensaje de `pre-commit` lo sugería (`git switch main && git merge --no-ff feature/<id>`), lo que contradice el flujo por PR del README y de AGENTS.md: después `pre-push` impide subirlo. Corregido en este PR (§12).

**GitHub**
- **verificado**: `GET repos/SergioBtosO/serbaros-traveler/branches/main/protection` devuelve HTTP 403 con el mensaje "Upgrade to GitHub Pro or make this repository public to enable this feature." `GET …/rulesets` devuelve el mismo 403.
- **verificado**: `GET …/branches/main` devuelve `protected: false`.
- **verificado**: el repositorio es privado y la rama por defecto es `main`. Están permitidos los tres modos de merge (merge, squash, rebase) y `delete_branch_on_merge=false`.
- Conclusión **verificada**: no hay protección de rama en el servidor. Cualquiera con permiso de escritura puede hacer push directo a `main` desde un clon sin hooks.

## 8. Archivos generados, ignorados, duplicados y sensibles

- **Generados**: no hay artefactos de build (`dist/`, `.angular/`, `coverage/`) (**verificado**). Los PNG de `docs/brand/assets/` parecen exportaciones de los SVG (**hipótesis**).
- **Ignorados**: `.gitignore` cubre `/planning/`, Node/Angular, `.env*` (salvo `.env.example`), keystores y perfiles de firma, `.claude/settings.local.json` y archivos del sistema. En disco solo está presente `planning/` (24 MB, 99 archivos, 9 zip; no abiertos) (**verificado**).
- **Duplicados por contenido** (mismo blob) (**verificado**):
  - `docs/brand/assets/web/icon-192.png` = `docs/brand/assets/app-icons/android/png/mipmap-xxxhdpi/ic_launcher.png`
  - `docs/brand/assets/web/icon-512.png` = `docs/brand/assets/app-icons/android/play-store-512.png`
  - Seis `.gitkeep` vacíos, que es lo esperado.
  - Los dos primeros duplicados son intencionales, son el mismo icono en dos destinos (**hipótesis**).
- **Duplicados lógicos**: `docs/` es copia de material que también está en `planning/`. `docs/README.md` declara el repositorio como versión de referencia desde el 25-nov (**verificado**). Hay riesgo de deriva entre las dos copias (**hipótesis**).
- **Sensibles en `legacy/index.html`** (solo recuentos, **verificado**):
  - `api_key`/`apikey`/`secret`/`password`/`Bearer`/`@gmail`: 0.
  - Patrones AWS, GitHub, OpenAI y Google API key: 0.
  - `token`: 1 coincidencia (l. 1230), un comentario CSS sobre tokens de diseño; no es credencial.
  - Correo: 1 coincidencia (l. 4384), placeholder genérico de un `input type="email"`.
  - Prefijo de teléfono `+34`: 1 coincidencia (l. 4375), placeholder genérico de un `input type="tel"`.
  - Secuencias tipo teléfono de 9 dígitos: 248 coincidencias en 8 líneas; con dígitos enmascarados resultan ser coordenadas decimales y paths SVG, no teléfonos.
  - DNI/NIE: 0.
  - Conclusión: no se detectan secretos ni datos personales reales.
- **Sensibles en el resto de texto versionado**: las únicas coincidencias son menciones en prosa ("secretos protegidos", etc.); no hay valores (**verificado**). Los docx/xlsx no se inspeccionaron por dentro (**pregunta**, ver §10).

## 9. Riesgos

1. No hay protección de `main` en GitHub. La local depende de cada clon y se salta con `--no-verify` (**verificado**).
2. ~~Las instrucciones de `pre-commit` contradicen el flujo por PR~~. **Corregido** en este PR.
3. No hay CI ni gates de calidad, así que hoy nada impide de forma automática una regresión (**verificado**).
4. ~~La inmutabilidad de `legacy/` depende de la disciplina y de `SHA256SUMS`~~. **Mitigado** en este PR con la verificación en `pre-commit`; queda pendiente llevarla a la CI.
5. Los docx/xlsx de la línea base del 17-nov citan la fuente antigua; prevalece `AGENTS.md` (**verificado** por la documentación). Un agente que lea solo los docx puede tomar la fuente equivocada (**hipótesis**).
6. `docs/` y `planning/` pueden desincronizarse (**hipótesis**).
7. Los tres modos de merge están activos y `delete_branch_on_merge=false`: el historial puede quedar inconsistente (**verificado** la configuración; el riesgo es **hipótesis**).

## 10. Incógnitas y preguntas abiertas

- **pregunta**: ¿se acepta no tener protección en el servidor, o se pasa a GitHub Pro o a otro mecanismo (por ejemplo, un check de CI obligatorio)?
- **pregunta**: ¿se revisan los docx/xlsx en busca de PII o rutas internas? No se abrieron.
- **pregunta**: ¿qué versiones exactas de Node, Angular, Zard UI y Tailwind v4 se fijarán (`.nvmrc`, `engines`)? No hay nada decidido en el repositorio.
- **pregunta**: ¿qué gestor de paquetes se usará (npm o pnpm)?
- **pregunta**: ¿qué modo de merge será el único permitido?
- **hipótesis**: el backlog tiene 75 ítems, según `docs/README.md`. No se abrió el xlsx para confirmarlo. (El coordinador lo comprobó el 25-nov al generar la página de seguimiento: 69 historias + 6 TVA.)

## 11. Siguientes pasos recomendados

1. Mantener `legacy/` intacta y verificar `SHA256SUMS` al inicio de cada sprint o tarea.
2. Decidir sobre la protección de `main` en el servidor y documentarlo en un ADR.
3. Lanzar `functional-analyst` (`01-functional-inventory.md`) y `technical-analyst` (`02-technical-inventory.md`) sobre `legacy/index.html`.
4. Antes de inicializar Angular, decidir en un ADR las versiones, el gestor de paquetes, `.editorconfig`, ESLint/Prettier y la CI mínima (build, lint, typecheck, unit, boundaries, hash de legacy).
5. Configurar un único modo de merge y activar el borrado de ramas tras el merge.

## 12. Cambios aplicados junto con este informe

- `.githooks/pre-commit`:
  - El mensaje de error ahora indica subir la rama y abrir un Pull Request, en lugar de hacer merge local en `main`.
  - Nueva comprobación: si el commit incluye cambios en `legacy/`, verifica que los archivos preparados (*staged*) coinciden con `legacy/SHA256SUMS`, y rechaza el commit si no.
  - Para reemplazar la fuente a propósito hay que actualizar también `SHA256SUMS` en el mismo commit y registrar la decisión en un ADR.

## 13. Cambios posteriores

- 25-nov (PR "Configuración de Claude Code"):
  - las skills pasan de `.agents/skills/` a `.claude/skills/`;
  - se añade `CLAUDE.md`, que importa `AGENTS.md`;
  - las 5 skills de V2/V3 reciben su frontmatter `name`/`description`.

  La estructura de §3 refleja el estado del día de la auditoría.
