# Runbook de respaldo, restauración y actualización (V1)

> Alcance: **Traveler V1 (`1.0.0`)** · Arquitectura local-first (`IndexedDB` / Dexie + Service Worker Angular).
> Referencias normativas: `ADR-005` (respaldo y migración), `ADR-008` (PWA/SW), `ADR-009` (IndexedDB/Dexie), `D-30`, `D-37`, `D-46`, `D-57`.

---

## 1. Respaldo y restauración para la persona usuaria (`/respaldo`)

### 1.1 Generar un respaldo completo

1. Abrir **Mi perfil → Respaldo y datos** (`/respaldo`).
2. Marcar según necesidad:
   - **Incluir datos personales de los integrantes y localizadores de reservas** (necesario para restaurar datos completos de viajeros; guardar el `.json` en un lugar seguro).
   - **Incluir portadas, fotos y recibos** (incrusta adjuntos en el JSON; límite de importación **50 MB**, límite por foto **15 MB**).
3. Pulsar **Descargar respaldo JSON**.

### 1.2 Restaurar desde un respaldo (instalación limpia o recuperación)

1. Abrir `/respaldo` y seleccionar el archivo `.json` en **Archivo JSON (máximo 50 MB)**.
2. Revisar la **vista previa** (`import-preview`):
   - Formato detectado (`v6` de Traveler, export unificado legacy o `multitrip v4`).
   - Conteo de paradas, integrantes y reservas por viaje.
   - Avisos de conflicto o coincidencia de título (Traveler V1 **nunca sobrescribe silenciosamente** viajes existentes: importa como copia o conserva ambos).
3. Pulsar **Importar** y comprobar el mensaje de confirmación.

---

## 2. Migración desde Traveler legacy (`LocalStorage`)

Claves legacy detectadas automáticamente sin borrarlas ni modificarlas:

- `serbaros_tracker_multitrip_v4`
- `geotracker_saved_map_v3`
- `geotracker_saved_map_v2`
- `serbaros_traveler_theme_v1`
- `serbaros_traveler_profile_v1`

Procedimiento seguro (`D-30`, `D-37`):

1. Al detectar claves legacy, el shell muestra el aviso **«Hemos encontrado datos de la versión anterior»**.
2. Pulsar **Exportar mis datos**, aceptar el aviso de PII y descargar `traveler-datos-version-anterior-YYYY-MM-DD.json`.
3. Importar ese archivo en `/respaldo` y verificar que los viajes aparecen en `/viajes`.
4. Opcionalmente, tras confirmar que los datos están en `/viajes`, usar la acción de borrado de claves legacy (con confirmación explícita). Nunca se borran claves legacy sin exportación previa.

---

## 3. Actualizaciones de esquema `IndexedDB` (`TravelerDb`)

- Base de datos: `serbaros-traveler`.
- Versiones publicadas: `v1` (`profile`) → `v2` (`trips`, `tripPlans`, `backups`, `migrations`, `legacyPayloads`) → `v3` (`meta`) → `v4` (`activity`) → `v5` (`bookingGates`, `bookingItems`, `agendaEntries`, `experiences`, `files`) → `v6` (`payments`, `commonFunds`, `tripExchangeRates`) → `v7` (`geocodeCache`).
- Todas las versiones `v2..v7` son aditivas: **nunca eliminan ni truncan registros existentes**.
- Si otra pestaña mantiene abierta una versión anterior y bloquea el upgrade, `TravelerDb` emite `blocked` / `outdated` en el banner `tr-local-store-banner` para pedir el cierre de la otra pestaña.

---

## 4. Actualización de la PWA (`Service Worker N → N+1`, `D-57`)

1. Al publicar una nueva build en Netlify, `/ngsw.json` cambia de hash (servido siempre con `Cache-Control: no-cache`).
2. `SwUpdateAdapter` detecta `VERSION_READY` detrás de `AppUpdatePort` y muestra el banner no intrusivo: **«Hay una versión nueva disponible · Recargar»**.
3. La persona usuaria decide cuándo pulsar **Recargar** (o la actualización entra en el siguiente arranque en frío).
4. Si el navegador pierde un chunk diferido previo (`VERSION_INSTALLATION_FAILED` / `unrecoverable`), `AppUpdateBannerComponent` muestra el aviso de alerta con **Recargar** para recuperar la aplicación sin pantalla en blanco.

---

## 5. Verificación automatizada

La batería de restore y upgrade se valida en `app/e2e/upgrade/restore-upgrade.spec.ts` (`npm run e2e`).
