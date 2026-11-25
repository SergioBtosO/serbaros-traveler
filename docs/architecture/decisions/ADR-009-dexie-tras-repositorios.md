# ADR-009: Dexie/IndexedDB detrás de repositorios

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
El legacy serializa todo el almacén, imágenes incluidas, en cada `saveState` (71 llamadas; 02 §3.1, §7.4). AGENTS.md prohíbe que los componentes accedan a LocalStorage o IndexedDB.

## Decisión
- Una BD Dexie, `traveler`, definida en `shared/infrastructure/TravelerDb` (dueño único). Tablas por raíz, más `files`, `activity`, `backups`, `migrations` y `meta` (hexagonal §7). Índices `tripId` en todas las tablas de viaje y `[tripId+sourceKey]` en `bookingItems`.
- Repositorios por raíz (puertos en `application`, adaptadores `Dexie*`) con mappers registro ↔ dominio. Cada escritura se hace por raíz: no se reescribe el almacén completo.
- `TransactionRunner` para los casos multiraíz, sin IO externo dentro.
- Las versiones del esquema se gestionan con `db.version(n).upgrade()` y tests.
- Tests de contrato con `fake-indexeddb`.
- Tema: `ThemePreferenceStore` sobre LocalStorage (lectura síncrona antes del primer render; clave legacy compatible).
- Sin caché global en memoria del almacén. Los stores de UI (Signals) se alimentan de consultas.

## Alternativas
1. IndexedDB nativo: API verbosa y sin control de versiones cómodo.
2. `localForage` o almacenamiento clave-valor: sin índices ni transacciones.
3. SQLite WASM u OPFS: es prematuro.

## Consecuencias
- (+) Rendimiento, transacciones y repositorios intercambiables (V2 API).
- (−) Hay que mantener los mappers y el upgrade del esquema.

## Requiere aprobación del PO
**No**.
