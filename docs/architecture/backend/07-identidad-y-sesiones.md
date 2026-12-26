# Backend V1: identidad y sesiones

> **Aceptado** por el PO el 22-dic-2026 con ADR-026 (`TV2-003`, `D-101`). Desarrolla [ADR-026](../decisions/ADR-026-identidad-sesiones-y-permisos.md). El login, las sesiones y el perfil están en `api/` desde `TV2-007`, probados con un proveedor falso y con un tenant de desarrollo (§9). Las invitaciones y los vínculos (§5), desde `TV2-008`. El borrado de cuenta (§6) llega después de los viajes.

## 1. Quién hace qué

| Pieza  | Responsabilidad                                                                                                      |
| ------ | -------------------------------------------------------------------------------------------------------------------- |
| Logto  | Comprueba la identidad por cualquiera de las vías, une las cuentas y dice quién es la persona (`issuer` + `subject`) |
| `api/` | Cliente OIDC. Crea, comprueba y revoca **su propia** sesión, y decide los permisos                                   |
| `app/` | No ve ningún token. Sabe si hay sesión porque pregunta a `/api/v1/me`                                                |

Se piden los scopes `openid` y `email`. El correo se guarda en `user_account` solo si Logto lo da por verificado (§2), y con un único fin: que el `owner` reconozca a la persona al confirmar un vínculo (§5). **No identifica ni autoriza.** El nombre visible lo escribe la persona la primera vez (RN-65), así que no demuestra quién es.

## 2. Entrar

1. La app navega a `/api/auth/login?returnTo=/viajes`.
2. La API guarda un intento de acceso (`purpose = 'login'`, `state`, `nonce`, verificador PKCE y `returnTo`) y pone una cookie temporal `__Host-traveler_login`: 10 minutos, `HttpOnly`, `SameSite=Lax`.
3. Redirige a Logto. La persona elige cómo entrar.
4. Logto vuelve a `/api/auth/callback`. La API comprueba que el `state` es el de **ese** navegador, canjea el código y valida el ID token: firma, algoritmo permitido, emisor, audiencia, caducidad y `nonce`.
5. Busca la cuenta por `issuer` + `subject`, o la crea. Guarda el correo **solo si `email_verified === true`**; si es falso, falta o no es un booleano, guarda `NULL`. Descarta los tokens de Logto.
6. Crea **siempre una sesión nueva**, borra el intento y redirige a `returnTo`.

- **El correo se sincroniza en cada acceso**, no solo en el primero: si la persona lo cambia en el proveedor, `user_account.email` toma el nuevo valor verificado, o `NULL`. Entre accesos puede estar desfasado.
- No tener correo verificado **no impide entrar**: la cuenta es `issuer` + `subject`.
- La cookie temporal es `Lax` porque la vuelta llega desde otro sitio; con `Strict` no se enviaría.
- `returnTo` solo admite rutas relativas de una lista conocida. Cualquier otra cosa lleva a «Mis viajes».
- El intento vive en el servidor y se usa una vez.
- La URI de vuelta se registra exacta en Logto, una por entorno.

### Formas de entrar

Aprobadas por etapas (`D-96`). La API no distingue la vía: recibe siempre el mismo `subject`.

| Etapa                  | Vía               | Se activa cuando                                                                            |
| ---------------------- | ----------------- | ------------------------------------------------------------------------------------------- |
| Apertura de la `1.0.0` | Código por correo | S10 confirma el bloqueo por intentos                                                        |
| Apertura de la `1.0.0` | Google            | El PO crea el cliente OAuth y la política de privacidad cita a Google                       |
| Cuando pase la prueba  | Contraseña        | Bloqueo por intentos **y** rechazo de claves filtradas confirmados. Puede ser en la `1.0.0` |
| Mobile                 | Apple             | Exista la cuenta de desarrollador (99 USD al año)                                           |

**Una cuenta por persona.** Logto une por correo verificado, con la unión automática activada:

