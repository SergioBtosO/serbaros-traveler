# api/: backend de Traveler (V1 `1.0.0`)

Monolito modular hexagonal con Java 25 y Spring Boot 4.2 ([ADR-027](../docs/architecture/decisions/ADR-027-stack-backend-spring-boot.md)). El contrato, [`openapi/traveler-v1.yaml`](openapi/traveler-v1.yaml), es la fuente de verdad de la API y no se genera desde el código. El diseño está en [`docs/architecture/backend/`](../docs/architecture/backend/README.md).

**Estado (`TV2-016`, S12):** acceso con Logto, sesiones, perfil, membresías, invitaciones, permisos por viaje, y viajes con integrantes, grupos, orígenes, rutas, paradas, bitácora, reservas, agenda, experiencias, balance, pagos, fondo común y tasas; los archivos (portada, recibos y fotos), duplicar un viaje, y la subida única de viajes y su lectura en bloque. De las 116 operaciones del contrato faltan 3: las dos del borrado de cuenta (`TV2-026`) y la búsqueda de lugares (`TV2-025`).

## Comandos

Hacen falta **Docker en marcha** y **JDK 25** (Eclipse Temurin); en Windows, `JAVA_HOME` debe apuntar a él. Se ejecutan **dentro de `api/`**; en PowerShell, `.\mvnw.cmd`.

| Comando                                                     | Qué hace                                    |
| ----------------------------------------------------------- | ------------------------------------------- |
| `./mvnw verify`                                             | Compila, comprueba las reglas y crea el JAR |
| `./mvnw spring-boot:run "-Dspring-boot.run.profiles=local"` | Arranca en `127.0.0.1:8080`                 |

`.mvn/maven.config` sustituye tu `~/.m2/settings.xml` por `.mvn/settings.xml`: `api/` solo descarga de Maven Central (`T-21`).

## Base de datos

PostgreSQL 18, con dos usuarios: `traveler_migrator`, dueño del esquema, y `traveler_api`, que solo lee y escribe datos. **La API no migra al arrancar.**

La primera vez, desde `api/`, crea tus contraseñas con `sh new-env.sh` (en Windows, en Git Bash). Quedan en `.env`, que Git ignora y leen Docker Compose y el perfil `local`. Después:

```powershell
docker compose up -d --wait
```

```powershell
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=local" "-Dspring-boot.run.arguments=migrate"
```

