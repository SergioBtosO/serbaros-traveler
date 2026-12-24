import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBed,
  lucideCamera,
  lucideChevronLeft,
  lucideChevronRight,
  lucideCompass,
  lucidePencil,
  lucidePlus,
  lucideStar,
  lucideTrash2,
  lucideTrainFront,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import type { AgendaEntryId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { ScheduleItem } from '../../domain/schedule-builder';
import { serializeScheduleItemKey } from '../../domain/schedule-item-key';
import {
  CATEGORY_LABELS,
  dayOfMonth,
  itemSubtitle,
  itemTitle,
  longDate,
  stopColor,
  weekdayShort,
} from '../agenda-labels';
import { AgendaStore } from '../agenda.store';
import { ScrollFadeDirective } from '@/shared/ui/scroll-fade.directive';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Vista «Hoy / Día» (P21, legacy `renderAgendaDayPanel`, l. 12735): tira de días del viaje y línea
 * de tiempo del día con trayectos, noches, reservas y entradas propias. Cada elemento se puede marcar
 * como hecho y calificar. Es el `DayTimeline` de la matriz; vive en la feature porque solo lo usa agenda.
 */
@Component({
  selector: 'tr-day-timeline',
  imports: [ScrollFadeDirective, NgIcon, ZardButtonComponent],
  viewProviders: [
    provideIcons({
      lucideBed,
      lucideCamera,
      lucideChevronLeft,
      lucideChevronRight,
      lucideCompass,
      lucidePencil,
      lucidePlus,
      lucideStar,
      lucideTrash2,
      lucideTrainFront,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './day-timeline.component.html',
})
export class DayTimelineComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(AgendaStore);
  readonly addEntry = output<LocalDate>();
  readonly editEntry = output<AgendaEntryId>();
  readonly removeEntry = output<AgendaEntryId>();
  readonly rate = output<ScheduleItem>();
  readonly viewPhoto = output<ScheduleItem>();

  protected readonly longDate = longDate;
  protected readonly weekdayShort = weekdayShort;
  protected readonly dayOfMonth = dayOfMonth;
  protected readonly stopColor = stopColor;
  protected readonly categoryLabels = CATEGORY_LABELS;
  protected readonly subtitle = itemSubtitle;
  protected readonly stars = [1, 2, 3, 4, 5];

  protected title(item: ScheduleItem): string {
    return itemTitle(item, item.stopId ? (this.store.stopNames().get(item.stopId) ?? null) : null);
  }

  protected trackKey(item: ScheduleItem): string {
    return serializeScheduleItemKey(item.key);
  }

  protected icon(item: ScheduleItem): string {
    if (item.kind === 'leg' || item.category === 'transport') return 'lucideTrainFront';
    if (item.kind === 'night' || item.category === 'lodging') return 'lucideBed';
    return 'lucideCompass';
  }
}
