import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideExternalLink, lucidePaperclip, lucidePencil, lucideTrash2 } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { BookingItem } from '../domain/booking-item';
import { STATUS_CLASSES, STATUS_LABELS } from './booking-labels';
import { BookingsStore } from './bookings.store';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Tarjeta de una partida (legacy l. 9836-9881): estado que cicla al pulsarlo, ubicación, fechas,
 * localizador, coste, pagador y reparto, enlace (solo `SafeUrl`, ADR-016), editar y eliminar.
 */
@Component({
  selector: 'tr-booking-item-card',
  imports: [NgIcon, ZardButtonComponent],
  viewProviders: [
    provideIcons({ lucideExternalLink, lucidePaperclip, lucidePencil, lucideTrash2 }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './booking-item-card.component.html',
})
export class BookingItemCardComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(BookingsStore);
  readonly item = input.required<BookingItem>();
  readonly edit = output<BookingItem>();
  readonly remove = output<BookingItem>();
  readonly openReceipt = output<BookingItem>();
  protected readonly statuses = STATUS_LABELS;
  protected readonly statusClasses = STATUS_CLASSES;
  protected readonly cost = computed(() => formatAmount(this.item().cost));
  protected readonly people = computed(() => this.store.participantsOf(this.item()).length || 1);
  protected readonly splitTag = computed(() => {
    const kind = this.item().split?.kind;
    if (kind === 'shares') return ' · partes';
    if (kind === 'exact') return ' · importes';
    return '';
  });
  protected readonly dates = computed(() => {
    const { startDate, endDate } = this.item();
    if (!startDate) return '';
    return endDate && endDate !== startDate ? `${startDate} → ${endDate}` : startDate;
  });
  protected readonly nextStatus = computed(
    () =>
      STATUS_LABELS[
        ({ pending: 'reserved', reserved: 'paid', paid: 'pending' } as const)[this.item().status]
      ],
  );
}
