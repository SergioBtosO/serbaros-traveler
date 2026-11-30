import type { TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import type {
  ReportPlanSection,
  ReportRoute,
  TripReportModel,
} from '../application/trip-report-model';

/** Fixtures sintéticos de informes (TV1-037). Sin PII. */

export const eur = (amount: number): Money => ({
  amountMinor: Math.round(amount * 100),
  currency: 'EUR',
});

export const SAMPLE_ROUTE: ReportRoute = {
  routeName: 'Ruta 1',
  distanceKm: 1250,
  nights: 4,
  connectedLegs: 1,
  stops: [
    {
      name: 'Madrid',
      country: 'España',
      transport: { kind: 'start' },
      nights: 2,
      lodging: eur(200),
      lodgingPerNight: eur(100),
      food: eur(60),
      foodPerDay: eur(30),
      subtotal: eur(260),
    },
    {
      name: 'Lisboa',
      country: 'Portugal',
      transport: { kind: 'leg', mode: 'Avión', km: 503, perPerson: eur(1202) },
      nights: 2,
      lodging: eur(200),
      lodgingPerNight: eur(100),
      food: eur(90),
      foodPerDay: eur(30),
      subtotal: eur(1492),
    },
  ],
  lodgingTotal: eur(400),
  avgLodgingPerNight: eur(100),
  foodTotal: eur(150),
  transportTotal: eur(1202),
  totalPerPerson: eur(1752),
};

export const SAMPLE_PLAN: ReportPlanSection = {
  currency: 'EUR',
  budgetTier: 'Estándar',
  paintedCountries: [
    { name: 'España', color: '#10b981', category: 'Visitado' },
    { name: 'Portugal', color: '#f59e0b', category: 'Próximo destino' },
  ],
  totalCountries: 177,
  route: SAMPLE_ROUTE,
};

export function sampleReport(overrides: Partial<TripReportModel> = {}): TripReportModel {
  return {
    tripId: 'trip-1' as TripId,
    generatedAt: '2026-11-30T10:00:00.000Z' as Instant,
    generatedOn: '2026-11-30' as LocalDate,
    header: {
      title: 'Península 2027',
      startDate: '2027-04-01' as LocalDate,
      endDate: '2027-04-05' as LocalDate,
      membersMin: 2,
      membersMax: 4,
      baseCurrency: 'EUR',
      members: [
        { name: 'Integrante A', role: 'Organizador', status: 'confirmed' },
        { name: 'Integrante B', role: 'Viajero', status: 'pending' },
      ],
    },
    plan: SAMPLE_PLAN,
    finance: null,
    cover: null,
    mapImage: null,
    ...overrides,
  };
}
