import { computed, inject, Injectable, signal, type Signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import { CONTEXTUAL_ACTION_TEXTS } from './contextual-action.texts';
import { TripPermissions } from './trip-permissions.service';

export interface ContextualAction {
  /** Etiqueta corta para el FAB y el botón primario (ej. 'Parada', 'Nuevo viaje'). */
  readonly label: string;
  /** Icono Lucide. */
  readonly icon: 'lucidePlus';
  /** Si la acción está deshabilitada temporalmente. */
  readonly disabled?: boolean;
  /** Callback al pulsar el FAB, el botón primario o el atajo de teclado. */
  readonly action: () => void;
}

/** Opción de un alternador del dock (ej. «Mapa», «Media», «Lista»). */
export interface DockToggleOption {
  readonly value: string;
  readonly label: string;
  /** Icono Lucide; el shell debe registrarlo. */
  readonly icon: 'lucideMapPinned' | 'lucideRows2' | 'lucideList';
}

/**
 * Grupo de botones que una vista pone en el dock inferior del móvil en lugar de la acción principal
 * (la pestaña «Mapa» del Planificador, para alternar mapa, media pantalla y lista).
 */
export interface DockToggles {
  readonly label: string;
  readonly options: readonly DockToggleOption[];
  readonly selected: Signal<string>;
  readonly select: (value: string) => void;
}

export type ContextualScope =
  | 'trips-list'
  | 'planner-summary'
  | 'planner-routes'
  | 'planner-members'
  | 'planner-groups'
  | 'planner-budget'
  | 'planner-access'
  | 'bookings'
  | 'agenda'
  | 'balance'
  | 'other';

interface SubtabRegistration {
  readonly scope: ContextualScope;
  readonly label: string;
  readonly disabled: boolean;
  readonly action: () => void;
}

/**
 * Fuente única de verdad reactiva (`computed()`) para la acción principal contextual
 * según la ruta activa y la subpestaña registrada por cada vista.
 */
@Injectable({ providedIn: 'root' })
export class ContextualActionService {
  private readonly t = CONTEXTUAL_ACTION_TEXTS();
  private readonly router = inject(Router);
  private readonly permissions = inject(TripPermissions);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Registro activo de la vista/subpestaña actual (Bookings, Agenda, Balance, Members, Groups, etc.). */
  private readonly registered = signal<SubtabRegistration | null>(null);

  private readonly toggles = signal<DockToggles | null>(null);
  /** Alternadores registrados por la vista actual; si hay, el dock los muestra en vez del FAB. */
  readonly dockToggles = this.toggles.asReadonly();

  /** Alcance de ruta derivado de la URL actual. */
  readonly scope = computed<ContextualScope>(() => {
    const path = this.currentUrl().split('?')[0]?.split('#')[0] ?? '/';
    if (path === '/' || path === '/viajes') return 'trips-list';
    if (/^\/viajes\/[^/]+\/planificador\/resumen$/.test(path)) return 'planner-summary';
    if (/^\/viajes\/[^/]+\/planificador\/integrantes$/.test(path)) return 'planner-members';
    if (/^\/viajes\/[^/]+\/planificador\/grupos$/.test(path)) return 'planner-groups';
    if (/^\/viajes\/[^/]+\/planificador\/presupuesto$/.test(path)) return 'planner-budget';
    if (/^\/viajes\/[^/]+\/planificador\/accesos$/.test(path)) return 'planner-access';
    if (/^\/viajes\/[^/]+\/planificador\/mapa$/.test(path)) return 'planner-routes';
    if (/^\/viajes\/[^/]+\/planificador\/?$/.test(path)) return 'planner-routes';
    if (/^\/viajes\/[^/]+\/reservas/.test(path)) return 'bookings';
    if (/^\/viajes\/[^/]+\/agenda/.test(path)) return 'agenda';
    if (/^\/viajes\/[^/]+\/balance/.test(path)) return 'balance';
    return 'other';
  });

  /** True si estamos en la vista global de «Mis viajes» (donde se oculta el dock de 4 módulos). */
  readonly isTripsList = computed(() => this.scope() === 'trips-list');

  /** Selector reactivo único de la acción principal contextual. */
  readonly action = computed<ContextualAction | null>(() => {
    const scope = this.scope();
    const reg = this.registered();

    if (scope === 'trips-list') {
      return {
        label: this.t.newTrip,
        icon: 'lucidePlus',
        action: () => void this.router.navigate(['/viajes/nuevo']),
      };
    }

    if (scope === 'planner-summary' || scope === 'planner-routes') {
      if (reg && reg.scope === scope) {
        return {
          label: reg.label,
          icon: 'lucidePlus',
          disabled: reg.disabled,
          action: reg.action,
        };
      }
      if (!this.permissions.can('plan.edit')) return null;
      return {
        label: this.t.stop,
        icon: 'lucidePlus',
        action: () => this.focusStopSearch(),
      };
    }

    if (reg && reg.scope === scope) {
      return {
        label: reg.label,
        icon: 'lucidePlus',
        disabled: reg.disabled,
        action: reg.action,
      };
    }

    return null;
  });

  /** Registra el manejador de la vista o subpestaña activa y devuelve una función para limpiarlo. */
  register(registration: SubtabRegistration): () => void {
    this.registered.set(registration);
    return () => {
      if (this.registered() === registration) {
        this.registered.set(null);
      }
    };
  }

  /** Pone alternadores en el dock y devuelve una función para quitarlos. */
  registerDockToggles(toggles: DockToggles): () => void {
    this.toggles.set(toggles);
    return () => {
      if (this.toggles() === toggles) this.toggles.set(null);
    };
  }

  /** Dispara la acción contextual si existe y no está deshabilitada. */
  trigger(): boolean {
    const current = this.action();
    if (!current || current.disabled) return false;
    current.action();
    return true;
  }

  private focusStopSearch(): void {
    const input = document.querySelector<HTMLInputElement>('#city-search');
    if (input) {
      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
      input.focus();
      return;
    }
    const url = this.currentUrl();
    const match = /^\/viajes\/([^/]+)\/planificador/.exec(url);
    if (match) {
      void this.router.navigate(['/viajes', match[1], 'planificador']).then(() => {
        setTimeout(() => {
          const el = document.querySelector<HTMLInputElement>('#city-search');
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el?.focus();
        }, 80);
      });
    }
  }
}
