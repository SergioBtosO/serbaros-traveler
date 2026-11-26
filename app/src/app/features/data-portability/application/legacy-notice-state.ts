/**
 * Puerto de salida: estado del aviso y del volcado legacy (D-30, D-37). Se guarda en IndexedDB,
 * nunca en `localStorage`. Adaptador V1: `DexieLegacyNoticeState` (tabla `meta`).
 */
export abstract class LegacyNoticeState {
  abstract isDismissed(): Promise<boolean>;
  abstract dismiss(at: string): Promise<void>;
  abstract hasExported(): Promise<boolean>;
  abstract markExported(at: string): Promise<void>;
}
