import type { AccountApi } from '@/shared/infrastructure/http/account-api';
import { accountError, type ErrorContext } from '@/shared/infrastructure/http/account-errors';
import { ApiError } from '@/shared/infrastructure/http/api-error';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import { domainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  UploadGateway,
  type PreparedUpload,
  type SendResult,
  type UploadSnapshot,
} from '../../application/upload-ports';

const rejected = () =>
  domainError(
    'UPLOAD_REJECTED',
    'La cuenta no ha aceptado el viaje y no se ha guardado nada. Tu viaje sigue aquí como estaba.',
  );
const ERRORS: ErrorContext = {
  conflict: rejected,
  missing: rejected,
  codes: {
    IMPORT_BALANCE_MISMATCH: () =>
      domainError(
        'UPLOAD_BALANCE_MISMATCH',
        'Los saldos calculados aquí y en la cuenta no coinciden, así que no se ha guardado nada. Tu viaje sigue aquí como estaba.',
      ),
    IMPORT_BUNDLE_INCONSISTENT: rejected,
    REQUEST_INVALID: rejected,
    CONTENT_DIGEST_MISMATCH: () =>
      domainError('UPLOAD_DAMAGED', 'El viaje no ha llegado entero. Inténtalo otra vez.'),
    COLLECTION_LIMIT_REACHED: () =>
      domainError(
        'UPLOAD_NO_ROOM',
        'No cabe en tu cuenta: ha llegado al máximo de viajes o de espacio para archivos. Prueba a subirlo sin los adjuntos.',
      ),
    PAYLOAD_TOO_LARGE: () => domainError('UPLOAD_TOO_LARGE', 'El viaje ocupa más de 5 MB.'),
  },
};

const normal = (title: string) => title.trim().toLowerCase();

export class AccountUploadGateway extends UploadGateway {
  constructor(
    private readonly api: AccountApi,
    private readonly ids: IdGenerator,
  ) {
    super();
  }

  async prepare(snapshot: Pick<UploadSnapshot, 'bundle' | 'netBalances'>): Promise<PreparedUpload> {
    const { bundle, netBalances } = snapshot;
    const text = JSON.stringify({ bundle, netBalances });
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    const base64 = btoa(String.fromCharCode(...new Uint8Array(hash)));
    return { key: this.ids.next(), text, digest: `sha-256=:${base64}:` };
  }

  async send(upload: PreparedUpload): Promise<SendResult> {
    try {
      const { alreadyInAccount, notices } = await this.api.importTrip(upload);
      return { kind: 'stored', alreadyInAccount, notices };
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause;
      if (cause.isAmbiguous) return { kind: 'unknown' };
      if (cause.code === 'IMPORT_NOT_AVAILABLE') return { kind: 'taken' };
      return {
        kind: 'rejected',
        error: accountError(cause, ERRORS),
        unprocessed: cause.isUnprocessed,
      };
    }
  }

  async find(tripId: TripId): Promise<'uploaded' | 'missing' | 'unknown'> {
    try {
      this.api.readAfresh(tripId);
      await this.api.read('/trip-imports/{tripId}', { path: { tripId } });
      return 'uploaded';
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause;
      return cause.status === 404 ? 'missing' : 'unknown';
    }
  }

  async hasSimilar({
    title,
    startDate,
    endDate,
  }: UploadSnapshot['bundle']['trip']['definition']): Promise<boolean> {
    try {
      const trips = await this.api.readAll('/trips', {});
      return trips.some(
        (trip) =>
          normal(trip.title) === normal(title) &&
          trip.startDate === startDate &&
          trip.endDate === endDate,
      );
    } catch (cause) {
      // Solo es un aviso: si no se puede mirar, el envío dirá qué pasa con la conexión.
      if (!(cause instanceof ApiError)) throw cause;
      return false;
    }
  }

  async linkMe(tripId: TripId, memberId: string): Promise<boolean> {
    try {
      const path = { tripId };
      const people = await this.api.readAll('/trips/{tripId}/memberships', { path });
      const me = people.find((person) => person.isMe);
      if (!me) return false;
      const options = { path, version: me.version, body: { memberId } };
      await this.api.change('put', '/trips/{tripId}/my-link', options);
      return true;
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause;
      return false;
    }
  }
}
