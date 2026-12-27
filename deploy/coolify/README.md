# Deploy en Coolify — Traveler by Serbaros

Configuración para desplegar la aplicación Angular (V1) en Coolify en tres entornos independientes sobre el mismo VPS:

| Entorno         | Rama Git      | Compose en Coolify                              | Build Angular                 |
| --------------- | ------------- | ----------------------------------------------- | ----------------------------- |
| **Production**  | `main`        | `deploy/coolify/docker-compose.production.yml`  | `--configuration=production`  |
| **Staging**     | `staging`     | `deploy/coolify/docker-compose.staging.yml`     | `--configuration=production`  |
| **Development** | `development` | `deploy/coolify/docker-compose.development.yml` | `--configuration=development` |

## Qué incluye esta configuración

- [Dockerfile](Dockerfile): build multi-stage (Node 24, como `app/.nvmrc`, + `npm ci` + `ng build`) servido por `nginx:1.30-alpine` en el puerto `80`.
- [nginx.conf](nginx.conf) y [security-headers.conf](security-headers.conf): replican las cabeceras de seguridad (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), las políticas `Cache-Control` para PWA (`index.html`, `ngsw.json`, `ngsw-worker.js`, `manifest.webmanifest`, `config/features.json` sin caché; bundles con hash `immutable`), el fallback SPA (`try_files $uri $uri/ /index.html`) y el endpoint `GET /healthz`.
- `.dockerignore`: evita enviar `node_modules`, `dist`, `docs`, `legacy`, `planning` y artefactos de test al contexto de build.

## Pasos en Coolify (por cada entorno)

1. Crea un recurso **Docker Compose** (o **Dockerfile** si prefieres pasar `ANGULAR_CONFIGURATION` y `APP_ENV` como build args) conectado al repositorio `SergioBtosO/serbaros-traveler`.
2. Selecciona la rama correspondiente (`main`, `staging` o `development`) y activa **Auto Deploy** (Webhook de GitHub).
3. Indica el **Docker Compose Location** del entorno (`deploy/coolify/docker-compose.<entorno>.yml`) y **Base Directory** `/` (o en modo Dockerfile: `deploy/coolify/Dockerfile` con `Build Context` `/`).
4. Asigna el dominio HTTPS de cada entorno en Coolify (p. ej. `traveler.serbaros.com`, `staging.traveler.serbaros.com`, `dev.traveler.serbaros.com`) apuntando al puerto interno `80`.
5. Configura el **Healthcheck** HTTP hacia `/healthz` (puerto `80`, código `200`).

## Indexación por buscadores

El build arg `APP_ENV` (`production`, `staging` o `development`) decide la cabecera `X-Robots-Tag`. Fuera de `production`, nginx responde siempre con `X-Robots-Tag: noindex, nofollow` para que Google y otros buscadores no indexen los entornos de prueba. En `production` la cabecera depende del dominio: se envía en los dominios provisionales `*.apps.serbaros.com` (por ejemplo, `traveler.apps.serbaros.com`) y desaparece sola al servir la app desde su dominio definitivo (`traveler.serbaros.com`), sin cambiar nada más. En modo Dockerfile, si no se pasa `APP_ENV`, se toma `production`.

### Franja de entorno

El Dockerfile genera `/config/environment.json` con el valor de `APP_ENV`. La app lo lee al arrancar y muestra una franja superior **verde con «DEV»** en `development` y **naranja con «STAGING»** en `staging`. En `production`, o si el archivo no existe (en local, en los E2E o en otro hosting), no muestra nada.

### Entrar con cuenta

El build arg `ACCOUNT_ENABLED` (`false` si no se indica) decide si la app ofrece «Entrar o crear una cuenta» (`TV2-020`). Se escribe en el mismo `/config/environment.json`. Ponlo en `true` solo cuando `/api` ya llegue a la API de ese entorno, y vuelve a desplegar la web. Con `docker-compose.<entorno>.yml` es una variable del recurso, marcada como **Build Variable**; con la imagen de GitHub Actions, la variable del repositorio `ACCOUNT_ENABLED_<ENTORNO>`.

### Idiomas

El build arg `LANGUAGES_ENABLED` (`false` si no se indica) decide si la app deja elegir entre español e inglés (`TV2-028`). Se escribe en el mismo `/config/environment.json`. **No lo actives hasta que esté fusionada la parte 3**: antes, muchas pantallas siguen en español. Los pasos están en el [runbook](../../docs/runbooks/deploy-api.md#ofrecer-el-inglés).

### Archivos de la cuenta

El build arg `FILES_ORIGIN` es el dominio del almacén de ese entorno, sin barra final. Por ejemplo, `https://traveler-files-dev.apps.serbaros.com`. Se añade a `connect-src` en la CSP. Vacío, que es el valor por defecto, el navegador no deja enviar ni ver portadas, recibos ni fotos de la cuenta. Se pone como `ACCOUNT_ENABLED`: variable **Build Variable** del recurso, o variable del repositorio `FILES_ORIGIN_<ENTORNO>`.

La app instalada (PWA) guarda `index.html` y su service worker con las cabeceras antiguas. Por eso la imagen escribe en los dos una huella de la CSP: al cambiar `FILES_ORIGIN` o `security-headers.conf`, el navegador los vuelve a pedir. La política nueva se aplica al recargar cuando la app ha encontrado la versión nueva.

## API

[docker-compose.api.yml](docker-compose.api.yml) despliega la API en los tres entornos, con la imagen que publica GitHub Actions y las variables de [env.api.example](env.api.example). Los pasos están en el [runbook](../../docs/runbooks/deploy-api.md).

## Archivos

[docker-compose.files.yml](docker-compose.files.yml) despliega Garage como recurso propio, con las variables de [env.files.example](env.files.example). Los pasos están en el [runbook](../../docs/runbooks/deploy-api.md#4-archivos-garage).

## Copias

[docker-compose.backup.yml](docker-compose.backup.yml) copia cada noche PostgreSQL y los archivos a Google Drive, cifrados, purga lo caducado y vigila el servicio, con las variables de [env.backup.example](env.backup.example). Cómo prepararlo y cómo restaurar, en su [runbook](../../docs/runbooks/server-backup.md).

## Web sin compilar en el VPS

[docker-compose.web.yml](docker-compose.web.yml) usa la imagen ya compilada por GitHub Actions (`D-113`). Sustituirá a los tres `docker-compose.<entorno>.yml` cuando se cambie cada recurso: [cómo hacerlo](../../docs/runbooks/deploy-api.md#pasar-la-web-a-la-imagen-de-github-actions).
