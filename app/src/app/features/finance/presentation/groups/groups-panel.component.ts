import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { GetTripGroupsQuery, type GroupView } from '../../application/fund.use-cases';

export interface GroupMemberBalance {
  readonly memberId: MemberId;
  readonly paid: Money;
  readonly share: Money;
  readonly net: Money;
}

interface GroupTotals {
  readonly paid: Money;
  readonly share: Money;
  readonly net: Money;
  readonly standing: 'owed' | 'owes' | 'settled';
}

const TOLERANCE_MINOR = 50;

/** Mismos textos que Planificador → Grupos; finance no importa la presentación de trips (DR-07). */
const TYPE_LABELS: Readonly<Record<string, string>> = {
  couple: 'Pareja',
  family: 'Familia',
  room: 'Habitación',
  friends: 'Amigos',
  group: 'Grupo',
};

/**
 * Pestaña «Grupos» de Balance (P28, solo vista): muestra los grupos de `Trip.groups` y los
 * subgrupos legacy que siguen en el payload, con saldo consolidado si recibe `memberBalances`.
 */
@Component({
  selector: 'tr-groups-panel',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './groups-panel.component.html',
})
export class GroupsPanelComponent {
  private readonly query = inject(GetTripGroupsQuery);

  readonly tripId = input.required<TripId>();
  readonly memberBalances = input<readonly GroupMemberBalance[]>([]);

  protected readonly state = signal<'loading' | 'ready' | 'missing' | 'error'>('loading');
  protected readonly groups = signal<readonly GroupView[]>([]);
  protected readonly hasLegacy = computed(() => this.groups().some((g) => g.source === 'legacy'));

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) void this.load(id);
    });
  }

  private async load(tripId: TripId): Promise<void> {
    this.state.set('loading');
    try {
      const list = await this.query.execute(tripId);
      if (!list) {
        this.groups.set([]);
        this.state.set('missing');
        return;
      }
      this.groups.set(list);
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }

  protected totalsOf(group: GroupView): GroupTotals {
    const byId = new Map(this.memberBalances().map((b) => [b.memberId, b]));
    let paid = 0;
    let share = 0;
    let net = 0;
    for (const m of group.members) {
      const row = byId.get(m.id);
      if (!row) continue;
      paid += row.paid.amountMinor;
      share += row.share.amountMinor;
      net += row.net.amountMinor;
    }
    const standing: GroupTotals['standing'] =
      net >= TOLERANCE_MINOR ? 'owed' : net <= -TOLERANCE_MINOR ? 'owes' : 'settled';
    return {
      paid: { amountMinor: paid, currency: 'EUR' },
      share: { amountMinor: share, currency: 'EUR' },
      net: { amountMinor: net, currency: 'EUR' },
      standing,
    };
  }

  /** Los subgrupos legacy pueden traer un tipo libre: se muestra tal cual. */
  protected typeLabel(type: string): string {
    return TYPE_LABELS[type] ?? type;
  }

  protected format(money: Money): string {
    return formatAmount(money);
  }

  protected standingLabel(t: GroupTotals): string {
    if (t.standing === 'owed') return `A favor ${this.format(t.net)}`;
    if (t.standing === 'owes') {
      return `Debe ${this.format({ amountMinor: -t.net.amountMinor, currency: t.net.currency })}`;
    }
    return 'Saldado';
  }
}
