import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideSlidersHorizontal } from '@ng-icons/lucide';
import { filter, map } from 'rxjs';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import { ZardBadgeComponent } from '@/shared/components/badge';
import { ZardButtonComponent } from '@/shared/components/button';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { ApprovalGateDialogComponent } from '@/shared/ui/approval-gate-dialog.component';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { ObjectUrls } from '@/shared/ui/lightbox/object-urls';
import {
  ReceiptPreviewDialogComponent,
  type ReceiptPreview,
} from '@/shared/ui/receipt-preview-dialog.component';
import type { Expense } from '../domain/expense';
import type { Payment } from '../domain/payment';
import { formatEurInDisplay } from './balance-labels';
import { BalanceStore, type BalanceTab } from './balance.store';
import { ExchangeRatesDialogComponent } from './exchange-rates-dialog.component';
import { ExpenseControlPanelComponent } from './expense-control-panel.component';
import { FundPanelComponent } from './fund/fund-panel.component';
import { GroupsPanelComponent } from './groups/groups-panel.component';
import { PaymentDialogComponent, type PaymentDraft } from './payment-dialog.component';
import { QuickExpenseDialogComponent } from './quick-expense-dialog.component';
import { SettlePanelComponent } from './settle-panel.component';
import { ScrollFadeDirective } from '@/shared/ui/scroll-fade.directive';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Fase «Balance» del viaje (`viajes/:tripId/balance`, P25, P26, P27, P28, M05, M06, D-48, D-50, D-51, D-53).
 * Composición: `Liquidar`, `Control de gastos`, `Fondo común` y `Grupos`.
 */
@Component({
  selector: 'tr-balance-page',
  imports: [
    ScrollFadeDirective,
    ApprovalGateDialogComponent,
    ConfirmDialogComponent,
    ExchangeRatesDialogComponent,
    ExpenseControlPanelComponent,
    FundPanelComponent,
    GroupsPanelComponent,
    NgIcon,
    PaymentDialogComponent,
    QuickExpenseDialogComponent,
    ReceiptPreviewDialogComponent,
    SettlePanelComponent,
    ZardBadgeComponent,
    ZardButtonComponent,
  ],
  viewProviders: [provideIcons({ lucidePlus, lucideSlidersHorizontal })],
  providers: [BalanceStore, ObjectUrls],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './balance.page.html',
})
export class BalancePage {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(BalanceStore);
  private readonly urls = inject(ObjectUrls);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly contextualAction = inject(ContextualActionService);

  protected readonly tabs: readonly { id: BalanceTab; label: string }[] = [
    { id: 'summary', label: 'Resumen' },
    { id: 'settle', label: 'Liquidar' },
    { id: 'control', label: 'Control de gastos' },
    { id: 'fund', label: 'Fondo común' },
    { id: 'subgroups', label: 'Grupos' },
  ];

  protected readonly quickExpenseOpen = signal(false);
  protected readonly paymentOpen = signal(false);
  protected readonly paymentDraft = signal<PaymentDraft>({});
  protected readonly ratesOpen = signal(false);
  protected readonly toDeletePayment = signal<Payment | null>(null);
  protected readonly deleteOpen = signal(false);
  protected readonly receiptPreview = signal<ReceiptPreview | null>(null);
  protected readonly approveOpen = signal(false);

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

  protected readonly deleteDescription = computed(() => {
    const p = this.toDeletePayment();
    if (!p) return '';
    return `Se eliminará el pago de ${this.store.memberName(p.from)} a ${this.store.memberName(p.to)} (${formatAmount(p.amount)}) del historial.`;
  });

