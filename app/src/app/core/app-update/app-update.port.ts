import type { Signal } from '@angular/core';

/**
 * Puerto de actualización de la PWA en `core/` (ADR-008, D-57).
 * Mantiene `SwUpdate` aislado en su adaptador para no acoplar la UI ni los módulos de dominio.
 */
export abstract class AppUpdatePort {
  abstract readonly updateAvailable: Signal<boolean>;
  abstract readonly unrecoverable: Signal<boolean>;
  abstract readonly currentHash?: Signal<string | null>;
  abstract activateUpdate(): Promise<boolean>;
  abstract checkForUpdate(): Promise<boolean>;
  abstract recover?(): Promise<void>;
}
