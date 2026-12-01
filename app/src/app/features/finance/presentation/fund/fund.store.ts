import { inject, Injectable, signal } from '@angular/core';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Result } from '@/shared/kernel/domain/result';
import type { LocalDate } from '@/shared/kernel/domain/time';
import {
  ConfirmContribution,
  Contribute,
  DeleteContribution,
  GetFundOverviewQuery,
  SetFundClosed,
  SettleFundDeficit,
  type FundOverview,
} from '../../application/fund.use-cases';
import type { DeficitSettlement } from '../../domain/common-fund';
import type { ContributionId } from '../../domain/contribution';
import { fundErrorMessage } from './fund-labels';

export type FundLoadState = 'loading' | 'ready' | 'missing' | 'error';

/**
 * Estado reactivo de la pestaña Fondo común (P27, M06, D-51, D-53). Solo invoca casos de uso y
 * encadena escrituras para respetar el control optimista (O2).
 */
@Injectable()
export class FundStore {
  private readonly overviewQuery = inject(GetFundOverviewQuery);
  private readonly contributeUc = inject(Contribute);
  private readonly deleteUc = inject(DeleteContribution);
  private readonly setClosedUc = inject(SetFundClosed);
  private readonly confirmUc = inject(ConfirmContribution);
  private readonly settleUc = inject(SettleFundDeficit);

  private tripId: TripId | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  readonly state = signal<FundLoadState>('loading');
  readonly overview = signal<FundOverview | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly announcement = signal('');
  readonly mutations = signal(0);

  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.state.set('loading');
    this.error.set(null);
    try {
      const data = await this.overviewQuery.execute(tripId);
      if (this.tripId !== tripId) return;
      if (!data) {
        this.overview.set(null);
        this.state.set('missing');
        return;
      }
      this.overview.set(data);
      this.state.set('ready');
    } catch {
      if (this.tripId === tripId) this.state.set('error');
    }
  }

  async reload(): Promise<void> {
    if (!this.tripId) return;
    try {
      const data = await this.overviewQuery.execute(this.tripId);
      if (data) this.overview.set(data);
      else this.state.set('missing');
    } catch {
      this.error.set('No se pudo recargar el fondo común.');
    }
  }

  contribute(input: {
    memberId: MemberId;
    amount: Money;
    date: LocalDate;
    method: string;
    notes: string;
  }): Promise<string | null> {
    return this.run(
      (tripId) => this.contributeUc.execute({ tripId, ...input }),
      () => 'Aporte al fondo común registrado',
    );
  }

  deleteContribution(contributionId: ContributionId): Promise<string | null> {
    return this.run(
      (tripId) => this.deleteUc.execute({ tripId, contributionId }),
      () => 'Aporte eliminado del fondo común',
    );
  }

  confirmContribution(contributionId: ContributionId): Promise<string | null> {
    return this.run(
      (tripId) => this.confirmUc.execute({ tripId, contributionId }),
      () => 'Reintegro marcado como pagado',
    );
  }

  toggleClosed(closed: boolean): Promise<string | null> {
    return this.run(
      (tripId) => this.setClosedUc.execute({ tripId, closed }),
      () => (closed ? 'Fondo común cerrado (devolución calculada)' : 'Fondo común reabierto'),
    );
  }

  settleDeficit(mode: DeficitSettlement): Promise<string | null> {
    return this.run(
      (tripId) => this.settleUc.execute({ tripId, mode }),
      () =>
        mode.kind === 'advanced-by'
          ? 'Déficit registrado como aporte «cubre déficit»'
          : 'Reintegro del déficit registrado como aportes pendientes',
    );
  }

  private run<T>(
    op: (tripId: TripId) => Promise<Result<T, DomainError>>,
    message: (value: T) => string,
  ): Promise<string | null> {
    const tripId = this.tripId;
    if (!tripId) return Promise.resolve('No hay ningún viaje activo.');
    const task = this.queue.then(async (): Promise<string | null> => {
      this.busy.set(true);
      this.error.set(null);
      try {
        const result = await op(tripId);
        if (!result.ok) {
          const msg = fundErrorMessage(result.error);
          // O2: otra pestaña cambió el fondo. Se recarga para enseñar lo guardado (el texto lo dice).
          if (result.error.code === 'FUND_CHANGED_ELSEWHERE') await this.reload();
          this.error.set(msg);
          return msg;
        }
        await this.reload();
        this.announcement.set(message(result.value));
        this.mutations.update((n) => n + 1);
        return null;
      } finally {
        this.busy.set(false);
      }
    });
    this.queue = task.catch(() => null);
    return task;
  }
}
