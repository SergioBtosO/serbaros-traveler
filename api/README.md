# api/: backend de Traveler (V1 `1.0.0`)

Monolito modular hexagonal con Java 25 y Spring Boot 4.2 ([ADR-027](../docs/architecture/decisions/ADR-027-stack-backend-spring-boot.md)). El contrato, [`openapi/traveler-v1.yaml`](openapi/traveler-v1.yaml), es la fuente de verdad de la API y no se genera desde el código. El diseño está en [`docs/architecture/backend/`](../docs/architecture/backend/README.md).

**Estado (`TV2-004`):** solo la base. Todavía no hay base de datos (`TV2-005`), imagen ni CI (`TV2-006`), ni login ni endpoints de negocio (S10). Toda petición a `/api/v1` responde `401`.

## Comandos

Hace falta **JDK 25** (Eclipse Temurin) y, en Windows, que `JAVA_HOME` apunte a él. Se ejecutan **dentro de `api/`**; en PowerShell, `.\mvnw.cmd`.

| Comando                                                     | Qué hace                                    |
| ----------------------------------------------------------- | ------------------------------------------- |
| `./mvnw verify`                                             | Compila, comprueba las reglas y crea el JAR |
| `./mvnw spring-boot:run "-Dspring-boot.run.profiles=local"` | Arranca en `127.0.0.1:8080`                 |

`.mvn/maven.config` sustituye tu `~/.m2/settings.xml` por `.mvn/settings.xml`: `api/` solo descarga de Maven Central (`T-21`).

## Configuración

| Perfil  | Uso                                                                                                  |
| ------- | ---------------------------------------------------------------------------------------------------- |
| `local` | Equipo de desarrollo                                                                                 |
| `test`  | Pruebas automáticas, con puertos al azar                                                             |
| `prod`  | Los tres entornos desplegados. Exige `TRAVELER_ENVIRONMENT`: `development`, `staging` o `production` |

Sin perfil, o con un valor no válido, la API no arranca. El puerto `8081` es interno: solo sirve `/actuator/health`, `/actuator/health/liveness` y `/actuator/health/readiness`, y no se publica.

## Estructura

`com.serbaros.traveler` tiene un paquete por módulo ([01](../docs/architecture/backend/01-modulos-y-ownership.md)), con `domain`, `application`, `infrastructure` y `presentation`, además de `shared` (kernel) y `bootstrap` (composición). ArchUnit comprueba las reglas `BR-1` a `BR-5` en cada `verify`.

Al añadir un código de error: `ProblemCode`, y su `status` y título en `ProblemCatalog`. En un `PATCH`, usa `PatchField` para distinguir un campo ausente de uno `null`.

Con `app/` solo comparte el contrato y los fixtures financieros, sin `packages/` (`D-88`). Skill de referencia: `spring-boot-backend-architecture`.
