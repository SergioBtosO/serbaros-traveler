# Backend V1: threat model

> **Aceptado** por el PO el 22-dic-2026 con ADR-010 (`TV2-001`, `D-95`). Siguen abiertas `P-6` a `P-12` ([índice](README.md#pueden-esperar-a-s09s12)). Se revisa con `TV2-003` (identidad), tras S10 y en la auditoría de `TV2-019`.

## 1. Alcance

**Qué se protege:** la PII de los integrantes, los archivos, la integridad de gastos, pagos y fondo, las cuentas y la disponibilidad del servicio.

**De quién:**

- alguien sin cuenta;
- alguien con cuenta que prueba ids de viajes ajenos;
- **un miembro legítimo que se excede de su rol**, el caso más probable en un viaje en grupo;
- un antiguo miembro;
- quien accede a un dispositivo compartido;
- quien compromete una dependencia o el VPS.

**Fronteras de confianza:** navegador → proxy de Coolify → API → PostgreSQL y Garage. Fuera: proveedor OIDC, Nominatim y destino de los backups. Todo lo que envía el cliente se valida de nuevo.

## 2. Amenazas priorizadas

La prioridad combina probabilidad e impacto. Es una estimación. **P0:** debe estar resuelta y probada antes de la `1.0.0`. **P1:** antes de la `1.0.0` o con aceptación escrita del PO. **P2:** se vigila.

| ID     | Amenaza                                                                                 | Prioridad | Mitigación                                                                                                                                                                  | Prueba                                                                                                                                                                                                                       |
| ------ | --------------------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `T-01` | **IDOR horizontal:** leer o cambiar un viaje ajeno                                      | P0        | Autorización en cada caso de uso (`BR-6`); toda consulta lleva `trip_id`; claves compuestas; `404` a quien no es miembro                                                    | Dos usuarios, dos viajes: cada operación con ids cruzados, también mezclando `tripId` propio e id ajeno                                                                                                                      |
| `T-02` | **Escalada vertical:** un `editor` o `viewer` ejecuta algo de `owner`                   | P0        | Comandos separados; los DTO rechazan campos desconocidos; borrar la ruta de agenda exige `owner`; la tasa la pone el servidor                                               | Matriz rol × operación completa. Enviar `agendaRouteId`, `closed`, `appliedRate` o la meta en otro comando, y otros campos de `Trip` en `UpdateBudgetGoal`. Duplicar como `editor` y como `viewer`, y buscar PII en la copia |
| `T-03` | **Exposición de PII** a un miembro sin permiso, en logs, errores o caché                | P0        | Recurso aparte; nunca en listados; `no-store`; logger con lista de permitidos                                                                                               | Recorrer todas las respuestas como `editor` buscando valores centinela. Test de logs                                                                                                                                         |
| `T-04` | **Suplantar la ficha propia:** vincularse al integrante de otra persona para ver su PII | P0        | `member_id` solo lo asigna un `owner`; `travelerProfileId` no autoriza                                                                                                      | Un `editor` intenta cambiar su vínculo                                                                                                                                                                                       |
| `T-05` | **Cambio financiero perdido** por dos ediciones a la vez                                | P0        | `version` + `If-Match` obligatorio; sin él, la petición se rechaza; nunca last-write-wins                                                                                   | Dos escrituras con la misma base: una gana y la otra recibe `409`                                                                                                                                                            |
| `T-06` | **Pago duplicado:** reintento de red, o dos personas que liquidan la misma deuda        | P0        | Reintento: `Idempotency-Key`. Dos personas: `balanceRevision` + `TripLock`                                                                                                  | Las dos carreras, en paralelo contra PostgreSQL real                                                                                                                                                                         |
| `T-07` | **Robo o reutilización de sesión o tokens**                                             | P0        | Validar firma, emisor, audiencia y caducidad; vida corta; revocación. El diseño es de `TV2-003`. Sin tokens en `localStorage`, URL ni logs                                  | Token caducado, de otra audiencia, de otro emisor y revocado                                                                                                                                                                 |
| `T-08` | **La subida revela o altera un viaje ajeno** con el mismo `TripId`                      | P0        | La membresía actual se comprueba primero; `409` genérico; no une ni sobrescribe; límite de intentos                                                                         | Dos cuentas que suben el mismo viaje migrado. Quien lo subió, tras ser expulsado, repite la subida                                                                                                                           |
| `T-09` | **Archivo malicioso:** HTML o SVG disfrazado, tamaño falso, imagen enorme               | P0        | §3                                                                                                                                                                          | MIME falso, 6 MB declarados como 1, sustituir el objeto durante la verificación                                                                                                                                              |
| `T-10` | **Descarga de recibos** por quien no es miembro, o con una URL filtrada                 | P0        | Autorizar antes de firmar; URL de 60 s; bucket privado; `object_key` aleatoria                                                                                              | URL caducada, acceso sin firma, listado del bucket                                                                                                                                                                           |
| `T-11` | **Secretos expuestos** en Git, imagen Docker o logs                                     | P0        | Secretos solo en Coolify, distintos por entorno; escaneo en la CI; usuario de base de datos sin privilegios de administración                                               | Escáner y revisión de la imagen                                                                                                                                                                                              |
| `T-12` | **Enlace de invitación reenviado**                                                      | P1        | Un solo uso, 7 días, revocable, solo hash, sin rol `owner`; el `owner` ve quién entró. El token va en el fragmento de la URL (`#`), que no llega a los logs ni al `Referer` | Doble uso simultáneo, caducada y revocada                                                                                                                                                                                    |
| `T-13` | **Abuso del proxy de Nominatim:** agota el límite y OSMF bloquea la app                 | P1        | §4                                                                                                                                                                          | Ráfaga de varios usuarios: Nominatim simulado recibe como mucho 1 petición por segundo                                                                                                                                       |
| `T-14` | **Datos en el dispositivo** tras cerrar sesión o perder el acceso                       | P1        | Réplica por cuenta, sin PII, borrada al salir o al recibir `404`; caduca a los 30 días                                                                                      | Cerrar sesión e inspeccionar IndexedDB y Cache Storage                                                                                                                                                                       |
| `T-15` | **Viaje sin `owner`** o tomado por un co-`owner`                                        | P1        | `TripLock`; cambios de rol en la auditoría. **Residual:** un co-`owner` puede expulsar al creador. La app lo avisa al nombrarlo                                             | Dos `owner` que se quitan a la vez                                                                                                                                                                                           |
| `T-16` | **Agotar el servidor:** ráfagas, cuerpos enormes o viajes gigantes                      | P1        | Límite por usuario e IP, de tamaño de cuerpo, de filas por viaje y de espacio por cuenta; tiempos máximos; límites de memoria por contenedor                                | Cuerpo de 50 MB, 10.000 partidas y subidas en paralelo                                                                                                                                                                       |
| `T-17` | **Pérdida del VPS** o borrado accidental                                                | P1        | Backup externo cifrado y restore ensayado                                                                                                                                   | Restore completo en un entorno limpio                                                                                                                                                                                        |
| `T-18` | **Divergencia de reglas** entre `app/` y `api/` (`D-88`)                                | P1        | Fixtures compartidos ampliados; comparación de saldos en cada subida                                                                                                        | Mismos fixtures en las dos CI                                                                                                                                                                                                |
| `T-19` | **Inyección:** SQL, XSS almacenado, `javascript:` en un enlace, claves `__proto__`      | P1        | Consultas parametrizadas; `SafeUrl` en el servidor; Angular escapa; claves peligrosas rechazadas                                                                            | Corpus de textos hostiles en cada campo libre                                                                                                                                                                                |
| `T-20` | **CSRF**, si la sesión va en cookie                                                     | P1        | Depende de `TV2-003`: `SameSite`, comprobación de `Origin` y token                                                                                                          | Petición desde otro origen                                                                                                                                                                                                   |
| `T-21` | **Dependencia comprometida**                                                            | P1        | Lockfile, versiones fijadas, imágenes por digest y aviso de vulnerabilidades                                                                                                | CI                                                                                                                                                                                                                           |
| `T-22` | **Acción negada:** «yo no cambié las tasas»                                             | P2        | Auditoría solo de inserción. **Residual:** quien administra la base de datos puede alterarla                                                                                | El usuario de la API no puede actualizar ni borrar auditoría                                                                                                                                                                 |

`T-06`, `T-08` y `T-18` son específicas de este producto y no aparecen en una lista genérica.

## 3. Archivos

Una URL firmada deja que el navegador escriba directamente en el almacén, así que la API no ve los bytes. El flujo compensa esa falta de control:

1. El cliente pide subir un archivo: tipo, tamaño y para qué. La API comprueba permiso, tipo permitido y tope (`D-27`: 15 MB en portadas y fotos, 5 MB en recibos).
2. Crea `file_object` en `pending` y firma una escritura de 5 minutos hacia una **clave temporal**, con el tamaño y el tipo incluidos en la firma.
3. El cliente sube el archivo y avisa.
4. La API **copia primero** el objeto a una clave definitiva que nunca se ha expuesto. La clave temporal se borra.
5. Verifica **esa copia**: tamaño real, magic bytes y dimensiones (≤ 50 MP, leídas de la cabecera). Si es válida, guarda el SHA-256 y pasa a `ready`. La URL firmada solo alcanza la clave temporal, así que cambiar el objeto durante la verificación no sirve de nada.
6. Si no es válida, pasa a `rejected` y se borra. Si se corta entre los pasos 4 y 5, el archivo sigue en `pending` y la limpieza lo elimina. Si una entidad ya lo enlazaba, se quitan a la vez la referencia y `receipt_name` ([02, §8](02-modelo-relacional.md#8-agenda-y-soporte)).

Además:

- Solo un archivo `ready` se puede enlazar a una entidad o descargar. La excepción es la subida única, que enlaza archivos aún `pending` y los muestra como tales.
- Las descargas llevan el tipo verificado y `nosniff`. Los PDF se sirven como descarga.
- El almacén usa un dominio distinto del de la app, así que su bucket necesita una regla de CORS (§5).
- La app ya quita EXIF y GPS al comprimir, pero un cliente modificado puede no hacerlo. `TV2-016` decide si el servidor los elimina también, según la memoria disponible.
- No hay antivirus en la `1.0.0`. El riesgo residual es un PDF malicioso compartido entre miembros del mismo viaje.

## 4. Proxy de Nominatim

La [política de uso](https://operations.osmfoundation.org/policies/nominatim/) permite **como máximo 1 petición por segundo por aplicación, sumando a todos sus usuarios**. También obliga a guardar los resultados, a identificarse, a mostrar la atribución y a poder apagarlo sin publicar una versión nueva. Prohíbe el autocompletado y las consultas sistemáticas.

| Control            | Diseño                                                                                                          |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| Acceso             | Solo con sesión. El modo sin cuenta sigue llamando directamente (`D-87`)                                        |
| Límite global      | Una cola única en el proceso: 1 petición por segundo. Si la API llegara a tener dos réplicas, pasa a PostgreSQL |
| Límite por usuario | 10 búsquedas por minuto, para que nadie acapare la cola                                                         |
| Espera máxima      | 5 s. Después, `503` y la app usa su lista local, como ya hace                                                   |
| Caché              | 30 días; 1 día si no hubo resultados. Peticiones iguales simultáneas comparten una sola llamada                 |
| Entrada            | 2–120 caracteres. URL de destino fija: el cliente solo aporta el texto, así que no hay SSRF                     |
| Identificación     | `User-Agent` propio de Traveler, sin datos personales                                                           |
| Interruptor        | Variable de entorno en la API, además de `features.json` en la app                                              |
| Entornos           | Solo `production` llama a Nominatim. `development` y `staging` usan respuestas simuladas                        |
| Privacidad         | Ni el texto buscado ni el usuario se guardan juntos                                                             |

**Riesgo residual:** las búsquedas directas del modo sin cuenta cuentan para el mismo límite y el servidor no puede controlarlas. Hoy cada pestaña se limita a 1 por segundo, pero la suma puede superarlo. La única defensa es el interruptor. Si crece el uso, habrá que abrir el proxy al modo sin cuenta o cambiar de proveedor.

## 5. CORS y CSP

- La API acepta solo el origen de la app de su mismo entorno.
- La CSP actual (`deploy/coolify/security-headers.conf`) solo permite conectar con la propia app y con Nominatim. Habrá que añadir a `connect-src` la API, el almacén y, según `TV2-003`, el proveedor OIDC. Las imágenes se siguen leyendo como `blob:`, así que `img-src` no cambia.
- Servir la API bajo el mismo dominio, en `/api`, evitaría el CORS **de la API**, no el del almacén, y simplificaría las cookies. Lo decide `TV2-003` junto con la sesión.

### CORS del bucket

La app sube con `PUT` y lee con `fetch` (`GET`) para mostrar el archivo como `blob:`. Las dos peticiones van a otro dominio con una URL firmada. `connect-src` permite que salgan de la app, pero sin CORS en el bucket el navegador bloquea la subida y no deja leer la respuesta.

| Regla               | Valor                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| Orígenes            | Solo el de la app del **mismo entorno**, exacto, con `https://`. Nunca `*` ni `*.apps.serbaros.com`         |
| Métodos             | `PUT` y `GET`. Ni `POST`, ni `DELETE`, ni `HEAD`                                                            |
| Cabeceras           | Solo `Content-Type`, que va en la firma del `PUT`. El navegador pone `Content-Length` y no necesita permiso |
| Cabeceras expuestas | Ninguna: el tipo y el tamaño los da la API                                                                  |
| Caché del preflight | 10 minutos                                                                                                  |

- Las peticiones van sin credenciales (`credentials: 'omit'`): la firma ya está en la URL. La firma no debe exigir cabeceras `x-amz-*`, porque habría que añadirlas a la regla.
- Si `production` cambia de dominio, los dos orígenes conviven solo durante el cambio.
- **CORS no es un control de acceso.** Solo limita a otras webs en un navegador; una URL filtrada funciona igual con `curl`. Protegen el bucket privado, la firma y su caducidad (`T-10`).
- **Prueba:** `PUT` y `GET` desde la app funcionan; desde el origen de otro entorno, el navegador los bloquea.
