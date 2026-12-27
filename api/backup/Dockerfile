# syntax=docker/dockerfile:1

# Copia y restauración (06, §4 y §5): las herramientas de la misma versión de PostgreSQL y rclone, que cifra
# y envía.
FROM rclone/rclone:1.76.1@sha256:62dae32d3bf7a5d665b6bdb184ae8a154f94a4ef3481de0172d9f25768166134 AS rclone

FROM postgres:18@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579
COPY --from=rclone /usr/local/bin/rclone /usr/local/bin/rclone
COPY --from=rclone /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY *.sh *.sql /backup/
# gosu solo sirve para arrancar el servidor, y arrastra vulnerabilidades.
RUN rm /usr/local/bin/gosu && mkdir /work && chown postgres /work
USER postgres
WORKDIR /work
ENV PGCONNECT_TIMEOUT=10
# Sano: el bucle de las copias sigue vivo. Si una copia falla lo dice el aviso externo, no esto.
HEALTHCHECK --interval=60s --timeout=5s --start-period=30s --retries=3 \
  CMD ["bash", "-c", "[ $(( $(date +%s) - $(stat -c %Y /work/alive) )) -lt 7200 ]"]
ENTRYPOINT ["bash", "/backup/run.sh"]
