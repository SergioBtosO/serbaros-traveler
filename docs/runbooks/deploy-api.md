# Runbook: desplegar la API en Coolify

> Alcance: backend de la V1 `1.0.0` (`TV2-006`). El diseño y los límites de memoria están en [06](../architecture/backend/06-despliegue-backup-y-auditoria.md).
> **Sin probar en el VPS.** Se ha escrito con la documentación de Coolify y se ha ensayado con Docker en local. Corrige aquí lo que no coincida la primera vez.

## Cómo funciona

1. Al fusionar en `development`, `staging` o `main` un cambio de `api/`, GitHub Actions compila, prueba y publica `ghcr.io/sergiobtoso/traveler-api` con dos etiquetas: el SHA del commit y el nombre del entorno.
2. En `development` y `staging`, el workflow avisa después a Coolify. `production` se despliega a mano.
3. Coolify descarga la imagen, ejecuta `migrate` y, si termina bien, arranca la API. Si `migrate` falla, la API nueva no arranca y PostgreSQL deshace la migración.

## Primera vez en un entorno

Lo hace el PO: hay que crear contraseñas y permisos. Empieza por `development`.

### 1. Acceso a las imágenes (una vez por servidor)

Los paquetes de GHCR son privados. En GitHub, crea un token **classic** con el único permiso `read:packages`. En Coolify, **Registries → Log in**: GHCR, tu usuario y ese token.

### 2. PostgreSQL

1. **+ New → PostgreSQL**, en el mismo destino que la web. Imagen `postgres:18`; no la variante `-alpine`, que ordena los textos de otra forma. Base de datos inicial: `traveler`. **Sin acceso público.**
2. **Environment Variables:** `TRAVELER_MIGRATOR_PASSWORD`, `TRAVELER_API_PASSWORD` y `TRAVELER_BACKUP_PASSWORD` (la del usuario de las copias), distintas entre sí y en cada entorno. Genéralas con `openssl rand -hex 32` y guárdalas en tu gestor de contraseñas.
3. **Initialization scripts:** `01-roles.sh`, con el contenido de [`api/db/01-roles.sh`](../../api/db/01-roles.sh). Solo se ejecuta la primera vez: tiene que estar **antes** de pulsar **Start**.
4. **Custom PostgreSQL configuration:** `shared_buffers = 64MB`, `work_mem = 4MB` y `max_connections = 30`. En `production`, `shared_buffers = 128MB`.
5. **Límite de memoria:** 256 MB; en `production`, 512 MB.
6. Arranca. Las copias son otro recurso: [server-backup.md](server-backup.md), después del paso 5.

### 3. Logto

Usa **un tenant de Logto por entorno**, en la región de Europa.

1. **Applications → Create → Traditional web**.
2. **Redirect URI:** `https://<dominio>/api/auth/callback`. **Post sign-out redirect URI:** `https://<dominio>/`, con la barra final.
3. **Backchannel logout URI:** `https://<dominio>/api/auth/backchannel-logout`, con **Is session required** activado.
4. **Sign-in experience:** solo código por correo y Google, sin contraseña (`D-96`). No crees usuarios a mano: su correo figuraría como verificado sin estarlo.
5. **Security:** en los códigos de verificación, 3 intentos y 600 segundos de caducidad. El bloqueo por intentos ya viene activo con los valores por defecto.
6. Copia _App ID_, _App secret_ y el emisor (_Issuer endpoint_, acabado en `/oidc`) para el paso siguiente.

