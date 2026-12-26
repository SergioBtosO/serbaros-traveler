# Sprint 10: informe de cierre técnico

> API de la V1 (`1.0.0`), acceso con cuenta y viajes en la cuenta, sin sincronización. 26-dic-2026.
> Estado: **se cierra con el PR de `chore/S10-cierre`** a `development`.
> Segunda opinión y resolución: [docs/second-reviews/S10/](../second-reviews/S10/s10-cierre-resolucion.md). Decisiones: [S10-decisiones-po.md](S10-decisiones-po.md) (`D-123` a `D-155`).

## 1. Cómo se trabajó

En serie, con una rama y un PR a `development` por historia. El PO revisó cada entrega antes del commit y fusionó los PR. A las cinco historias previstas se sumaron otras cinco (`TV2-020` a `TV2-024`), para que la app usara la API sin juntarlo todo en `TV2-011`.

## 2. Estado por historia y PR

| ID        | Historia                                | Estado                             | Entregables                                                       | PR               |
| --------- | --------------------------------------- | ---------------------------------- | ----------------------------------------------------------------- | ---------------- |
| —         | Service worker y `/api`                 | **Hecho**                          | La PWA no intercepta `/api`                                       | #128 (`8ba33e8`) |
| `TV2-007` | Acceso, sesiones y perfil               | **Hecho**                          | Entrar con Logto, sesión propia, CSRF y límites                   | #129 (`5fdc85d`) |
| `TV2-008` | Membresías, invitaciones y permisos     | **Hecho**                          | Capacidad declarada en cada caso de uso                           | #130 (`bafe319`) |
| `TV2-009` | Viajes, integrantes, grupos y rutas     | **Hecho**                          | Versión por agregado e idempotencia                               | #131 (`f9a62cf`) |
| `TV2-010` | Reservas, agenda y finanzas             | **Hecho**                          | Dinero en enteros; casos financieros compartidos con la app       | #132 (`1c3cb01`) |
| `TV2-011` | Adaptadores HTTP en la app              | **Hecho**                          | Cliente de la API, apagado hasta `TV2-020`                        | #133 (`a830eb7`) |
| `TV2-020` | Acceso con cuenta en la app             | **Hecho**                          | Entrar, salir, perfil y elección de dónde vive cada viaje         | #134 (`7b514d2`) |
| `TV2-021` | Compartir un viaje                      | **Hecho**                          | Personas con acceso e invitaciones                                | #135 (`02b82a5`) |
| `TV2-022` | Copia sin conexión                      | **Hecho**                          | Lectura sin red, sin datos personales                             | #136 (`5179803`) |
| `TV2-023` | Subida única                            | **Hecho**, sin adjuntos (`D-144`)  | Subir un viaje del dispositivo a la cuenta                        | #137 (`dbdcf07`) |
| `TV2-024` | Lectura en bloque                       | **Hecho**                          | `getTripSnapshots`, única operación añadida al contrato (`D-151`) | #138 (`a749bd2`) |
| —         | Aviso de salida y nombre                | **Hecho**                          | Dos fallos que encontró el PO al probar con Logto                 | #139 (`3d6bf53`) |
| Cierre    | Segunda opinión, correcciones e informe | **En el PR de `chore/S10-cierre`** | Este informe y `docs/second-reviews/S10/`                         | —                |

## 3. Definition of Done

| Criterio                                    | Estado                                                                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Tests de autorización por recurso           | Cumplido. La segunda opinión no encontró ningún acceso indebido                                                           |
| Contratos OpenAPI actualizados              | Cumplido. Las respuestas se comparan con el YAML. De sus 116 operaciones hay 105 construidas; las otras 11 están en el §6 |
| El cliente puede seguir operando localmente | Cumplido. Sin cuenta, la app funciona como la Beta y no envía nada a `/api`                                               |

## 4. Comprobaciones reales

En Windows. La segunda columna es `development` antes de este cierre; la tercera, `chore/S10-cierre` con las correcciones.

