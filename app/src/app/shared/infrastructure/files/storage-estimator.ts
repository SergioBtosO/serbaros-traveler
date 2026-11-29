import { Injectable } from '@angular/core';

export interface StorageEstimateSnapshot {
  readonly usageBytes: number | null;
  readonly quotaBytes: number | null;
}

/**
 * Envoltorio de `navigator.storage` (ADR-017): `estimate()` para el aviso de cuota (D1c-1) y
 * `persist()` para pedir que el navegador no desaloje los datos. Ambos son opcionales en el navegador
 * (Safari antiguo, WebView): si no existen, se responde «no se sabe» y se sigue.
 * Separado del adaptador para poder simular la cuota en los tests.
 */
// En la raíz: así no hace falta otra línea en `shared-infrastructure.providers.ts`.
@Injectable({ providedIn: 'root' })
export class StorageEstimator {
  async estimate(): Promise<StorageEstimateSnapshot> {
    try {
      const estimate = await globalThis.navigator?.storage?.estimate?.();
      return {
        usageBytes: typeof estimate?.usage === 'number' ? estimate.usage : null,
        quotaBytes: typeof estimate?.quota === 'number' ? estimate.quota : null,
      };
    } catch {
      return { usageBytes: null, quotaBytes: null };
    }
  }

  /** Pide almacenamiento persistente. Devuelve `false` si el navegador lo niega o no lo admite. */
  async persist(): Promise<boolean> {
    try {
      return (await globalThis.navigator?.storage?.persist?.()) ?? false;
    } catch {
      return false;
    }
  }
}
