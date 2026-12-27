import type { AccountTrips } from '@/shared/kernel/application/account-trips';
import type { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { receiptNameFor } from '@/shared/kernel/application/receipt-validation';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import {
  attachmentKey,
  withAttachments,
  type PreparedAttachment,
} from '../domain/upload-attachments';
import type { UploadBundle } from '../domain/upload-bundle';
import {
  applyChoices,
  checkUpload,
  utf8Length,
  type CheckedUpload,
  type UploadChoices,
  type UploadProblem,
} from '../domain/upload-check';
import type { PreparedFiles, Progress } from './send-attachments.use-case';
import type {
  AttachmentGateway,
  PreparedUpload,
  SendResult,
  UploadGateway,
  UploadNotice,
  UploadSnapshot,
  UploadSource,
} from './upload-ports';

export interface UploadReview {
  readonly snapshot: UploadSnapshot;
  /** La cuenta ya tiene un viaje con el mismo título y fechas. Solo avisa: el título no es una clave. */
  readonly similar: boolean;
  /** Ya se subió desde aquí y ya no está en la cuenta. */
  readonly again: boolean;
}

export type ReviewResult =
  | { readonly kind: 'ready'; readonly review: UploadReview }
  | { readonly kind: 'missing' }
  | { readonly kind: 'in-account' }
  /** No se sabe si un envío anterior llegó, y ahora no se puede preguntar. */
  | { readonly kind: 'unknown' };

const UNREADABLE: UploadProblem = {
  section: null,
  text: 'Hay datos guardados de este viaje que la aplicación no puede leer, y no se subirían. El viaje sigue aquí como estaba.',
};

/** Se revisa solo lo que va a salir: un dato que no se sube no puede impedirlo. */
export function checkSnapshot(
  { bundle, netBalances, unreadable }: UploadSnapshot,
  choices: UploadChoices,
): CheckedUpload<UploadBundle> {
  const chosen = applyChoices(bundle, choices);
  const checked = checkUpload(chosen, utf8Length(JSON.stringify({ bundle: chosen, netBalances })));
  return unreadable > 0 ? { ...checked, problems: [UNREADABLE, ...checked.problems] } : checked;
}

/** Qué se subiría de un viaje del dispositivo y qué hay que arreglar antes (03, §5, pasos 1 y 2). */
export class ReviewUpload {
  constructor(
    private readonly source: UploadSource,
    private readonly gateway: UploadGateway,
    private readonly uploads: UploadedTrips,
    private readonly accounts: AccountTrips,
  ) {}

  async execute(tripId: TripId): Promise<ReviewResult> {
    if (this.accounts.has(tripId)) return { kind: 'in-account' };
    if (this.uploads.state(tripId) === 'sending') {
      const found = await this.gateway.find(tripId);
      if (found === 'unknown') return { kind: 'unknown' };
      if (found === 'uploaded') {
        await this.uploads.note(tripId, 'uploaded');
        this.accounts.listed([tripId]);
        return { kind: 'in-account' };
      }
      await this.uploads.notSent(tripId);
    }
    const snapshot = await this.source.read(tripId);
    if (!snapshot) return { kind: 'missing' };
    const similar = await this.gateway.hasSimilar(snapshot.bundle.trip.definition);
    const again = this.uploads.state(tripId) === 'uploaded';
    return { kind: 'ready', review: { snapshot, similar, again } };
  }
}

export interface UploadRequest {
  readonly tripId: TripId;
  readonly choices: UploadChoices;
  /** Integrante que es quien sube, o `null` si lo deja para después. */
  readonly memberId: string | null;
}

export type UploadOutcome =
  | {
      readonly kind: 'done';
      readonly alreadyInAccount: boolean;
      readonly notices: readonly UploadNotice[];
      /** El viaje está subido, pero falta decir qué integrante es. */
      readonly linkFailed: boolean;
      /** Lo subió esta cuenta: se le pueden enviar los adjuntos de aquí. */
      readonly mine: boolean;
      readonly files: PreparedFiles;
    }
  /** El viaje cambió mientras se revisaba y ahora hay algo que arreglar. */
  | { readonly kind: 'changed' }
  | { readonly kind: 'unknown' }
  | { readonly kind: 'taken' }
  | { readonly kind: 'rejected'; readonly error: DomainError };

interface Sending {
  readonly tripId: TripId;
  readonly upload: PreparedUpload;
  readonly files: PreparedFiles;
}

/**
 * Sube un viaje del dispositivo (03, §5, pasos 3 a 7). Vuelve a leerlo justo antes: otra pestaña pudo
 * cambiarlo durante la revisión. Si se queda sin respuesta, repetir envía lo mismo con la misma clave.
 */
export class UploadTrip {
  private pending: Sending | null = null;

  constructor(
    private readonly source: UploadSource,
    private readonly gateway: UploadGateway,
    private readonly uploads: UploadedTrips,
    private readonly accounts: AccountTrips,
    private readonly attachments: AttachmentGateway,
    private readonly ids: IdGenerator,
  ) {}

  /** `progress`: adjuntos preparados, que es lo que tarda antes de enviar. */
  async execute(
    request: UploadRequest,
    progress: Progress = () => undefined,
  ): Promise<UploadOutcome> {
    const { tripId, choices } = request;
    const unanswered = this.pending?.tripId === tripId ? this.pending : null;
    const sending = unanswered ?? (await this.prepare(tripId, choices, progress));
    if (!sending) return { kind: 'changed' };
    await this.uploads.note(tripId, 'sending');
    this.pending = sending;
    const result = await this.gateway.send(sending.upload);
    if (result.kind === 'unknown') return result;
    // Una sesión caducada o el límite de peticiones no dicen si el envío anterior llegó.
    if (unanswered && result.kind === 'rejected' && result.unprocessed) return { kind: 'unknown' };
    this.pending = null;
    if (result.kind !== 'stored') {
      await this.uploads.notSent(tripId);
      return result;
    }
    return this.finish(request, result, sending);
  }

  /** Al revisar de nuevo ya se sabe si aquel envío llegó: el siguiente se prepara desde cero. */
  forget(): void {
    this.pending = null;
  }

  private async prepare(
    tripId: TripId,
    choices: UploadChoices,
    progress: Progress,
  ): Promise<Sending | null> {
    const snapshot = await this.source.read(tripId);
    if (!snapshot) return null;
    const { bundle, problems } = checkSnapshot(snapshot, choices);
    if (problems.length > 0) return null;
    const wanted = choices.attachments ? snapshot.attachments : [];
    const prepared: PreparedAttachment[] = [];
    const files = new Map<string, Blob>();
    for (const [index, attachment] of wanted.entries()) {
      progress(index, wanted.length);
      const body = await this.source.file(attachment, this.attachments);
      if (!body) continue;
      files.set(attachmentKey(attachment), body);
      prepared.push({
        attachment: { ...attachment, name: receiptNameFor(attachment.name, body.type) },
        file: {
          // Otro id: una copia antigua de un viaje podía compartir el archivo con el original.
          fileId: this.ids.next(),
          purpose: attachment.purpose,
          mimeType: body.type,
          sizeBytes: body.size,
        },
      });
    }
    const upload = await this.gateway.prepare({
      bundle: withAttachments(bundle, prepared),
      netBalances: snapshot.netBalances,
    });
    return { tripId, upload, files };
  }

  private async finish(
    { tripId, memberId }: UploadRequest,
    { alreadyInAccount, notices }: Extract<SendResult, { kind: 'stored' }>,
    { files }: Sending,
  ): Promise<UploadOutcome> {
    // Si ya estaba porque lo subió otra persona, lo de aquí no es lo que hay en la cuenta.
    const found = alreadyInAccount ? await this.gateway.find(tripId) : 'uploaded';
    if (found === 'uploaded') await this.uploads.note(tripId, 'uploaded');
    else if (found === 'missing') await this.uploads.notSent(tripId);
    this.accounts.listed([tripId]);
    const linked =
      alreadyInAccount || memberId === null || (await this.gateway.linkMe(tripId, memberId));
    const mine = found === 'uploaded';
    return {
      kind: 'done',
      alreadyInAccount,
      notices,
      linkFailed: !linked,
      mine,
      files,
    };
  }
}