| Comprobación                                                                | `3d6bf53`                                   | Con las correcciones                 |
| --------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------ |
| `./mvnw verify`                                                             | 799 pruebas, 0 fallos                       | 802 pruebas, 0 fallos                |
| Unitarias y de integración de la app                                        | 1.749 en 195 archivos, 0 fallos             | 1.765 en 195 archivos, 0 fallos      |
| E2E completas                                                               | 270 correctas, 12 omitidas, 0 fallos        | 274 correctas, 12 omitidas, 0 fallos |
| `lint`, `typecheck`, `format:check`, `arch`, `arch:selftest`, `check:cases` | Sin errores                                 | Sin errores                          |
| `ng build`                                                                  | 616,22 kB iniciales                         | 617,67 kB iniciales                  |
| `legacy/SHA256SUMS`                                                         | 2 de 2 correctos                            | 2 de 2 correctos                     |
| CI de GitHub                                                                | En verde: API 51789520333 y web 51789520109 | **Pendiente**, con el PR             |

Además, sobre las correcciones:

- **Las pruebas nuevas de `M1`, `M2` y las dos de espera fallaban antes de corregir.** La que comprueba que la migración no tiene límites es solo de regresión. Con el viaje bloqueado, la petición no respondía en 20 s; ahora da `503` a los 5 s.
- **Control de PII de la CI:** el paso exacto pasa sobre el repositorio y falla con un correo y un DNI plantados.

**El PO ha probado con Logto real, en local:** entrar, el nombre y salir.

**Sin probar a mano todavía:** la subida, la lectura en bloque, la invitación entre dos cuentas, la copia sin conexión, la alerta de la copia de otra cuenta (`D-153`) y el bloqueo por intentos de Logto. La API no está desplegada en Coolify.

## 5. Verificación arquitectónica

- `api/`: `domain` y `application` son Java puro, cada módulo usa solo sus tablas y todo caso de uso con `tripId` declara su capacidad (`BR-6`). Lo comprueba ArchUnit.
- `app/`: las dependencias apuntan al núcleo (`npm run arch`). La cuenta entra por adaptadores de los mismos puertos.
- Un `409` nunca se repite solo ni sobrescribe. Falta que lo provoquen todos los formularios (§6). Los pagos llevan la revisión del balance que vio la persona.

## 6. Riesgos y pendientes

| Pendiente                                                                                                                                                          | Quién                  | Cuándo                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ----------------------------------------------------- |
| Búsqueda de lugares por el servidor (`searchPlaces`, `D-154`)                                                                                                      | `TV2-025`              | S12, antes de abrir a usuarios                        |
| Portadas, recibos, fotos y duplicar en la cuenta: 8 operaciones                                                                                                    | `TV2-016`              | S12, antes de abrir a usuarios (`D-150`)              |
| Borrado de cuenta (`deleteMe` y `getAccountDeletionImpact`, `D-155`)                                                                                               | `TV2-026`              | S12, después de `TV2-016` y antes de abrir a usuarios |
| Backups, purga de los plazos de `D-111` y logs de 14 días                                                                                                          | `TV2-018`              | Antes de abrir a usuarios                             |
| Auditoría de seguridad                                                                                                                                             | `TV2-019`              | Antes de abrir a usuarios                             |
| Privacidad: política, aviso sobre datos de otras personas, brechas y edad mínima (04, §7)                                                                          | PO, con asesoría legal | Antes de abrir a usuarios                             |
| Bloqueo por intentos en un tenant gratuito de producción de Logto                                                                                                  | PO                     | Antes de abrir: puede cambiar el proveedor            |
| Pruebas a mano del §4 y despliegue de la API en Coolify                                                                                                            | PO, con el runbook     | Antes de abrir en `staging`                           |
| Agenda, experiencias, integrantes, grupos, orígenes, paradas y rutas guardan sobre la última versión leída, no sobre la que se veía: puede pisarse un cambio ajeno | `TV2-014`              | S11                                                   |
| Repetir un alta sin respuesta después de recargar la app puede duplicarla                                                                                          | `TV2-012`              | S11, con el outbox                                    |
| Cuentas huérfanas y módulo de superadministración                                                                                                                  | PO                     | Tarea propuesta                                       |
| Fallo intermitente de `full-journey.spec.ts` sin red                                                                                                               | `app/`                 | Tarea propuesta                                       |

## 7. Preparación de lo siguiente

`TV2-016` (archivos) puede empezar: solo depende de `TV2-008` y `TV2-009`. Conviene hacerla antes que S11, porque la cuenta no se abre sin ella y no necesita la sincronización.
