# ADR-027: Stack del backend de la V1: Java 25 y Spring Boot

- **Estado:** Aceptado por el PO el 23-dic-2026 (decisión `D-117` en `docs/agent-work/S09-decisiones-po.md`).
- **Enmienda:** ADR-010 (puntos 1, 2 y 3, y la consecuencia sobre Prisma) y ADR-022 (puntos 2, 4 y 5, solo para `api/`). **La arquitectura de ADR-010 no cambia.**
- **Relacionado con:** ADR-006 (hexagonal), ADR-019 (IDs), ADR-026 (identidad y sesiones).
- **Historias:** `TV2-004`, `TV2-005` y `TV2-006` (S09).

## Contexto

ADR-010 fijó la arquitectura del backend sobre NestJS, TypeScript y Prisma. Antes de empezar S09, el PO decidió cambiar el stack a Java y Spring Boot. Todavía no hay código en `api/`: solo el contrato, que no depende del framework.

El modelo de S08 usa a fondo PostgreSQL: claves compuestas, siete `ON DELETE SET NULL (<columna>)`, índices únicos parciales, claves diferibles y bloqueos. Conviene un acceso a datos que trabaje con SQL y no lo oculte. El VPS sigue teniendo 3,8 GB.

## Decisión

### Stack

| Pieza          | Elección                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Runtime        | Java 25 LTS (Eclipse Temurin), con virtual threads (`spring.threads.virtual.enabled=true`)                                |
| Framework      | Spring Boot `4.2.1` (Spring Framework 7.1, Jakarta EE 11, Servlet 6.1), con Spring MVC y Tomcat                           |
| Build          | Maven con wrapper (`./mvnw`), un solo proyecto en `api/`                                                                  |
| Base de datos  | PostgreSQL 18 (`postgres:18`)                                                                                             |
| Migraciones    | Flyway (`spring-boot-starter-flyway` y `flyway-database-postgresql`), solo SQL                                            |
| Acceso a datos | jOOQ `3.21.x` Open Source, `SQLDialect.POSTGRES`. **Sin Hibernate, JPA ni Spring Data JDBC**                              |
| Seguridad      | `spring-boot-starter-security` y `spring-boot-starter-security-oauth2-client`. **Sin `spring-boot-starter-session-jdbc`** |
| Web            | `spring-boot-starter-webmvc`, `spring-boot-starter-validation` y `spring-boot-starter-actuator`; Jackson 3                |
| Archivos       | AWS SDK for Java v2 (`s3`, con `S3Presigner`) y `url-connection-client`                                                   |
| Pruebas        | JUnit 6, Testcontainers (`postgres:18`) y `archunit-junit6` `1.5.1`                                                       |
| Imagen         | Multi-stage con `-Djarmode=tools`, creada en GitHub Actions (`D-113`)                                                     |

Boot gestiona las versiones de jOOQ (`3.21.10`), Flyway (`12.11.0`), JUnit (`6.1.3`) y Testcontainers (`2.0.5`). El SDK de AWS y ArchUnit no los gestiona: se fijan a mano.

### Reglas

