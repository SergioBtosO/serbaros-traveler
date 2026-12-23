# S10: registro de decisiones del Product Owner

> Continúa la numeración de [S09-decisiones-po.md](S09-decisiones-po.md) (`D-117` a `D-122`).
> Fase **V1 `1.0.0`** (backend con cuentas, sin sync).

## Ronda 20: entrega de `TV2-007` (23-dic-2026)

| ID    | Pregunta                                         | Decisión del PO                                                                                                            | Cambia respecto a docs previos                                                 | Afecta a                                                                            |
| ----- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| D-123 | ¿Cuándo se implementa el borrado de cuenta?      | Después de los viajes, porque depende de membresías y viajes. La identificación repetida que necesita ya está hecha        | Sale de `TV2-007`                                                              | `TV2-008` o posterior, [07, §6](../architecture/backend/07-identidad-y-sesiones.md) |
| D-124 | ¿Qué otras partes pasan a historias posteriores? | A `TV2-008`, la prueba de `BR-6` y la auditoría de los `403`. A `TV2-009`, el límite general de peticiones por cuenta e IP | En `D-122`, `BR-6` estaba en `TV2-007`                                         | `TV2-008`, `TV2-009`, [01](../architecture/backend/01-modulos-y-ownership.md)       |
| D-125 | ¿Qué límite tiene el inicio de sesión?           | 30 inicios y 30 vueltas cada 10 minutos por IP; en IPv6, por red `/64`                                                     | Concreta [09, §6](../architecture/backend/09-convenciones-api-y-transicion.md) | `application.yml`                                                                   |

**Sigue abierta la condición de `D-97`:** el bloqueo por intentos figura como función de pago en Logto. Hay que resolverlo antes de abrir a usuarios reales ([07, §9](../architecture/backend/07-identidad-y-sesiones.md#9-por-comprobar-en-s10)).
