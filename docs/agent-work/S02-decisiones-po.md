# S02: registro de decisiones del Product Owner

> Mini-ronda del PO al abrir S02, acordada en la segunda opinión de S00 (#5) y recordada en S01 (`S01-informe.md` §7).
> Continúa la numeración de `S00-decisiones-po.md` (D-01 a D-19).
> Notación: **RN-xx** = regla del informe 01 §6. **Paridad** = el legacy (`legacy/index.html`) se comporta así hoy.

## Ronda 3: shell, perfil y acciones destructivas (25-nov-2026)

| ID | Pregunta | Decisión del PO | Cambia respecto al legacy | Afecta a |
|---|---|---|---|---|
| D-20 | T-Q11 · ¿Cerrar sesión borra los viajes? | **No, como el legacy.** Cerrar sesión pide confirmación y borra solo el perfil del Viajero. Los viajes se quedan en el dispositivo, y para volver a entrar basta con escribir el nombre. «Borrar todos los datos» sigue siendo una acción aparte, cuyo alcance se decide con F-Q11 en S03. | No. Es paridad (legacy l. 2249 y 14432) | `profile` (`SignOut`), TV1-018, RN-68, ADR-007 |
| D-21 | F-Q9 · ¿Confirmación o deshacer en las acciones destructivas que el legacy hace sin preguntar? | **Confirmar siempre.** Todo borrado iniciado por el usuario pide confirmación con un diálogo (`alert-dialog` de Zard) que nombra lo que se borra. Afecta a viajes, entradas de bitácora, agenda, gastos, pagos y aportes. No hay borrado silencioso ni deshacer en V1. | Sí. El legacy borra sin preguntar las entradas de bitácora, agenda, gastos, pagos y aportes (RN-10, RN-52, RN-63) | TV1-017 y todas las features con borrado (S03, S05, S06), ADR-013 |
| D-22 | ¿Se añade breadcrumb al shell? | **No, como el legacy.** El header muestra el título de la página, y las subpantallas tienen un botón «Volver». No se instala `breadcrumb` de Zard. | No. Es paridad | TV1-015, shell |
| D-23 | F-Q7 · ¿Quién es el «Líder»? | **Texto honesto, sin roles en V1.** «Solo el Líder ve estos datos» se sustituye por un texto que explica dónde se guardan los datos: solo en este dispositivo, y no entran en el respaldo salvo que se marque la casilla (D-07). El rol de organizador con permisos reales se define en V2. | Sí, solo en el texto. El legacy promete un control de acceso que no existe (RN-12) | `trips` (configuración de integrantes), S03, ADR-007 |

### Consecuencias
- **D-20:** `SignOut` borra solo el perfil (`serbaros_traveler_profile_v1` y su equivalente en IndexedDB a partir de S03). El diálogo reproduce el texto del legacy: «Tus viajes se quedan guardados en este dispositivo…».
- **D-21:**
  - un patrón único de confirmación en `shared/ui`, que se reutiliza en todas las features;
  - las pruebas E2E de cada borrado comprueban que cancelar no borra nada;
  - la matriz de paridad marca RN-10, RN-52 y RN-63 como **cambio aprobado**.
- **D-22:** el informe 03 §5 deja de prever `breadcrumb` para S02.
- **D-23:** el texto exacto se fija con el diseño de la configuración de integrantes en S03; la intención queda aprobada aquí. RN-12 pasa a **cambio aprobado**.