1. **Hexagonal de cuatro capas, como en ADR-006.** `domain` y `application` son Java puro: ni Spring, ni `java.sql`, ni jOOQ, ni el SDK de AWS, ni `jakarta.*`. Por eso no llevan `@Service`, `@Transactional` ni Bean Validation. Los casos de uso se crean en clases `@Configuration` de la composición y las transacciones van por el puerto `TransactionRunner`.
2. **jOOQ vive solo en `infrastructure/persistence`.** Los adaptadores convierten `Record` en entidades de dominio y al revés.
3. **El código de jOOQ se genera contra un `postgres:18` real**, con Testcontainers y las migraciones de Flyway aplicadas. Se prohíben `DDLDatabase` y H2.
4. **El JAR se genera y se prueba en el job de GitHub Actions, no dentro de `docker build`,** donde no hay un Docker disponible para Testcontainers. El Dockerfile recibe el JAR: una etapa extrae las capas y otra monta la imagen final.
5. **La API no migra al arrancar.** Flyway está activo por defecto en Spring Boot y se desactiva en la API. La migración es un paso previo, con la misma imagen y otro usuario de base de datos ([06, §6](../backend/06-despliegue-backup-y-auditoria.md#6-migraciones-y-despliegue)).
6. **Spring Security se adapta a ADR-026, no al revés.** Se sustituyen las piezas que guardan estado en `HttpSession` ([07, §8](../backend/07-identidad-y-sesiones.md#8-módulos-y-puertos)).
7. **El contrato manda.** `traveler-v1.yaml` no se genera desde el código. Los valores por defecto de Spring y Jackson que lo contradicen se cambian ([09, §8](../backend/09-convenciones-api-y-transicion.md#8-para-s09-y-s10)).
8. **IDs del servidor con `uuidv7()`**, con límites ([02, §1](../backend/02-modelo-relacional.md#identificadores-que-genera-el-servidor)). ADR-019 lo había dejado para reconsiderar. Los que genera el cliente no cambian.
9. **Reproducibilidad sin lockfile.** Maven no tiene uno equivalente al de npm. Lo sustituyen versiones exactas (sin rangos ni `SNAPSHOT`), Maven Enforcer, checksum del wrapper, imágenes por digest y aviso de vulnerabilidades (`T-21`).
10. **`RETURNING OLD.*, NEW.*` es opcional.** Se usa si simplifica una consulta. El diseño de S08 no lo necesita y no se ha confirmado que el DSL de jOOQ lo cubra directamente.

### Garage

El cliente S3 usa `forcePathStyle(true)`, `RequestChecksumCalculation.WHEN_REQUIRED` y `ResponseChecksumValidation.WHEN_REQUIRED`. Desde la versión 2.30 el SDK añade checksums por defecto, y eso ha dado problemas con otros almacenes compatibles con S3. Las URL firmadas duran 5 minutos para subir y 60 segundos para leer. **No se ha probado contra Garage:** falta comprobar un `PUT` prefirmado real.

## Alternativas

1. **Mantener NestJS y Prisma (ADR-010).** Compartiría lenguaje con `app/`, pero no código (`D-88`). Prisma no expresa buena parte del modelo, que habría que escribir en SQL igualmente. El PO decidió el cambio.
2. **Hibernate/JPA o Spring Data JDBC.** Descartados por el PO. Las reglas del modelo quedarían repartidas entre anotaciones y SQL.
3. **`spring-boot-starter-session-jdbc`.** Descartado: sus tablas no son las de ADR-026, que guardan solo el hash del token y necesitan reautenticación, dos plazos de caducidad y la marca de sesión revocada.
4. **Imagen nativa (GraalVM).** Podría reducir la memoria, pero complica el build. No se evalúa ahora.
5. **Guardar en el repositorio el código generado de jOOQ.** Evitaría Docker al compilar, pero puede quedar desfasado del esquema. Es el plan B si la generación resulta lenta en la CI.

## Consecuencias

- (+) `CHECK`, claves diferibles, `SET NULL` por columna e índices parciales se escriben en SQL, sin una herramienta intermedia que no los exprese.
- (+) Una consulta que ya no encaja con el esquema falla al compilar.
- (+) ArchUnit comprueba capas y dueños de tablas dentro de los propios tests.
- (−) **La API reserva más memoria que en el diseño con NestJS:** 512 MB en `production` y 384 MB en los demás entornos, frente a 384 y 256. Los tres backends a la vez superan la RAM del VPS si se suman los límites ([06, §3](../backend/06-despliegue-backup-y-auditoria.md#3-memoria)).
- (−) Compilar `api/` exige Docker, también en local.
- (−) Hay dos lenguajes y dos toolchains en el repositorio.
- (−) jOOQ Open Source `3.21` exige PostgreSQL 18 como mínimo. Al actualizar jOOQ hay que comprobar también la versión de PostgreSQL.

## Fuera de este ADR

- El esqueleto Maven, el esquema y el pipeline (`TV2-004`, `TV2-005` y `TV2-006`).
- El contrato, las tablas y los permisos de S08, que no cambian.

## Fuentes externas (consultadas el 23-dic-2026)

- Maven Central: [`spring-boot-dependencies` 4.2.1](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-dependencies/4.2.1/), [`jooq` 3.21.10](https://repo1.maven.org/maven2/org/jooq/jooq/3.21.10/) y [`archunit-junit6`](https://repo1.maven.org/maven2/com/tngtech/archunit/archunit-junit6/).
- [Novedades de Spring Boot 4.1](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.1-Release-Notes): retira `layertools`.
- [Versiones de base de datos que admite jOOQ](https://www.jooq.org/download/support-matrix).
- [Migración a Jackson 3](https://github.com/FasterXML/jackson/blob/main/jackson3/MIGRATING_TO_JACKSON_3.md).
- [Checksums en el SDK de AWS para Java](https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/s3-checksums.html).
- [Volumen de PostgreSQL 18 en la imagen oficial](https://github.com/docker-library/postgres/pull/1259).
