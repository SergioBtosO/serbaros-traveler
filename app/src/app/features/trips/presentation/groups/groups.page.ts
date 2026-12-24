import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePencil, lucidePlus, lucideTrash2 } from '@ng-icons/lucide';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import { ZardButtonComponent } from '@/shared/components/button';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { AutoOriginGroup } from '../../domain/auto-origin-groups';
import type { Group } from '../../domain/group';
import { describeSpan, travelerSpan } from '../../domain/traveler-span';
import { EMPTY_ITINERARY, type Member } from '../../domain/member';
import { tripIdFrom } from '../trip-route-param';
import { GroupDialogComponent } from './group-dialog.component';
import { GROUP_TYPE_LABELS, people } from './group-labels';
import { GroupsStore } from './groups.store';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Grupos del viaje (TV1-029, P12, legacy `#panel-groups`, l. 2603): «Por origen», que se forman solos
 * según dónde vive cada persona, con el tramo de ruta que hacen; y «Personalizados» (RN-19).
 */
@Component({
  selector: 'tr-groups-page',
  imports: [ConfirmDialogComponent, GroupDialogComponent, NgIcon, RouterLink, ZardButtonComponent],
  viewProviders: [provideIcons({ lucidePencil, lucidePlus, lucideTrash2 })],
  providers: [GroupsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './groups.page.html',
})
export class GroupsPage {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(GroupsStore);
  protected readonly typeLabels = GROUP_TYPE_LABELS;
  protected readonly people = people;
  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<Group | null>(null);
  protected readonly confirmOpen = signal(false);
  protected readonly toRemove = signal<Group | null>(null);

  private readonly tripId = toSignal(tripIdFrom(inject(ActivatedRoute)), { initialValue: null });
  private readonly contextualAction = inject(ContextualActionService);

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) void this.store.open(id as TripId);
    });
    effect((onCleanup) => {
      if (!this.access.can('trip.people')) return;
      const cleanup = this.contextualAction.register({
        scope: 'planner-groups',
        label: 'Grupo',
        disabled: false,
        action: () => this.add(),
      });
      onCleanup(cleanup);
    });
  }

  protected title(group: AutoOriginGroup): string {
    if (group.kind === 'origin') return group.name;
    if (group.kind === 'destination') return group.name ?? 'Destino';
    return 'Sin origen';
  }

  /** Tramo que hace un grupo por origen (legacy: el recorrido del origen). */
  protected routeOf(group: AutoOriginGroup): string {
    const stops = this.store.stops();
    if (group.kind === 'destination')
      return 'Viven en el punto de encuentro: no necesitan viaje de llegada.';
    if (group.kind === 'unassigned')
      return 'Asígnales dónde viven desde un origen en «Rutas» o desde su ficha.';
    if (!stops.length) return '';
    const probe = { livesIn: group.originId, itinerary: EMPTY_ITINERARY };
    const span = travelerSpan(probe, this.store.origins(), stops);
    const { route, tag } = describeSpan(span, stops);
    return `${route} · ${tag}`;
  }

  protected member(id: MemberId): Member | undefined {
    return this.store.members().find((m) => m.id === id);
  }

  protected add(): void {
    this.editing.set(null);
    this.dialogOpen.set(true);
  }

  protected edit(group: Group): void {
    this.editing.set(group);
    this.dialogOpen.set(true);
  }

  protected askRemove(group: Group): void {
    this.toRemove.set(group);
    this.confirmOpen.set(true);
  }

  protected remove(): void {
    const group = this.toRemove();
    if (group) void this.store.remove(group);
  }
}
