import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideHouse, lucidePencil, lucideStar, lucideTrash2 } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { OriginView } from '../../application/trip-origins';
import { PlannerStore } from '../planner.store';
import { TRANSPORT_LABELS } from '../transport-modes';
import { OriginDialogComponent, type OriginTarget } from './origin-dialog.component';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

const people = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`;

/**
 * «Orígenes y destino» (legacy `#origins-card`, l. 2795, y `renderOriginsCard`, l. 14050): el destino
 * es el punto de encuentro; los orígenes, las ciudades donde viven integrantes, fuera de la ruta.
 */
@Component({
  selector: 'tr-origins-card',
  imports: [ConfirmDialogComponent, NgIcon, OriginDialogComponent, ZardButtonComponent],
  viewProviders: [provideIcons({ lucideHouse, lucidePencil, lucideStar, lucideTrash2 })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './origins-card.component.html',
})
export class OriginsCardComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(PlannerStore);
  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<OriginTarget | null>(null);
  protected readonly confirmOpen = signal(false);
  protected readonly toRemove = signal<OriginView | null>(null);

  protected readonly destination = computed(() => this.store.agendaStops()[0] ?? null);
  protected readonly destinationPeople = computed(
    () => this.store.origins()?.members.filter((m) => m.livesIn === 'destination').length ?? 0,
  );

  protected summary(origin: OriginView): string {
    const count = this.store.origins()?.members.filter((m) => m.livesIn === origin.id).length ?? 0;
    const mode = origin.preferences.arrivalMode;
    return `${people(count)} · llegan en ${mode ? TRANSPORT_LABELS[mode] : 'avión'}`;
  }

  protected destinationSummary(): string {
    return people(this.destinationPeople());
  }

  protected edit(target: OriginTarget): void {
    this.editing.set(target);
    this.dialogOpen.set(true);
  }

  protected askRemove(origin: OriginView): void {
    this.toRemove.set(origin);
    this.confirmOpen.set(true);
  }

  protected remove(): void {
    const origin = this.toRemove();
    if (origin) void this.store.removeOrigin(origin);
  }
}
