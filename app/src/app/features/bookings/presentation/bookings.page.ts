import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideClipboardCheck, lucidePlus, lucideRefreshCw } from '@ng-icons/lucide';
import { filter, map } from 'rxjs';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import { ZardButtonComponent } from '@/shared/components/button';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { ObjectUrls } from '@/shared/ui/lightbox/object-urls';
import {
  ReceiptPreviewDialogComponent,
  type ReceiptPreview,
} from '@/shared/ui/receipt-preview-dialog.component';
import type { BookingItem } from '../domain/booking-item';
import { BOOKING_AREAS, isBookingArea, type BookingArea } from '../domain/booking-progress';
import { AREA_COPY } from './booking-labels';
import { BookingDestinationsComponent } from './booking-destinations.component';
import { BookingItemDialogComponent, type BookingDraft } from './booking-item-dialog.component';
import { BookingItemListComponent } from './booking-item-list.component';
import { BookingSummaryComponent } from './booking-summary.component';
import { BookingsStore } from './bookings.store';
import { GatePanelComponent } from './gate-panel.component';
import { ScrollFadeDirective } from '@/shared/ui/scroll-fade.directive';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

type Tab = 'overview' | BookingArea | 'itinerary';

/**
 * Fase «Reservas» del viaje (`viajes/:tripId/reservas`, P15–P20, TV1-031/032): la puerta de
 * aprobación (D-42) y, aprobada, el resumen, las pestañas por área (RN-45: sin comida ni otros) y
 * «Por destino». Borrar una reserva siempre pide confirmación (D-21, RN-63).
 */
@Component({
  selector: 'tr-bookings-page',
  imports: [
    ScrollFadeDirective,
    BookingDestinationsComponent,
    BookingItemDialogComponent,
    BookingItemListComponent,
    BookingSummaryComponent,
    ConfirmDialogComponent,
    GatePanelComponent,
    NgIcon,
    ReceiptPreviewDialogComponent,
    ZardButtonComponent,
  ],
  viewProviders: [provideIcons({ lucideClipboardCheck, lucidePlus, lucideRefreshCw })],
  providers: [BookingsStore, ObjectUrls],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bookings.page.html',
})
export class BookingsPage {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(BookingsStore);
  protected readonly tab = signal<Tab>('overview');
  protected readonly tabs: readonly { id: Tab; label: string; area: BookingArea | null }[] = [
    { id: 'overview', label: 'Resumen', area: null },
    ...BOOKING_AREAS.map((area) => ({ id: area, label: AREA_COPY[area].tab, area })),
    { id: 'itinerary', label: 'Por destino', area: null },
  ];

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<BookingItem | null>(null);
  protected readonly draft = signal<BookingDraft>({ category: 'lodging' });
  /** Se conserva al cerrar: `confirmed` llega después de cerrarse el diálogo. */
  protected readonly toDelete = signal<BookingItem | null>(null);
  protected readonly deleteOpen = signal(false);
  protected readonly receiptPreview = signal<ReceiptPreview | null>(null);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly urls = inject(ObjectUrls);
  protected readonly contextualAction = inject(ContextualActionService);
  /** `:tripId` de la ruta o de sus antecesoras (`viajes/:tripId/reservas`). */
  protected readonly tripId = toSignal(
    this.route.paramMap.pipe(
      map(
        () =>
          this.route.pathFromRoot.map((r) => r.snapshot.paramMap.get('tripId')).find(Boolean) ??
          null,
      ),
    ),
    { initialValue: null },
  );

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) void this.store.open(id as TripId);
    });
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        if (!e.urlAfterRedirects.includes('(modal:')) {
          const id = this.tripId();
          if (id) void this.store.open(id as TripId);
        }
      });
    effect((onCleanup) => {
      if (this.store.state() !== 'ready' || !this.store.approved()) return;
      if (!this.access.can('bookings.edit')) return;
      const tab = this.tab();
      const labels: Record<Tab, string> = {
        overview: 'Reserva',
        lodging: 'Alojamiento',
        transport: 'Transporte',
        activities: 'Actividad',
        itinerary: 'Reserva',
      };
      const cleanup = this.contextualAction.register({
        scope: 'bookings',
        label: labels[tab],
        disabled: false,
        action: () => this.add(),
      });
      onCleanup(cleanup);
    });
  }

  protected tabCount(area: BookingArea): number {
    return this.store.items().filter((i) => i.category === area).length;
  }

  protected selectTab(tab: Tab): void {
    this.tab.set(tab);
  }

  /** Flechas entre pestañas (patrón de route-bar). */
  protected onTabKey(event: KeyboardEvent, index: number): void {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const tabs = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>(
      '[role=tab]',
    );
    if (!tabs?.length) return;
    const next = tabs[(index + step + tabs.length) % tabs.length]!;
    next.focus();
    next.click();
  }

  /** «Nueva reserva»: la categoría de la pestaña si es un área; si no, alojamiento (legacy). */
  protected add(draft?: BookingDraft): void {
    const tab = this.tab();
    this.editing.set(null);
    this.draft.set(
      draft ?? { category: tab !== 'overview' && tab !== 'itinerary' ? tab : 'lodging' },
    );
    this.formOpen.set(true);
  }

  protected edit(item: BookingItem): void {
    this.editing.set(item);
    this.formOpen.set(true);
  }

  protected askDelete(item: BookingItem): void {
    this.toDelete.set(item);
    this.deleteOpen.set(true);
  }

  protected confirmDelete(): void {
    const item = this.toDelete();
    if (item) void this.store.remove(item);
  }

  /** Tras guardar, salta a la pestaña de su área (legacy), salvo en «Por destino». */
  protected saved(category: BookingItem['category']): void {
    if (this.tab() === 'itinerary') return;
    this.tab.set(isBookingArea(category) ? category : 'overview');
  }

  protected async openReceipt(item: BookingItem): Promise<void> {
    if (!item.receipt) return;
    const blob = await this.store.loadReceiptBlob(item.receipt.fileId);
    if (!blob) {
      this.store.error.set('No se encontró el archivo del comprobante en este navegador.');
      return;
    }
    this.closeReceipt();
    const url = this.urls.create(blob);
    this.receiptPreview.set({
      name: item.receiptName || 'comprobante-gasto',
      url,
      isImage: item.receipt.mimeType.startsWith('image/'),
      description: 'Comprobante adjunto a la partida.',
    });
  }

  protected closeReceipt(): void {
    const current = this.receiptPreview();
    if (current) this.urls.revoke(current.url);
    this.receiptPreview.set(null);
  }
}
