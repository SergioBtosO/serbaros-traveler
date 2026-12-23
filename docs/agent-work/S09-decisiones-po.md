# S09: registro de decisiones del Product Owner

> Continúa la numeración de `S08-decisiones-po.md` (`D-82` a `D-116`).
> Fase **V1 `1.0.0`** (backend con cuentas, sin sync).

## Ronda 17: cambio de stack antes de `TV2-004` (23-dic-2026)

| ID    | Pregunta                                                                 | Decisión del PO                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Cambia respecto a docs previos                                                                                                                                                                           | Afecta a                                   |
| ----- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| D-117 | ¿Con qué stack se construye el backend, y qué entornos corren en el VPS? | **Java 25 LTS y Spring Boot `4.2.1`**, con Maven, jOOQ, Flyway y PostgreSQL 18, en lugar de NestJS, TypeScript y Prisma. La arquitectura, el contrato y la identidad de S08 no cambian. **Se mantiene por ahora el VPS de 3,8 GB con los tres entornos activos:** las tres webs, siempre; los backends de `development` y `staging` pueden correr en él mientras `production` siga en la Beta estática. Límites de la API: 512 MB en `production` y 384 MB en los otros dos entornos | Enmienda `ADR-010` y `ADR-022`. En `D-86`, cambia NestJS por Spring Boot. En `D-113`, el backend de `development` deja de estar apagado por defecto; las imágenes se siguen compilando en GitHub Actions | `ADR-027`, `TV2-004`, `TV2-005`, `TV2-006` |

### Detalle de `D-117`

- **Aviso conocido:** los tres backends a la vez suman unos 4,1 GB de límites máximos, más que los 3,8 GB del VPS ([06, §3](../architecture/backend/06-despliegue-backup-y-auditoria.md#3-memoria)).
- **Cuándo ampliar a 8 GB:** se decide con el uso real de todo el VPS, que mide `TV2-006`.
- **Contingencia:** los backends de prueba solo se apagan, y de forma temporal, si el uso real supera el 80 % o al desplegar `production`.
- **Correcciones a la definición inicial:** `SQLDialect.POSTGRES`, porque `POSTGRES_18` no está en jOOQ Open Source; `spring-boot-starter-security-oauth2-client`, porque el nombre anterior está obsoleto; y la marca de sesión revocada sigue en su propia tabla, `revoked_session`.
- **`RETURNING OLD/NEW`** queda como opcional.
- **Skills:** `spring-boot-backend-architecture` sustituye a `nestjs-backend-architecture` y `postgres-prisma-data-modeling`, que se retiran.

## Ronda 18: entrega de `TV2-006` (23-dic-2026)

| ID    | Pregunta                                      | Decisión del PO                                                                                             | Cambia respecto a docs previos | Afecta a                                                                     |
| ----- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------- |
| D-118 | ¿Se despliega `production` automáticamente?   | No. Se despliega a mano, después de hacer una copia y apagar los backends de prueba                         | Concreta `D-117`               | `api.yml`, `deploy-api.md`                                                   |
| D-119 | ¿Cuándo pasa la web a usar la imagen de GHCR? | La imagen ya se publica, pero Coolify sigue compilando la web en el VPS hasta que el PO cambie cada recurso | Aplica `D-113` por entornos    | `web-image.yml`, `deploy-api.md`                                             |
| D-120 | ¿Cuándo se despliega Garage?                  | Con `TV2-016`, cuando la API use archivos. Hasta entonces solo está en el Compose local                     | —                              | `TV2-016`, [06](../architecture/backend/06-despliegue-backup-y-auditoria.md) |
| D-121 | ¿Qué vulnerabilidades detienen la CI?         | Las críticas que ya tienen arreglo. Las altas solo se listan                                                | —                              | `api.yml`                                                                    |

## Ronda 19: cierre de S09 (23-dic-2026)

| ID    | Pregunta                                                   | Decisión del PO                                                                                                                                                          | Cambia respecto a docs previos | Afecta a                                                                                            |
| ----- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------- |
| D-122 | ¿Se aprueba la resolución de la segunda opinión de cierre? | Sí. `M1`, `M2`, `m1`, `m3`, `m4`, `m7`, `m8` y la primera parte de `m2` se corrigen en el cierre. El resto de `m2` pasa a `TV2-007`, `m5` a `TV2-018` y `m6` a `TV2-016` | —                              | [Resolución](../second-reviews/S09/s09-cierre-resolucion.md), `V9`, `TV2-007`, `TV2-016`, `TV2-018` |
