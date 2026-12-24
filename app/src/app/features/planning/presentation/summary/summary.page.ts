import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { ZardButtonComponent } from '@/shared/components/button';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { ActivityCategory } from '@/shared/kernel/domain/activity';
import type { TripTimeStatus } from '@/shared/kernel/domain/date-range';
import type { TripId } from '@/shared/kernel/domain/ids';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { TripActivityLine } from '../../application/plan-trip-reader';
import {
  ClearSummaryActivity,
  GetSummaryActivityQuery,
} from '../../application/summary-activity.use-cases';
import {
  GetTripReadinessQuery,
  type TripSummaryView,
} from '../../application/trip-readiness.query';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/** «Faltan N días», «Viaje en curso», «Viaje finalizado» o «Fechas por definir» (RN-08). */
export function timeLabel(time: TripTimeStatus): string {
  switch (time.kind) {
    case 'upcoming':
      return time.daysLeft === 1 ? 'Falta 1 día' : `Faltan ${time.daysLeft} días`;
    case 'ongoing':
      return 'Viaje en curso';
    case 'finished':
      return 'Viaje finalizado';
    default:
      return 'Fechas por definir';
  }
}

/** «09/12/2026», como `formatShortDateEs` del legacy (l. 8292). */
const shortDate = (date: LocalDate) => date.split('-').reverse().join('/');

/** Una fila de «Preparación del viaje» (legacy l. 7777–7801). */
export interface ReadinessRow {
  readonly ok: boolean;
  readonly title: string;
  readonly detail: string;
  readonly cta: string;
  /** Subpestaña del Planificador; `null` = «Mapa y rutas». */
  readonly section: 'presupuesto' | 'integrantes' | null;
}

export function readinessRows(view: TripSummaryView): readonly ReadinessRow[] {
  const route = view.route;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return [
    {
      ok: view.readiness.route,
      title: 'Ruta e itinerario',
      detail:
        route && route.stops > 0
          ? `${route.name}: ${plural(route.stops, 'parada', 'paradas')} · ` +
            `${plural(route.nights, 'noche', 'noches')} · ${route.km.toLocaleString('es-ES', { useGrouping: 'always' } as Intl.NumberFormatOptions)} km`
          : 'Añade paradas en el mapa para trazar la ruta',
      cta: 'Editar ruta',
      section: null,
    },
    {
      ok: view.readiness.budget,
      title: 'Presupuesto estimado',
      detail:
        view.readiness.budget && view.perPerson && route
          ? `${formatAmount(view.perPerson)} / persona (${plural(route.legs, 'tramo', 'tramos')})`
          : 'Define noches y costos estimados',
      cta: 'Ver presupuesto',
      section: 'presupuesto',
    },
    {
      ok: view.readiness.members,
      title: 'Integrantes confirmados',
      detail:
        view.trip.registered > 0
          ? `${view.trip.confirmed} confirmados de ${view.trip.registered} registrados`
          : 'Registra a los viajeros del grupo',
      cta: 'Gestionar',
      section: 'integrantes',
    },
  ];
}

/** Tarjetas de «Definición y reglas» (legacy l. 7807–7838). */
export function definitionCards(view: TripSummaryView) {
  const { dates, membersMin, membersMax, baseCurrency, goal } = view.trip;
  return [
    {
      label: 'Fechas',
      value:
        dates.start && dates.end
          ? `${shortDate(dates.start)} – ${shortDate(dates.end)}`
          : 'Sin definir',
    },
    { label: 'Grupo', value: `${membersMin}–${membersMax} pers.` },
    { label: 'Moneda', value: baseCurrency },
    {
      label: 'Meta',
      value: goal
        ? `${formatAmount(goal.amount)} / ${goal.scope === 'group' ? 'grupo' : 'persona'}`
        : 'Sin meta',
    },
  ];
}

