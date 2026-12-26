# syntax=docker/dockerfile:1

# Imagen de la API. No compila: usa el JAR que ya creó y probó «./mvnw verify» (06, §6).
# La misma imagen aplica las migraciones con el argumento «migrate».
FROM eclipse-temurin:25-jre-noble@sha256:e1f573688f5faf6da5726c0edc3a52bfd8b160f512532ba3aa5a37a79d5c9ffb AS layers
WORKDIR /build
COPY target/traveler-api-*.jar traveler-api.jar
RUN java -Djarmode=tools -jar traveler-api.jar extract --layers --destination layers

FROM eclipse-temurin:25-jre-noble@sha256:e1f573688f5faf6da5726c0edc3a52bfd8b160f512532ba3aa5a37a79d5c9ffb
WORKDIR /app
# De lo que menos cambia a lo que más: un despliegue normal solo descarga la última capa.
COPY --from=layers /build/layers/dependencies/ ./
COPY --from=layers /build/layers/spring-boot-loader/ ./
COPY --from=layers /build/layers/snapshot-dependencies/ ./
COPY --from=layers /build/layers/application/ ./

# Usuario sin nombre ni privilegios. Los archivos son de root: la API no puede cambiarlos.
USER 10001:10001

# TRAVELER_HEAP_PERCENT: 50 con 512 MB y 45 con 384 MB (06, §3).
ENV SPRING_PROFILES_ACTIVE=prod \
    TRAVELER_HEAP_PERCENT=50

# 8081 (estado) no se declara: es interno.
EXPOSE 8080

# Con bash, porque la imagen de Java no trae curl ni wget.
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --start-interval=2s --retries=3 \
  CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/8081 && printf 'GET /actuator/health/readiness HTTP/1.1\\r\\nHost: localhost\\r\\nConnection: close\\r\\n\\r\\n' >&3 && read -r _ status _ <&3 && [ \"$status\" = 200 ]"]

# Coolify pasa todas las variables del recurso a cada servicio: Java no recibe los secretos que no usa.
# «exec» lo deja como proceso 1, para que reciba la señal de parada.
ENTRYPOINT ["sh", "-c", "if [ \"$1\" = migrate ]; then unset TRAVELER_DB_PASSWORD TRAVELER_OIDC_CLIENT_SECRET TRAVELER_S3_SECRET_KEY; else unset TRAVELER_DB_MIGRATOR_PASSWORD; fi; exec java -XX:MaxRAMPercentage=\"$TRAVELER_HEAP_PERCENT\" -XX:+UseSerialGC -XX:+UseCompactObjectHeaders -XX:+ExitOnOutOfMemoryError -jar traveler-api.jar \"$@\"", "--"]
