/** Por qué la cuenta no responde, sin detalles de red. */
export type AccountProblem = 'offline' | 'unavailable' | 'session-expired' | 'session-revoked';

/**
 * Puerto de salida (TV2-011, `D-82`): qué viajes viven en la cuenta. El resto, y todos si no hay sesión,
 * viven en el dispositivo. **Es síncrono a propósito**: elegir el repositorio no puede meter una espera
 * dentro de una transacción de IndexedDB. La historia de acceso lo implementa y lo rellena al entrar.
 */
export abstract class AccountTrips {
  /** Sin sesión no sale ninguna petición. */
  abstract signedIn(): boolean;
  abstract has(tripId: string): boolean;
  /** La cuenta ha devuelto su lista completa de viajes. */
  abstract listed(tripIds: readonly string[]): void;
  /** Los viajes del dispositivo siguen funcionando: solo hay que avisar y, si toca, pedir entrar. */
  abstract failed(problem: AccountProblem): void;
}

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
