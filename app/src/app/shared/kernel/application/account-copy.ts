export type CopyAnswer =
  | { readonly kind: 'found'; readonly value: unknown }
  | { readonly kind: 'missing' }
  /** Demasiado tiempo sin contacto con el servidor (`D-92`). */
  | { readonly kind: 'blocked' };

/** Días sin contacto con el servidor tras los que la copia deja de leerse (`D-92`). */
export const COPY_MAX_DAYS = 30;

/**
 * Puerto de salida (TV2-022, `D-82`, `D-92`): copia de los viajes de la cuenta para leerlos sin conexión.
 * Guarda por partes lo que respondió la API. Quien la usa decide qué partes son; nunca datos personales.
 */
export abstract class AccountCopy {
  /** El servidor ha confirmado a la persona: la copia se puede usar. Sin esto no se guarda nada. */
  abstract open(accountId: string): Promise<void>;
  /** El servidor ha respondido: los 30 días vuelven a empezar. */
  abstract contacted(accountId: string): Promise<void>;
  /** No hace nada si la copia de esa cuenta se borró, aunque la borrara otra pestaña. */
  abstract save(accountId: string, tripId: string, part: string, value: unknown): Promise<void>;
  abstract read(accountId: string, tripId: string, part: string): Promise<CopyAnswer>;
  abstract tripIds(accountId: string): Promise<readonly string[]>;
  /** De las partes pedidas, las que faltan o se guardaron antes de `since`. */
  abstract outdated(
    accountId: string,
    tripId: string,
    parts: readonly string[],
    since: number,
  ): Promise<readonly string[]>;
  /** Cuándo se guardó la parte más antigua del viaje. */
  abstract savedAt(accountId: string, tripId: string): Promise<number | null>;
  abstract forgetTrip(accountId: string, tripId: string): Promise<void>;
  /** Al salir o si la sesión se revocó. */
  abstract erase(accountId: string): Promise<void>;
  /** «Borrar todos los datos»: vacía las copias sin cerrar la sesión. */
  abstract clear(): Promise<void>;
  /** Borra las copias de otras cuentas que llevan más de 30 días sin contacto. */
  abstract purge(currentAccountId: string | null): Promise<void>;
  /** Otras cuentas con viajes copiados aquí que esta cuenta aún no ha decidido conservar (`D-153`). */
  abstract undecided(currentAccountId: string): Promise<readonly string[]>;
  /** Esta cuenta conserva la copia de otra: no se le vuelve a preguntar por ella. */
  abstract keep(accountId: string, currentAccountId: string): Promise<void>;
}
