# Plantilla de feature hexagonal (TVA-005)

> Las rutas son relativas a `app/` (ADR-022), y los comandos `npm run …` se ejecutan dentro de esa carpeta.
> Referencia ejecutable: `src/app/features/profile/` (tema con `ThemePort`, D-11). Normas: `hexagonal-architecture.md` §1, §2, §6 y §9. Las comprueban `npm run lint`, `npm run arch` y `npm run arch:selftest` en la CI.
>
> **No confundir:** `src/app/core/` es el código transversal de Angular de la app (shell, guards, logger), y `src/app/shared/core/` es código de Zard copiado por la CLI.

## 1. Estructura

```text
src/app/features/<feature>/
  domain/                      # TypeScript puro: tipos, VOs, invariantes. Sin Angular, RxJS, DOM ni globales.
    <concepto>.ts
    <concepto>.spec.ts
  application/                 # Casos de uso y puertos de salida. Sin Angular ni RxJS: devuelve valores o Promise.
    <puerto>.ts                #   export abstract class <Puerto> { … }   (sirve de token de DI)
    <comando>.use-case.ts      #   export class <Comando> { constructor(private readonly puerto: <Puerto>) {} execute(…) }
    <consulta>.query.ts
    *.spec.ts                  #   con dobles de testing/
  infrastructure/              # Adaptadores concretos de los puertos (Dexie, localStorage, HTTP…).
    dexie/<repositorio>.ts     #   Repositorios Dexie: reciben TravelerDb (shared/infrastructure/db) por DI (DR-13b).
    <tecnologia>/<adaptador>.ts
    <tecnologia>/<adaptador>.spec.ts   # pasa el test de contrato del puerto
  presentation/                # Componentes standalone, stores de UI con Signals. Solo llama a casos de uso.
                               # Plantilla > 30 líneas o estilos > 20: <nombre>.html / .css con templateUrl / styleUrl (DR-16).
    <vista>.component.ts
    <vista>.store.ts
  testing/                     # Dobles en memoria y tests de contrato. Excluido del build de la app.
    in-memory-<puerto>.ts
    <puerto>.contract.ts
  <feature>.providers.ts       # Composición DI: puerto → adaptador, casos de uso con useFactory + deps.
  public-api.ts                # Lo único que otras features pueden importar (DR-07): tipos y contratos de lectura.
  ui.ts                        # Componentes y su estado o guards de UI que el shell monta (DR-15b): solo reexporta de su presentation.
  <feature>.routes.ts          # Rutas lazy de la feature, si las tiene (el shell las carga).
```

No crees capas vacías por simetría. `notifications` y `reporting`, por ejemplo, no tienen `domain` propio (§2).

## 2. Pasos para una feature nueva

1. **Dominio.** Modela el lenguaje del contexto (domain-model.md). Una entidad solo si tiene identidad y ciclo de vida; un VO para valores validados. Errores esperados como `Result<T, DomainError>` con código en MAYÚSCULAS (`shared/kernel/domain`).
2. **Puerto de salida** en `application/` como `abstract class`. Pide solo lo que necesitan los casos de uso.
3. **Casos de uso**: una clase por intención (`CreateTrip`, `GetTripQuery`). Reciben sus puertos por constructor. El tiempo y los IDs llegan por `Clock` e `IdGenerator` (kernel), nunca por `Date.now()` o `crypto` (DR-03).
4. **Doble en memoria** del puerto en `testing/`, y un **test de contrato** (`<puerto>.contract.ts`) que deben pasar el doble y el adaptador real.
5. **Adaptador** en `infrastructure/<tecnologia>/`. Captura los fallos de la tecnología y los traduce a lo que promete el puerto.
6. **Composición** en `<feature>.providers.ts`:
   ```ts
   export function provide<Feature>Feature(): EnvironmentProviders {
     return makeEnvironmentProviders([
       { provide: <Puerto>, useClass: <Adaptador> },
       { provide: <CasoDeUso>, useFactory: (p: <Puerto>) => new <CasoDeUso>(p), deps: [<Puerto>] },
     ]);
   }
   ```
   Regístrala en `app.config.ts` o, si la feature es lazy, en `providers` de su ruta.