| Situación                           | Resultado                                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Código y Google con el mismo correo | La misma cuenta                                                                                             |
| Quiere añadir una contraseña        | La crea desde su cuenta, ya identificada. Mantiene el mismo `subject`                                       |
| Google o Apple con **otro** correo  | Cuenta nueva. Para evitarlo, entra primero y vincula esa vía desde su cuenta                                |
| «Ocultar mi correo» de Apple        | Cuenta nueva: la dirección no coincide. La app avisa la primera vez: «¿Ya tienes cuenta? Entra y vincúlala» |

- **Traveler no une cuentas ya creadas.** Unirlas mezclaría membresías y permisos. Si alguien acaba con dos, invita a la buena, la nombra `owner` y borra la otra.
- No se puede quitar la última forma de entrar. No está documentado que Logto lo impida: se comprueba en S10.
- Con un correo oculto de Apple, o sin correo verificado, el `owner` no reconoce a quien entra (§5): la app se lo indica y le pide preguntar a la persona antes de confirmar.

## 3. La sesión

| Aspecto         | Diseño                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------ |
| Cookie          | `__Host-traveler_session`: `Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/`, sin `Domain` |
| Valor           | 256 bits aleatorios. En la base de datos, solo su SHA-256                                  |
| Inactividad     | 30 días (`D-98`). El último uso se actualiza como mucho una vez por hora                   |
| Duración máxima | 90 días (`D-98`). Después hay que volver a entrar                                          |
| Varias a la vez | Sí, una por dispositivo                                                                    |

OWASP pone ejemplos mucho más cortos, de minutos u horas. Se propone más porque un viaje dura semanas y volver a entrar exige conexión y acceso al correo. Lo compensan la revocación inmediata y pedir que la persona se identifique otra vez para borrar la cuenta.

**No hay refresh tokens.** La API no llama a Logto en nombre de la persona, así que no los necesita. Tampoco consume la cuota mensual de tokens del plan gratuito, salvo uno por acceso.

### CSRF

Toda petición que cambia algo debe cumplir las tres condiciones; si no, `403`:

1. `Origin` es el de la app.
2. `Sec-Fetch-Site`, si llega, es `same-origin`. No vale `same-site`: otro subdominio de `serbaros.com` también lo sería.
3. Lleva la cabecera propia `X-Traveler-Client`.

Ninguna petición `GET` cambia datos, salvo el inicio y la vuelta del login, que tienen su propia protección. **Cerrar sesión tampoco es un `GET`** (§4): un enlace o una imagen de otra página no puede cerrarla. El aviso de Logto (§4) queda fuera de la regla porque se valida por firma.

## 4. Salir y revocar

| Qué ocurre                         | Sesión en el servidor                         | Copia offline (`D-92`)                           |
| ---------------------------------- | --------------------------------------------- | ------------------------------------------------ |
| La persona cierra sesión           | Se revoca esa. Se cierra también la de Logto  | Se borra                                         |
| Cierra sesión **sin conexión**     | Pendiente: se revoca al recuperar la conexión | Se borra en el momento                           |
| «Cerrar todas las sesiones»        | Se revocan todas                              | Cada dispositivo la borra al volver a conectarse |
| Logto avisa de un cierre o bloqueo | Se revocan las afectadas                      | Igual                                            |
| La sesión **caduca**               | `401`                                         | **Se conserva bloqueada** hasta volver a entrar  |
| Expulsión de un viaje              | Sigue abierta                                 | Se borra ese viaje al recibir `404`              |
| Se borra la cuenta                 | Se revocan todas                              | Se borra                                         |

