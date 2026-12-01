import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';

/**
 * Contratos internos de finance entre la parte de saldos y pagos (TV1-035) y la del fondo común
 * (TV1-036). Existen para que las dos sesiones de la fase 2 no editen los mismos archivos: saldos
 * implementa los contratos públicos (`trip-finance.contracts.ts`) y delega aquí lo que es del fondo.
 * Los stubs están en `infrastructure/null/null-fund-contracts.ts` y los compone `finance-fund.providers.ts`.
 */

/** ¿El integrante tiene aportes al fondo? (parte del fondo de `HasMemberFinanceReferencesQuery`, D-16). */
export abstract class FundMemberReferences {
  abstract hasContributions(tripId: TripId, memberId: MemberId): Promise<boolean>;
}

/** Copia el fondo común (aportes incluidos, remapeando `memberId`) al duplicar un viaje (parte del fondo de `CopyTripFinance`). */
export abstract class CopyTripFund {
  abstract execute(
    from: TripId,
    to: TripId,
    memberIds: ReadonlyMap<MemberId, MemberId>,
    at: Instant,
  ): Promise<void>;
}
