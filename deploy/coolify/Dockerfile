# syntax=docker/dockerfile:1

# Node 24, como app/.nvmrc y "engines" de app/package.json: con engine-strict=true
# (app/.npmrc) `npm ci` falla con otra versión mayor.
ARG NODE_VERSION=24-alpine

FROM node:${NODE_VERSION} AS builder
# Un ARG declarado antes del primer FROM no llega a las etapas: se declara aquí.
ARG ANGULAR_CONFIGURATION=production
WORKDIR /workspace/app

COPY app/package.json app/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY app/ ./
RUN npx ng build --configuration=${ANGULAR_CONFIGURATION}

FROM nginx:1.27-alpine AS runtime
# production | staging | development. Fuera de production, siempre X-Robots-Tag: noindex.
# En production, solo en los dominios provisionales *.apps.serbaros.com (map en nginx.conf).
ARG APP_ENV=production
COPY deploy/coolify/security-headers.conf /etc/nginx/snippets/security-headers.conf
RUN if [ "$APP_ENV" = "production" ]; then \
      echo 'add_header X-Robots-Tag $robots_by_host always;' > /etc/nginx/snippets/robots.conf; \
    else \
      echo 'add_header X-Robots-Tag "noindex, nofollow" always;' > /etc/nginx/snippets/robots.conf; \
    fi
COPY deploy/coolify/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /workspace/app/dist/serbaros-traveler/browser /usr/share/nginx/html
# Entorno que lee la app para la franja de color (verde en development, naranja en staging).
# En /config/: sin precaché del Service Worker y servido sin caché por nginx.
# ACCOUNT_ENABLED=true ofrece «Entrar» (TV2-020): solo donde /api llegue de verdad a la API.
ARG ACCOUNT_ENABLED=false
RUN case "$ACCOUNT_ENABLED" in true|false) ;; *) echo "ACCOUNT_ENABLED debe ser true o false" >&2; exit 1 ;; esac; \
    printf '{"environment":"%s","accountEnabled":%s}\n' "$APP_ENV" "$ACCOUNT_ENABLED" > /usr/share/nginx/html/config/environment.json

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz >/dev/null 2>&1 || exit 1
