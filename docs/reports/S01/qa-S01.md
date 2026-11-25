# S01: informe de QA

> Primer informe de `docs/reports/`, comprometido en la segunda opinión de S00 (M3) y reclamado en la de S01 (m8).
> Recoge la evidencia de calidad del cierre de S01 (PR #14, fusionado el 25-nov-2026). El detalle por historia está en `docs/agent-work/S01-informe.md`.

## 1. Ejecución

Entorno local: Windows 11, Node 24.22.3 y npm 11.19.1, dentro de `app/` (ADR-022). En la CI: Ubuntu, con la misma versión de Node y de npm.

| Comprobación | Resultado |
|---|---|
| `npm run lint` | Sin errores |
| `npm run typecheck` | Sin errores |
| `npm run arch` | Sin violaciones (115 módulos y 324 dependencias) |
| `npm run check:cases` | 18 casos con esquema válido; 17 bloques `net` suman 0,00 |
| `npm run test:ci` | 6 archivos y 28 tests: todos pasan |
| `npm run build` | 473,6 kB iniciales (116,5 kB transferidos), sin aviso de presupuesto |
| `npm run e2e` | 8 tests (escritorio y Pixel 7): todos pasan, sin violaciones de CSP ni errores de consola |
| CI del merge | Run `45683522301` (commit `dc74a7e`): los dos jobs en verde |

## 2. Contraste de los temas (TV1-013)

Ratios WCAG calculadas por el `second-reviewer` sobre `src/styles/traveler-tokens.css`. Cuadran con `docs/brand/manual-de-marca.md` §5.

| Tema | Par | Ratio | Uso |
|---|---|---|---|
| daylight | Tinta sobre fondo | 14,32 | Texto: AAA |
| daylight | Muted sobre fondo | 7,0 | Texto secundario: AAA |
| daylight | Blanco sobre teal | 5,47 | Botón primario: AA |
| daylight | Oro | 3,5 | Solo uso gráfico (≥ 3:1) |
| obsidian | Tinta sobre fondo | 17,64 | Texto: AAA |
| obsidian | Muted sobre fondo | 7,76 | Texto secundario: AAA |
| obsidian | Turquesa sobre fondo | 10,69 | Acento: AAA |

## 3. Pruebas negativas

- **CSP:** si se endurece `style-src` a `'self'`, fallan 3 tests E2E por `style-src-elem` y `style-src-attr` bloqueados. Esto confirma que el detector funciona y que `'unsafe-inline'` hace falta (ADR-016).
- **Reglas de arquitectura:** en S01 se sembraron infracciones temporales: ESLint detectó 9 de 9 y dependency-cruiser 13 de 13. La segunda opinión encontró huecos (`[innerHtml]`, el shell y DR-13). En S02 las pruebas negativas quedan permanentes, con `npm run arch:selftest`.

## 4. Pendientes de QA

Se acotan en `docs/second-reviews/S01/s01-resolucion.md`:
- `theme-color` según el tema elegido (S02, TV1-018);
- informe de licencias en el build (S07).
