# ADR-013: Fuente legacy de producción y comportamientos no replicados

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
La fuente funcional es la captura de producción del 25-nov (`legacy/index.html`, `5279957d…8001`), según la decisión D1 del PO. Contiene comportamientos contrarios al principio "no borrar ni reescribir sin backup" (D1c, 01 §7.3–7.4, 02 §3.5), además de acciones destructivas sin confirmación (01 §9.1).

## Decisión
- `legacy/index.html` es inmutable: la CI verifica `SHA256SUMS` y se registra la procedencia. El script `/.netlify/scripts/hud` no forma parte de la fuente.
- Cada fila de la matriz de paridad se clasifica como **replicar**, **corregir** (con su ADR) o **pendiente del PO**.
- **No se replican**:
  1. Borrar portadas de más de 500 KB cuando se llena la cuota, o perder datos en silencio si falla el reintento. Se sustituye por un error visible y opciones (ADR-017).
  2. Que importar varios viajes reemplace todos sin backup (ADR-014).
  3. Que importar un viaje sobrescriba por título (ADR-014).
  4. IDs de parada compartidos entre rutas (ADR-019).
  5. Renderizado vulnerable (ADR-016).
  6. "Restaurar ruta Eurotrip" sin confirmación y con datos reales (ADR-007).
- **Sí se lee** el formato de datos real: el export unificado, v4 y v3/v2 (ADR-005).
- Acciones destructivas sin confirmación (eliminar viaje, parada, integrante, partida, pago, aporte, tarea, entrada; borrar historial): propuesta por defecto de **deshacer** (toast con "Deshacer" y snapshot en memoria) para las acciones frecuentes, y **confirmación** para eliminar un viaje. Pendiente del PO.

## Alternativas
1. Paridad estricta, incluidos los defectos: riesgo de pérdida de datos.
2. Rediseño libre: pierde la referencia verificable.

## Consecuencias
- (+) Paridad trazable y segura.
- (−) Diferencias de comportamiento visibles que habrá que comunicar.

## Requiere aprobación del PO
**Sí**:
- confirmaciones y deshacer (F-Q9): **decidido**, D-21 (confirmar siempre, sin deshacer en V1);
- aprobación sin validación (F-Q1);
- lista de correcciones.

Se recomienda además avisar a los usuarios actuales de que exporten un backup (guía §7).
