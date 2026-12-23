# ADR-022: Estructura del repositorio: `app/` para el frontend y `api/` para el backend

- **Estado:** Aceptado. Lo pidió el PO el 25-nov-2026, durante la revisión de S01.
- **Historias:** TV1-009, TV1-014 y TVA-004. Afecta a la preparación de V2 (NestJS, ADR-006).

> **Enmendado por [ADR-027](ADR-027-stack-backend-spring-boot.md) el 23-dic-2026 (`D-117`), solo para `api/`.** Será un proyecto Maven con Spring Boot, no un proyecto Node: no tiene `package.json` ni lockfile de npm, y su job de CI usa JDK 25. La separación entre `app/` y `api/` no cambia.

## Contexto
El scaffold de S01 dejó el proyecto Angular en la raíz del repositorio, mezclado con `docs/`, `legacy/` y la configuración común. En V2 llega un backend NestJS (REST/OpenAPI, PostgreSQL y Prisma) con su propio `package.json`, su toolchain y su CI. Además, V3 empaqueta la misma app Angular con Capacitor.

## Decisión
1. **`app/`** contiene el proyecto Angular completo (V1, y la base de V3):
   - el código (`src/`, `public/`, `e2e/`, `tools/`);
   - la configuración (`angular.json`, `tsconfig*.json`, `eslint.config.js`, `.dependency-cruiser.cjs`, `playwright.config.ts`, `components.json`, `.postcssrc.json`, `.prettierrc`, `.vscode/`);
   - y el entorno Node (`package.json`, `package-lock.json`, `.npmrc`, `.nvmrc`).
2. **`api/`** queda reservada para el backend V2. En S01 solo tiene un `README.md`, y el scaffold de NestJS llega con su sprint.
3. En la raíz quedan:
   - lo que es común a todo el repositorio: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `README.md`, `docs/`, `legacy/`;
   - y la configuración común: `.githooks/`, `.github/`, `.gitignore`, `.gitattributes`, `.editorconfig`.
4. **Proyectos independientes, sin workspaces:**
   - cada carpeta tiene su propio `package.json` y su lockfile;
   - se instala y se ejecuta desde dentro (`cd app && npm ci`);
   - la política del lockfile de ADR-021 (generado con npm de Linux) se aplica a cada proyecto por separado.
5. **CI:** cada proyecto tiene su job, con `working-directory`. El job `web` trabaja en `app/`, y V2 añadirá un job `api`.
6. **Rutas en la documentación:** las rutas de código (`src/app/...`, `tools/...`, `e2e/...`) son relativas a `app/`, salvo que se indique otra cosa.

## Alternativas
1. **Mantener Angular en la raíz y añadir `api/` en V2.** Mezcla la configuración de un proyecto con la del repositorio, y la CI tendría que excluir `api/` de lint y de los tests.
2. **npm workspaces con un único lockfile en la raíz.** Se descarta por ahora:
   - acopla la instalación de dos toolchains distintas (Angular y NestJS);
   - y obligaría a regenerar en Linux un lockfile compartido por cambios de cualquiera de los dos proyectos.
   Si en V2 se decide compartir código entre `app/` y `api/` (por ejemplo, el `domain` y sus value objects), se valorará en un ADR nuevo una carpeta `packages/` con workspaces.
3. **Nx o Turborepo.** Es un sobrecoste que no está justificado con dos proyectos.

## Consecuencias
- (+) Cada proyecto se instala, se prueba y se versiona por separado, y V2 entra sin tocar la configuración de V1.
- (+) La raíz queda limpia: documentación, fuente legacy y guardarraíles del repositorio.
- (−) Los comandos se ejecutan desde `app/` (o desde `api/`). El README lo indica.
- (−) La documentación anterior a este ADR cita rutas sin el prefijo `app/`. Se interpretan según el punto 6.

## Requiere aprobación del PO
Ya la tiene: el cambio lo pidió el PO.
