import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  model,
  signal,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import type { MemberId, OriginId, StopId } from '@/shared/kernel/domain/ids';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { OriginPreferencesView, OriginView } from '../../application/trip-origins';
import { PlannerStore } from '../planner.store';
import { TRANSPORT_OPTIONS } from '../transport-modes';

/** Origen o destino que se edita en la ventana. */
export type OriginTarget = OriginView | 'destination';

/**
 * Ventana M08 (legacy `openOriginModal`, l. 13992): para un origen, dónde se unen y dejan la ruta sus
 * integrantes y en qué viajan; para el origen y el destino, quién vive ahí. Las paradas son las de la
 * ruta de agenda (C2).
 */
@Component({
  selector: 'tr-origin-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './origin-dialog.component.html',
})
export class OriginDialogComponent {
  protected readonly store = inject(PlannerStore);
  readonly visible = model(false);
  readonly target = model<OriginTarget | null>(null);

  protected readonly transports = TRANSPORT_OPTIONS;
  protected readonly isDestination = computed(() => this.target() === 'destination');
  protected readonly origin = computed(() => {
    const target = this.target();
    return target && target !== 'destination' ? target : null;
  });
  protected readonly residenceId = computed<OriginId | 'destination' | null>(() => {
    const target = this.target();
    return target === 'destination' ? 'destination' : (target?.id ?? null);
  });
  protected readonly destinationName = computed(
    () => this.store.agendaStops()[0]?.place.name ?? '',
  );
  protected readonly lastName = computed(() => this.store.agendaStops().at(-1)?.place.name ?? '');
  protected readonly heading = computed(() =>
    this.isDestination()
      ? `Viven en ${this.destinationName() || 'el destino'}`
      : `Origen: ${this.origin()?.name ?? ''}`,
  );

  protected readonly preferences = signal<OriginPreferencesView>({
    joinStopId: null,
    leaveStopId: null,
    arrivalMode: null,
    departureMode: null,
  });
  protected readonly residents = signal<ReadonlySet<MemberId>>(new Set());
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const residence = this.residenceId();
      const members = this.store.origins()?.members ?? [];
      this.error.set(null);
      this.preferences.set(
        this.origin()?.preferences ?? {
          joinStopId: null,
          leaveStopId: null,
          arrivalMode: null,
          departureMode: null,
        },
      );
      this.residents.set(new Set(members.filter((m) => m.livesIn === residence).map((m) => m.id)));
    });
  }

  /** Dónde vive ahora otra persona, para avisar de que se mudará (legacy `· Bogotá`). */
  protected elsewhere(livesIn: OriginId | 'destination' | null): string {
    if (!livesIn || livesIn === this.residenceId()) return '';
    if (livesIn === 'destination') return this.destinationName() || 'destino';
    return this.store.origins()?.origins.find((o) => o.id === livesIn)?.name ?? '';
  }

  protected setStop(key: 'joinStopId' | 'leaveStopId', value: string): void {
    this.preferences.update((p) => ({ ...p, [key]: (value || null) as StopId | null }));
  }

  protected setMode(key: 'arrivalMode' | 'departureMode', value: string): void {
    this.preferences.update((p) => ({ ...p, [key]: (value || null) as TransportMode | null }));
  }

  protected toggle(id: MemberId, checked: boolean): void {
    this.residents.update((set) => {
      const next = new Set(set);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const residence = this.residenceId();
    if (!residence || this.busy()) return;
    this.busy.set(true);
    const label = this.isDestination() ? 'destino' : (this.origin()?.name ?? '');
    const error = await this.store.saveOrigin(
      residence,
      this.isDestination() ? null : this.preferences(),
      [...this.residents()],
      label,
    );
    this.busy.set(false);
    this.error.set(error);
    if (!error) this.visible.set(false);
  }
}
