import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCamera, lucideStar } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import type { RatedItem } from '../../domain/agenda-progress';
import type { ScheduleItem } from '../../domain/schedule-builder';
import { serializeScheduleItemKey } from '../../domain/schedule-item-key';
import { CATEGORY_LABELS, itemTitle, shortDate } from '../agenda-labels';
import { AgendaStore } from '../agenda.store';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

type Filter = 'all' | 'transport' | 'lodging' | 'activity';

const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'transport', label: 'Trayectos' },
  { value: 'lodging', label: 'Alojamiento' },
  { value: 'activity', label: 'Actividades' },
];

/** Grupo del legacy (`itemType`): trayecto, alojamiento o actividad (reservas y entradas propias). */
function groupOf(item: ScheduleItem): Exclude<Filter, 'all'> {
  if (item.kind === 'leg') return 'transport';
  if (item.kind === 'night') return 'lodging';
  return 'activity';
}

/** Vista «Calificaciones» (P24, legacy `renderAgendaReviewsPanel`, l. 12979). */
@Component({
  selector: 'tr-reviews-panel',
  imports: [NgIcon, ZardButtonComponent],
  viewProviders: [provideIcons({ lucideCamera, lucideStar })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reviews-panel.component.html',
})
export class ReviewsPanelComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(AgendaStore);
  readonly rate = output<ScheduleItem>();
  readonly viewPhoto = output<ScheduleItem>();

  protected readonly filters = FILTERS;
  protected readonly filter = signal<Filter>('all');
  protected readonly stars = [1, 2, 3, 4, 5];
  protected readonly shortDate = shortDate;
  protected readonly categoryLabels = CATEGORY_LABELS;

  protected readonly items = computed(() => {
    const rated = this.store.agenda()?.progress.rated ?? [];
    const filter = this.filter();
    return filter === 'all' ? rated : rated.filter((r) => groupOf(r.item) === filter);
  });

  protected title(rated: RatedItem): string {
    const stopId = rated.item.stopId;
    return itemTitle(rated.item, stopId ? (this.store.stopNames().get(stopId) ?? null) : null);
  }

  protected key(rated: RatedItem): string {
    return serializeScheduleItemKey(rated.item.key);
  }
}
