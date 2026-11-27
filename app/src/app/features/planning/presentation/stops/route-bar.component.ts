import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCalendarCheck, lucideCopy, lucidePlus, lucideTrash2 } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { ROUTE_NAME_MAX } from '../../domain/route';
import { PlannerStore, type RouteCard } from '../planner.store';

/**
 * Rutas alternativas del viaje (TV1-028, P10, legacy `#route-variants-bar`, l. 2642): hasta 3, la
 * que se edita en el Planificador y la que usan Reservas, Agenda y Balance (C2).
 */
@Component({
  selector: 'tr-route-bar',
  imports: [ConfirmDialogComponent, NgIcon, ZardButtonComponent, ZardInputComponent],
  viewProviders: [provideIcons({ lucideCalendarCheck, lucideCopy, lucidePlus, lucideTrash2 })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './route-bar.component.html',
})
export class RouteBarComponent {
  protected readonly store = inject(PlannerStore);
  protected readonly nameMax = ROUTE_NAME_MAX;
  protected readonly confirmDelete = signal(false);
  protected readonly km = new Intl.NumberFormat('es-ES');

  /** Texto de la confirmación (legacy `deleteActiveRoute`, l. 13422). */
  protected readonly deleteText = computed(() => {
    const route = this.store.editingRouteCard();
    if (!route) return '';
    if (!route.agenda) return `Se borrarán sus ${route.stops} paradas. Las demás rutas no cambian.`;
    const next = this.store.routes().find((r) => r.id !== route.id);
    return `Es la ruta usada en Reservas, Agenda y Balance. Si la eliminas, pasará a usarse «${next?.name ?? ''}».`;
  });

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
    const tabs = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>(
      '[role=tab]',
    );
    if (!tabs?.length) return;
    tabs[(index + step + tabs.length) % tabs.length].focus();
  }

  protected rename(input: HTMLInputElement): void {
    const route = this.store.editingRouteCard();
    if (!input.value.trim()) {
      input.value = route?.name ?? '';
      return;
    }
    void this.store.renameRoute(input.value);
  }
}