- **Caducar no es salir.** La API distingue `SESSION_EXPIRED` de `SESSION_REVOKED`. Por eso una sesión revocada se conserva hasta su fecha de caducidad. Una sesión **desconocida**, ya purgada o borrada tras un restore, se trata como caducada: la copia se bloquea, no se borra. Al borrar la cuenta se borran sus sesiones, pero queda una marca en `revoked_session` (hash del token y caducidad, sin datos de la persona): así los demás dispositivos reciben `SESSION_REVOKED` y borran su copia (`D-115`).
- **Salir sin conexión.** JavaScript no puede borrar una cookie `HttpOnly`. La app deja una marca y termina el cierre al recuperar la red (abajo).
- **Hay que cerrar también la sesión de Logto.** Si no, en un equipo compartido la siguiente persona entraría sin identificarse. La sesión de Google es de la persona y no se cierra: la app lo recuerda en equipos compartidos.
- **Si entra otra cuenta** en el mismo navegador, su copia va aparte. La de la anterior se queda bloqueada y se borra a los 30 días sin conexión, al abrir la app.
- **Aviso de Logto** (`/api/auth/backchannel-logout`): se validan firma, emisor, audiencia, tipo de evento y ausencia de `nonce`. Repetirlo no tiene efecto.

### Cerrar sesión

1. La app deja la marca **«cierre de Traveler pendiente»** y borra la copia offline.
2. Llama con `fetch` a `POST /api/auth/logout`, con `X-Traveler-Client`. El navegador añade `Origin` y `Sec-Fetch-Site: same-origin`, y se aplica la regla CSRF de §3.
3. La API revoca la sesión, borra la cookie `__Host-traveler_session` (`Max-Age=0`, con los mismos atributos) y responde `200` con `{ "logoutUrl": "…" }`. **No redirige.**
4. Con el `200`, la app cambia la marca por **«cierre de Logto pendiente»** y navega a `logoutUrl` con `state=salida`. Logto cierra su sesión y vuelve a la app con ese mismo `state`: al verlo, la app quita la marca y lo borra de la dirección. No mira la página de origen: el navegador puede ocultarla, y al volver a `http://localhost` lo hace.

| Marca              | Si se queda puesta                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Traveler pendiente | No hubo `200`: sin red, tiempo agotado o error. La app se comporta como si no hubiera sesión y repite el `POST` antes de usar la API |
| Logto pendiente    | No se volvió de Logto. En la siguiente carga, la app avisa y ofrece reintentar. **No impide volver a entrar**                        |

- La API construye `logoutUrl` con su configuración; ningún dato de la petición la cambia.
- Repetir la llamada, o hacerla sin una sesión vigente, da la misma respuesta.

## 5. Invitaciones

1. Un `owner` crea la invitación, elige `editor` o `viewer` y, si quiere, el integrante. **La app le da un enlace y él lo envía** por donde prefiera. Traveler no manda correos en la `1.0.0`.
2. El token va en el fragmento (`/invitacion#…`), que no llega a los servidores. La app lo quita de la barra de direcciones y lo guarda en `sessionStorage`, porque el login sale de la página y volvería sin él. **Nunca** va en `returnTo` ni en `state`.
3. Tras entrar, la app lo envía en el cuerpo de una petición y muestra el título del viaje, quién invita y el rol. Avisa de que los `owner` del viaje verán su correo. No se acepta nada sin confirmarlo.
4. Al aceptar se crea la membresía con el rol de la invitación y, si nombraba a un integrante libre, con esa ficha en `proposed_member_id`. El token se gasta y se borra del navegador.
5. **La ficha no se vincula todavía.** Mientras hay propuesta, el `owner` ve el **correo verificado** de quien ha entrado y confirma o rechaza el vínculo (`D-99`). El nombre no basta: un desconocido podría escribir el de la persona invitada.

**Si quien la creó deja de ser `owner`, sale del viaje o borra su cuenta, sus invitaciones pendientes se revocan** en la misma transacción (`D-115`).

