# syntax=docker/dockerfile:1

ARG NODE_VERSION=22-alpine
ARG ANGULAR_CONFIGURATION=production

FROM node:${NODE_VERSION} AS builder
WORKDIR /workspace/app

COPY app/package.json app/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY app/ ./
RUN npx ng build --configuration=${ANGULAR_CONFIGURATION}

FROM nginx:1.27-alpine AS runtime
COPY deploy/coolify/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY deploy/coolify/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /workspace/app/dist/serbaros-traveler/browser /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz >/dev/null 2>&1 || exit 1
