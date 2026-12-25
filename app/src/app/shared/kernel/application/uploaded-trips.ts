import { domainError, type DomainError } from '../domain/domain-error';

/**
 * `sending`: salió hacia la cuenta y no se sabe si llegó. `uploaded`: esta persona lo subió desde aquí.
 */
export type UploadState = 'sending' | 'uploaded';

/**
 * Puerto de salida (TV2-023, `D-94`): qué viajes de este dispositivo se subieron a una cuenta. El original
 * se conserva intacto y en solo lectura, también sin sesión: por eso no depende de `AccountTrips`.
 *
 * **Es síncrono a propósito**, como `AccountTrips`: se pregunta antes de elegir quién atiende un cambio.
 * `load` lo lee antes de abrir la app y al volver a la pestaña.
 */
export abstract class UploadedTrips {
  abstract load(): Promise<void>;
  abstract state(tripId: string): UploadState | null;
  abstract note(tripId: string, state: UploadState): Promise<void>;
  /** No llegó a subirse. Un viaje ya marcado `uploaded` no se olvida. */
  abstract notSent(tripId: string): Promise<void>;
  abstract onChange(listener: () => void): void;

  /** El original ya no se cambia. */
  isReadOnly(tripId: string): boolean {
    return this.state(tripId) === 'uploaded';
  }
}

/** El código empieza por `ACCOUNT_`: las pantallas ya enseñan ese texto tal cual. */
export const uploadedTripError = (): DomainError =>
  domainError(
    'ACCOUNT_TRIP_UPLOADED',
    'Este viaje ya está en tu cuenta y aquí solo se puede leer. Entra en tu cuenta para cambiarlo, o duplícalo.',
  );
