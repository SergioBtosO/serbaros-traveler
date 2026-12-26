# Segunda opinión independiente: cierre de S10

> Informe del subagente `second-reviewer` (solo lectura), archivado sin cambios de contenido, salvo la ruta local de su simulación, que se ha quitado. Respuesta: [s10-cierre-resolucion.md](s10-cierre-resolucion.md).

**Revisor:** subagente `second-reviewer`, solo lectura · **Fecha:** 25-dic-2026
**Rama y commit:** `chore/S10-cierre` = `origin/development` en `3d6bf53` · **Rango:** `ccb99fa..3d6bf53` (PR #128 a #139)

## 1. Veredicto

**Listo con observaciones.** 0 bloqueantes, 2 mayores y 6 menores.

- **Permisos de la API:** no he encontrado ningún acceso indebido entre viajes o cuentas.
- **Los dos mayores están en `app/`** y afectan a gastos: uno puede duplicarlos y el otro puede pisar el cambio de otra persona. Los reproduje con el código real de la app contra un servidor simulado.
- **Cuándo:** corregiría `M1` y `M2` antes de empezar S11, que trata de idempotencia y conflictos, y antes de que dos personas compartan un viaje real. No impiden desplegar `development`.

## 2. Alcance

| Nivel            | Qué                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Leído entero** | **`api/`:** `identity`, `access`, `tripimport`, `finance`, `bookings`, `platform` (salvo logging), `shared` y `activity`.<br>**`app/`:** sesión de la cuenta, `AccountApi`, `TravelerApi`, enrutado por viaje, copia sin conexión, casos de uso y adaptadores de la subida, invitación recibida, adaptadores HTTP de viajes, finanzas y reservas.<br>**Documentos:** `AGENTS.md`, 07, 08, decisiones de S10, informe y revisión de S09, runbook de la API |
| **En parte**     | **`api/`:** `trips`, `agenda`, `planning`, reglas ArchUnit, `TripPermissionsTest`, migraciones.<br>**`app/`:** adaptador de agenda, pantallas de reservas y subida.<br>**Documentos:** 01, 03, 04, 06, 09, README de backend, ADR-026, `ci.yml`, `api.yml`, archivos de Coolify.<br>**OpenAPI:** solo la lista de operaciones, comparada con los controladores                                                                                            |
| **No leído**     | ADR-010, ADR-027, 02 y 05 (salvo búsquedas), `files`, `audit`, casi toda la configuración de `bootstrap`, adaptador HTTP de `planning`, la mayoría de pantallas y pruebas, esquemas del YAML campo a campo                                                                                                                                                                                                                                                |

**Pruebas:**

- No ejecuté las baterías completas, como pediste.
- El CI del PR #139 está en verde: guardarraíles, web con E2E, y API.
- El workflow de la API tras fusionar `3d6bf53` también terminó bien.
- `sha256sum -c` de `legacy/`: correcto, y sin cambios en el rango.

## 3. Historias y DoD

«Verificada» significa por lectura del código, más el CI en verde.

| ID        | Estado                         | Evidencia y observaciones                                                                                                                                   |
| --------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TV2-007` | Verificada, parcial en alcance | OIDC con `state` de un solo uso, PKCE y nonce; `returnTo` por lista cerrada; tokens guardados solo como hash. Falta borrar la cuenta (`D-123`, ya conocido) |
| `TV2-008` | Verificada                     | Capacidad exigida en cada caso de uso leído. `TripPermissionsTest` prueba cada operación construida con cada rol                                            |
| `TV2-009` | Verificada                     | Bloqueo por viaje y versión. `setTripCover` y `duplicateTrip`, aplazadas (`D-127`)                                                                          |
| `TV2-010` | Verificada                     | Céntimos enteros, `balanceRevision` y casos compartidos con la app. Recibos y fotos, aplazados (`D-129`)                                                    |
| `TV2-011` | Con observaciones              | `M1` y `M2`                                                                                                                                                 |
| `TV2-020` | Verificada                     | Sin marcas de cuenta, la app no llama a la API. `m4`                                                                                                        |
| `TV2-021` | Verificada                     | El token de invitación sale de la URL y viaja solo en el cuerpo                                                                                             |
| `TV2-022` | Verificada                     | Lista cerrada de partes, sin datos personales ni accesos. `m4`                                                                                              |
| `TV2-023` | Con observaciones              | `M1` puede dejar editable el original                                                                                                                       |
| `TV2-024` | Verificada                     | Cada parte pasa por su caso de uso y su permiso; máximo 20 viajes                                                                                           |

| DoD                                  | Estado                                                                                        |
| ------------------------------------ | --------------------------------------------------------------------------------------------- |
| Pruebas de autorización por recurso  | Cumplido: `BR-6` en ArchUnit y `TripPermissionsTest`                                          |
| Contratos OpenAPI actualizados       | Cumplido: 116 operaciones, 105 construidas. El CI regenera los tipos y compara con `main`     |
| El cliente sigue operando localmente | Cumplido por lectura: `account-session.ts`, `account-routing.ts` y `DEVICE_FEATURE_PROVIDERS` |
| Límites hexagonales                  | Cumplido en lo leído, con reglas en el CI de ambas partes                                     |

## 4. Hallazgos

### Mayores

#### M1. Tras quedarse sin respuesta, un `429` o un `401` hace olvidar el envío anterior

**Dónde:**

- `app/src/app/shared/infrastructure/http/account-api.ts:259-260`
- `app/src/app/shared/infrastructure/http/traveler-api.ts:128-131`
- `app/src/app/features/trip-upload/infrastructure/http/account-upload-gateway.ts:60`
- `app/src/app/features/trip-upload/application/upload-trip.use-cases.ts` (`execute`, llamada a `notSent`)

**Gasto duplicado (reproducido):**

1. La persona guarda un gasto. El servidor lo guarda, pero la respuesta se pierde.
2. El reintento automático recibe `429`. La app lo trata como un rechazo definitivo y borra la clave.
3. La persona vuelve a guardar. Sale con otra clave y otro id: **quedan dos gastos**.

Contradice la garantía de 09, §5 («se envía la petición original, con la misma clave»). Los pagos están protegidos en parte por `balanceRevision`, y los aportes, por la versión del fondo. Gastos y reservas no tienen esa red.

**Subida única:**

1. Con la misma secuencia, la marca `sending` desaparece (reproducido).
2. Si el viaje sí había llegado, nada lo marca después como `uploaded`, porque `settleUploads` solo mira los `sending` (`account-trips-api.ts:119`; por lectura).
3. Al salir de la cuenta, el original se puede editar, en contra de `D-94`. No se pierden datos, pero quedan dos versiones distintas.

**Corrección:**

- Si un intento anterior con la misma clave quedó sin respuesta, un `401`, un `403` de CSRF o un `429` no prueba nada: la petición no llegó al caso de uso. Hay que conservar clave, ids y marca.
- Debe cubrir el reintento automático y el manual, con una prueba de cada uno.

**Cuándo:** ahora, en el cierre, o como primera tarea de S11.

#### M2. Tras un conflicto, el segundo «Guardar» pisa el cambio de la otra persona

**Dónde:**

- `app/src/app/features/bookings/infrastructure/http/account-bookings-api.ts:153-158`
- `app/src/app/features/bookings/presentation/bookings.store.ts:257`
- `app/src/app/features/bookings/presentation/booking-item-dialog.component.ts:188-194`

**Escenario (reproducido en el adaptador; el diálogo, por lectura):**

1. Ana abre un gasto de 100 € para corregir una nota.
2. Luis cambia el importe a 120 €.
3. Ana guarda y recibe el conflicto: «Se han recargado: repite el cambio».
4. La recarga actualiza la versión conocida, pero **el diálogo sigue con los valores antiguos**.
5. Ana guarda otra vez. Se acepta y el importe vuelve a 100 €, sin que nadie lo vea.

Hay un aviso, pero no dice qué cambió ni que repetir lo borra. Es «gana el último» sobre un gasto, que `AGENTS.md` prohíbe sin aprobación. No encontré ninguna relectura que lo provoque sin aviso previo.

**Mismo patrón, solo por lectura:** la agenda (`account-agenda-api.ts:165-175`) y la ficha de integrante (`updateMember`) también usan la última versión leída, no la del formulario. No comprobé sus pantallas.

**Corrección:**

- El formulario envía la versión con la que se abrió, como ya hace `updateDefinition` con `expectedVersion`.
- Tras el conflicto, muestra los datos nuevos o pide confirmar qué se sustituye.

**Cuándo:** ahora para gastos y reservas. Agenda e integrantes pueden ir con `TV2-014`.

### Menores

#### m1. `lock_timeout` y `statement_timeout` siguen sin existir (confirmado)

- **Origen:** S09 los asignó a S10, «con el primer `TripLock`» (`docs/agent-work/S09-informe.md:62`). No aparecen en código, configuración ni migraciones. `api/src/main/resources/application.yml:35-36` solo limita las conexiones.
- **Escenario:** una transacción atascada en un viaje deja esperando sin límite las demás operaciones de ese viaje. Con 10 esperando se agotan las conexiones y toda la API responde `503`.
- **Corrección:** fijar ambos límites y comprobar que se traducen a `503`. `ProblemExceptionHandler` solo convierte dos excepciones; sospecho que esta saldría como `500`.
- **Cuándo:** antes de abrir a usuarios.

#### m2. La retención aprobada en `D-111` no tiene quien la ejecute (confirmado)

- **Dónde:** `docs/architecture/backend/04-datos-privacidad-y-retencion.md`, §4.
- **Qué falta:** solo se purgan sesiones e intentos de acceso, al entrar alguien. Nada borra invitaciones caducadas, auditoría de más de 12 meses ni `removal_log`. Una clave de idempotencia caducada solo se borra si se repite.
- **Dueño:** no encontré historia asignada. `TV2-018` habla de backups, métricas, logs y alertas.
- **Corrección:** añadirlo a `TV2-018` o `TV2-017`. **Cuándo:** S12.

#### m3. El control de datos personales del CI no mira `api/src/test` (confirmado)

- **Dónde:** `.github/workflows/ci.yml:57`. Tampoco cubre `app/e2e`.
- **Estado actual:** busqué correos y DNI en `api/src/test`, y correos en `app/src` y `app/e2e`. No vi datos de terceros: los correos fuera de los dominios de ejemplo son el de contacto de Serbaros y un texto de muestra.
- **Corrección:** ampliar la lista de rutas. **Cuándo:** ahora.

#### m4. Si entra otra cuenta sin que la anterior cierre sesión, su copia se queda hasta 30 días (por lectura)

- **Dónde:** `app/src/app/features/profile/application/account-session.ts:216` y `adopt()`.
- **Escenario:** a Ana le caduca la sesión y Luis entra en el mismo navegador. La app no le enseña los viajes de Ana, pero siguen en IndexedDB, con localizadores y saldos. `purge` solo borra copias con más de 30 días sin contacto.
- **Documentos:** `D-92` solo habla de cerrar sesión, y 09, §5 se puede leer como que se borra al abrir la app.
- **Corrección:** borrar las copias de otras cuentas al entrar una distinta, o que el PO acepte el plazo y se aclare 09. **Cuándo:** antes de abrir a usuarios.

#### m5. `searchPlaces` no tiene historia (confirmado)

- **Origen:** `D-87` lo incluye en la `1.0.0` y está en el contrato, pero no hay controlador. No aparece en las decisiones de S10 ni en el backlog.
- **Efecto:** la búsqueda de lugares sigue yendo directa a Nominatim, también con cuenta. La tabla de 09, §5 dice lo contrario.
- **Corrección:** crear la historia o aplazarla por decisión del PO.

#### m6. Documentos sin actualizar (confirmado)

- `docs/architecture/backend/README.md`: la tabla de decisiones termina en `D-144`; faltan `D-145` a `D-152`.
- `AGENTS.md`: dice que «el resto de endpoints llega en S10». Quedan 11 sin construir:
  - Archivos y duplicar, de `TV2-016`: `setTripCover`, `duplicateTrip`, `setBookingItemReceipt`, `setExperiencePhoto`, `removeExperiencePhoto`, `requestUpload`, `verifyUpload` y `getFileDownloadUrl`.
  - Sin historia: `deleteMe`, `getAccountDeletionImpact` y `searchPlaces`.
- El backlog `.xlsx` no incluye `TV2-020` a `TV2-024`, que solo constan en las decisiones.

## 5. Pendientes de S09

| Pendiente                                       | Estado                                                     |
| ----------------------------------------------- | ---------------------------------------------------------- |
| Service worker y `/api`                         | **Cerrado** en `app/ngsw-config.json`                      |
| Cabeceras del proxy y errores en `problem+json` | **Cerrado** en código; falta verlo detrás de Coolify       |
| Emojis y `\u0000`                               | **Cerrado** (`shared/presentation/Text.java`)              |
| `BR-6` y límites finos de `BR-3` y `BR-5`       | **Cerrado**, con clases de prueba que incumplen cada regla |
| `P-18` y `P-6`                                  | **Cerrados** (`D-128`, `D-143`)                            |
| `lock_timeout` y `statement_timeout`            | **Abierto** (`m1`)                                         |
| Control de datos personales en `api/src/test`   | **Abierto** (`m3`)                                         |
| Coolify, memoria del VPS y bloqueo de Logto     | **Abiertos**, dependen del PO                              |
| Clave temporal de archivos; logs de 14 días     | Aplazados a `TV2-016` y `TV2-018`                          |

## 6. Mejoras opcionales

| Mejora                                                                                   | Coste | Beneficio                                   | ¿PO o ADR?          |
| ---------------------------------------------------------------------------------------- | ----- | ------------------------------------------- | ------------------- |
| Prueba común que simule «guardado sin respuesta, luego `429` o `401`» en todas las altas | Bajo  | Evita que `M1` vuelva; sirve para `TV2-015` | No                  |
| Enseñar en el conflicto qué valor cambió y a cuál                                        | Medio | Adelanta parte de `TV2-014`                 | PO, por la pantalla |
| Que el CI falle si una operación del contrato no tiene controlador ni historia           | Bajo  | Evita casos como `searchPlaces`             | No                  |

## 7. Qué falta

**Antes de S11**

- `M1` y `M2`: S11 exige que «duplicados no dupliquen efectos» y prohíbe «gana el último» en gastos.
- Corregir `m3` y `m6`, que son pequeños.
- Decidir dueño para `m5` y para `deleteMe`.

**Antes de desplegar `development` en Coolify**

- Nada del código lo impide. Falta seguir el runbook, que avisa de que no se ha probado en el VPS.
- Mantener `ACCOUNT_ENABLED` apagado hasta que `/api/v1/me` responda `401` con JSON.
- Después, medir la memoria y probar con dos cuentas reales: invitación, expulsión, conflicto y subida de un viaje grande.

**Antes de abrir a usuarios reales**

- `M1`, `M2`, `m1`, `m2` y `m4`.
- Adjuntos (`TV2-016`), backups con restauración probada (`TV2-018`) y auditoría de seguridad (`TV2-019`).
- Comprobar el bloqueo por intentos de Logto. Si no actúa, ADR-026 pide cambiar de proveedor o de plan.
- Borrado de cuenta y tratamiento de cuentas huérfanas.
- Lo que pide 04, §7: política de privacidad, aviso al escribir datos de otras personas, procedimiento ante una brecha y edad mínima.

---

No he modificado nada en el repositorio.