**No abras el acceso a usuarios reales** hasta comprobar que el bloqueo por intentos actúa ([07, §9](../architecture/backend/07-identidad-y-sesiones.md#9-comprobado-en-s10-y-pendiente)).

### 4. Archivos (Garage)

Sin probar todavía en el VPS.

1. Elige un dominio para el almacén, distinto del de la web. Por ejemplo, `traveler-files-dev.apps.serbaros.com`.
2. **+ New**, con el repositorio y la rama del entorno. Build strategy **Compose**, Base Directory `/` y Docker Compose Location `/deploy/coolify/docker-compose.files.yml`.
3. **General → Build pipeline:** activa **Preserve repository during deployment**. El recurso monta archivos de `api/files/`; sin eso, Docker crea carpetas vacías en su lugar y falla con `not a directory`.
4. **Desactiva Auto Deploy** y activa **Advanced → Connect to predefined network**.
5. **Environment Variables:** las de [`env.files.example`](../../deploy/coolify/env.files.example). Guárdalas en tu gestor de contraseñas.
6. **Domains:** servicio `files`, puerto `3900`. Nunca el `3903`, que es la administración.
7. Despliega. `files-key`, `files-backup-key` y `files-cors` terminan solos: sus registros acaban en «La clave traveler-api lee y escribe en traveler», «La clave traveler-backup solo lee en traveler» y «CORS aplicado». Si dan `403`, puede que `files` haya llevado al almacén de otro entorno, porque los tres comparten red: pon en `TRAVELER_FILES_HOST` el nombre completo del contenedor.
8. Opcional: en el proxy, añade a ese dominio la cabecera `X-Content-Type-Options: nosniff`. No añadas cabeceras de CORS: ya las pone Garage, y duplicadas el navegador las rechaza.

El proxy no debe limitar el cuerpo por debajo de 15 MB ni registrar las peticiones de ese dominio: llevan la firma (paso 7).

**La copia de bases de datos de Coolify no incluye los archivos.** Los copia el recurso de [server-backup.md](server-backup.md).

### 5. API

1. **+ New**, con el repositorio y la rama del entorno. Build strategy **Compose**, Base Directory `/deploy/coolify` y Docker Compose Location `/docker-compose.api.yml`.
2. **Desactiva Auto Deploy.** Si no, Coolify desplegaría al recibir el push, antes de que exista la imagen.
3. **Advanced → Connect to predefined network**, para que llegue a PostgreSQL.
4. **Environment Variables:** las de [`env.api.example`](../../deploy/coolify/env.api.example). Las contraseñas son las del paso 2, los datos de Logto, los del paso 3, y los de `TRAVELER_S3_…`, los del paso 4: la clave de la API, no la de administración. `TRAVELER_PUBLIC_URL` es el dominio de la web, sin barra final.
5. **Domains:** servicio `api`, puerto `8080` y ruta `/api`, en el **mismo dominio que la web**. Por ejemplo, `https://traveler-dev.apps.serbaros.com:8080/api`; el puerto es el interno.
6. **Path prefixes:** sin _Strip prefixes_. La API espera recibir `/api` en la ruta.
7. Despliega.

### 6. Aviso automático (`development` y `staging`)

En Coolify, crea un token de API con el único permiso `deploy`. En GitHub, **Settings → Secrets and variables → Actions**:

| Secreto                           | Valor                                                      |
| --------------------------------- | ---------------------------------------------------------- |
| `COOLIFY_DEPLOY_TOKEN`            | El token                                                   |
| `COOLIFY_API_WEBHOOK_DEVELOPMENT` | **Webhooks → Deploy Webhook** del recurso de la API en dev |
| `COOLIFY_API_WEBHOOK_STAGING`     | Lo mismo, en `staging`                                     |

Sin ellos, el workflow publica la imagen y avisa de que no ha desplegado.

### 7. Registros de 14 días (una vez por servidor)

Docker solo limita los registros por tamaño, no por antigüedad. Por eso los guarda `journald`, el registro del sistema, que sí borra por fecha (`D-188`). Afecta a **todos** los contenedores del VPS, no solo a Traveler, y a los registros del propio sistema.

**Reinicia Docker: todo se corta un momento.** Por SSH:

```bash
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nStorage=persistent\nMaxFileSec=1day\nMaxRetentionSec=13day\nSystemMaxUse=2G\n' | sudo tee /etc/systemd/journald.conf.d/traveler.conf
sudo systemctl restart systemd-journald
sudo cp /etc/docker/daemon.json /etc/docker/daemon.json.anterior
sudo jq 'del(."log-opts") | ."log-driver" = "journald"' /etc/docker/daemon.json.anterior | sudo tee /etc/docker/daemon.json
sudo systemctl restart docker
```

- Borra un archivo entero cada vez, y cada uno abarca un día: con 13, nada pasa de los 14. Si se llenan los 2 GB, borra antes lo más antiguo.
- Quitar `log-opts` es imprescindible: los límites de tamaño que pone Coolify no valen con `journald`, y Docker no crearía ningún contenedor. Si algo falla, recupera `daemon.json.anterior` y reinicia Docker.
- **Un contenedor ya creado sigue como estaba.** Vuelve a desplegar cada recurso, y el proxy y Coolify al actualizarlos. Esta orden no debe mostrar ninguno que no diga `journald`:

  ```bash
  docker ps -q | xargs docker inspect -f '{{.Name}} {{.HostConfig.LogConfig.Type}}'
  ```

- Coolify y `docker logs` siguen mostrando los registros. Si vuelves a instalar Docker desde Coolify, puede reponer `log-opts`: revísalo.

**El proxy no debe guardar las peticiones:** llevarían la IP y las firmas de los archivos. Deja apagado el análisis de tráfico (**Traffic Analytics**) de Coolify, que las escribe en un archivo aparte. Esta orden no debe mostrar nada:

```bash
docker inspect coolify-proxy -f '{{json .Config.Cmd}}' | grep -i accesslog
```

### 8. Ofrecer el acceso en la web

Cuando `curl -i https://<dominio>/api/v1/me` responda `401` con JSON:

1. Si la web se compila en Coolify, añade a su recurso `ACCOUNT_ENABLED=true`, marcada como **Build Variable**. Si usa la imagen de GitHub Actions, crea en GitHub (**Settings → Secrets and variables → Actions → Variables**) `ACCOUNT_ENABLED_DEVELOPMENT`, `_STAGING` o `_PRODUCTION`, con el valor `true`.
2. Del mismo modo, `FILES_ORIGIN` (o `FILES_ORIGIN_DEVELOPMENT`, `_STAGING` o `_PRODUCTION`) con el dominio del almacén del paso 4 y sin barra final: `https://traveler-files-dev.apps.serbaros.com`. Sin ella, la web no puede enviar ni ver archivos de la cuenta.
3. Vuelve a desplegar la web. En la portada y en «Perfil» aparece «Entrar o crear una cuenta».

**Subir un viaje** envía hasta 5 MB a `/api/v1/trip-imports`. El proxy de Coolify no debe limitar el cuerpo de `/api` por debajo de eso. Si corta las peticiones lentas (Traefik espera 60 s por defecto para recibirlas), una subida grande por una red móvil fallará: la app deja repetirla. Pruébalo con un viaje grande antes de activar la cuenta en `production`, que además espera a las copias y los avisos en marcha, a una restauración ensayada ([server-backup.md](server-backup.md)) y a los registros de 14 días (paso 7).

Con `false` la cuenta deja de funcionar también para quien ya había entrado: la app sigue con los viajes del dispositivo y no llama a la API. No se borra nada.

## Ofrecer el inglés

Solo en `development` y `staging` (`D-163`), y solo cuando `TV2-028` esté completa (`D-172`). No depende de la API ni de la cuenta.

1. Si la web se compila en Coolify, añade a su recurso `LANGUAGES_ENABLED=true`, marcada como **Build Variable**. Si usa la imagen de GitHub Actions, crea en GitHub (**Settings → Secrets and variables → Actions → Variables**) `LANGUAGES_ENABLED_DEVELOPMENT` o `LANGUAGES_ENABLED_STAGING`, con el valor `true`.
2. Vuelve a desplegar la web. `curl https://<dominio>/config/environment.json` debe incluir `"languagesEnabled":true`.
3. En la bienvenida aparecen «ES» y «EN», y en «Mi perfil», la tarjeta «Idioma».

`production` queda siempre en español: ni su `docker-compose` ni el workflow leen la variable. Con `false`, quien usaba inglés vuelve al español al abrir la app con conexión. No cambia ningún dato.

## Comprobar un despliegue

- `migrate` ha terminado con código 0 y la API figura como _healthy_.
- `curl -i https://<dominio>/api/v1/me` responde `401` con un JSON que incluye `SESSION_EXPIRED`. Usa `curl`: en un navegador, la PWA instalada puede responder con la web. Si `curl` recibe el HTML de la web, la ruta `/api` no llega a la API. Con _Strip prefixes_ activo también saldría `401`, porque sin sesión toda ruta responde eso: revisa el ajuste en Coolify.
- `curl -i https://<dominio>/api/auth/login` responde `302` hacia Logto. En un navegador, entra y comprueba que vuelves a la app.
- `https://<dominio>/actuator/health` **no** devuelve el estado de la API.
- `curl -i https://<dominio de archivos>/traveler` responde `403`: el almacén llega a Internet, pero nada es público.
- La web sigue cargando. `curl -sI https://<dominio> | grep -i content-security` incluye el dominio de archivos.
- Con una cuenta de prueba, pon una portada a un viaje y recarga: se sigue viendo.
- En la terminal del servicio `api`, `tr '\0' '\n' < /proc/1/environ | grep -c MIGRATOR` da `0`: la API no tiene la contraseña de la migración.

## Volver a la versión anterior

Pon en `TRAVELER_API_TAG` el SHA completo de la versión anterior y despliega. Elígelo entre las etiquetas del paquete `traveler-api` en GitHub: no todos los commits tienen imagen, solo los que cambian la API. No toca la base de datos: las migraciones van en dos pasos, así que la versión anterior funciona con el esquema nuevo ([06, §6](../architecture/backend/06-despliegue-backup-y-auditoria.md#6-migraciones-y-despliegue)). Al arreglarlo, en `development` y `staging` devuelve la variable al nombre del entorno.

`migrate` de una versión anterior no falla si la base de datos tiene migraciones más nuevas: las ignora.

## Desplegar `production`

1. Apaga los backends de `staging` y `development` ([06, §3](../architecture/backend/06-despliegue-backup-y-auditoria.md#contingencia)).
2. Lanza [una copia](server-backup.md#copia-antes-de-migrar) y espera a que termine.
3. Pon en `TRAVELER_API_TAG` el SHA de la versión que quieres publicar. **En `production`, siempre un SHA, nunca `production`:** esa etiqueta cambia al fusionar en `main`, y cualquier redespliegue instalaría y migraría la versión nueva sin copia previa.
4. Despliega desde Coolify y haz las comprobaciones de arriba.
5. Vuelve a encender los de prueba si la memoria lo permite.

## Cambiar los secretos

Hazlo si sospechas que uno se ha filtrado o si alguien deja de tener acceso. Cada entorno tiene los suyos: cambia solo los afectados.

**Secreto de Logto.** Crea uno nuevo en la aplicación, cambia `TRAVELER_OIDC_CLIENT_SECRET`, despliega, comprueba que puedes entrar y borra el antiguo. Las sesiones abiertas no se cierran.

**Contraseñas de la API y de la migración.** Cambiar la variable en Coolify no basta: `01-roles.sh` solo se ejecuta al crear la base de datos.

1. Genera la nueva con `openssl rand -hex 32` y guárdala en tu gestor de contraseñas.
2. En la terminal del recurso PostgreSQL en Coolify, ejecuta la línea que corresponda. Pide la contraseña dos veces y no la deja en el historial ni en los registros:

   ```bash
   psql -U postgres -d traveler -c '\password traveler_api'
   psql -U postgres -d traveler -c '\password traveler_migrator'
   ```

3. **Enseguida**, cambia `TRAVELER_DB_PASSWORD` o `TRAVELER_DB_MIGRATOR_PASSWORD` en el recurso de la API y despliega. Las conexiones abiertas siguen funcionando, pero las nuevas fallan hasta entonces.
4. Actualiza también la variable del recurso PostgreSQL, por si algún día se crea la base de datos de nuevo.
5. Haz las comprobaciones de [un despliegue](#comprobar-un-despliegue).

Si la filtración es real, corta también las conexiones abiertas con la contraseña anterior: `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'traveler_api';`.

**Clave de archivos de la API.** Genera otra pareja (`GK` y `openssl rand -hex 12`; `openssl rand -hex 32`), ponla en el recurso de archivos y despliégalo, y después en el de la API. Las dos valen hasta que borres la anterior en la terminal de `files`: `/garage key delete --yes <clave anterior>`. Las URL firmadas con ella dejan de valer.

**Tokens.** Crea el nuevo, sustitúyelo, comprueba que funciona y revoca el anterior:

| Token                  | Dónde se sustituye                     | Comprobación                                  |
| ---------------------- | -------------------------------------- | --------------------------------------------- |
| GHCR (`read:packages`) | Coolify, **Registries**                | Un despliegue descarga la imagen              |
| Coolify (`deploy`)     | GitHub, secreto `COOLIFY_DEPLOY_TOKEN` | El workflow **API** avisa a Coolify sin fallo |

El cambio de contraseña está ensayado con `postgres:18` en local; los pasos de Coolify, no.

## Medir el VPS

Con `development` y `staging` encendidos durante una hora, por SSH:

```bash
free -m; docker stats --no-stream; df -h
```

El umbral es el 80 % de la memoria real, unos 3.040 MB. Qué hacer si se supera, en [06, §3](../architecture/backend/06-despliegue-backup-y-auditoria.md#medir-en-el-vps).

## Pasar la web a la imagen de GitHub Actions

Hoy Coolify compila la web en el VPS. El workflow `web-image.yml` ya publica `ghcr.io/sergiobtoso/traveler-web`, pero **nadie la usa todavía**. Para cambiar un entorno, empezando por `development`:

1. Haz el paso 1 (acceso a GHCR) y comprueba que la imagen existe.
2. En el recurso de la web, cambia Docker Compose Location a `docker-compose.web.yml`, añade `TRAVELER_WEB_TAG` con el nombre del entorno y desactiva Auto Deploy.
3. Despliega y comprueba la web, la franja de color y `/healthz`.

Desde entonces, cada versión de la web se despliega a mano o con su propio webhook. Para deshacerlo, vuelve al archivo anterior y activa Auto Deploy.
