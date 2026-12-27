import { accountErrorMessage } from '@/shared/kernel/application/account-trips';
import { computed, inject, Injectable, signal } from '@angular/core';
import {
  GetDashboardSummaryQuery,
  type DashboardView,
} from '../application/get-dashboard-summary.query';
import {
  DeleteTripFromDashboard,
  DuplicateTripFromDashboard,
  type TripActionOutcome,
} from '../application/trip-card-actions';
import { summarizeDashboard } from '../domain/dashboard-summary';

/** Estado de la carga del dashboard (TV1-017: carga, vacío y error). */
export type LoadState = 'loading' | 'ready' | 'error';

const EMPTY: DashboardView = { travelerName: null, summary: summarizeDashboard([]), trips: [] };

/** Textos de error de las acciones de la tarjeta (los códigos los fija trips). */
function actionError({ code, message = '' }: { code: string; message?: string }): string {
  const account = accountErrorMessage({ code, message });
  if (account) return account;
  switch (code) {
    case 'TRIP_NOT_FOUND':
      return 'Ese viaje ya no existe.';
    case 'TRIP_CHANGED_ELSEWHERE':
      return 'El viaje cambió en otra pestaña o dispositivo. Vuelve a intentarlo.';
    default:
      return 'No se pudo guardar en este dispositivo. Revisa el espacio disponible o el modo privado del navegador.';
  }
}

/** Estado de UI del dashboard con Signals. Solo invoca casos de uso. */
@Injectable()
export class DashboardStore {
  private readonly query = inject(GetDashboardSummaryQuery);
  private readonly duplicateTrip = inject(DuplicateTripFromDashboard);
  private readonly deleteTrip = inject(DeleteTripFromDashboard);
  private readonly _state = signal<LoadState>('loading');
  private readonly _view = signal<DashboardView>(EMPTY);
  private readonly _notice = signal<{ text: string; error: boolean } | null>(null);

  private readonly duplicating = new Set<string>();

  readonly state = this._state.asReadonly();
  readonly travelerName = computed(() => this._view().travelerName);
  readonly summary = computed(() => this._view().summary);
  readonly trips = computed(() => this._view().trips);
  /** Aviso tras una acción (el toast del legacy), para una región `aria-live`. */
  readonly notice = this._notice.asReadonly();

  async load(): Promise<void> {
    this._state.set('loading');
    try {
      this._view.set(await this.query.execute());
      this._state.set('ready');
    } catch {
      this._state.set('error');
    }
  }

  /**
   * Recarga sin pasar por `loading`: la lista no se desmonta y el foco no se pierde (O5). Si falla,
   * pasa a `error` como `load`. Para refrescar tras cerrar el modal M02 o tras una acción.
   */
  async refresh(): Promise<void> {
    if (this._state() !== 'ready') return this.load();
    try {
      this._view.set(await this.query.execute());
    } catch {
      this._state.set('error');
    }
  }

  /** «Duplicar viaje»: como el legacy, avisa «Viaje duplicado» y recarga. */
  async duplicate(tripId: string): Promise<void> {
    // En la cuenta tarda lo que tarde en copiar los adjuntos: pulsar otra vez haría otra copia.
    if (this.duplicating.has(tripId)) return;
    this.duplicating.add(tripId);
    this._notice.set({ text: 'Duplicando el viaje…', error: false });
    try {
      await this.afterAction(await this.duplicateTrip.execute(tripId), () => 'Viaje duplicado');
    } finally {
      this.duplicating.delete(tripId);
    }
  }

  /** «Eliminar viaje», ya confirmado (D-21): avisa «"{título}" eliminado» y recarga. */
  async remove(tripId: string): Promise<void> {
    await this.afterAction(await this.deleteTrip.execute(tripId), (t) => `"${t}" eliminado`);
  }

  private async afterAction(
    outcome: TripActionOutcome,
    success: (title: string) => string,
  ): Promise<void> {
    this._notice.set(
      outcome.ok
        ? { text: success(outcome.title), error: false }
        : { text: actionError(outcome), error: true },
    );
    await this.refresh();
  }
}
