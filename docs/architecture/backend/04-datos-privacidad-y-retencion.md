# Backend V1: clasificación de datos, PII, retención y logs

> **Aceptado** por el PO el 22-dic-2026 con ADR-010 (`TV2-001`, `D-95`). Revisado en el cierre de S08 (`D-111` a `D-116`). `P-10` se cerró en S12 (`D-181`). Extiende [ADR-007](../decisions/ADR-007-privacidad-minimizacion-pii.md) al servidor.
> Es un diseño técnico, no un dictamen jurídico. Los plazos y textos legales necesitan validación antes de abrir la V1 a usuarios.

## 1. Qué cambia respecto a la Beta

En la Beta los datos no salen del dispositivo. Con cuentas, Serbaros guarda datos personales, **también de personas que no se han registrado**: el integrante cuyo documento anota otra persona. Eso obliga a minimizar, a limitar quién los ve y a poder borrarlos.

## 2. Clasificación

| Nivel             | Datos                                                                                      | Quién los ve                                                                                              | Protección                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **N3 · Sensible** | `member_personal_data`: documento, nacimiento, teléfono, correo, ciudad y país             | `owner`, y cada persona su propia ficha                                                                   | Tabla y recurso aparte; nunca en listados, réplica offline, logs ni caché         |
| **N3 · Sensible** | Recibos y fotos (pueden mostrar tarjetas, direcciones o caras)                             | Miembros del viaje                                                                                        | Bucket privado; URL firmada corta                                                 |
| **N3 · Sensible** | Tokens de invitación y de sesión, claves de servicio                                       | Nadie                                                                                                     | Solo el hash, o en los secretos de Coolify                                        |
| **N2 · Personal** | Localizadores (`code`)                                                                     | Miembros del viaje                                                                                        | Nunca en logs. Un localizador y un apellido pueden bastar para gestionar un vuelo |
| **N2 · Personal** | Nombres de integrantes, gastos, pagos, saldos, itinerario, notas, reseñas y bitácora       | Miembros del viaje                                                                                        | Solo por membresía                                                                |
| **N2 · Personal** | `issuer` + `subject`, correo de la cuenta (ADR-026), nombre visible, membresías, auditoría | La propia persona; el nombre, los demás miembros; el correo, un `owner` mientras hay un vínculo pendiente | Mínimo necesario                                                                  |
| **N1 · Interno**  | Métricas y configuración sin secretos                                                      | Operación                                                                                                 | —                                                                                 |
| **N0 · Público**  | Catálogos, tasas de referencia y resultados de Nominatim                                   | Cualquiera                                                                                                | Atribución de OpenStreetMap                                                       |

**Dos matices que conviene conocer:**

- **El origen puede revelar la ciudad.** `city` es PII, pero el integrante que «vive en» un origen del viaje enseña una ciudad a todos los miembros. Es necesario para las rutas y se mantiene.
- **Los textos libres son incontrolables.** Alguien puede escribir un número de pasaporte en una nota. La interfaz lo desaconseja, y por eso las notas se tratan siempre como N2.

## 3. Reglas de protección de la PII

1. Todos los campos son opcionales salvo que el viaje los pida (RN-11). Por defecto, ninguno es obligatorio.
2. La API nunca incluye PII en la respuesta del viaje ni de sus integrantes. Se pide ficha a ficha. No hay listado de fichas ni parámetro para incluirlas.
3. Un `editor` o `viewer` que pide la ficha de otra persona recibe `403`, sin decir si tiene datos.
4. Cada lectura de la ficha de **otra** persona queda en la auditoría: quién, cuándo y de quién. Nunca el contenido.
5. Las respuestas con N3 llevan `Cache-Control: no-store`, y el service worker no las guarda.
6. La baja de un integrante (`D-16`) conserva su historial y sus saldos, pero **no hay razón para conservar su PII**. La app ofrece borrar la ficha al darlo de baja.
7. Los entornos `development` y `staging` usan solo datos sintéticos. Nunca se restaura en ellos una copia de `production`.

### Cifrado

- **En tránsito:** HTTPS hasta el proxy de Coolify. La API, PostgreSQL y Garage hablan por la red interna de Docker. La base de datos no se publica.
- **En los backups:** cifrados antes de salir del VPS. La clave se guarda fuera de él.
- **En reposo en el VPS:** depende del disco del proveedor, por confirmar. No se debe contar con el cifrado de Garage: su documentación dice en un sitio que lo soporta y en otro que no lo implementa.
- **Cifrado del campo `document`** desde la aplicación: protegería ante el robo de un dump, pero obliga a custodiar y rotar una clave. **No se incluye en la `1.0.0`** (`D-114`), con una condición: que los backups vayan cifrados.

## 4. Retención y borrado

Plazos aprobados por el PO (`D-111`). Las filas caducadas las borra cada día `purge_expired()` (`V12`, `TV2-018`), que llama el servicio de copias; las sesiones y los intentos de acceso, también cuando alguien entra. Los plazos están dentro de la función: quien la llama no puede cambiarlos (`D-186`). De los archivos se ocupa la API.

