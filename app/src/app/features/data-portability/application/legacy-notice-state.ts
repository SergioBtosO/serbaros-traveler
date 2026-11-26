/**
 * Puerto de salida: si el Viajero cerró el aviso de datos de la versión anterior con «Empezar de
 * cero» (D-30). Se guarda en IndexedDB, nunca en `localStorage`: las claves legacy no se tocan.
 * Adaptador V1: `DexieLegacyNoticeState` (tabla `meta`).
 */
export abstract class LegacyNoticeState {
  abstract isDismissed(): Promise<boolean>;
  abstract dismiss(at: string): Promise<void>;
}