  protected readonly usedCurrencies = computed(() => {
    const bal = this.store.balance();
    if (!bal) return [];
    return [
      bal.displayCurrency,
      ...bal.expenses.map((e) => e.amount.currency),
      ...bal.payments.map((p) => p.amount.currency),
    ];
  });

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
          void this.store.reload();
          if (this.store.gateSnapshot() !== null) void this.store.loadGateSnapshot();
        }
      });
    effect((onCleanup) => {
      const bal = this.store.balance();
      if (this.store.state() !== 'ready' || !bal) return;
      const tab = this.store.tab();
      if (tab === 'fund') return; // FundPanelComponent registra '+ Aporte'
      const config: Record<
        Exclude<BalanceTab, 'fund'>,
        { label: string; disabled: boolean; action: () => void }
      > = {
        summary: {
          label: 'Pago',
          disabled: !this.store.canRegisterPayment(),
          action: () => this.openPayment(),
        },
        settle: {
          label: 'Pago',
          disabled: !this.store.canRegisterPayment(),
          action: () => this.openPayment(),
        },
        control: {
          label: 'Gasto',
          disabled: !this.store.canAddExpense(),
          action: () => this.openQuickExpense(),
        },
        subgroups: {
          label: 'Gasto grupo',
          disabled: !this.store.canAddExpense(),
          action: () => this.openQuickExpense(),
        },
      };
      const expense = tab === 'control' || tab === 'subgroups';
      if (!this.access.can(expense ? 'bookings.edit' : 'money.record')) return;
      const current = config[tab];
      const cleanup = this.contextualAction.register({
        scope: 'balance',
        ...current,
      });
      onCleanup(cleanup);
    });
  }

  protected formatEur(money: Money): string {
    const b = this.store.balance();
    if (!b) return formatAmount(money);
    return formatEurInDisplay(money, b.displayCurrency, b.table);
  }

  protected partialCount(): number {
    return this.store.balance()?.payments.filter((p) => p.type === 'partial').length ?? 0;
  }

  protected selectTab(tab: BalanceTab): void {
    this.store.tab.set(tab);
  }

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

  protected openQuickExpense(): void {
    if (!this.store.canAddExpense()) return;
    this.quickExpenseOpen.set(true);
  }

  protected openPayment(draft: PaymentDraft = {}): void {
    if (!this.store.canRegisterPayment()) return; // D-70: en borrador no se registran pagos.
    this.paymentDraft.set(draft);
    this.paymentOpen.set(true);
  }

  protected askDeletePayment(payment: Payment): void {
    this.toDeletePayment.set(payment);
    this.deleteOpen.set(true);
  }

  protected async confirmDeletePayment(): Promise<void> {
    const payment = this.toDeletePayment();
    this.toDeletePayment.set(null);
    if (!payment) return;
    await this.store.deletePayment(payment.id);
  }

  protected openReceipt(payment: Payment): Promise<void> {
    return this.previewReceipt(
      payment.receipt,
      payment.receiptName || 'comprobante',
      'Comprobante adjunto al pago.',
    );
  }

  protected openExpenseReceipt(expense: Expense): Promise<void> {
    return this.previewReceipt(
      expense.receipt ?? null,
      expense.receiptName || 'comprobante-gasto',
      'Comprobante adjunto al gasto.',
    );
  }

  private async previewReceipt(
    ref: FileRef | null,
    name: string,
    description: string,
  ): Promise<void> {
    if (!ref) return;
    const blob = await this.store.loadReceiptBlob(ref.fileId);
    if (!blob) {
      this.store.error.set('No se encontró el archivo del comprobante en este navegador.');
      return;
    }
    this.closeReceipt();
    const url = this.urls.create(blob);
    this.receiptPreview.set({
      name,
      url,
      isImage: ref.mimeType.startsWith('image/'),
      description,
    });
  }

  protected closeReceipt(): void {
    const current = this.receiptPreview();
    if (current) this.urls.revoke(current.url);
    this.receiptPreview.set(null);
  }

  protected openApprovalModal(): void {
    this.approveOpen.set(true);
    void this.store.loadGateSnapshot();
  }

  protected async confirmApproveRoute(): Promise<void> {
    const ok = await this.store.approveRoute();
    if (ok) this.approveOpen.set(false);
  }
}
