# ADR-007: Privacidad y minimización de PII

- **Estado:** Aceptado por el PO el 25-nov-2026, decisión D-07 (PII opcional; export sin PII por defecto; F-Q7 «Líder» abierta). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
Hay datos personales de terceros en claro: documento, fecha de nacimiento, teléfono, correo, localizadores, recibos y fotos (02 §7.2). Viajan en el export. El historial guarda nombres. "Cerrar sesión" no borra los viajes y "Borrar todo" deja las claves v3/v2. El código incrusta historial real (`DEFAULT_USER_BACKUP`). AGENTS.md y la guía sitúan la PII en el perfil, pero en realidad está en los integrantes (C1).

## Decisión
- La PII se modela como `PersonalData` dentro de `Member`. Solo se piden los campos activados en `memberFieldsConfig`; por defecto, ninguno sensible es obligatorio.
- El export tiene opciones explícitas para incluir o excluir datos personales, localizadores y adjuntos, con un aviso de PII. Por defecto se propone **excluir** (pendiente del PO).
- La bitácora y las notificaciones guardan IDs; los nombres se resuelven al leer.
- `Logger` no registra payloads. Los fixtures y los tests son sintéticos. `DEFAULT_USER_BACKUP` y el preset real no se portan; una demo, si la hay, será sintética.
- `DataEraser` borra la BD `traveler` (todas las tablas y blobs), el tema y, si el PO lo aprueba, las claves legacy.
- Sin cifrado local en V1 por defecto, porque la clave estaría en el mismo navegador. Se reevalúa en V3 con almacenamiento seguro nativo.
- Sin terceros pasivos (ADR-016), y sin teselas de mapa base de terceros en V1 (ADR-004). Nominatim solo bajo acción explícita (ADR-015).
- Hay que corregir AGENTS.md y la guía §3.7 sobre la PII del perfil (C1).

## Alternativas
1. Cifrar IndexedDB con WebCrypto y una clave derivada de una contraseña: añade UX y riesgo de pérdida. Opcional en el futuro.
2. Eliminar los campos sensibles: rompe la paridad (RN-11).

## Consecuencias
- (+) Menos superficie de exposición y export controlado.
- (−) Los backups sin PII no restauran el viaje completo; hay que avisarlo.

## Requiere aprobación del PO
**Sí**:
- mantener o cifrar la PII y los PNR, y si van en el export por defecto (T-Q4);
- recibos (T-Q5);
- eliminar el preset (T-Q6, F-Q16);
- semántica de cerrar sesión (T-Q11): **decidida**, D-20 (borra solo el perfil);
- alcance de "Borrar todo" (F-Q11);
- qué datos ve cada rol (F-Q7): **decidido para V1**, D-23 (sin roles; texto honesto);
- retención de los adjuntos (F-Q12).

## Nota por D-30 (PO, 26-nov-2026): exportación completa de los datos legacy
- «Exportar mis datos» (aviso de datos de la versión anterior y `/respaldo`) descarga una copia **completa** de las claves legacy, **con PII** de los integrantes. Es la excepción explícita a «sin PII por defecto»: el volcado sirve para que el PO cargue los viajes del usuario.
- Antes de descargar se muestra un aviso claro: el archivo contiene datos personales de los integrantes (documento, fecha de nacimiento, teléfono y correo) y solo debe enviarse a sergio.barrientos@serbaros.com.
- El respaldo nativo v5 (`ExportBackup`) sigue excluyendo PII, localizadores y adjuntos por defecto (D-07, D-27).

## Nota por D-37 (PO, 26-nov-2026): limpieza opcional de claves legacy tras el volcado
- Una vez descargado el volcado legacy (D-30) y tras confirmación explícita (D-21), la app ofrece borrar `serbaros_tracker_multitrip_v4`, `geotracker_saved_map_v3` y `geotracker_saved_map_v2` para reducir la duplicación de datos personales en `localStorage` sin perder la copia descargada.
- `serbaros_traveler_theme_v1` y `serbaros_traveler_profile_v1` permanecen intactos.

