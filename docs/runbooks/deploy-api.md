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
2. **Environment Variables:** `TRAVELER_MIGRATOR_PASSWORD` y `TRAVELER_API_PASSWORD`, distintas entre sí y en cada entorno. Genéralas con `openssl rand -hex 32` y guárdalas en tu gestor de contraseñas.
3. **Initialization scripts:** `01-roles.sh`, con el contenido de [`api/db/01-roles.sh`](../../api/db/01-roles.sh). Solo se ejecuta la primera vez: tiene que estar **antes** de pulsar **Start**.
4. **Custom PostgreSQL configuration:** `shared_buffers = 64MB`, `work_mem = 4MB` y `max_connections = 30`. En `production`, `shared_buffers = 128MB`.
5. **Límite de memoria:** 256 MB; en `production`, 512 MB.
6. Arranca y programa la copia diaria. El destino externo es de `TV2-018` (`P-10`).

### 3. API

1. **+ New**, con el repositorio y la rama del entorno. Build strategy **Compose**, Base Directory `/deploy/coolify` y Docker Compose Location `/docker-compose.api.yml`.
2. **Desactiva Auto Deploy.** Si no, Coolify desplegaría al recibir el push, antes de que exista la imagen.
3. **Advanced → Connect to predefined network**, para que llegue a PostgreSQL.
4. **Environment Variables:** las de [`env.api.example`](../../deploy/coolify/env.api.example). Las contraseñas son las del paso 2.
5. **Domains:** servicio `api`, puerto `8080` y ruta `/api`, en el **mismo dominio que la web**. Por ejemplo, `https://traveler-dev.apps.serbaros.com:8080/api`; el puerto es el interno.
6. **Path prefixes:** sin _Strip prefixes_. La API espera recibir `/api` en la ruta.
7. Despliega.

### 4. Aviso automático (`development` y `staging`)

En Coolify, crea un token de API con el único permiso `deploy`. En GitHub, **Settings → Secrets and variables → Actions**:

| Secreto                           | Valor                                                      |
| --------------------------------- | ---------------------------------------------------------- |
| `COOLIFY_DEPLOY_TOKEN`            | El token                                                   |
| `COOLIFY_API_WEBHOOK_DEVELOPMENT` | **Webhooks → Deploy Webhook** del recurso de la API en dev |
| `COOLIFY_API_WEBHOOK_STAGING`     | Lo mismo, en `staging`                                     |

Sin ellos, el workflow publica la imagen y avisa de que no ha desplegado.

## Comprobar un despliegue

- `migrate` ha terminado con código 0 y la API figura como _healthy_.
- `https://<dominio>/api/v1/me` responde `401` con un JSON que incluye `SESSION_EXPIRED`. Si responde el HTML de la web, la ruta `/api` no llega a la API. Con _Strip prefixes_ activo también saldría `401`, porque sin sesión toda ruta responde eso: revisa el ajuste en Coolify.
- `https://<dominio>/actuator/health` **no** devuelve el estado de la API.
- La web sigue cargando.

## Volver a la versión anterior

Pon en `TRAVELER_API_TAG` el SHA completo del commit anterior y despliega. No toca la base de datos: las migraciones van en dos pasos, así que la versión anterior funciona con el esquema nuevo ([06, §6](../architecture/backend/06-despliegue-backup-y-auditoria.md#6-migraciones-y-despliegue)). Al arreglarlo, devuelve la variable al nombre del entorno.

`migrate` de una versión anterior no falla si la base de datos tiene migraciones más nuevas: las ignora.

## Desplegar `production`

1. Apaga los backends de `staging` y `development` ([06, §3](../architecture/backend/06-despliegue-backup-y-auditoria.md#contingencia)).
2. Lanza una copia de PostgreSQL y espera a que termine.
3. Despliega desde Coolify y haz las comprobaciones de arriba.
4. Vuelve a encender los de prueba si la memoria lo permite.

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
