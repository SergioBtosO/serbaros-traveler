import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { RecordingActivityLog } from '@/shared/kernel/testing/recording-activity-log';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import type { MemberId, RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { BookingTripContext, BookingTripMember } from '../application/booking-ports';
import { BookingsWorkspace } from '../application/bookings-workspace';
import type { LegacyBookingPayload } from '../application/legacy-booking-payload-reader';
import type { BookingRoutePlan, BookingRouteStop } from '../domain/route-to-booking-sync';
import {
  InMemoryBookingGateRepository,
  InMemoryBookingItemRepository,
  StubBookingRouteReader,
  StubBookingTripReader,
  StubLegacyBookingPayloadReader,
} from './in-memory-bookings';

export const fixtureUuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const TRIP = fixtureUuid(1) as TripId;
export const ROUTE = fixtureUuid(2) as RouteId;
export const STOP_A = fixtureUuid(201) as StopId;
export const STOP_B = fixtureUuid(202) as StopId;
export const ANA = fixtureUuid(101) as MemberId;
export const BEA = fixtureUuid(102) as MemberId;
export const CAR = fixtureUuid(103) as MemberId;

export const eurMoney = (amount: number): Money => ({ amountMinor: amount * 100, currency: 'EUR' });

export function samplePlan(patch: Partial<BookingRouteStop>[] = [{}, {}]): BookingRoutePlan {
  const names = ['Ciudad A', 'Ciudad B'];
  const ids = [STOP_A, STOP_B];
  return {
    routeId: ROUTE,
    routeName: 'Ruta 1',
    currency: 'EUR',
    stops: patch.map((p, i) => ({
      id: ids[i]!,
      name: names[i]!,
      nights: 2,
      transportFromPrev: 'train',
      connectedFromPrev: true,
      lodgingPerPerson: eurMoney(90),
      foodPerPerson: eurMoney(40),
      legPerPerson: i ? eurMoney(30) : null,
      ...p,
    })),
  };
}

export const member = (
  id: MemberId,
  status: BookingTripMember['status'],
  name = id.slice(-3),
): BookingTripMember => ({ id, status, name, color: '#22d3ee' });

export function sampleTrip(
  members: BookingTripMember[] = [
    member(ANA, 'confirmed'),
    member(BEA, 'confirmed'),
    member(CAR, 'pending'),
  ],
  presence: [StopId, MemberId[]][] = [
    [STOP_A, [ANA, BEA, CAR]],
    [STOP_B, [ANA, BEA, CAR]],
  ],
): BookingTripContext {
  return {
    members,
    membersMin: 2,
    startDate: '2026-12-01' as LocalDate,
    endDate: '2026-12-05' as LocalDate,
    presence: new Map(presence),
  };
}

/** Payload legacy sintético (sin PII), con ids legacy y su `idMap` (nuevo → legacy). */
export function sampleLegacyPayload(): LegacyBookingPayload {
  return {
    tripId: TRIP,
    approved: true,
    routeApproved: true,
    budgetApproved: false,
    membersConfirmed: true,
    checklist: [{ id: 'chk_1', text: 'Contratar seguro médico de viaje', done: true }],
    items: [
      {
        id: 'bki_1',
        sourceId: 'lodging_stop_1',
        routeStopId: 'stop_1',
        category: 'lodging',
        title: 'Hotel A',
        location: 'Ciudad A',
        code: 'XYZ',
        url: 'javascript:alert(1)',
        notes: '',
        startDate: '2026-12-01',
        endDate: '2026-12-03',
        status: 'paid',
        cost: 180.005,
        currency: 'EUR',
        payerId: 'trv_1',
        participantIds: ['trv_1', 'trv_2', 'trv_gone'],
        autoParticipants: true,
      },
      {
        id: 'bki_2',
        category: 'activity',
        title: 'Museo',
        location: '',
        code: '',
        url: 'https://example.test/museo',
        notes: 'Entrada',
        startDate: '',
        endDate: '',
        status: 'raro',
        cost: 20,
        currency: 'USD',
        payerId: '__fund__',
        participantIds: ['trv_2'],
        autoParticipants: false,
      },
    ],
    idMap: { [STOP_A]: 'stop_1', [ANA]: 'trv_1', [BEA]: 'trv_2', [TRIP]: 'trip_1' },
  };
}

/** Todo lo que necesita un caso de uso de bookings, con dobles en memoria. */
export function bookingsHarness(
  options: {
    plan?: BookingRoutePlan | null;
    trip?: BookingTripContext | null;
    legacy?: LegacyBookingPayload | null;
  } = {},
) {
  const gates = new InMemoryBookingGateRepository();
  const items = new InMemoryBookingItemRepository();
  const routes = new StubBookingRouteReader(
    options.plan === undefined ? samplePlan() : options.plan,
  );
  const trips = new StubBookingTripReader(options.trip === undefined ? sampleTrip() : options.trip);
  const legacy = new StubLegacyBookingPayloadReader(options.legacy ?? null);
  const tx = new ImmediateTransactionRunner();
  const clock = new FixedClock('2026-11-28T10:00:00.000Z');
  const ids = new SequentialIdGenerator();
  const activity = new RecordingActivityLog();
  const workspace = new BookingsWorkspace(gates, items, legacy, tx, clock, activity);
  return { gates, items, routes, trips, legacy, tx, clock, ids, activity, workspace };
}
