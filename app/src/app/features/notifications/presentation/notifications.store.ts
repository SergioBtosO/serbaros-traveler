import { computed, inject, Injectable, signal } from '@angular/core';
import {
  GetNotificationsQuery,
  MarkPendingAsSeen,
  type NotificationsView,
} from '../application/notification.use-cases';

const EMPTY: NotificationsView = { hasTrips: false, pending: [], activity: [], unseen: 0 };

/**
 * Estado de UI de las notificaciones con Signals: lo comparten la campana de la cabecera (badge) y la
 * página. Solo invoca casos de uso.
 */
@Injectable()
export class NotificationsStore {
  private readonly query = inject(GetNotificationsQuery);
  private readonly markSeen = inject(MarkPendingAsSeen);
  private readonly _view = signal<NotificationsView>(EMPTY);

  readonly view = this._view.asReadonly();
  readonly unseen = computed(() => this._view().unseen);
  /** Texto del badge: hasta 9 y luego «9+», como el legacy. */
  readonly badge = computed(() => (this.unseen() > 9 ? '9+' : String(this.unseen())));

  async refresh(): Promise<void> {
    try {
      this._view.set(await this.query.execute());
    } catch {
      this._view.set(EMPTY);
    }
  }

  /**
   * Al abrir la página (RN-67): carga, marca todo como visto y deja el contador a 0. El punto de
   * «nueva» se mantiene durante esta visita, como en el legacy.
   */
  async open(): Promise<void> {
    await this.refresh();
    const view = this._view();
    if (view.pending.length === 0) return;
    await this.markSeen.execute(view.pending);
    this._view.set({ ...view, unseen: 0 });
  }
}
