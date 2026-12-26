import type { TripId } from '@/shared/kernel/domain/ids';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { Result } from '@/shared/kernel/domain/result';
import type { UploadBundle } from '../domain/upload-bundle';

/** El viaje del dispositivo tal como está ahora, en el formato que admite la cuenta. */
export interface UploadSnapshot {
  readonly bundle: UploadBundle;
  /** Saldo de cada integrante, calculado aquí: la API lo compara con el suyo, céntimo a céntimo. */
  readonly netBalances: readonly { readonly memberId: string; readonly netMinor: number }[];
  /** Datos guardados que la app no sabe leer. */
  readonly unreadable: number;
  /** Portada, recibos y fotos que se quedan aquí (`D-144`). */
  readonly attachments: number;
  readonly myMemberId: string | null;
}

/** Puerto de salida: los datos del dispositivo. */
export abstract class UploadSource {
  /** `null` si el viaje no está en este dispositivo. */
  abstract read(tripId: TripId): Promise<UploadSnapshot | null>;
}

/** Un envío ya escrito. Repetirlo manda exactamente lo mismo. */
export interface PreparedUpload {
  readonly key: string;
  readonly text: string;
  readonly digest: string;
}

export interface UploadNotice {
  readonly code: string;
  readonly count: number;
}

export type SendResult =
  | {
      readonly kind: 'stored';
      readonly alreadyInAccount: boolean;
      readonly notices: readonly UploadNotice[];
    }
  /** Sin respuesta: puede que se haya guardado. */
  | { readonly kind: 'unknown' }
  /** Hay un viaje con ese id en otra cuenta. */
  | { readonly kind: 'taken' }
  | {
      readonly kind: 'rejected';
      readonly error: DomainError;
      /** Se rechazó antes de mirar el viaje (sesión, límite…): no dice si un envío anterior llegó. */
      readonly unprocessed?: boolean;
    };

/** Puerto de salida: la cuenta. */
export abstract class UploadGateway {
  abstract prepare(
    snapshot: Pick<UploadSnapshot, 'bundle' | 'netBalances'>,
  ): Promise<PreparedUpload>;
  abstract send(upload: PreparedUpload): Promise<SendResult>;
  /** ¿Lo ha subido esta cuenta y sigue en ella? `unknown` si no se puede preguntar. */
  abstract find(tripId: TripId): Promise<'uploaded' | 'missing' | 'unknown'>;
  /** Títulos de la cuenta con el mismo nombre y las mismas fechas. */
  abstract hasSimilar(definition: UploadBundle['trip']['definition']): Promise<boolean>;
  /** Une la cuenta con su ficha de integrante. `false` si no se ha podido: se puede hacer después. */
  abstract linkMe(tripId: TripId, memberId: string): Promise<boolean>;
}

/** Puerto de salida: copiar un viaje del dispositivo con ids nuevos. */
export abstract class DeviceTripCopier {
  abstract copy(tripId: TripId): Promise<Result<string, DomainError>>;
}
