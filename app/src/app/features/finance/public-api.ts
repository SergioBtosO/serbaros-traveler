/**
 * Contrato público de finance para otras features (DR-07). Solo se usa desde su infrastructure o sus
 * *.providers.ts (adaptadores ACL).
 * - trips (fase 2, tras fusionar «S06 deudas de datos»): HasMemberFinanceReferencesQuery
 *   (MemberReferences, D-16) y CopyTripFinance (TripDependents, DuplicateTrip).
 * - reporting: GetFinanceSummariesQuery (TripMetricsSource e informes).
 */
export {
  CopyTripFinance,
  GetFinanceSummariesQuery,
  HasMemberFinanceReferencesQuery,
  type FinanceSummary,
} from './application/trip-finance.contracts';