7. **Presentación**: un store con Signals que inyecta casos de uso (nunca puertos ni adaptadores) y componentes standalone `OnPush` con prefijo `tr-`. Usa componentes Zard de `@/shared/components/*`. Las composiciones de marca van en `shared/ui`.
8. **public-api.ts y ui.ts**: `public-api.ts` exporta solo lo que otra feature necesite consultar. Si el shell monta componentes de la feature (por ejemplo el selector de tema en la cabecera), se exportan junto a su estado o guards de UI en `ui.ts`, nunca importando `presentation/` directamente.
9. **Verifica**: `npm run verify` (lint, typecheck, arch, casos, tests, build, E2E).

## 3. Lo que bloquea la CI

| Si haces esto… | Falla | Regla |
|---|---|---|
| `import { signal } from '@angular/core'` en domain o application | `npm run arch` | DR-02 |
| `Date.now()`, `new Date()`, `Math.random()`, `window` o `crypto` en domain o application | `npm run lint` | DR-03 |
| Importar un adaptador desde presentation o application | `npm run arch` | DR-04, DR-05, DR-10 |
| Importar el interior de otra feature | `npm run arch` | DR-07 |
| Importar desde el shell algo de una feature que no sea `public-api.ts`, `ui.ts`, `*.providers.ts` o `*.routes.ts` | `npm run arch` | DR-15 |
| Importar un doble de `testing/` fuera de los tests | `npm run arch` | testing |
| Un paquete npm en domain o application | `npm run arch` | DR-02b |
| Un ciclo de imports | `npm run arch` | DR-09 |
| `innerHTML`, `[innerHTML]` (o `[innerHtml]`), `srcdoc`, `document.write` o `bypassSecurityTrust*` | `npm run lint` | DR-12 |
| `localStorage` o `indexedDB` fuera de sus adaptadores | `npm run lint` | DR-13 |

## 4. Ejemplo: profile (tema)

| Pieza | Archivo |
|---|---|
| Dominio | `domain/theme.ts`: `ThemeName`, `parseTheme`, `toggleTheme` |
| Puerto | `application/theme-preference-store.ts`: `ThemePreferenceStore` (síncrono: excepción documentada en `hexagonal-architecture.md` §3) |
| Casos de uso | `application/get-theme.query.ts`, `application/set-theme.use-case.ts` |
| Adaptador | `infrastructure/theme/local-storage-theme-store.ts` (clave legacy `serbaros_traveler_theme_v1`) |
| Arranque sin parpadeo | `infrastructure/theme/theme-boot.js`, externo por la CSP y copiado al build desde `angular.json` |
| Composición | `profile.providers.ts` |
| Presentación | `presentation/theme.store.ts` (Signals) y `presentation/theme-toggle.component.ts`, que el shell monta a través de `ui.ts` |
| Pruebas | dominio, casos de uso, contrato (memoria y localStorage), store con TestBed y E2E |

## 5. Patrones añadidos en S03

| Necesidad | Cómo | Ejemplo |
|---|---|---|
| Escribir varias raíces a la vez | `TransactionRunner.run(async () => …)` del kernel en el caso de uso. Dentro solo se espera a los repositorios | `DeleteTrip`, `DuplicateTrip` |
| No pisar lo que otra pestaña guardó | El caso de uso llama a `touch(meta, clock.now())` y el repositorio comprueba `meta.version − 1` (`ConcurrencyConflictError`) | `TripRepository`, `TripPlanRepository` |
| Cascadas a otras features | Puerto ACL en tu `application` (`TripDependents`) y adaptador en tu `infrastructure/acl` sobre la `public-api` de la otra | `PlanningTripDependents` |
| Datos o comandos de otra feature | Puerto ACL del consumidor | `CurrentTravelerReader` → `ProfileCurrentTravelerReader`, `TripCatalog` → `TripsCatalog` |
| Tablas Dexie | Pide al dueño de `shared/infrastructure/db` tu `<feature>-tables.ts` (DR-13c) | `TripsDbTables` |
| Composición | Si la feature es del shell, su `provide<F>Feature()` va en `core/shell/shell.routes.ts` (diferido, ADR-023), no en `app.config.ts` | trips, planning |
| Un modal | Ruta con `outlet: 'modal'` en `<feature>.routes.ts` y `<z-dialog>` declarativo (DR-12) | `TRIP_MODAL_ROUTES` (M02) |
| Ciclo de vida de IndexedDB | `LocalStoreStatus` (kernel); el shell ya muestra el aviso | — |
