import { computed, inject, Injectable, signal } from '@angular/core';
import {
  GetDashboardSummaryQuery,
  type DashboardView,
} from '../application/get-dashboard-summary.query';
import { summarizeDashboard } from '../domain/dashboard-summary';

/** Estado de la carga del dashboard (TV1-017: carga, vacío y error). */
export type LoadState = 'loading' | 'ready' | 'error';

const EMPTY: DashboardView = { travelerName: null, summary: summarizeDashboard([]), trips: [] };

/** Estado de UI del dashboard con Signals. Solo invoca la consulta. */
@Injectable()
export class DashboardStore {
  private readonly query = inject(GetDashboardSummaryQuery);
  private readonly _state = signal<LoadState>('loading');
  private readonly _view = signal<DashboardView>(EMPTY);

  readonly state = this._state.asReadonly();
  readonly travelerName = computed(() => this._view().travelerName);
  readonly summary = computed(() => this._view().summary);
  readonly trips = computed(() => this._view().trips);

  async load(): Promise<void> {
    this._state.set('loading');
    try {
      this._view.set(await this.query.execute());
      this._state.set('ready');
    } catch {
      this._state.set('error');
    }
  }
}