| Dato                                      | Se conserva                                                                                                                                        | Al terminar                                                                                                                                |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Viaje y todo su contenido                 | Mientras exista                                                                                                                                    | Un `owner` lo borra: cascada física inmediata                                                                                              |
| PII de un integrante                      | Mientras exista el viaje o hasta que se borre la ficha                                                                                             | Físico                                                                                                                                     |
| Archivos de un viaje o entidad borrados   | 7 días en `file_deletion`                                                                                                                          | Un proceso borra el objeto y reintenta si falla                                                                                            |
| Archivos `pending` sin verificar          | 24 h; 7 días si son de una subida única                                                                                                            | Se borran. Antes, en la misma transacción, se quitan la referencia y `receipt_name` ([02, §8](02-modelo-relacional.md#8-agenda-y-soporte)) |
| Archivos `ready` sin enlazar              | 24 h desde que se verifican (`D-115`)                                                                                                              | Se borran                                                                                                                                  |
| Invitación                                | Válida 7 días; la fila se conserva 30 días más                                                                                                     | Se borra                                                                                                                                   |
| Bitácora del viaje                        | Las 50 últimas (RN-10)                                                                                                                             | Se recorta al escribir                                                                                                                     |
| Auditoría de seguridad                    | 12 meses                                                                                                                                           | Se borra                                                                                                                                   |
| Logs técnicos                             | 14 días                                                                                                                                            | Rotación                                                                                                                                   |
| Claves de idempotencia                    | 24 h                                                                                                                                               | Purga periódica                                                                                                                            |
| Sesiones, también las revocadas (ADR-026) | Hasta su caducidad: 30 días sin uso, 90 como máximo (`D-98`). Al borrar la cuenta queda solo una marca sin datos de la persona (`revoked_session`) | Purga periódica                                                                                                                            |
| Intentos de acceso (ADR-026)              | 10 minutos                                                                                                                                         | Purga periódica                                                                                                                            |
| Identidad pendiente de borrar (ADR-026)   | Hasta que el proveedor confirma                                                                                                                    | Se borra la fila                                                                                                                           |
| Registro de borrados (`removal_log`)      | 35 días, dentro y fuera del VPS                                                                                                                    | Purga periódica, **si ya se envió** (`D-187`). Supera los 28 días de los backups                                                           |
| Caché de Nominatim                        | 30 días, como en la app                                                                                                                            | Purga periódica                                                                                                                            |
| Backups                                   | 28 días                                                                                                                                            | Rotación. **Un dato borrado sobrevive hasta 28 días en ellos**                                                                             |

No hay papelera: tras borrar un viaje solo queda el backup. La app exige escribir el título para confirmar y ofrece antes un respaldo.

### Borrar la cuenta

1. Se eliminan `user_account` y lo que depende de ella. La tabla siguiente detalla cada columna.
2. En los viajes de otros, su integrante sigue ahí con sus gastos: son datos del grupo. Su ficha de PII se borra.
3. Si era el único `owner` de un viaje, debe nombrar antes a otro si quedan más miembros. Si está solo, el viaje se borra con la cuenta, con aviso (`D-93`).
4. La auditoría conserva el `uuid` de la cuenta, ya sin relación con una persona, hasta que caduca.
5. Se pide al proveedor OIDC que borre la identidad, con reintentos ([07, §6](07-identidad-y-sesiones.md#6-borrar-la-cuenta)) (ADR-026).

**Qué pasa con cada columna de usuario (`D-115`).** En este orden, dentro de la misma transacción:

| Columna                                                                                | Al borrar la cuenta                                                                          |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `trip_invitation.created_by` (pendientes)                                              | Primero se **revocan** esas invitaciones; después pasa a nulo                                |
| `auth_session.user_id`                                                                 | Se borra la fila. Antes, cada sesión sin caducar deja su marca en `revoked_session`          |
| `login_attempt.reauth_session_id`                                                      | Se borra la fila, en cascada desde la sesión                                                 |
| `trip_membership.user_id`, `trip_user_state.user_id`, `user_seen_notification.user_id` | Se borra la fila                                                                             |
| `idempotency_key.user_id`                                                              | Se borra la fila                                                                             |
| `trip_import.user_id`                                                                  | Se borra la fila: es parte de la clave. Los adjuntos pendientes se purgan en su plazo        |
| `created_by` y `updated_by` de todas las raíces y de `fund_contribution`               | A nulo. Un pago o aporte sin autor solo lo borra un `owner` ([08](08-matriz-de-permisos.md)) |
| `trip_invitation.accepted_by`, `file_object.uploaded_by`, `activity_log.actor_user_id` | A nulo                                                                                       |
| `security_audit_event.actor_user_id`                                                   | Se conserva hasta que caduca (punto 4). No tiene clave foránea                               |
| `removal_log.user_id`                                                                  | Se conserva 35 días: es lo que permite repetir el borrado tras un restore                    |
| `identity_deletion` (`issuer`, `subject`)                                              | Se conserva hasta que Logto confirma el borrado                                              |

La ficha de PII no se busca por una columna de usuario, sino por `trip_membership.member_id`: se borra antes que la membresía.

**Un restore puede resucitar datos borrados.** Las cuentas, viajes y fichas borradas se registran por id en `removal_log` ([02, §8](02-modelo-relacional.md#8-agenda-y-soporte)), que se envía **fuera del VPS con cada borrado**, y se vuelven a borrar después de cada restauración ([06, §5](06-despliegue-backup-y-auditoria.md#5-restauración)). La lista incluye también los **accesos reducidos** (ADR-026): expulsiones, salidas voluntarias, bajadas de rol y desvinculaciones. Si no, alguien expulsado, o un antiguo `owner`, volvería a ver la PII.

### Derechos de las personas

| Petición                                                        | Cómo se atiende en la `1.0.0`                                                                  |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Acceso y portabilidad                                           | Respaldo desde la app, con lo que su rol le permite ver                                        |
| Rectificación                                                   | Edita su ficha si está vinculada, o lo pide a un `owner`                                       |
| Supresión, con cuenta                                           | Borrar su ficha en un viaje (`D-110`) o la cuenta entera                                       |
| Supresión, **sin cuenta** (integrante anotado por otra persona) | Contacto con Serbaros. Procedimiento manual documentado, porque hay que verificar la identidad |

## 5. Logs

| Se registra                                                          | No se registra nunca                                                                 |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `correlationId`, método, **plantilla** de la ruta, código y duración | Cuerpos de petición o respuesta                                                      |
| `userId` y `tripId` (`uuid`)                                         | URL completa y parámetros: llevarían la búsqueda, el token de invitación o una firma |
| Código de error del dominio                                          | Cabeceras `Authorization` y `Cookie`                                                 |
| Tamaño y tipo de un archivo                                          | Nombre original del archivo                                                          |

- El logger funciona con una **lista de campos permitidos**. Lo que no está en ella no se escribe.
- Los errores de jOOQ, de PostgreSQL y de validación pueden incluir los valores recibidos: se traducen a un código antes de registrarlos. El log de consultas de jOOQ, que puede escribir los parámetros, queda desactivado fuera del equipo local.
- **PostgreSQL tiene su propio log**, y por defecto escribe la fila rechazada y la sentencia. `01-roles.sh` lo desactiva para los dos usuarios de Traveler. Con el usuario administrador sigue activo: no se usa para tocar datos de viajes.
- **El proxy, la web y Garage** podrían guardar URL e IP. El proxy y la web no registran peticiones; Garage, solo sus propios sucesos: por defecto escribía la URL entera, con la firma.
- El `userId` solo se escribe en los `403` y `404`, y en su alerta ([06, §7](06-despliegue-backup-y-auditoria.md#7-observabilidad-mínima)).
- **Los 14 días** los cumple `journald`, porque Docker no borra por fecha (`D-188`): [cómo se configura](../../runbooks/deploy-api.md#7-registros-de-14-días-una-vez-por-servidor).
- La IP se usa para limitar peticiones y no se copia a la auditoría.
- `TV2-004` incluye un test que envía PII sintética y comprueba que no aparece en los logs.

## 6. Terceros

| Tercero                                      | Recibe                                                                               | Condición                                                                                                                                                                |
| -------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Proveedor del VPS                            | Todo, como alojamiento                                                               | Servidor en España. Falta confirmar el contrato de tratamiento de datos                                                                                                  |
| Proveedor OIDC: Logto (ADR-026)              | Correo, IP y registros de acceso. El hash de la contraseña, cuando se active esa vía | Datos en Países Bajos; DPA aceptado con el uso. Subencargados que nombra el DPA: Microsoft Azure y Cloudflare. La lista completa de su Trust Center no se pudo consultar |
| Google, solo si la persona lo elige (`D-96`) | Que esa persona entra en Traveler, y cuándo                                          | Citarlo en la política de privacidad. Traveler no recibe nada más que la identidad y el correo                                                                           |
| Google Drive, destino del backup (`D-181`)   | Backup ya cifrado, también los nombres                                               | No tiene la clave                                                                                                                                                        |
| Nominatim (OSMF)                             | El texto buscado y la IP del servidor                                                | Sin identificar a la persona. Mejora respecto a la Beta, que envía la IP del usuario                                                                                     |

## 7. Antes de abrir la V1 a usuarios

- Política de privacidad y condiciones, con la PII de terceros explicada.
- Aviso al escribir datos de otra persona: quién los verá y que hace falta su permiso.
- Registro de actividades de tratamiento. El procedimiento ante una brecha ya está en [incidents.md](../../runbooks/incidents.md#datos-personales-expuestos).
- Decidir la edad mínima. En un viaje familiar puede haber fechas de nacimiento de menores.