/** Etiqueta de cada categoría de la bitácora (legacy `HISTORY_META`, l. 7670). */
export const CATEGORY_LABELS: Readonly<Record<ActivityCategory, string>> = {
  route: 'Rutas',
  budget: 'Presupuesto',
  member: 'Integrantes',
  trip: 'Definición',
  booking: 'Reservas',
  agenda: 'Agenda',
  balance: 'Balance',
};

/** «28/11 · 10:05», como `formatHistoryTimestamp` del legacy (l. 7695), en la hora local. */
export function activityTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} · ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** `:tripId` de la ruta o de sus antecesoras (`viajes/:tripId/planificador/resumen`). */
function tripIdFrom(route: ActivatedRoute) {
  return route.paramMap.pipe(
    map(
      () => route.pathFromRoot.map((r) => r.snapshot.paramMap.get('tripId')).find(Boolean) ?? null,
    ),
  );
}

/**
 * Resumen del Planificador (P08, legacy `#subpanel-map-countries`, l. 2423): estado temporal (RN-08),
 * preparación 0/3 con enlaces a cada sección (RN-09) y definición del viaje. Lo calcula
 * GetTripReadinessQuery sobre la ruta de agenda (C2).
 */
@Component({
  selector: 'tr-summary-page',
  imports: [ConfirmDialogComponent, RouterLink, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './summary.page.html',
})
export class SummaryPage {
  protected readonly access = inject(TripPermissions);
  private readonly query = inject(GetTripReadinessQuery);
  private readonly getActivity = inject(GetSummaryActivityQuery);
  private readonly clearActivity = inject(ClearSummaryActivity);
  protected readonly activity = signal<readonly TripActivityLine[]>([]);
  protected readonly confirmClear = signal(false);
  protected readonly status = signal('');
  protected readonly categoryLabels = CATEGORY_LABELS;
  protected readonly activityTime = activityTime;
  protected readonly view = signal<TripSummaryView | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly timeLabel = timeLabel;
  protected readonly readinessRows = readinessRows;
  protected readonly definitionCards = definitionCards;
  protected readonly linkTo = (section: ReadinessRow['section']) => {
    const base = ['/viajes', this.tripId() ?? '', 'planificador'];
    return section ? [...base, section] : base;
  };
  protected readonly tripId = toSignal(tripIdFrom(inject(ActivatedRoute)), { initialValue: null });
  private requested: string | null = null;

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) void this.load(id);
    });
    // Al cerrar «Editar viaje» (outlet `modal`), la definición puede haber cambiado. Solo se recarga
    // cuando el modal pasa de abierto a cerrado: la primera carga ya la hace el `effect`.
    const router = inject(Router);
    const modalOpen = (url: string) => 'modal' in router.parseUrl(url).root.children;
    let wasModalOpen = modalOpen(router.url);
    const subscription = router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe((event) => {
        const open = modalOpen(event.urlAfterRedirects);
        const closed = wasModalOpen && !open;
        wasModalOpen = open;
        const id = this.tripId();
        if (closed && id) void this.load(id);
      });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  private async load(tripId: string): Promise<void> {
    this.requested = tripId;
    try {
      const [view, activity] = await Promise.all([
        this.query.execute(tripId as TripId),
        this.getActivity.execute(tripId as TripId),
      ]);
      if (this.requested !== tripId) return;
      this.view.set(view);
      this.activity.set(activity);
      this.failed.set(false);
    } catch {
      if (this.requested === tripId) this.failed.set(true);
    } finally {
      if (this.requested === tripId) this.loading.set(false);
    }
  }

  /** «Borrar historial», tras confirmar (D-21). */
  protected async clearHistory(): Promise<void> {
    const id = this.tripId();
    if (!id) return;
    try {
      await this.clearActivity.execute(id as TripId);
      this.activity.set([]);
      this.status.set('Historial borrado');
    } catch {
      this.status.set('No se pudo borrar el historial');
    }
  }
}
