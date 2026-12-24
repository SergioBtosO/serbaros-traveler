import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideX } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { Money } from '@/shared/kernel/domain/money';
import type { BookingItem } from '../domain/booking-item';
import { isBookingArea, type BookingArea } from '../domain/booking-progress';
import { AREA_COPY } from './booking-labels';
import { BookingItemCardComponent } from './booking-item-card.component';
import { BookingsStore } from './bookings.store';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Resumen de Reservas (P16, legacy l. 3154-3200 y 9731-9783): avance (RN-44), coste real (**D-03,
 * D-14**: reservadas o pagadas con pagador) frente a previsto, presupuesto estimado, pagado, estado por
 * área (RN-45: sin comida ni otros), partidas de Comida/Otros y el checklist del viaje.
 */
@Component({
  selector: 'tr-booking-summary',
  imports: [BookingItemCardComponent, NgIcon, ZardButtonComponent, ZardInputComponent],
  viewProviders: [provideIcons({ lucidePlus, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './booking-summary.component.html',
})
export class BookingSummaryComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(BookingsStore);
  readonly openArea = output<BookingArea>();
  readonly edit = output<BookingItem>();
  readonly remove = output<BookingItem>();
  readonly openReceipt = output<BookingItem>();
  protected readonly copy = AREA_COPY;
  protected readonly money = formatAmount;
  protected readonly otherItems = computed(() =>
    this.store.items().filter((i) => !isBookingArea(i.category)),
  );

  protected readonly estimateGroup = computed<Money>(() => ({
    currency: this.store.currency(),
    amountMinor: this.store.estimatePerPerson().amountMinor * this.store.headcount(),
  }));
  /** Diferencia con lo estimado: ahorro (≥ 0) o exceso. */
  protected readonly diff = computed<Money>(() => ({
    currency: this.store.currency(),
    amountMinor: this.estimateGroup().amountMinor - this.store.stats().real.amountMinor,
  }));
  protected readonly checklistDone = computed(
    () => this.store.gate()?.checklist.filter((t) => t.done).length ?? 0,
  );

  protected abs(value: Money): Money {
    return { ...value, amountMinor: Math.abs(value.amountMinor) };
  }

  protected readonly newTask = signal('');

  protected async addTask(): Promise<void> {
    const error = await this.store.updateChecklist({ kind: 'add', text: this.newTask() });
    if (!error) this.newTask.set('');
  }
}
