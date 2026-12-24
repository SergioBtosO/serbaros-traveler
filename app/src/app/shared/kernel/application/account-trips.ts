import type { DomainError } from '../domain/domain-error';

/** Por qué la cuenta no responde, sin detalles de red. */
export type AccountProblem = 'offline' | 'unavailable' | 'session-expired' | 'session-revoked';

/**
 * Puerto de salida (TV2-011, `D-82`): qué viajes viven en la cuenta. El resto, y todos si no hay sesión,
 * viven en el dispositivo. **Es síncrono a propósito**: elegir el repositorio no puede meter una espera
 * dentro de una transacción de IndexedDB. Lo implementa `AccountSession` (profile).
 */
export abstract class AccountTrips {
  /** Sin sesión no sale ninguna petición. */
  abstract signedIn(): boolean;
  abstract has(tripId: string): boolean;
  /** Estos viajes están en la cuenta: los ha devuelto o los acaba de crear. No olvida los que ya sabía. */
  abstract listed(tripIds: readonly string[]): void;
  /** Los viajes del dispositivo siguen funcionando: solo hay que avisar y, si toca, pedir entrar. */
  abstract failed(problem: AccountProblem): void;
}

/**
 * Texto de los fallos propios de la cuenta (`ACCOUNT_*`), que ya vienen redactados para la persona, o
 * `null` si el error es de otra clase.
 */
export const accountErrorMessage = (error: DomainError): string | null =>
  error.code.startsWith('ACCOUNT_') ? error.message : null;

/** No se pudo leer un viaje de la cuenta: no es culpa del navegador ni del dispositivo. */
export const ACCOUNT_TRIP_UNREADABLE =
  'Este viaje está en tu cuenta y ahora no se puede leer. Comprueba la conexión y que tu sesión siga abierta.';

/** Sin cuenta: todo está en el dispositivo. */
export class NoAccountTrips extends AccountTrips {
  signedIn(): boolean {
    return false;
  }
  has(): boolean {
    return false;
  }
  listed(): void {
    // Sin cuenta.
  }
  failed(): void {
    // Sin cuenta.
  }
}
