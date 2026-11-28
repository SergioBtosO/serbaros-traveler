# S04: registro de decisiones del Product Owner

> Continúa la numeración de `S03-decisiones-po.md` (`D-24` a `D-37`).
> Notación: **RN-xx** = regla del informe 01 §6. **Paridad** = el legacy (`legacy/index.html`) se comporta así hoy.

## Ronda 6: cierre de S04 (28-nov-2026)

Son las cuatro preguntas abiertas en §3 de `docs/second-reviews/S04/s04-resolucion.md`.

| ID | Pregunta | Decisión del PO | Cambia respecto al legacy | Afecta a |
|---|---|---|---|---|
| D-38 | P08, M01 y P14 · ¿Entran el Resumen del Planificador, «Limpiar todo el mapa», centrar al tocar un pin y el icono del medio en la insignia antes de cerrar S04, o pasan a S05? | **Se hacen antes de cerrar S04.** M01 desmarca los países y vacía la ruta en edición, como el legacy, con confirmación (D-21). P14: tocar un pin centra el mapa y la insignia del tramo lleva el icono del medio. P08: el Resumen, con cuenta regresiva (RN-08), preparación 0/3 (RN-09), tarjetas de definición y bitácora (RN-10) | No (paridad), salvo la confirmación de D-21 | `planning`, `trips` |
| D-39 | Dashboard frente a Presupuesto · El dashboard estima con la ruta de agenda y en EUR, y Presupuesto con la ruta en edición y en su moneda. ¿Se mantiene? | **Se mantiene, con aviso.** Presupuesto indica que Inicio y Mis viajes estiman con la ruta de agenda y en euros | Sí: el legacy solo tiene una ruta en el dashboard | `planning` (subpestaña Presupuesto), `reporting` |
| D-40 | Formato de importes · Inicio muestra «290 €», las tarjetas «€290» y Presupuesto «€290,00». ¿Se unifica? | **Se unifica en S06**, con los importes reales de Reporting y Balance | — | `reporting`, `finance` (S06) |
| D-41 | Pellizco en un dispositivo físico (S8 de ADR-004) | **Se aplaza a S07** (PWA y móvil). S04 se cierra con el pellizco emulado en E2E (PR #30) | — | ADR-004, S07 |

Además, se confirma el paso a S07 de la caché de Nominatim en IndexedDB y `/config/features.json` (m2 de la segunda opinión de S04).
