import type { AccountApi } from '@/shared/infrastructure/http/account-api';
import { accountError, type ErrorContext } from '@/shared/infrastructure/http/account-errors';
import {
  FILE_PROBLEMS,
  fileProblem,
  type AccountFiles,
} from '@/shared/infrastructure/http/account-files';
import { ApiError } from '@/shared/infrastructure/http/api-error';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { receiptNameFor } from '@/shared/kernel/application/receipt-validation';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { AttachmentGateway } from '../../application/upload-ports';
import type {
  AccountSlot,
  AttachmentPurpose,
  UploadAttachment,
} from '../../domain/upload-attachments';

const changed = () =>
  domainError(
    'ACCOUNT_ATTACHMENT_CHANGED',
    'El viaje ha cambiado en la cuenta mientras se enviaba un adjunto. Inténtalo otra vez.',
  );
const LINK: ErrorContext = { conflict: changed, missing: changed, codes: FILE_PROBLEMS };

/** Cada adjunto son dos o tres peticiones y hay un límite por minuto (09, §6): con muchos, sin prisa. */
const UNHURRIED_FROM = 40;
const PAUSE_MS = 600;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const slot = (file: Schemas['FileRef'] | null | undefined, version: number | null): AccountSlot => {
  if (!file) return { kind: 'empty', version };
  if (file.status === 'ready') return { kind: 'ready' };
  const { fileId, mimeType, sizeBytes } = file;
  return { kind: 'pending', version, fileId, mimeType, sizeBytes };
};

export class AccountAttachmentGateway extends AttachmentGateway {
  private sent = 0;

  constructor(
    private readonly api: AccountApi,
    private readonly files: AccountFiles,
  ) {
    super();
  }

  async clean(purpose: AttachmentPurpose, original: Blob): Promise<Blob | null> {
    try {
      return await this.files.clean(purpose, original);
    } catch (cause) {
      fileProblem(cause, purpose);
      return null;
    }
  }

  async slots(
    tripId: TripId,
    attachments: readonly UploadAttachment[],
  ): Promise<readonly AccountSlot[]> {
    this.api.readAfresh(tripId);
    const path = { path: { tripId } };
    const uses = (purpose: AttachmentPurpose) => attachments.some((a) => a.purpose === purpose);
    const [trip, items, payments, experiences] = await Promise.all([
      this.api.read('/trips/{tripId}', path),
      uses('booking-receipt') ? this.api.readAll('/trips/{tripId}/booking-items', path) : [],
      uses('payment-receipt') ? this.api.readAll('/trips/{tripId}/payments', path) : [],
      uses('experience-photo') ? this.api.readAll('/trips/{tripId}/experiences', path) : [],
    ]);
    const found = new Map<string, AccountSlot>([
      [`cover ${tripId}`, slot(trip.cover, trip.version)],
      ...items.map((i) => [`booking-receipt ${i.id}`, slot(i.receipt, i.version)] as const),
      ...payments.map((p) => [`payment-receipt ${p.id}`, slot(p.receipt, p.version)] as const),
      ...experiences.map(
        (e) => [`experience-photo ${e.itemKey}`, slot(e.photo, e.version)] as const,
      ),
    ]);
    return attachments.map(
      ({ purpose, owner }) => found.get(`${purpose} ${owner}`) ?? { kind: 'gone' },
    );
  }

  async send(
    tripId: TripId,
    { purpose }: UploadAttachment,
    fileId: string,
    body: Blob,
  ): Promise<Result<void, DomainError>> {
    if (++this.sent > UNHURRIED_FROM) await wait(PAUSE_MS);
    try {
      await this.files.send(tripId, purpose, fileId as FileId, body);
      return ok(undefined);
    } catch (cause) {
      return err(fileProblem(cause, purpose));
    }
  }

  async attach(
    tripId: TripId,
    attachment: UploadAttachment,
    version: number | null,
    body: Blob,
  ): Promise<Result<void, DomainError>> {
    if (++this.sent > UNHURRIED_FROM) await wait(PAUSE_MS);
    const file = await this.files.uploadClean(tripId, attachment.purpose, body);
    if (!file.ok) return file;
    try {
      await this.link(tripId, attachment, version, file.value);
      return ok(undefined);
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause;
      return err(accountError(cause, LINK));
    }
  }

  finished(tripId: TripId): void {
    this.api.readAfresh(tripId);
  }

  private async link(
    tripId: TripId,
    { purpose, owner, name }: UploadAttachment,
    version: number | null,
    { fileId, mimeType }: FileRef,
  ): Promise<void> {
    if (purpose === 'experience-photo') {
      await this.api.change('put', '/trips/{tripId}/experiences/{itemKey}/photo', {
        path: { tripId, itemKey: owner },
        version,
        body: { fileId },
      });
      return;
    }
    if (version === null) throw new Error('Solo una experiencia puede no tener versión');
    if (purpose === 'cover') {
      const options = { path: { tripId }, version, body: { fileId } };
      await this.api.change('put', '/trips/{tripId}/cover', options);
    } else if (purpose === 'booking-receipt') {
      await this.api.change('put', '/trips/{tripId}/booking-items/{bookingItemId}/receipt', {
        path: { tripId, bookingItemId: owner },
        version,
        body: { fileId, receiptName: receiptNameFor(name, mimeType) },
      });
    } else {
      throw new Error('El recibo de un pago solo se enlaza al registrarlo');
    }
  }
}
