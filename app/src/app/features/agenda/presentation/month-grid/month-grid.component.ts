import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight, lucideSun } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import type { LocalDate } from '@/shared/kernel/domain/time';
import {
  addDays,
  addMonths,
  daysInMonth,
  startOfWeek,
  weekdayIndex,
} from '../../domain/local-date';
import { dayOfMonth, longDate, monthTitle, stopColor } from '../agenda-labels';
import { AgendaStore } from '../agenda.store';

const WEEKDAYS = [
  ['L', 'lunes'],
  ['M', 'martes'],
  ['X', 'miércoles'],
  ['J', 'jueves'],
  ['V', 'viernes'],
  ['S', 'sábado'],
  ['D', 'domingo'],
] as const;

const KEY_DELTAS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

/**
 * Vista «Mes» (P23, legacy `renderAgendaMonthPanel`, l. 12925): cuadrícula de lunes a domingo con una
 * franja de color por destino. Patrón de calendario accesible (APG «date grid»): `role="grid"`, un solo
 * día enfocable (tabindex móvil), flechas para moverse, Inicio/Fin para la semana, RePág/AvPág para el
 * mes y Intro para abrir el día.
 * Desviación de la matriz: no usa `calendar` de Zard (no está instalado y no admite contenido propio en
 * la celda, que necesitan las franjas); se compone con `z-button` y los tokens de Tailwind.
 */
@Component({
  selector: 'tr-month-grid',
  imports: [NgIcon, ZardButtonComponent],
  viewProviders: [provideIcons({ lucideChevronLeft, lucideChevronRight, lucideSun })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './month-grid.component.html',
})
export class MonthGridComponent {
  protected readonly store = inject(AgendaStore);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly weekdays = WEEKDAYS;
  protected readonly dayOfMonth = dayOfMonth;
  protected readonly stopColor = stopColor;

  protected readonly title = computed(() => monthTitle(this.store.monthCursor()));

  /** Semanas del mes; las celdas fuera del mes son `null`. */
  protected readonly weeks = computed(() => {
    const first = this.store.monthCursor();
    const total = daysInMonth(first);
    const cells: (LocalDate | null)[] = [
      ...Array.from({ length: weekdayIndex(first) }, () => null),
      ...Array.from({ length: total }, (_, i) => addDays(first, i)),
    ];
    while (cells.length % 7) cells.push(null);
    return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  });

  /** El día que recibe el foco con Tab: el seleccionado si está en este mes, si no el día 1. */
  protected readonly focusDate = computed(() => {
    const selected = this.store.selectedDate();
    const first = this.store.monthCursor();
    return selected.slice(0, 7) === first.slice(0, 7) ? selected : first;
  });

  protected label(date: LocalDate): string {
    const day = this.store.dayMap().get(date);
    const total = day?.items.length ?? 0;
    return [
      longDate(date),
      day?.dayNumber ? `día ${day.dayNumber}` : null,
      day?.stop?.name ?? null,
      total ? `${total} ${total === 1 ? 'elemento' : 'elementos'}` : null,
    ]
      .filter(Boolean)
      .join(', ');
  }

  protected onKeydown(event: KeyboardEvent, date: LocalDate): void {
    let next: LocalDate | null = null;
    if (event.key in KEY_DELTAS) next = addDays(date, KEY_DELTAS[event.key]!);
    else if (event.key === 'Home') next = startOfWeek(date);
    else if (event.key === 'End') next = addDays(startOfWeek(date), 6);
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      const target = addMonths(date, event.key === 'PageUp' ? -1 : 1);
      const day = Math.min(dayOfMonth(date), daysInMonth(target));
      next = addDays(target, day - 1);
    }
    if (!next) return;
    event.preventDefault();
    this.store.select(next);
    const focus = next;
    afterNextRender(
      () =>
        this.host.nativeElement.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus(),
      { injector: this.injector },
    );
  }

  protected shift(delta: number): void {
    this.store.shiftMonth(delta);
  }
}
