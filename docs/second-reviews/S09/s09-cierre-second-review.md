# Segunda opinión: cierre de S09 (fundación del backend V1)

> Informe del subagente `second-reviewer` (solo lectura), 23-dic-2026, archivado sin cambios de contenido. Respuesta: [s09-cierre-resolucion.md](s09-cierre-resolucion.md).

**Veredicto: Listo con observaciones.** S10 puede empezar. No hay bloqueantes. Hay dos hallazgos mayores que deben corregirse **antes del primer despliegue en Coolify**; ninguno obliga a rehacer el esquema.

## 1. Alcance revisado

- **Código:** `6d77b37` (HEAD de `chore/S09-cierre`, igual a `origin/development`), rango `137279e..6d77b37`.
- **Leído:**
  - `api/`: las 8 migraciones, el código Java propio, las pruebas, Dockerfile, Compose y scripts.
  - `deploy/coolify/`, los tres workflows y el runbook.
  - ADR-027 y `docs/architecture/backend/` 01 a 07 y 09.
  - Los esquemas del contrato que se guardan en tablas.
- **Leído solo en parte:** `ADR-010`, 08 y `S08-decisiones-po.md` (los `D-…` que citan los demás documentos).
- **CI consultada con `gh`:** ejecución 51343878869 (push a `development`), en verde. 167 pruebas, imagen arrancada, 0 vulnerabilidades críticas y 2 altas con arreglo. La imagen se publicó y el despliegue se omitió porque faltan los secretos.
- **Coolify:** leí con `gh` su código público (`v4.7.13`) para contrastar el runbook. Dejé seis archivos en el directorio temporal de la sesión, fuera del repositorio.
- **Cambio ajeno durante la revisión:** apareció sin confirmar la sección «Cambiar los secretos» en `docs/runbooks/deploy-api.md`. No es mía. Los números de línea del runbook son los de `6d77b37`.

## 2. Historias y Definition of Done

