import { computed, inject, Injectable, signal } from '@angular/core';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  SendAttachments,
  type AttachmentsReport,
  type AttachmentsReview,
  type PreparedFiles,
} from '../application/send-attachments.use-case';
import { DeviceTripCopier } from '../application/upload-ports';
import {
  checkSnapshot,
  ReviewUpload,
  UploadTrip,
  type ReviewResult,
  type UploadOutcome,
} from '../application/upload-trip.use-cases';

type Done = Extract<UploadOutcome, { kind: 'done' }>;

const FILES_UNKNOWN =
  'No se ha podido comprobar qué adjuntos le faltan a la cuenta. Inténtalo otra vez.';

/** Estado de la pantalla de subida. */
@Injectable()
export class UploadStore {
  private readonly reviewUpload = inject(ReviewUpload);
  private readonly uploadTrip = inject(UploadTrip);
  private readonly sendAttachments = inject(SendAttachments);
  private readonly copier = inject(DeviceTripCopier);

  private tripId: TripId | null = null;
  readonly state = signal<ReviewResult['kind'] | 'loading' | 'error'>('loading');
  private readonly result = signal<ReviewResult | null>(null);
  readonly review = computed(() => {
    const result = this.result();
    return result?.kind === 'ready' ? result.review : null;
  });
  /** Localizadores y adjuntos marcados, y datos personales sin marcar (`D-143`). */
  readonly personalData = signal(false);
  readonly codes = signal(true);
  readonly attachments = signal(true);
  private readonly choices = computed(() => ({
    personalData: this.personalData(),
    codes: this.codes(),
    attachments: this.attachments(),
  }));
  /** Cambia con las casillas: lo que no se sube no impide nada. */
  readonly checked = computed(() => {
    const review = this.review();
    return review && checkSnapshot(review.snapshot, this.choices());
  });
  readonly memberId = signal<string | null>(null);

  readonly sending = signal(false);
  /** Se quedó sin respuesta: repetir manda lo mismo, así que ya no se puede elegir otra cosa. */
  readonly unanswered = signal(false);
  readonly taken = signal(false);
  readonly error = signal<string | null>(null);
  readonly done = signal<Done | null>(null);

  /** Adjuntos preparados o enviados hasta ahora. */
  readonly progress = signal<{ readonly done: number; readonly total: number } | null>(null);
  readonly sendingFiles = signal(false);
  /** Qué le falta a un viaje que ya estaba en la cuenta. */
  readonly missing = signal<AttachmentsReview | null>(null);
  readonly report = signal<AttachmentsReport | null>(null);
  private readonly count = (done: number, total: number) => this.progress.set({ done, total });

  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.uploadTrip.forget();
    this.state.set('loading');
    this.done.set(null);
    this.taken.set(false);
    this.unanswered.set(false);
    this.error.set(null);
    this.missing.set(null);
    this.report.set(null);
    const result = await this.reviewUpload.execute(tripId).catch(() => null);
    if (this.tripId !== tripId) return;
    this.result.set(result);
    if (result?.kind === 'in-account') {
      const missing = await this.sendAttachments.review(tripId).catch(() => undefined);
      if (this.tripId !== tripId) return;
      if (missing === undefined) this.error.set(FILES_UNKNOWN);
      this.missing.set(missing ?? null);
    }
    this.state.set(result?.kind ?? 'error');
    if (result?.kind === 'ready') this.memberId.set(result.review.snapshot.myMemberId);
  }

  async send(): Promise<void> {
    const tripId = this.tripId;
    if (!tripId || this.sending()) return;
    this.sending.set(true);
    this.error.set(null);
    try {
      const choices = this.choices();
      const request = { tripId, choices, memberId: this.memberId() };
      const outcome = await this.uploadTrip.execute(request, this.count);
      this.unanswered.set(outcome.kind === 'unknown');
      this.taken.set(outcome.kind === 'taken');
      if (outcome.kind === 'done') {
        this.done.set(outcome);
        if (choices.attachments && outcome.mine) void this.sendFiles(outcome.files);
      }
      if (outcome.kind === 'rejected') this.error.set(outcome.error.message);
      if (outcome.kind === 'changed') {
        await this.open(tripId);
        this.error.set('El viaje ha cambiado mientras lo revisabas. Vuelve a mirarlo.');
      }
    } catch {
      this.error.set('No se ha podido preparar el viaje. Sigue aquí como estaba.');
    } finally {
      this.sending.set(false);
      if (!this.sendingFiles()) this.progress.set(null);
    }
  }

  /** Los que falten. Se puede repetir: lo que ya ha llegado no se vuelve a enviar. */
  async sendFiles(prepared: PreparedFiles = this.done()?.files ?? new Map()): Promise<void> {
    const tripId = this.tripId;
    if (!tripId || this.sendingFiles()) return;
    this.sendingFiles.set(true);
    this.error.set(null);
    this.progress.set(null);
    try {
      const report = await this.sendAttachments.execute(tripId, prepared, this.count);
      if (this.tripId === tripId) this.report.set(report);
    } catch {
      if (this.tripId === tripId) this.error.set(FILES_UNKNOWN);
    } finally {
      this.sendingFiles.set(false);
      this.progress.set(null);
    }
  }

  /** Copia con ids nuevos, para subirla en lugar del original. Devuelve su id. */
  async copy(): Promise<string | null> {
    if (!this.tripId || this.sending()) return null;
    this.sending.set(true);
    try {
      const copied = await this.copier.copy(this.tripId);
      if (copied.ok) return copied.value;
      this.error.set(copied.error.message);
      return null;
    } finally {
      this.sending.set(false);
    }
  }
}
