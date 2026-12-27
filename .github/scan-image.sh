#!/bin/sh
# scan-image.sh IMAGEN: enumera sus vulnerabilidades altas y críticas con arreglo publicado. Termina con 1 si hay
# alguna crítica, y con otro código si no se ha podido mirar.
set -eu
trivy() {
  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "${RUNNER_TEMP:-/tmp}/trivy:/root/.cache" \
    ghcr.io/aquasecurity/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36 \
    image --quiet --timeout 10m --scanners vuln --ignore-unfixed "$@"
}
trivy --severity HIGH,CRITICAL "$1" || exit 2
code=0
trivy --severity CRITICAL --exit-code 9 "$1" > /dev/null || code=$?
case $code in 0) ;; 9) exit 1 ;; *) exit 2 ;; esac