| Criterio                                                | Estado                      | Evidencia                                                                                                                                                |
| ------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TV2-004`: build, módulos, validación, errores y health | **Verificado**              | `HttpBaselineTest` (49), `StartupTest` (11), `ArchitectureRulesTest` (20) y `ArchitectureTest` (14). Límites de ArchUnit en m2                           |
| `TV2-005`: esquema, constraints, índices                | **Verificado**              | `SchemaTest` (58). Las 38 tablas coinciden con 02 y con el contrato, salvo m3 y m6                                                                       |
| `TV2-005`: rollback y backup ensayados                  | **Verificado en local**     | `MigrationTest`: migración fallida sin rastro, y copia y restauración. Usa el mismo formato que Coolify (`pg_dump --format=custom`, sin quitar permisos) |
| `TV2-006`: entorno reproducible                         | **Verificado** (local y CI) | Imágenes por digest, wrapper con checksum, Enforcer                                                                                                      |
| `TV2-006`: migraciones controladas                      | **Verificado**              | Paso previo con otro usuario; la API no migra (`apiNeverMigrates`)                                                                                       |
| `TV2-006`: secretos controlados                         | **Parcial**                 | M2 y m8                                                                                                                                                  |
| DoD: health y CI pasan                                  | **Verificado**              | Ejecución citada                                                                                                                                         |
| DoD: logs sin PII                                       | **Parcial**                 | La API, sí. PostgreSQL y `migrate`, no: M1                                                                                                               |
| Despliegue real en Coolify                              | **Sin hacer**               | El runbook lo declara (línea 4)                                                                                                                          |

**Guardarraíles:** los dos hashes de `legacy/` son correctos y el rango no toca `legacy/`.

## 3. Hallazgos

### Bloqueantes

Ninguno.

### Mayores

**M1. Los datos personales pueden acabar en los logs de PostgreSQL y de `migrate`.**

- **Dónde:** `api/docker-compose.yml:13`, `docs/runbooks/deploy-api.md:25`, `api/src/main/resources/migration.yml:5`. La protección actual está solo en `application.yml:37-39`.
- **Qué pasa:** `logServerErrorDetail: false` solo recorta lo que recibe la API. Por defecto, el **servidor** escribe en su log `DETAIL: Failing row contains (…)` cuando se incumple un `CHECK`.
- **Consecuencia:** un fallo en `member_personal_data` dejaría documento, teléfono y fecha de nacimiento en el log del contenedor. Contradice [04, §5] y la DoD. `LogPrivacyTest` y `PersistenceTest` solo miran la salida de la API.
- **El mismo hueco en `migrate`:** Flyway usa su propia URL, sin esa propiedad. El informe local de `MigrationTest` muestra que el mensaje de PostgreSQL sale en el campo `message` («Failed to execute script… Message: ERROR…»). Una migración de datos que falle podría escribir la fila.
- **Corrección, ahora:**
  1. `log_error_verbosity=terse` en Compose, en el paso 4 del runbook y en 06 §3.
  2. `logServerErrorDetail=false` también en la conexión de Flyway.
  3. Una prueba que provoque un `CHECK` con PII ficticia y lea el log del contenedor PostgreSQL.

**M2. En Coolify, el contenedor `api` recibiría la contraseña de `traveler_migrator`.**

- **Dónde:** `deploy/coolify/docker-compose.api.yml:28-32`, frente a `api/README.md:59` («la API no debe recibirla»).
- **Qué pasa:** el Compose separa bien las variables, pero Coolify añade su `.env`, con todas las del recurso, a **cada** servicio (`bootstrap/helpers/parsers.php:2591-2593` en `v4.7.13`).
- **Consecuencia:** quien comprometa la API podría cambiar el esquema y borrar la auditoría. Se pierden la separación de usuarios (`T-11`) y la auditoría de solo altas (`T-22`). La CI no lo detecta, porque usa Compose sin Coolify.
- **Corrección, ahora. Dos opciones:**
  - En el `ENTRYPOINT`, hacer `unset TRAVELER_DB_MIGRATOR_PASSWORD` antes de `exec java` si el comando no es `migrate`. La variable sigue en la configuración del contenedor, pero no en el entorno de Java.
  - En `environment` del servicio `api`, un valor literal **no vacío**, que tiene prioridad sobre `env_file`.
- **No sirve una cadena vacía:** Coolify la sustituye por el valor guardado.
- **Comprobación:** añadir al runbook una mirada al entorno del proceso en el primer despliegue.

### Menores

**m1. `TripLock` está asignado a un módulo que no puede implementarlo.**

- **Dónde:** `01-modulos-y-ownership.md:30` lo pone en `platform`; la tabla `trip` es de `trips` (`ArchitectureTest.java:51`).
- **Consecuencia:** `tablesOnlyByTheirOwner` rechazaría ese adaptador. Tampoco puede `access` depender de `trips`, porque sería un ciclo.
- **Corrección, ahora y solo en el documento:** puerto en `shared/application`, adaptador en `trips/infrastructure/persistence` y conexión en `bootstrap`.

**m2. ArchUnit no cubre todo lo que promete.** Las reglas no pasan en vacío: cada una se prueba contra clases que la incumplen. Pero quedan huecos en `ArchitectureRules.java`:

- **Líneas 76-81:** solo vigila `org.jooq` y las clases generadas. `spring-jdbc` va en el JAR, así que un controlador podría usar `JdbcClient` sin que falle nada. El SQL escrito como texto también esquiva el dueño de la tabla.
- **Líneas 44-51:** no detecta `System.getProperty(clave, valorPorDefecto)`.
- **Líneas 64-68:** un controlador puede inyectar un puerto de repositorio de `application` (BR-5).
- **Líneas 143-154:** un módulo puede usar cualquier clase del `application` de otro, no solo su API pública (BR-3). El sentido de las dependencias de 01 §2 no se comprueba, solo los ciclos.
- **BR-6** no tiene prueba, y es correcto: aún no hay casos de uso.
- **Corrección:** ahora, prohibir `org.springframework.jdbc`, `java.sql` y `javax.sql` fuera de `infrastructure/persistence` y `bootstrap`, y cubrir `getProperty`. En la primera historia de S10, una convención para los puertos de salida y la prueba de BR-6.

**m3. Faltan dos reglas de dinero en `finance`.**

- **Dónde:** `V6__finanzas.sql:12-13` y `58-59`.
- **Qué pasa:** `payment` no exige `rate_from = amount_currency`, aunque el dominio de la Beta sí (`PAYMENT_RATE_MISMATCH` en `payment.ts`). `fund_contribution` no exige eso ni `rate_to = 'EUR'`. `booking_item` sí tiene la primera (`V5:75`).
- **Consecuencia:** un error del servidor o de la subida única podría guardar una tasa de otra moneda y alterar saldos sin aviso.
- **Corrección, ahora:** una `V9` con los `CHECK`, mientras no hay datos, y su línea en 02 §7.

**m4. Tres pasos del runbook fallarían o confundirían.** Corregir ahora:

- **Comprobar `/api/v1/me` (línea 54).** En un navegador con la PWA instalada, el service worker devuelve la web, porque `app/ngsw-config.json` no excluye `/api`. Parecería un fallo del proxy. Hay que usar `curl -i`.
- **Volver atrás con «el SHA del commit anterior» (línea 60).** Puede no existir esa imagen: solo se publica cuando cambian ciertas rutas (`api.yml:9-15`). Debe decir «el último SHA publicado en GHCR».
- **`production` con etiqueta móvil** (`env.api.example:4-7`). Fusionar en `main` ya publica `:production`, y con `pull_policy: always` cualquier redespliegue, por ejemplo al cambiar una variable, instalaría la versión nueva y migraría sin copia previa. Va contra `D-118`. En `production`, `TRAVELER_API_TAG` debería ser siempre un SHA.

**m5. La retención de logs de 14 días no está configurada.**

- **Dónde:** 04 §4 (línea 59) y §5 (línea 118); no aparece en el runbook ni en Compose.
- **Qué pasa:** el instalador de Coolify rota por tamaño (3 archivos de 10 MB), no por tiempo. Tampoco se explica cómo revisar el log del proxy.
- **Corrección:** decidirlo y documentarlo antes de abrir a usuarios (`TV2-018`).

**m6. `file_object` no cubre todo el flujo de archivos.**

- **Dónde:** `V2__viajes.sql:42-58`.
- **Qué pasa:** [05, §3] exige una clave temporal y otra definitiva, pero solo hay `object_key`. Además, un archivo puede quedar `ready` sin `sha256`, que la restauración necesita ([06, §5]).
- **Corrección, en `TV2-016`:** una columna nueva y ampliar el `CHECK`. Se puede añadir sin romper nada.

**m7. Documentos que afirman algo que no existe.** Corregir ahora:

- `09:509`: «La CI compara el YAML con el de `main`». Ningún workflow lo hace.
- `01:133`: «S09 mide cuánto tarda en Garage». No se ha medido, y `D-120` lo lleva a `TV2-016`.
- `backend/README.md:78-84`: faltan `D-118` a `D-121`.

**m8. Rotación de secretos ausente en `6d77b37`.** El cambio sin confirmar que vi la cubre bien: usa `\password` y explica que `01-roles.sh` solo se ejecuta al crear la base de datos. Basta con incluirlo en el cierre.

## 4. Qué hace falta para S10

No son defectos de S09. Por orden:

1. **Antes de publicar el login:** `navigationUrls` con `!/api/**` en `app/ngsw-config.json`. Debe salir en una versión **anterior**, porque las PWA instaladas tardan en actualizarse (07 §7). Conviene un PR pequeño ya.
2. **`TV2-007`:** fijar cómo se tratan las cabeceras del proxy (`server.forward-headers-strategy` no está definido). Afecta a los límites por IP y a las URL absolutas del login.
3. **`TV2-007`:** cómo llegan los errores del dominio a `problem+json`. Falta una excepción o un resultado común. `ProblemWriter` no admite `aggregate` ni `blockingTrips`, y BR-3 impide que `identity` lo use directamente: habrá que conectarlo en `bootstrap`.
4. **Con el primer `TripLock`:** `lock_timeout` y `statement_timeout`. Con 10 conexiones y `FOR UPDATE`, una transacción atascada puede dejar sin base de datos a las demás.
5. **Validación de textos:**
   - `@Size` cuenta unidades UTF-16, y el contrato y PostgreSQL, caracteres Unicode: rechazaría títulos válidos con emojis.
   - Un `\u0000` en el JSON lo rechaza PostgreSQL y acabaría en `500`.
6. **Decisiones del PO:** `P-18` antes de `TV2-010` y `P-6` antes de `TV2-011`.
7. **Comprobaciones de Logto** de 07 §9, sobre todo el bloqueo por intentos y `auth_time`.

## 5. Mejoras opcionales

- **Una red de Docker por entorno en Coolify.** Si los tres usan el mismo destino, la API de `development` alcanza por red el PostgreSQL de `production`, aunque no tenga su contraseña. Es más barato decidirlo antes de crear los recursos.
- **Escaneo programado de la imagen publicada,** por ejemplo semanal. Hoy solo se revisa al cambiar `api/`.
- **Ampliar el control de PII de `ci.yml:57` a `api/src/test`** cuando S10 añada fixtures.

## 6. Qué no pude verificar

- Nada en el VPS ni en un Coolify real: versión instalada, ruta `/api`, red, memoria y corte durante un despliegue. **M2 se basa en el código de `v4.7.13`:** confirma tu versión.
- M1 se apoya en el comportamiento por defecto de PostgreSQL. No lancé contenedores, así que no lo reproduje.
- No ejecuté Maven ni Docker. Los resultados son de la CI y de los informes locales que ya existían.
- No comprobé la protección de ramas: la API de GitHub responde que el plan actual no la ofrece en repositorios privados. Solo la cubren los hooks locales.

## 7. Orden propuesto

1. **En este cierre:** M1, M2, m1, m3, m4, m7, m8 y la parte inmediata de m2.
2. **Al empezar S10:** el resto de m2 y la sección 4.
3. **`TV2-016`:** m6. **`TV2-018`:** m5.

Ninguna corrección reabre `D-117` a `D-121`. La `V9` de m3 lleva al esquema una regla que la Beta ya aplica a los pagos y la extiende a los aportes. Conviene anotarla en 02, pero no necesita un ADR.