Una invitación caducada, usada, revocada o inexistente da la misma respuesta. Los intentos se limitan por cuenta e IP ([09, §6](09-convenciones-api-y-transicion.md#6-límites)). Quien ya es miembro no gasta la invitación ni cambia de rol.

**En la app (`TV2-021`):** el token se borra al aceptar, al descartar la invitación, si quien la abre ya es miembro o si la API dice que no vale. Un fallo de red, de límite o de sesión no lo borra. Se quita de la dirección sustituyendo la entrada del historial, así que tampoco aparece con «Atrás». A una cuenta nueva se le pide el nombre antes de aceptar.

### Estado del vínculo

| Estado      | `member_id` | `proposed_member_id` | ¿Ve el `owner` el correo? |
| ----------- | ----------- | -------------------- | ------------------------- |
| Sin vínculo | `NULL`      | `NULL`               | No                        |
| Pendiente   | `NULL`      | Ficha propuesta      | **Sí**                    |
| Vinculado   | Ficha       | `NULL`               | No                        |

- **Confirmar** y **rechazar** cierran el estado pendiente, y la API deja de devolver el correo. Rechazar no expulsa: la persona sigue en el viaje con su rol y sin ficha. Como puede ser un desconocido, la app ofrece expulsarla a continuación, como acción aparte.
- **Vincular después a mano (`D-91`) sigue el mismo camino.** El `owner` propone una ficha para un miembro sin vínculo, ve su correo y confirma o rechaza. No hay vínculo directo ni otra forma de consultar el correo: si no, una invitación sin integrante se saltaría la comprobación.
- Excepción: un `owner` se vincula **a sí mismo** en un solo paso, sin propuesta.
- Si el correo es `NULL`, la app muestra «sin correo verificado» y pide preguntar a la persona antes de confirmar.
- La persona no ve la PII de la ficha mientras el vínculo está pendiente.
- Proponer, confirmar y rechazar quedan en la auditoría.

La comprobación cierra un hueco: con un enlace reenviado, un desconocido vería el documento de la persona invitada. `D-91` permite vincular «en la invitación o después». Esto lo **acota**: en la invitación solo se propone, y vale cuando el `owner` lo confirma.

## 6. Borrar la cuenta

1. **Consulta previa.** La app llama a `GET /api/v1/me/deletion-impact` y muestra los viajes que se borrarían con la cuenta y los que lo impiden (`D-93`, `D-109`). No borra nada ni exige identificarse otra vez.
2. La app ofrece un respaldo y pide identificarse otra vez (abajo).
3. Con `DELETE /api/v1/me`, la API comprueba la reautenticación, que nada haya cambiado desde la consulta (`impactRevision`), y busca los viajes en los que la persona es la única `owner`. Si alguno tiene más miembros, se detiene y los enumera (`D-93`).
4. En una transacción, con `TripLock` en cada viaje: borra los viajes en los que está sola, revoca las invitaciones pendientes que creó, borra sus membresías, su ficha de PII, sus sesiones (dejando la marca de revocadas) y la cuenta, y apunta la identidad en `identity_deletion`.
5. Un proceso borra el usuario en Logto y reintenta hasta lograrlo. Si ya no existe, se da por hecho.

Si alguien entra con esa identidad antes del paso 5, no se crea una cuenta nueva: se termina el borrado y se le pide volver a intentarlo.

### Identificarse otra vez

1. La app navega a `/api/auth/login?purpose=reauth&returnTo=…`. Hace falta una sesión válida. El intento guarda `purpose = 'reauth'` y `reauth_session_id`, porque la cookie de sesión es `Strict` y no llega a la vuelta.
2. La API pide a Logto una identificación nueva (`prompt=login`, `max_age=0`).
3. A la vuelta, además de lo de §2, comprueba que:
   - la identidad es **la misma cuenta** de la sesión guardada, y esa sesión sigue vigente;
   - `auth_time` no es anterior al `created_at` del intento, con un minuto de margen entre relojes.
4. Si todo se cumple, revoca la sesión anterior y crea otra con `reauthenticated_at = now()`. Si algo falla, no se crea ni se cambia ninguna sesión.

**Regla de `DELETE /api/v1/me`:** exige `reauthenticated_at >= now() - 10 minutos` en la sesión actual, con la hora del servidor. Si es `NULL` o más antigua, responde `403` con `REAUTH_REQUIRED`: no es un `401`, porque la sesión sigue siendo válida. Un acceso normal, aunque sea reciente, **no** cuenta.

## 7. Configuración

| Tema            | Diseño                                                                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entornos        | Un tenant de Logto por entorno, en Europa. Los de tipo `Development` borran usuarios a los 90 días: `production` usa uno de producción                |
| Dominio         | Propio, por ejemplo `cuenta.serbaros.com`, fijado **antes** del primer usuario real. Cambiarlo después puede cambiar el emisor de las cuentas         |
| Secretos        | Del cliente web y de la aplicación que borra usuarios. Solo en Coolify, distintos por entorno, renovables                                             |
| Aplicaciones    | El plan gratuito admite 3 en total, 1 de ellas de máquina a máquina. Se usan 2                                                                        |
| Límites propios | Inicio de login y vuelta: por IP. Los códigos los limita Logto: 10 envíos cada 10 minutos por persona. El remitente es de Logto y no se puede cambiar |

### Dos cambios en la web actual

- **Service worker.** `app/ngsw-config.json` no define `navigationUrls`, así que respondería con `index.html` al navegar a `/api/auth/login` y a la vuelta. Hay que mantener los valores por defecto y añadir `!/api/**`. **Debe publicarse antes que el login**, porque las PWA instaladas siguen un tiempo con el service worker antiguo.
- **Proxy.** Coolify debe enviar `/api` a la API antes que a nginx. Si no, nginx devolvería `index.html` con un `200` y el fallo sería difícil de ver.

## 8. Módulos y puertos

- `identity` contiene el puerto `IdentityVerifier` (ya en ADR-010), que devuelve `{issuer, subject}` y, además, el correo verificado o `NULL` y `auth_time`; y otros propios: `SessionStore`, `LoginAttempts`, `UserAccounts`, `SecurityEvents` e `IdentityEraser` (con el borrado de cuenta).
- Un filtro de Spring Security convierte la cookie en un `userId`. Los casos de uso reciben ese dato y no conocen cookies, OIDC ni Logto.
- **Mobile** entrará con el navegador del sistema y PKCE, sin cookie. Será otro adaptador de entrada; se diseña en su fase.

### Qué se sustituye de Spring Security

El cliente OAuth2 de Spring hace el intercambio del código y valida el ID token. Su flujo estándar guarda estado en `HttpSession`, así que estas piezas son propias ([ADR-027](../decisions/ADR-027-stack-backend-spring-boot.md)):

| Pieza estándar                             | En Traveler                                                                                                       |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Intento de acceso en `HttpSession`         | Tabla `login_attempt`, unida al navegador con `__Host-traveler_login`. Incluye `purpose` y `reauth_session_id`    |
| Sesión en `HttpSession` o `SPRING_SESSION` | `auth_session` y `revoked_session`. No se crea ninguna `HttpSession` ni se usa `spring-boot-starter-session-jdbc` |
| Rutas de login y vuelta por defecto        | `/api/auth/login` y `/api/auth/callback`                                                                          |
| Almacén de tokens del cliente OAuth2       | Ninguno: los tokens se descartan tras validar (§2)                                                                |
| CSRF con token                             | Las tres condiciones de §3                                                                                        |
| Cierre de sesión y aviso del proveedor     | `POST /api/auth/logout` y `/api/auth/backchannel-logout`, sobre las tablas propias (§4)                           |
| Respuestas `401` y `403` de los filtros    | `application/problem+json` con el `code` del contrato                                                             |

La comprobación de `auth_time` al identificarse otra vez (§6) también es propia.

## 9. Comprobado en S10 y pendiente

**Condición para abrir a usuarios:** que el bloqueo por intentos funcione en el plan gratuito y que se puedan bajar a 3 los intentos por código. Si no, cambia el proveedor ([ADR-026](../decisions/ADR-026-identidad-sesiones-y-permisos.md#condición-antes-de-abrir-a-usuarios-reales)).

**Comprobado en un tenant de desarrollo (23-dic-2026).** Falta repetirlo en uno **gratuito de producción**:

| Punto                             | Resultado                                                                                                                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bloqueo por intentos              | La consola dice que está disponible para todos con los valores por defecto; de pago es solo personalizarlo. **Corrige la lectura anterior**, que lo daba por función de pago. **Falta comprobar que actúa** |
| Intentos por código               | Se pueden bajar: 3 intentos y 600 segundos, sin etiqueta de pago                                                                                                                                            |
| Rechazo de claves filtradas       | Disponible y activado. Falta probarlo antes de ofrecer contraseñas                                                                                                                                          |
| `prompt=login` y `auth_time`      | Funcionan: la API marca la nueva identificación. Si `auth_time` faltara, no lo haría                                                                                                                        |
| `email`, `email_verified` y `sid` | Vienen en el ID token, que se firma con ES384. En el código de Logto, `email_verified` equivale a «tiene correo principal»: **no crear usuarios a mano ni importar correos sin verificar**                  |
| Cerrar la sesión de Logto         | Acepta `client_id` y `post_logout_redirect_uri`, sin ID token ni confirmación. No hace falta guardar el token                                                                                               |
| Aviso de cierre                   | Está en el plan gratuito y trae `sid` si se activa _Is session required_. Falta probarlo en `development`: a un equipo local no le llega                                                                    |

**Al volver de Logto, la primera navegación no lleva la cookie**, porque es `SameSite=Strict` y el salto viene de otro sitio. La web debe pedir `/api/v1/me` con `fetch` y no decidir por esa navegación (`TV2-011`).

**Siguen sin aclarar al cerrar S10.** Los comprueba el PO en un tenant gratuito de producción, antes de abrir a usuarios; el último, con el borrado de cuenta:

- Qué emisor aparece en los tokens con dominio propio.
- Si, al identificarse otra vez con Google, Google pide algo o reutiliza su propia sesión abierta. En ese caso la prueba es más débil.
- Si, tras salir, Logto pide otra vez el código.
- Qué ocurre al superar la cuota gratuita, y si hay un tope total de correos de acceso.
- Si la unión automática y la gestión de la cuenta conservan el `subject` en todos los casos de §2.
- Si los permisos de la aplicación que borra usuarios se pueden limitar a esa acción.

## 10. Pruebas para S10

- Vuelta con `state` de otro navegador, repetido o caducado; ID token de otra audiencia, de otro emisor, caducado o con otro `nonce`.
- `returnTo` hacia otro dominio, con `//` y con `\`.
- Petición de escritura desde otro subdominio, sin `Origin` y sin la cabecera propia.
- El identificador de sesión cambia al entrar, y uno revocado deja de servir en la siguiente petición.
- Salir sin conexión, recuperar la red y comprobar que la sesión ya no vale.
- `GET /api/auth/logout` no existe; el `POST` sin `X-Traveler-Client` o desde otro subdominio da `403` y no cierra nada; repetido, da la misma respuesta.
- `POST` de cierre que falla con conexión: la app no usa la sesión y lo repite. Logto inaccesible tras el `200`: avisa y deja volver a entrar.
- Caducar sin perder la copia; revocar y comprobar que se borra.
- Correo sin verificar, ausente o con `email_verified: "true"` como texto: se guarda `NULL`. Correo cambiado en el proveedor: se actualiza al volver a entrar.
- Confirmar y rechazar un vínculo: el correo deja de salir en la API. Dos `owner` a la vez: uno recibe `409`.
- Borrar la cuenta tras un acceso normal, a los 11 minutos de identificarse, con otra cuenta y con un `auth_time` antiguo: siempre se rechaza.
- Misma persona por código y por Google, en los dos órdenes: una sola cuenta y los mismos viajes.
- Google con un correo sin verificar: no se une a ninguna cuenta.
- PWA instalada con el service worker anterior: el login no muestra `index.html`.
