import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBed, lucidePlus, lucideTicket, lucideTrainFront } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { convertMoney } from '@/shared/kernel/domain/exchange-rates';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { Money } from '@/shared/kernel/domain/money';
import type { BookingItem } from '../domain/booking-item';
import { activityKey, legKey, lodgingKey } from '../domain/booking-people';
import { LEG_MODE_LABELS, type BookingRouteStop } from '../domain/route-to-booking-sync';
import type { DestinationGroup } from '../domain/by-destination';
import { BookingItemCardComponent } from './booking-item-card.component';
import type { BookingDraft } from './booking-item-dialog.component';
import { BookingsStore } from './bookings.store';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * «Por destino» (P20, legacy l. 9998-10189): por cada parada de la ruta de agenda, el tramo que llega
 * (si está conectado) y la parada, con sus reservas, lo real frente a lo estimado y altas pre-rellenadas.
 */
@Component({
  selector: 'tr-booking-destinations',
  imports: [BookingItemCardComponent, NgIcon, ZardButtonComponent],
  viewProviders: [provideIcons({ lucideBed, lucidePlus, lucideTicket, lucideTrainFront })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './booking-destinations.component.html',
})
export class BookingDestinationsComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(BookingsStore);
  readonly add = output<BookingDraft>();
  readonly edit = output<BookingItem>();
  readonly remove = output<BookingItem>();
  readonly openReceipt = output<BookingItem>();
  /** Bloques abiertos (en memoria, como el legacy). */
  protected readonly open = signal<ReadonlySet<string>>(new Set());
  protected readonly money = formatAmount;

  protected toggle(key: string): void {
    const next = new Set(this.open());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.open.set(next);
  }

  protected expandAll(): void {
    this.open.set(
      new Set(
        this.store
          .destinations()
          .flatMap((g) => [`stop:${g.stop.id}`, ...(g.leg ? [`leg:${g.stop.id}`] : [])]),
      ),
    );
  }

  protected collapseAll(): void {
    this.open.set(new Set());
  }

  protected pill(items: readonly BookingItem[], emptyLabel: string): string {
    if (!items.length) return emptyLabel;
    const done = items.filter((i) => i.status !== 'pending').length;
    return `${done}/${items.length} listas`;
  }

  protected allDone(items: readonly BookingItem[]): boolean {
    return items.length > 0 && items.every((i) => i.status !== 'pending');
  }

  protected real(items: readonly BookingItem[]): string {
    const currency = this.store.currency();
    return formatAmount({
      currency,
      amountMinor: items.reduce(
        (acc, i) =>
          acc + (i.direction === 'income' ? -1 : 1) * convertMoney(i.cost, currency).amountMinor,
        0,
      ),
    });
  }

  protected estimate(perPerson: Money | null): string {
    return formatAmount({
      currency: this.store.currency(),
      amountMinor: (perPerson?.amountMinor ?? 0) * this.store.headcount(),
    });
  }

  protected stopEstimate(stop: BookingRouteStop): string {
    return formatAmount({
      currency: this.store.currency(),
      amountMinor:
        (stop.lodgingPerPerson.amountMinor + stop.foodPerPerson.amountMinor) *
        this.store.headcount(),
    });
  }

  protected legTitle(group: DestinationGroup): string {
    return `${LEG_MODE_LABELS[group.stop.transportFromPrev]}: ${group.leg!.from.name} → ${group.stop.name}`;
  }

  protected addLeg(group: DestinationGroup): void {
    const from = group.leg!.from;
    this.add.emit({
      category: 'transport',
      title: this.legTitle(group),
      location: `${from.name} → ${group.stop.name}`,
      sourceKey: legKey(from.id, group.stop.id),
      routeStopRef: group.stop.id,
    });
  }

  protected addLodging(stop: BookingRouteStop): void {
    this.add.emit({
      category: 'lodging',
      title: `Hotel en ${stop.name}`,
      location: stop.name,
      sourceKey: lodgingKey(stop.id),
      routeStopRef: stop.id,
    });
  }

  protected addActivity(stop: BookingRouteStop): void {
    this.add.emit({
      category: 'activities',
      title: '',
      location: stop.name,
      sourceKey: activityKey(stop.id),
      routeStopRef: stop.id,
    });
  }
}
