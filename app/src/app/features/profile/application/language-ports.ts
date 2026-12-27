import type { Language } from '@/shared/kernel/domain/language';

/** Puerto de salida: el idioma elegido en este dispositivo (`D-166`). Síncrono, como el del tema. */
export abstract class LanguagePreferenceStore {
  /** `null`: nadie ha elegido todavía. */
  abstract read(): Language | null;
  /** Devuelve false si no se pudo guardar. */
  abstract write(language: Language): boolean;
  abstract clear(): boolean;
}

/** Puerto de salida: si este despliegue ofrece más idiomas (`D-163`). `null`: no se pudo saber. */
export abstract class LanguageSwitch {
  abstract enabled(): Promise<boolean | null>;
}