- **Si el puerto 5434 está ocupado,** cambia `TRAVELER_DB_PORT` en `.env`.
- **Para empezar de cero,** `docker compose down -v` borra la base de datos local. Hace falta si cambias las contraseñas.
- **Si prefieres tu propio PostgreSQL 18,** ejecuta en él `db/01-roles.sh` una vez, como administrador, con `POSTGRES_USER`, `POSTGRES_DB`, `TRAVELER_MIGRATOR_PASSWORD`, `TRAVELER_API_PASSWORD` y `TRAVELER_BACKUP_PASSWORD`. Con otro nombre de base de datos, define `TRAVELER_DB_URL`.
- **Migraciones:** `src/main/resources/db/migration`, solo SQL. Una ya publicada no se edita: se añade otra. Los cambios que rompen van en dos versiones ([06, §6](../docs/architecture/backend/06-despliegue-backup-y-auditoria.md#6-migraciones-y-despliegue)).
- **jOOQ:** Maven genera sus clases en `target/`, contra un PostgreSQL temporal con las migraciones aplicadas. Solo lo repite si cambian las migraciones, el script de usuarios, la imagen, el generador o la versión de jOOQ.
- **Tabla nueva:** añade su dueño en [01, §3](../docs/architecture/backend/01-modulos-y-ownership.md#3-dueño-de-cada-dato) y en `ArchitectureTest`.
- **Imagen de las pruebas:** `src/test/resources/postgres-image.txt`, fijada por digest.

## Acceso

Diseño en [07](../docs/architecture/backend/07-identidad-y-sesiones.md). Las pruebas usan un proveedor falso (`FakeLogto`), así que no necesitan Logto. Para entrar de verdad en local hace falta:

1. Una aplicación **Traditional web** en un tenant de desarrollo de Logto, con la vuelta `http://localhost:4200/api/auth/callback` y la salida `http://localhost:4200/`.
2. Sus tres datos en `.env`: `TRAVELER_OIDC_ISSUER`, `TRAVELER_OIDC_CLIENT_ID` y `TRAVELER_OIDC_CLIENT_SECRET`.
3. La API con la dirección de la web, desde `api/`:

   ```powershell
   $env:TRAVELER_PUBLIC_URL = 'http://localhost:4200'; docker compose --profile api up -d --build --wait
   ```

4. La app con las cuentas activadas, desde `app/`. Envía `/api` a `localhost:8080`; con `npm start` no hay cuentas:

   ```powershell
   npm run start:account
   ```

Usa Chrome, Edge o Firefox: la cookie de sesión exige `Secure`, y Safari no la acepta en `http://localhost`. Si el puerto 4200 está ocupado, usa otro en los tres sitios: `-- --port`, `TRAVELER_PUBLIC_URL` y Logto.

- **Escrituras a mano:** toda petición que cambia algo necesita `Origin` (el valor de `TRAVELER_PUBLIC_URL`) y `X-Traveler-Client`, por ejemplo `web/1.0.0`. Si no, `403 CSRF_REJECTED`.
- **Quién pide:** un controlador recibe `@AuthenticationPrincipal CurrentUser`. Los casos de uso no conocen cookies ni Logto.

## Imagen y despliegue

El [`Dockerfile`](Dockerfile) no compila: usa el JAR que crea `./mvnw verify`. Para probar la imagen en local, con la migración incluida y los mismos límites que en `development`:

```powershell
docker compose --profile api up -d --build --wait
```

- **CI:** [`api.yml`](../.github/workflows/api.yml) prueba, arranca la imagen, busca vulnerabilidades y, en `development`, `staging` y `main`, la publica. Desplegar en Coolify: [runbook](../docs/runbooks/deploy-api.md).
- **Archivos (Garage):** `docker compose --profile files up -d` lo arranca en `localhost:3900`, da de alta la clave de la API y aplica su CORS. Sin las variables `TRAVELER_S3_…`, la API arranca y los archivos responden `503 STORAGE_UNAVAILABLE`; con solo algunas, no arranca. Un `.env` anterior a `TV2-016` no las tiene: copia de `.env.example` las que falten (las `ACCESS_KEY` son `GK` y `openssl rand -hex 12`; los secretos, `openssl rand -hex 32`) y reinicia. Las pruebas arrancan su propio Garage.
- **Copias:** `backup/` es la imagen que copia y restaura. `bash backup/rehearsal.sh` hace el ensayo completo con datos sintéticos, en su propio entorno. Una base de datos creada antes de `TV2-018` funciona igual, sin el usuario `traveler_backup`. Si creas otra, añade antes `TRAVELER_DB_BACKUP_PASSWORD` a tu `.env`.
- **Contrato y documentos:** `ContractDocsTest` falla si el YAML, la matriz de permisos (08) y las convenciones (09) dejan de coincidir.
- **Actualizar una imagen:** cambia la etiqueta y el digest a la vez. La de PostgreSQL está en `docker-compose.yml` y en `postgres-image.txt`.

## Configuración

| Variable                        | Quién la usa    | Valor                                                                                 |
| ------------------------------- | --------------- | ------------------------------------------------------------------------------------- |
| `TRAVELER_DB_URL`               | API y `migrate` | `jdbc:postgresql://…`. En `local`, por defecto, `localhost:5434/traveler`             |
| `TRAVELER_DB_PASSWORD`          | API             | Contraseña de `traveler_api`                                                          |
| `TRAVELER_DB_MIGRATOR_PASSWORD` | `migrate`       | Contraseña de `traveler_migrator`. En un entorno desplegado, la API no debe recibirla |
| `TRAVELER_PUBLIC_URL`           | API             | Dirección de la web, sin barra final. HTTPS, salvo en `localhost`                     |
| `TRAVELER_OIDC_ISSUER`          | API             | Emisor de Logto, sin barra final: `https://<tenant>.logto.app/oidc`                   |
| `TRAVELER_OIDC_CLIENT_ID`       | API             | _App ID_ de la aplicación de Logto                                                    |
| `TRAVELER_OIDC_CLIENT_SECRET`   | API             | Su secreto                                                                            |

| Perfil  | Uso                                                                                                  |
| ------- | ---------------------------------------------------------------------------------------------------- |
| `local` | Equipo de desarrollo                                                                                 |
| `test`  | Pruebas automáticas, con puertos al azar                                                             |
| `prod`  | Los tres entornos desplegados. Exige `TRAVELER_ENVIRONMENT`: `development`, `staging` o `production` |

Sin perfil, o con un valor no válido, la API no arranca. El puerto `8081` es interno: solo sirve `/actuator/health`, `/actuator/health/liveness` y `/actuator/health/readiness`, y no se publica. Sin PostgreSQL la API arranca, pero `readiness` responde `503`.

## Estructura

`com.serbaros.traveler` tiene un paquete por módulo ([01](../docs/architecture/backend/01-modulos-y-ownership.md)), con `domain`, `application`, `infrastructure` y `presentation`, además de `shared` (kernel) y `bootstrap` (composición). ArchUnit comprueba las reglas `BR-1` a `BR-6` en cada `verify`.

En cada módulo, los puertos de salida van en `application/port`: no los usan ni los controladores ni otros módulos. El resto de `application` es la API pública del módulo.

Un caso de uso que no puede seguir lanza `ProblemException` con su `ProblemCode`. Para los textos de una petición, usa `@Text`, no `@Size`: cuenta caracteres Unicode y rechaza lo que PostgreSQL no puede guardar.

Un caso de uso que recibe un `tripId` empieza por `access.require(user, tripId, Capability.X)`, dentro de su transacción. Si su regla depende de varias filas, bloquea antes el viaje con `TripLock`. Si es un alta, registra la clave con `IdempotencyKeys` después del permiso. Las pruebas de cada rol salen solas del contrato (`TripPermissionsTest`); `TripTestBase` crea cuentas y viajes.

Al añadir un código de error: `ProblemCode`, y su `status` y título en `ProblemCatalog`. En un `PATCH`, usa `PatchField` para distinguir un campo ausente de uno `null`.

Con `app/` solo comparte el contrato y los fixtures financieros, sin `packages/` (`D-88`). Skill de referencia: `spring-boot-backend-architecture`.
