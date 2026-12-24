import { computed, inject, Injectable, signal } from '@angular/core';
import type { TripId } from '@/shared/kernel/domain/ids';
import { DeviceTripCopier } from '../application/upload-ports';
import {
  checkSnapshot,
  ReviewUpload,
  UploadTrip,
  type ReviewResult,
  type UploadOutcome,
} from '../application/upload-trip.use-cases';

type Done = Extract<UploadOutcome, { kind: 'done' }>;

/** Estado de la pantalla de subida. */
@Injectable()
export class UploadStore {
  private readonly reviewUpload = inject(ReviewUpload);
  private readonly uploadTrip = inject(UploadTrip);
  private readonly copier = inject(DeviceTripCopier);

  private tripId: TripId | null = null;
  readonly state = signal<ReviewResult['kind'] | 'loading' | 'error'>('loading');
  private readonly result = signal<ReviewResult | null>(null);
  readonly review = computed(() => {
    const result = this.result();
    return result?.kind === 'ready' ? result.review : null;
  });
  /** Localizadores marcados y datos personales sin marcar (`D-143`). */
  readonly personalData = signal(false);
  readonly codes = signal(true);
  /** Cambia con las casillas: lo que no se sube no impide nada. */
  readonly checked = computed(() => {
    const review = this.review();
    return (
      review &&
      checkSnapshot(review.snapshot, { personalData: this.personalData(), codes: this.codes() })
    );
  });
  readonly memberId = signal<string | null>(null);

  readonly sending = signal(false);
  /** Se quedó sin respuesta: repetir manda lo mismo, así que ya no se puede elegir otra cosa. */
  readonly unanswered = signal(false);
  readonly taken = signal(false);
  readonly error = signal<string | null>(null);
  readonly done = signal<Done | null>(null);

  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.uploadTrip.forget();
    this.state.set('loading');
    this.done.set(null);
    this.taken.set(false);
    this.unanswered.set(false);
    this.error.set(null);
    const result = await this.reviewUpload.execute(tripId).catch(() => null);
    if (this.tripId !== tripId) return;
    this.result.set(result);
    this.state.set(result?.kind ?? 'error');
    if (result?.kind === 'ready') this.memberId.set(result.review.snapshot.myMemberId);
  }

  async send(): Promise<void> {
    const tripId = this.tripId;
    if (!tripId || this.sending()) return;
    this.sending.set(true);
    this.error.set(null);
    try {
      const outcome = await this.uploadTrip.execute({
        tripId,
        choices: { personalData: this.personalData(), codes: this.codes() },
        memberId: this.memberId(),
      });
      this.unanswered.set(outcome.kind === 'unknown');
      this.taken.set(outcome.kind === 'taken');
      if (outcome.kind === 'done') this.done.set(outcome);
      if (outcome.kind === 'rejected') this.error.set(outcome.error.message);
      if (outcome.kind === 'changed') {
        await this.open(tripId);
        this.error.set('El viaje ha cambiado mientras lo revisabas. Vuelve a mirarlo.');
      }
    } catch {
      this.error.set('No se ha podido preparar el viaje. Sigue aquí como estaba.');
    } finally {
      this.sending.set(false);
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
