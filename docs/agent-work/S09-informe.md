# Sprint 9: informe de cierre técnico

> Fundación del backend de la V1 (`1.0.0`) con Spring Boot, PostgreSQL y DevOps. 23-dic-2026.
> Estado: **se cierra con el PR de `chore/S09-cierre`** a `development`. `app/`, `legacy/` y el contrato YAML no cambian en todo el sprint.
> Segunda opinión y resolución: [docs/second-reviews/S09/](../second-reviews/S09/s09-cierre-resolucion.md). Decisiones: [S09-decisiones-po.md](S09-decisiones-po.md) (`D-117` a `D-122`).

## 1. Cómo se trabajó

En serie, con una rama y un PR a `development` por historia. El PO revisó cada entrega antes del commit y fusionó los PR. Antes de empezar cambió el stack de NestJS a Spring Boot (`D-117`, ADR-027).

## 2. Estado por historia y PR

| ID        | Historia                                | Estado                             | Entregables                                                                     | PR               |
| --------- | --------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------- | ---------------- |
| —         | Cambio de stack                         | **Hecho**                          | ADR-027, skill de Spring Boot                                                   | #123 (`6c66b72`) |
| `TV2-004` | Base Spring Boot                        | **Hecho**                          | Módulos con ArchUnit, configuración, errores, health y logs sin PII             | #124 (`8f3e587`) |
| `TV2-005` | PostgreSQL, Flyway y jOOQ               | **Hecho**                          | 38 tablas, dos usuarios y comando `migrate`                                     | #125 (`1968ad0`) |
| `TV2-006` | Docker, CI y despliegue                 | **Hecho**, sin desplegar           | Imagen, Compose, CI, publicación en GHCR y [runbook](../runbooks/deploy-api.md) | #126 (`6d77b37`) |
| Cierre    | Segunda opinión, correcciones e informe | **En el PR de `chore/S09-cierre`** | Este informe y `docs/second-reviews/S09/`                                       | —                |

## 3. Definition of Done

| Criterio              | Estado                                                         |
| --------------------- | -------------------------------------------------------------- |
| Entorno reproducible  | Cumplido en local y en la CI                                   |
| Migraciones ensayadas | Cumplido: repetición, fallo a medias, copia y restauración     |
| Health y CI pasan     | Cumplido                                                       |
| Logs sin PII          | Cumplido tras corregir `M1`, que afectaba al log de PostgreSQL |

El despliegue en Coolify no forma parte de estos criterios y sigue pendiente.

## 4. Comprobaciones reales

| Comprobación                                                          | Dónde                         | Resultado                                                                    |
| --------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------- |
| `./mvnw clean verify`                                                 | `chore/S09-cierre`, Windows   | 174 pruebas, 0 fallos (7 más que en `TV2-006`)                               |
| Las pruebas nuevas, antes de corregir                                 | Ídem                          | Fallan las 4 de base de datos                                                |
| Compose con las dos contraseñas en los dos servicios, como en Coolify | Ídem                          | Migra hasta la `V9`, `/api/v1/me` da `401` y Java solo recibe su contraseña  |
| Cambio de contraseña del runbook                                      | `postgres:18` temporal        | La antigua deja de valer, la nueva funciona y las conexiones abiertas siguen |
| Workflow de la API en `development`                                   | GitHub, ejecución 51343878869 | 167 pruebas, 0 vulnerabilidades críticas y 2 altas, imagen publicada en GHCR |
| Workflow de la imagen web                                             | GitHub, ejecución 51343879449 | Compilada y publicada                                                        |
| `npm run arch` y `check:cases`                                        | Windows                       | 0 infracciones; 17 bloques `net` a 0,00                                      |
| `legacy/SHA256SUMS`                                                   | Ídem                          | 2 de 2 correctos                                                             |

**No se ha comprobado:** nada en el VPS ni en Coolify, y las correcciones de este cierre todavía no han pasado por la CI.

## 5. Verificación arquitectónica

- `domain` y `application` son Java puro, sin Spring, jOOQ, JDBC ni `jakarta`.
- Los controladores no tocan `infrastructure`. SQL y jOOQ, solo en `infrastructure/persistence`, y cada módulo usa solo sus tablas.
- Sin ciclos entre módulos ni paquetes. Cada regla se prueba contra clases que la incumplen.
- **Falta, porque todavía no hay casos de uso:** `BR-6` y los límites más finos de `BR-3` y `BR-5` (`TV2-007`).

## 6. Riesgos y pendientes

| Pendiente                                                                        | Quién              | Cuándo                                                                                |
| -------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------- |
| Configurar Coolify, GHCR y los tres secretos; decidir si hay una red por entorno | PO, con el runbook | Antes del primer despliegue                                                           |
| Medir la memoria del VPS y decidir si se amplía a 8 GB (`D-117`)                 | PO y Tech Lead     | Con los backends desplegados                                                          |
| **Que el service worker no intercepte `/api`** (`app/ngsw-config.json`)          | `app/`             | En una versión **anterior** a la del login: las PWA instaladas tardan en actualizarse |
| Cabeceras del proxy y errores del dominio en `problem+json`                      | `TV2-007`          | Al empezar                                                                            |
| `lock_timeout` y `statement_timeout`                                             | S10                | Con el primer `TripLock`                                                              |
| Textos con emojis (`@Size` cuenta UTF-16) y con `\u0000`                         | S10                | Con el primer cuerpo de petición                                                      |
| Bloqueo por intentos y `auth_time` en Logto                                      | `TV2-007`          | Al empezar: puede cambiar el proveedor (ADR-026)                                      |
| `P-18` y `P-6`                                                                   | PO                 | Antes de `TV2-010` y de `TV2-011`                                                     |
| Clave temporal y `sha256` de los archivos (`m6`)                                 | `TV2-016`          | S12                                                                                   |
| Logs de 14 días (`m5`) y escaneo semanal de la imagen                            | `TV2-018`          | Antes de abrir a usuarios                                                             |

## 7. Preparación para S10

S10 puede empezar por `TV2-007`. No depende del despliegue en Coolify.
