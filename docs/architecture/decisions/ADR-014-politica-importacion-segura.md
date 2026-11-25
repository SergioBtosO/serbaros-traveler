# ADR-014: Política de importación segura y respaldo

- **Estado:** Aceptado por el PO el 25-nov-2026, decisión D-06 (importar como copia con vista previa; reemplazo opcional con backup). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
Producción reemplaza todos los viajes al importar un archivo con `trips[]` (solo confirma con un texto ambiguo) y sobrescribe por título al importar un solo viaje, sin confirmación. No valida el tamaño, el MIME, el esquema ni la versión. Las portadas importadas acaban en `style` sin validar (01 §7.3, 02 §5.2, §7.1).

## Decisión
- **Pipeline**:
  1. `FilePicker`;
  2. límite de tamaño (se propone 50 MB, PO);
  3. detección de formato (nativo v5 / unificado v4 / multi-viaje v4 / un viaje v3);
  4. validación de esquema en el ACL (zod en `infrastructure`);
  5. saneamiento (`SafeUrl`; imágenes `image/jpeg|png|webp` verificadas por magic bytes y convertidas a Blob; campos desconocidos descartados con aviso);
  6. `ImportPlan` con vista previa.
- **Identidad**: los conflictos se detectan por `id`/`legacyId`. El **título nunca es clave**; solo genera un aviso de "posible duplicado".
- **Estrategias**:
  - (a) **importar como copia** (por defecto; IDs nuevos);
  - (b) reemplazar viajes coincidentes por id, elegidos uno a uno;
  - (c) reemplazar todo, solo con confirmación explícita.

  En (b) y (c) se hace **siempre** antes un snapshot automático en `backups`, con opción de descarga y `RestoreBackup`.
- La aplicación se hace en una transacción, con un resumen posterior.
- El export nativo pasa a `version: 5` (modelo nuevo, con adjuntos opcionales).
- Si el PO lo pide, existe la opción de exportar en "formato legacy v4" para volver a la app antigua.
- `DuplicateTrip` reutiliza snapshot → "importar como copia".

## Alternativas
1. Replicar producción: pérdida de datos.
2. Fusión automática campo a campo: complejidad y riesgo financiero, sin necesidad demostrada.

## Consecuencias
- (+) Ninguna importación destruye datos sin un backup restaurable.
- (−) Un paso más en la UX (la vista previa).

## Requiere aprobación del PO
**Sí**:
- estrategia por defecto y clave de identidad (F-Q10, T-Q2);
- formatos y versiones soportados (T-Q1);
- límite de tamaño;
- export compatible con v4.
