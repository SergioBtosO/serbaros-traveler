import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight, lucideSun } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { addDays } from '../../domain/local-date';
import {
  dayOfMonth,
  itemTitle,
  longDate,
  shortDate,
  stopColor,
  weekdayShort,
} from '../agenda-labels';
import { AgendaStore } from '../agenda.store';

/**
 * Vista «Semana» (P22, legacy `renderAgendaWeekPanel`, l. 12864): siete columnas de lunes a domingo
 * con la parada, un avance de lo planificado y cuántos elementos están hechos. Pulsar un día lo abre.
 * Es el `WeekGrid` de la matriz; vive en la feature porque solo lo usa agenda.
 */
@Component({
  selector: 'tr-week-grid',
  imports: [NgIcon, ZardButtonComponent],
  viewProviders: [provideIcons({ lucideChevronLeft, lucideChevronRight, lucideSun })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './week-grid.component.html',
})
export class WeekGridComponent {
  protected readonly store = inject(AgendaStore);
  protected readonly shortDate = shortDate;
  protected readonly weekdayShort = weekdayShort;
  protected readonly dayOfMonth = dayOfMonth;
  protected readonly stopColor = stopColor;

  protected readonly columns = computed(() => {
    const start = this.store.weekStart();
    const days = this.store.dayMap();
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      const day = days.get(date);
      const items = day?.items ?? [];
      const done = items.filter((item) => this.store.experienceOf(item)?.done).length;
      const names = this.store.stopNames();
      return {
        date,
        day,
        total: items.length,
        done,
        preview: items
          .slice(0, 3)
          .map((item) => itemTitle(item, item.stopId ? (names.get(item.stopId) ?? null) : null)),
      };
    });
  });

  protected readonly range = computed(
    () => `${shortDate(this.store.weekStart())} – ${shortDate(addDays(this.store.weekStart(), 6))}`,
  );

  protected label(date: LocalDate, dayNumber: number | null | undefined, total: number): string {
    return [
      longDate(date),
      dayNumber ? `día ${dayNumber}` : null,
      total ? `${total} ${total === 1 ? 'elemento' : 'elementos'}` : 'libre',
    ]
      .filter(Boolean)
      .join(', ');
  }
}
