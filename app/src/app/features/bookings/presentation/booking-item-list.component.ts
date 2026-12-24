import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import type { BookingItem } from '../domain/booking-item';
import type { BookingArea } from '../domain/booking-progress';
import { AREA_COPY } from './booking-labels';
import { BookingItemCardComponent } from './booking-item-card.component';
import { BookingsStore } from './bookings.store';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/** Pestaña de un área (P17–P19): las partidas de esa categoría exacta (legacy `setBookingTab`). */
@Component({
  selector: 'tr-booking-item-list',
  imports: [BookingItemCardComponent, NgIcon, ZardButtonComponent],
  viewProviders: [provideIcons({ lucidePlus })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './booking-item-list.component.html',
})
export class BookingItemListComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(BookingsStore);
  readonly area = input.required<BookingArea>();
  readonly add = output<void>();
  readonly edit = output<BookingItem>();
  readonly remove = output<BookingItem>();
  readonly openReceipt = output<BookingItem>();
  protected readonly areaCopy = AREA_COPY;
  protected readonly items = computed(() =>
    this.store.items().filter((i) => i.category === this.area()),
  );
}
