/**
 * Contrato público de finance para otras features (DR-07). Solo se usa desde su infrastructure o sus
 * *.providers.ts (adaptadores ACL).
 * - trips (fase 2, tras fusionar «S06 deudas de datos»): HasMemberFinanceReferencesQuery
 *   (MemberReferences, D-16) y CopyTripFinance (TripDependents, DuplicateTrip).
 * - reporting: GetFinanceSummariesQuery (TripMetricsSource e informes).
 * - data-portability: ExportTripFinance y RestoreTripFinance (respaldo nativo v6, B2 de S06).
 */
export {
  CopyTripFinance,
  GetFinanceSummariesQuery,
  HasMemberFinanceReferencesQuery,
  type FinanceSummary,
} from './application/trip-finance.contracts';
export {
  ExportTripFinance,
  InvalidPortableFinanceError,
  PORTABLE_FINANCE_SCHEMA,
  RestoreTripFinance,
  type PortableCommonFundRecord,
  type PortableFinanceFileRef,
  type PortablePaymentRecord,
  type PortablePaymentsMigration,
  type PortableTripExchangeRatesRecord,
  type PortableTripFinance,
} from './application/trip-finance-portability';
