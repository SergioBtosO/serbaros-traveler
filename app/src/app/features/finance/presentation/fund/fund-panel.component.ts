import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertTriangle,
  lucideCheck,
  lucideLock,
  lucideLockOpen,
  lucidePlus,
  lucideTrash2,
} from '@ng-icons/lucide';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import { ZardButtonComponent } from '@/shared/components/button';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { ContributionView } from '../../application/fund.use-cases';
import { FundContributionDialogComponent } from './fund-contribution-dialog.component';
import { FundDeficitDialogComponent } from './fund-deficit-dialog.component';
import { CONTRIBUTION_ORIGIN_LABELS, formatFundMoney, FUND_CATEGORY_LABELS } from './fund-labels';
import { FundStore } from './fund.store';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Pestaña «Fondo común» de Balance (P27, M06, RN-61..RN-63, D-04, D-15, D-51, D-53).
 */
@Component({
  selector: 'tr-fund-panel',
  imports: [
    ConfirmDialogComponent,
    FundContributionDialogComponent,
    FundDeficitDialogComponent,
    NgIcon,
    ZardButtonComponent,
  ],
  viewProviders: [
    provideIcons({
      lucideAlertTriangle,
      lucideCheck,
      lucideLock,
      lucideLockOpen,
      lucidePlus,
      lucideTrash2,
    }),
  ],
  providers: [FundStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fund-panel.component.html',
})
export class FundPanelComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(FundStore);
  private readonly contextualAction = inject(ContextualActionService);
  protected readonly categoryLabels = FUND_CATEGORY_LABELS;
  protected readonly originLabels = CONTRIBUTION_ORIGIN_LABELS;

  readonly tripId = input.required<TripId>();
  /** D-70: con la ruta en borrador no se registran aportes, déficit ni cierre del fondo. */
  readonly locked = input(false);
  readonly changed = output<void>();

  protected readonly contributeOpen = signal(false);
  protected readonly deficitOpen = signal(false);
  protected readonly toDelete = signal<ContributionView | null>(null);
  protected readonly deleteOpen = signal(false);

  protected readonly deleteDescription = computed(() => {
    const item = this.toDelete();
    if (!item) return '';
    return `Se eliminará el aporte de ${item.member.name} (${this.format(item.contribution.amount)}) del fondo común.`;
  });

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) void this.store.open(id);
    });
    effect(() => {
      if (this.store.mutations() > 0) this.changed.emit();
    });
    effect((onCleanup) => {
      const view = this.store.overview();
      if (this.store.state() !== 'ready' || !view || !this.access.can('money.record')) return;
      const cleanup = this.contextualAction.register({
        scope: 'balance',
        label: 'Aporte',
        disabled: this.locked() || view.contributors.length === 0 || this.store.busy(),
        action: () => this.contributeOpen.set(true),
      });
      onCleanup(cleanup);
    });
  }

  protected format(money: Money): string {
    return formatFundMoney(money);
  }

  protected askDelete(item: ContributionView): void {
    this.toDelete.set(item);
    this.deleteOpen.set(true);
  }

  protected async confirmDelete(): Promise<void> {
    const item = this.toDelete();
    this.toDelete.set(null);
    if (!item) return;
    await this.store.deleteContribution(item.contribution.id);
  }
}
