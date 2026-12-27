import { inject, Injectable } from '@angular/core';
import { BookingsDbTables } from '@/shared/infrastructure/db/bookings-tables';
import { BundlePartReader, type BundlePart } from '@/shared/infrastructure/http/bundle-part';
import type { TripId } from '@/shared/kernel/domain/ids';
import { BookingsWorkspace } from '../../application/bookings-workspace';
import { fromItem } from './booking-mapping';

/** Las reservas de la versión anterior sin consumir se convierten al vuelo, con sus mismos ids. */
@Injectable()
export class BookingsBundlePart extends BundlePartReader {
  private readonly bookings = inject(BookingsWorkspace);
  private readonly tables = inject(BookingsDbTables);

  async read(tripId: TripId): Promise<BundlePart> {
    const [{ gate, items, stored, fromLegacy }, gates, saved] = await Promise.all([
      this.bookings.read(tripId),
      this.tables.bookingGates.where('tripId').equals(tripId).count(),
      this.tables.bookingItems.where('tripId').equals(tripId).count(),
    ]);
    const readable = fromLegacy ? saved : items.length;
    return {
      data: {
        bookingGate: {
          routeApproved: gate.routeApproved,
          budgetApproved: gate.budgetApproved,
          membersConfirmed: gate.membersConfirmed,
          approved: gate.approved,
          checklist: gate.checklist.map(({ id, text, done }) => ({ id, text, done })),
        },
        bookingItems: items.map((item) => ({
          ...fromItem(item),
          id: item.id,
          createdAt: item.meta.createdAt,
          routeStopRef: item.routeStopRef,
          sourceKey: item.sourceKey,
          source: item.source && {
            kind: item.source.kind,
            routeId: item.source.routeId,
            stopId: item.source.stopRef,
            fromStopId: item.source.fromStopRef ?? null,
          },
          manuallyEdited: item.manuallyEdited,
          appliedRate: item.appliedRate ?? null,
          receiptName: '',
          receiptFileId: null,
        })),
      },
      unreadable: (stored ? 0 : gates) + saved - readable,
      attachments: items.flatMap(({ id, receipt, receiptName }) =>
        receipt
          ? [
              {
                purpose: 'booking-receipt' as const,
                owner: id,
                file: receipt,
                name: receiptName ?? '',
              },
            ]
          : [],
      ),
    };
  }
}
