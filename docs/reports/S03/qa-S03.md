# S03: informe de QA

> Evidencia de calidad del cierre de S03 (`main` en `e8682ef`, 26-nov-2026). El detalle por historia está en `docs/agent-work/S03-informe.md`, y las revisiones en `docs/second-reviews/S03/`.

## 1. Ejecución

Entorno local: Windows 11, Node 24.22.3, dentro de `app/`. CI: Ubuntu.

| Comprobación | Resultado |
|---|---|
| `npm run arch` | 0 violaciones (408 módulos y 1683 dependencias) |
| `npm run arch:selftest` | 61 infracciones sembradas en 27 reglas, sin falsos positivos |
| `npm run test:ci` | 48 archivos y 375 tests en verde |
| `npm run build` | 504,43 kB iniciales y 126,81 kB transferidos (aviso de ADR-023: 650 kB) |
| E2E en la CI (PR #23, `--workers=1`) | 34 pasan y 2 se omiten a propósito |
| CI de `main` tras cada fusión | `736b256` (#20), `81a0049` (#22), `4775493` (#21) y `e8682ef` (#23): todas en verde |

## 2. Cobertura nueva del sprint

- **Dominio:**
  - invariantes de `Trip` y `TripPlan` contrastadas con el fixture v4;
  - casos negativos de enumerados y UUID (M4).
- **Persistencia:**
  - subida de la base de datos v1 → v2 y v2 → v3, conservando todas las tablas;
  - rollback y anidamiento del `TransactionRunner`;
  - avisos `outdated` y `blocked` entre pestañas;
  - contratos de los repositorios en memoria y Dexie.
- **Migración e import/export:**
  - todos los fixtures legacy, incluidos los edge-cases, contra `ImportTrip`/`ImportTripPlan` reales, sin pérdida (`countTrip`);
  - un v4 ilegible bloquea;
  - restaurar y volver a importar;
  - claves `__proto__` descartadas;
  - retención de respaldos;
  - «Borrar todos los datos» sin tocar `localStorage`.
- **E2E:**
  - crear, editar, duplicar y eliminar viajes, con confirmación y retorno del foco;
  - destino correcto de las notificaciones;
  - aviso de datos de la versión anterior, volcado, «Empezar de cero» y su importación en `/respaldo`;
  - borrar todo.

## 3. Pruebas negativas y de seguridad

- **Autoprueba de arquitectura:** cubre DR-12b, extendida a `dialog`, y DR-13c para las tablas por feature.
- **Sondas de los revisores:** detectaron cuatro huecos, que se corrigieron con test: el import relativo del servicio de Zard (S02), un v4 truncado, claves `__proto__` y enumerados inválidos.
- **PII:** fixtures sintéticos, escaneo de la CI ampliado a `app/src/**/testing`, y respaldo sin PII por defecto (D-07). El volcado de D-30 incluye la PII a propósito, con aviso.

## 4. Pendientes de QA

- E2E del retorno del foco en los diálogos de `/respaldo` (observación O2 de la revisión del #23).
- Avisos locales de `ng lint` («Unused eslint-disable directive»): no aparecen en la CI. Se investigan aparte.
