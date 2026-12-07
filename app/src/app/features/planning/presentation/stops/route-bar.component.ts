import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCalendarCheck,
  lucideCheck,
  lucideCopy,
  lucideMoreVertical,
  lucidePencil,
  lucidePlus,
  lucideTrash2,
  lucideX,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDropdownImports } from '@/shared/components/dropdown';
import { ZardInputComponent } from '@/shared/components/input';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { ROUTE_NAME_MAX } from '../../domain/route';
import { PlannerStore, type RouteCard } from '../planner.store';

/**
 * Selector compacto de rutas alternativas del viaje (hasta 3), ubicado directamente bajo el mapa.
 */
@Component({
  selector: 'tr-route-bar',
  imports: [
    ConfirmDialogComponent,
    NgIcon,
    ZardButtonComponent,
    ...ZardDropdownImports,
    ZardInputComponent,
  ],
  viewProviders: [
    provideIcons({
      lucideCalendarCheck,
      lucideCheck,
      lucideCopy,
      lucideMoreVertical,
      lucidePencil,
      lucidePlus,
      lucideTrash2,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './route-bar.component.html',
})
export class RouteBarComponent {
  protected readonly store = inject(PlannerStore);
  protected readonly nameMax = ROUTE_NAME_MAX;
  protected readonly renaming = signal(false);
  protected readonly renameDraft = signal('');
  protected readonly confirmDelete = signal(false);
  /** D-43: confirmación al cambiar la ruta de agenda cuando ya hay trabajo. */
  protected readonly confirmAgenda = signal(false);
  /** D-43: al borrar la ruta de agenda con trabajo, el texto avisa de que hay que volver a aprobarla. */
  protected readonly deleteHasWork = signal(false);
  protected readonly agendaText =
    'Reservas, Agenda y Balance pasarán a usar esta ruta y tendrás que volver a aprobarla en Reservas. ' +
    'Las reservas y actividades que ya creaste se conservan: revísalas.';
  protected readonly km = new Intl.NumberFormat('es-ES');

  /** Texto de la confirmación (legacy `deleteActiveRoute`, l. 13422). */
  protected readonly deleteText = computed(() => {
    const route = this.store.editingRouteCard();
    if (!route) return '';
    if (!route.agenda) return `Se borrarán sus ${route.stops} paradas. Las demás rutas no cambian.`;
    const next = this.store.routes().find((r) => r.id !== route.id);
    const base = `Es la ruta usada en Reservas, Agenda y Balance. Si la eliminas, pasará a usarse «${next?.name ?? ''}».`;
    return this.deleteHasWork()
      ? `${base} Tendrás que volver a aprobarla en Reservas; las reservas y actividades se conservan.`
      : base;
  });

  protected selectRoute(route: RouteCard): void {
    this.renaming.set(false);
    void this.store.selectRoute(route.id);
  }

  protected startRename(): void {
    const route = this.store.editingRouteCard();
    if (!route) return;
    this.renameDraft.set(route.name);
    this.renaming.set(true);
  }

  protected cancelRename(): void {
    this.renaming.set(false);
  }

  protected commitRename(event?: Event): void {
    event?.preventDefault();
    const next = this.renameDraft().trim();
    this.renaming.set(false);
    if (next) void this.store.renameRoute(next);
  }

  /** «Usar para la agenda»: si ya hay trabajo, confirma antes (D-43); si no, cambia directamente. */
  protected async useForAgenda(): Promise<void> {
    if (await this.store.agendaHasWork()) this.confirmAgenda.set(true);
    else await this.store.useForAgenda();
  }

  /** Borrar siempre confirma (D-21); en la ruta de agenda con trabajo, el texto lo dice (D-43). */
  protected async askDelete(): Promise<void> {
    const route = this.store.editingRouteCard();
    this.deleteHasWork.set(!!route?.agenda && (await this.store.agendaHasWork()));
    this.confirmDelete.set(true);
  }

  protected summary(route: RouteCard): string {
    return `${route.stops} ${route.stops === 1 ? 'parada' : 'paradas'} · ${route.nights} ${
      route.nights === 1 ? 'noche' : 'noches'
    } · ${this.km.format(route.km)} km`;
  }

  /** Flechas entre las pestañas de rutas (legacy, l. 13496). */
  protected onTabKey(event: KeyboardEvent, index: number): void {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const tabs = (event.currentTarget as HTMLElement)
      .closest('[role=tablist]')
      ?.querySelectorAll<HTMLElement>('[role=tab]');
    if (!tabs?.length) return;
    tabs[(index + step + tabs.length) % tabs.length].focus();
  }
}
