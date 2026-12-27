import type { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  attachmentKey,
  inSendingOrder,
  type AccountSlot,
  type UploadAttachment,
} from '../domain/upload-attachments';
import type { AttachmentGateway, UploadSource } from './upload-ports';

/** Bytes ya preparados al subir el viaje, por `attachmentKey`: los anunciados tienen que ser esos. */
export type PreparedFiles = ReadonlyMap<string, Blob>;

export interface AttachmentsReview {
  /** Los que se pueden enviar ahora. */
  readonly missing: number;
  /** Recibos de pagos que se quedan en el original: la cuenta solo los admite con el viaje. */
  readonly payments: number;
}

export interface AttachmentsReport {
  readonly sent: number;
  /** No se han podido enviar, pero se puede volver a intentar. */
  readonly failed: number;
  readonly payments: number;
  /** Su archivo ya no está en el dispositivo o no se puede leer. */
  readonly unreadable: number;
  readonly error: DomainError | null;
}

export type Progress = (done: number, total: number) => void;

interface Work {
  readonly attachment: UploadAttachment;
  readonly slot: Exclude<AccountSlot, { kind: 'ready' | 'gone' }>;
}

/** Con esto falla también el siguiente: no tiene sentido seguir. */
const STOPS = new Set([
  'ACCOUNT_OFFLINE',
  'ACCOUNT_UNAVAILABLE',
  'ACCOUNT_SESSION_ENDED',
  'ACCOUNT_PERMISSION_DENIED',
  'ACCOUNT_RATE_LIMITED',
  'ACCOUNT_SPACE_FULL',
  'ACCOUNT_FILES_UNAVAILABLE',
  'ACCOUNT_FILE_NOT_SENT',
]);

/**
 * Lleva a la cuenta los adjuntos que le falten a un viaje subido desde aquí (TV2-027; 03, §5): los que se
 * anunciaron con él y los que no fueron. Mira qué hay en la cuenta cada vez, así que se puede cerrar la
 * página a medias y seguir después. Nunca cambia un adjunto que la cuenta ya tenga.
 */
export class SendAttachments {
  constructor(
    private readonly source: UploadSource,
    private readonly gateway: AttachmentGateway,
    private readonly uploads: UploadedTrips,
  ) {}

  /** `null` si el viaje no se subió desde aquí. */
  async review(tripId: TripId): Promise<AttachmentsReview | null> {
    if (this.uploads.state(tripId) !== 'uploaded') return null;
    const { work, payments } = await this.plan(tripId);
    return { missing: work.length, payments };
  }

  async execute(
    tripId: TripId,
    prepared: PreparedFiles,
    progress: Progress,
  ): Promise<AttachmentsReport> {
    const { work, payments } = await this.plan(tripId);
    const report = { sent: 0, failed: 0, payments, unreadable: 0 };
    let error: DomainError | null = null;
    for (const [index, item] of work.entries()) {
      progress(index, work.length);
      const outcome = await this.sendOne(tripId, item, prepared);
      if (outcome === 'sent') report.sent++;
      else if (outcome === 'unreadable') report.unreadable++;
      else if (outcome === 'only-with-trip') report.payments++;
      else {
        error = outcome;
        report.failed++;
        if (STOPS.has(outcome.code)) {
          report.failed += work.length - index - 1;
          break;
        }
      }
    }
    this.gateway.finished(tripId);
    return { ...report, error };
  }

  private async plan(tripId: TripId): Promise<{ work: readonly Work[]; payments: number }> {
    const snapshot = await this.source.read(tripId);
    const attachments = inSendingOrder(snapshot?.attachments ?? []);
    if (!attachments.length) return { work: [], payments: 0 };
    const slots = await this.gateway.slots(tripId, attachments);
    const work: Work[] = [];
    let payments = 0;
    for (const [i, attachment] of attachments.entries()) {
      const slot = slots[i];
      if (slot.kind === 'ready' || slot.kind === 'gone') continue;
      if (slot.kind === 'empty' && attachment.purpose === 'payment-receipt') payments++;
      else work.push({ attachment, slot });
    }
    return { work, payments };
  }

  private async sendOne(
    tripId: TripId,
    { attachment, slot }: Work,
    prepared: PreparedFiles,
  ): Promise<'sent' | 'unreadable' | 'only-with-trip' | DomainError> {
    const body =
      prepared.get(attachmentKey(attachment)) ?? (await this.source.file(attachment, this.gateway));
    if (!body) return 'unreadable';
    const announced =
      slot.kind === 'pending' && slot.sizeBytes === body.size && slot.mimeType === body.type;
    if (announced) {
      const sent = await this.gateway.send(tripId, attachment, slot.fileId, body);
      return sent.ok ? 'sent' : sent.error;
    }
    // Preparado otra vez puede no salir igual, y entonces el archivo anunciado no vale: se pone otro.
    if (attachment.purpose === 'payment-receipt') return 'only-with-trip';
    const attached = await this.gateway.attach(tripId, attachment, slot.version, body);
    return attached.ok ? 'sent' : attached.error;
  }
}
