import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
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
import { ZardBadgeComponent } from '@/shared/components/badge';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDropdownImports } from '@/shared/components/dropdown';
import { ZardInputComponent } from '@/shared/components/input';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { PlannerStore, type RouteCard } from '../planner.store';
import type { RouteId } from '@/shared/kernel/domain/ids';
import { RoutePickerComponent, type PickerRoute } from './route-picker.component';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Selector de rutas alternativas del viaje (hasta 3): tarjeta de altura fija con el selector y las
 * acciones arriba y el resumen de la ruta en edición abajo.
 */
@Component({
  selector: 'tr-route-bar',
  imports: [
    RoutePickerComponent,
    ConfirmDialogComponent,
    NgIcon,
    ZardBadgeComponent,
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
  protected readonly access = inject(TripPermissions);
  /** Dentro del panel del mapa: sin tarjeta propia. */
  readonly embedded = input(false);
  protected readonly store = inject(PlannerStore);
  /**
   * Límite del campo de renombrar: 36 caracteres caben en el selector sin desbordar. El dominio
   * admite hasta `ROUTE_NAME_MAX` (40), así que los nombres ya guardados siguen siendo válidos.
   */
  protected readonly nameMax = 36;
  protected readonly agendaBadgeClass =
    'rounded-full border-amber-500/40 bg-amber-500/15 px-1.5 py-0 text-[10px] font-semibold text-amber-800 dark:text-amber-300';
  /** Rutas para el selector, con su resumen para la lista del desplegable. */
  protected readonly pickerRoutes = computed<readonly PickerRoute[]>(() =>
    this.store.routes().map((route) => ({ ...route, summary: this.summary(route) })),
  );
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
  // `always`: agrupa también los miles de 4 cifras («4.382 km»).
  protected readonly km = new Intl.NumberFormat('es-ES', {
    useGrouping: 'always',
  } as Intl.NumberFormatOptions);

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

  protected selectRouteId(id: RouteId): void {
    this.renaming.set(false);
    void this.store.selectRoute(id);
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
}
