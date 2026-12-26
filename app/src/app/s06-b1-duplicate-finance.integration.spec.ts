import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { provideAgendaFeature } from '@/features/agenda/agenda.providers';
import {
  ApproveBookingGate,
  SaveBookingItem,
} from '@/features/bookings/application/booking.use-cases';
import { BookingItemRepository } from '@/features/bookings/application/booking-ports';
import { provideBookingsFeature } from '@/features/bookings/bookings.providers';
import { PendingTripPayloadStore } from '@/features/data-portability/application/pending-trip-payload-store';
import { PENDING_PAYLOAD_VERSION } from '@/features/data-portability/domain/pending-trip-payload';
import { providePendingTripPayloads } from '@/features/data-portability/pending-payload.providers';
import { PaymentRepository } from '@/features/finance/application/finance-ports';
import { CommonFundRepository } from '@/features/finance/application/fund-ports';
import { Contribute, SetFundClosed } from '@/features/finance/application/fund.use-cases';
import { GetTripBalanceQuery } from '@/features/finance/application/get-trip-balance.query';
import { RegisterPayment } from '@/features/finance/application/payment.use-cases';
import { provideFinanceFeature } from '@/features/finance/finance.providers';
import { HasMemberFinanceReferencesQuery } from '@/features/finance/public-api';
import { AddRouteStop } from '@/features/planning/application/route-stop.use-cases';
import { parseCountryKey } from '@/features/planning/domain/painted-country';
import { GetTripPlanQuery } from '@/features/planning/public-api';
import { providePlanningFeature } from '@/features/planning/planning.providers';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { CreateTrip } from '@/features/trips/application/create-trip.use-case';
import { DuplicateTrip } from '@/features/trips/application/duplicate-trip.use-case';
import { GetTripQuery } from '@/features/trips/application/get-trip.query';
import {
  AddMember,
  DeactivateMember,
  UpdateMember,
} from '@/features/trips/application/member.use-cases';
import { EMPTY_ITINERARY } from '@/features/trips/domain/member';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { Clock } from '@/shared/kernel/application/clock';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';

/**
 * Integración B1 (S06): `DuplicateTrip` con IndexedDB real (`fake-indexeddb`) remapea los IDs
 * nuevos de integrantes en reservas (`payer`, `participants`), pagos (`from`, `to`) y fondo común
 * (`memberId`), preserva las marcas de consumo legacy y mantiene los netos de Balance sumando 0
 * también con integrantes de baja (D-16) y reparto automático por parada.
 */
let dbSeq = 0;

const eur = (amountMinor: number): Money => ({ amountMinor, currency: 'EUR' });

function setup() {
  const db = new TravelerDb(`s06-b1-dup-${++dbSeq}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  const clock = new FixedClock('2026-12-01T12:00:00.000Z');
  const injector = createEnvironmentInjector(
    [
      provideSharedInfrastructure(),
      { provide: TravelerDb, useValue: db },
      { provide: Clock, useValue: clock },
      provideProfileFeature(),
      provideTripsFeature(),
      providePlanningFeature(),
      provideBookingsFeature(),
      providePendingTripPayloads(),
      provideAgendaFeature(),
      provideFinanceFeature(),
    ],
    TestBed.inject(EnvironmentInjector),
  );
  return {
    db,
    createTrip: injector.get(CreateTrip),
    getTrip: injector.get(GetTripQuery),
    addMember: injector.get(AddMember),
    updateMember: injector.get(UpdateMember),
    deactivateMember: injector.get(DeactivateMember),
    addStop: injector.get(AddRouteStop),
    getPlan: injector.get(GetTripPlanQuery),
    approveGate: injector.get(ApproveBookingGate),
    saveBooking: injector.get(SaveBookingItem),
    bookingItems: injector.get(BookingItemRepository),
    registerPayment: injector.get(RegisterPayment),
    paymentsRepo: injector.get(PaymentRepository),
    contribute: injector.get(Contribute),
    setFundClosed: injector.get(SetFundClosed),
    fundsRepo: injector.get(CommonFundRepository),
    balanceQuery: injector.get(GetTripBalanceQuery),
    memberRefs: injector.get(HasMemberFinanceReferencesQuery),
    payloads: injector.get(PendingTripPayloadStore),
    duplicate: injector.get(DuplicateTrip),
  };
}

describe('B1 · DuplicateTrip con Dexie real y finanzas completas (S06)', () => {
  it('remapea bookings, pagos (con baja D-16) y fondo, conserva marcas legacy y mantiene netos = 0 sin caer en «todos»', async () => {
    const env = setup();
    try {
      const created = await env.createTrip.execute({
        title: 'Eurotrip',
        startDate: '2027-06-01' as LocalDate,
        endDate: '2027-06-10' as LocalDate,
        membersMin: 1,
        membersMax: 10,
        baseCurrency: 'EUR',
        budgetGoal: null,
      });
      if (!created.ok) throw new Error(created.error.code);
      const tripId = created.value.id;

      // 1. Ruta con dos paradas: Madrid → París.
      const madridRes = await env.addStop.execute({
        tripId,
        place: {
          name: 'Madrid',
          countryKey: parseCountryKey('724'),
          countryNameEs: 'España',
          countryNameEn: 'Spain',
          point: { lat: 40.4, lon: -3.7 },
        },
        paint: { color: '#10b981', category: 'visited' },
        autoPaintCountry: null,
      });
      const parisRes = await env.addStop.execute({
        tripId,
        place: {
          name: 'París',
          countryKey: parseCountryKey('250'),
          countryNameEs: 'Francia',
          countryNameEn: 'France',
          point: { lat: 48.8, lon: 2.3 },
        },
        paint: { color: '#10b981', category: 'visited' },
        autoPaintCountry: null,
      });
      if (!madridRes.ok || !parisRes.ok) throw new Error('stops failed');
      const stopMadrid = madridRes.value.value.stopId;
      const stopParis = parisRes.value.value.stopId;

      // 2. Cuatro integrantes: Ana y Cris (ruta completa), Bea (se une en París), Zoe (baja D-16 tras tener pagos y gasto manual).
      const mAna = await env.addMember.execute({
        tripId,
        member: { name: 'Ana', status: 'confirmed' },
      });
      const mBea = await env.addMember.execute({
        tripId,
        member: { name: 'Bea', status: 'confirmed' },
      });
      const mCris = await env.addMember.execute({
        tripId,
        member: { name: 'Cris', status: 'confirmed' },
      });
      const mZoe = await env.addMember.execute({
        tripId,
        member: { name: 'Zoe', status: 'confirmed' },
      });
      if (!mAna.ok || !mBea.ok || !mCris.ok || !mZoe.ok) throw new Error('members failed');
      const ana = mAna.value.memberId;
      const bea = mBea.value.memberId;
      const cris = mCris.value.memberId;
      const zoe = mZoe.value.memberId;

      await env.updateMember.execute({
        tripId,
        memberId: bea,
        member: {
          name: 'Bea',
          personalData: {},
          itinerary: { ...EMPTY_ITINERARY, joinStopId: stopParis },
        },
      });

      // 3. Payload legacy con pagos y fondo legacy (idMap con los IDs originales).
      await env.payloads.put({
        tripId,
        payloadVersion: PENDING_PAYLOAD_VERSION,
        agenda: { entries: [], meta: {} },
        history: [],
        coverImage: '',
        legacy: {
          id: 'trip_leg_1',
          idMap: { [ana]: 'trv_ana', [bea]: 'trv_bea', [cris]: 'trv_cris', [zoe]: 'trv_zoe' },
        },
        booking: {
          approved: false,
          routeApproved: false,
          budgetApproved: false,
          membersConfirmed: false,
          items: [],
          payments: [
            {
              id: 'pay_leg_1',
              fromId: 'trv_zoe',
              toId: 'trv_ana',
              type: 'partial',
              amount: 10,
              currency: 'EUR',
              date: '2026-11-20',
              method: 'Bizum',
              notes: 'Legacy',
              receiptName: '',
              receiptDataUrl: '',
            },
          ],
          fund: {
            closed: false,
            contributions: [
              {
                id: 'fc_1',
                memberId: 'trv_ana',
                amount: 60,
                currency: 'EUR',
                date: '2026-11-20',
                method: 'Efectivo',
                notes: 'Fondo legacy',
              },
            ],
          },
          subgroups: [],
          checklist: [],
        },
      });

      // Consumir pagos y fondo legacy en el original, aprobar puerta (genera alojamiento en Madrid
      // con mode='auto' en stopMadrid, excluyendo a Bea), marcarla paid por Ana y añadir reserva manual del fondo.
      await env.approveGate.execute({ tripId });
      const generated = await env.bookingItems.listByTrip(tripId);
      const madridLodging = generated.find(
        (i) => i.routeStopRef === stopMadrid && i.category === 'lodging',
      )!;
      await env.saveBooking.execute({
        tripId,
        itemId: madridLodging.id,
        expectedVersion: madridLodging.meta.version,
        item: {
          category: madridLodging.category,
          title: 'Hotel Madrid',
          status: 'paid',
          cost: eur(10_000),
          payer: { kind: 'member', memberId: ana },
          participants: { mode: 'auto', ids: madridLodging.participants.ids },
          startDate: madridLodging.startDate,
          endDate: madridLodging.endDate,
          location: madridLodging.location,
          code: madridLodging.code,
          url: '',
          notes: madridLodging.notes,
        },
      });
      await env.saveBooking.execute({
        tripId,
        itemId: null,
        item: {
          category: 'activities',
          title: 'Museo París',
          status: 'reserved',
          cost: eur(4_000),
          payer: { kind: 'fund' },
          participants: { mode: 'manual', ids: [ana, bea] },
          startDate: null,
          endDate: null,
          location: 'París',
          code: '',
          url: '',
          notes: '',
        },
      });
      await env.saveBooking.execute({
        tripId,
        itemId: null,
        item: {
          category: 'activities',
          title: 'Cena manual Zoe',
          status: 'paid',
          cost: eur(3_000),
          payer: { kind: 'member', memberId: zoe },
          participants: { mode: 'manual', ids: [ana, zoe] },
          startDate: null,
          endDate: null,
          location: 'Madrid',
          code: '',
          url: '',
          notes: '',
        },
      });
      await env.contribute.execute({
        tripId,
        memberId: zoe,
        amount: eur(40),
        date: '2026-11-25' as LocalDate,
        method: 'Transferencia',
        notes: '',
      });
      await env.registerPayment.execute({
        tripId,
        payment: {
          from: bea,
          to: zoe,
          amount: eur(1_500),
          type: 'partial',
          date: '2026-11-28' as LocalDate,
          method: 'Efectivo',
          notes: 'A cuenta',
        },
        receipt: null,
      });
      await env.setFundClosed.execute({ tripId, closed: true });
      await env.deactivateMember.execute({ tripId, memberId: zoe });

      const originalBal = (await env.balanceQuery.execute(tripId))!;
      expect(originalBal.settlement.balances.reduce((s, b) => s + b.net.amountMinor, 0)).toBe(0);
      const origHotel = originalBal.expenses.find((e) => e.title === 'Hotel Madrid')!;
      // Zoe estaba al pagarse: la baja posterior no le quita su parte (D-16). Bea sigue fuera.
      expect(origHotel.participants).toEqual([ana, cris, zoe]);

      // 4. Duplicar el viaje completo.
      const dupResult = await env.duplicate.execute(tripId);
      if (!dupResult.ok) throw new Error(dupResult.error.code);
      const copyTrip = dupResult.value;
      const copyId = copyTrip.id as TripId;

      const copyMemberIds = new Set<MemberId>(copyTrip.members.map((m) => m.id));
      const origMemberIds = new Set<MemberId>([ana, bea, cris, zoe]);
      for (const id of copyMemberIds) expect(origMemberIds.has(id)).toBe(false);

      // Todos los IDs de reservas, pagos y fondo en la copia pertenecen únicamente a copy.members.
      const copyBookings = await env.bookingItems.listByTrip(copyId);
      for (const item of copyBookings) {
        if (item.payer.kind === 'member') expect(copyMemberIds.has(item.payer.memberId)).toBe(true);
        for (const p of item.participants.ids) expect(copyMemberIds.has(p)).toBe(true);
      }
      const copyPayments = await env.paymentsRepo.listByTrip(copyId);
      expect(copyPayments).toHaveLength(2);
      for (const p of copyPayments) {
        expect(copyMemberIds.has(p.from)).toBe(true);
        expect(copyMemberIds.has(p.to)).toBe(true);
      }
      const copyFund = (await env.fundsRepo.get(copyId))!;
      expect(copyFund.contributions).toHaveLength(2);
      for (const c of copyFund.contributions) expect(copyMemberIds.has(c.memberId)).toBe(true);

      // 5. Balance completo de la copia: netos suman 0, baja conserva saldo/referencias y auto no cae en «todos».
      const copyBal = (await env.balanceQuery.execute(copyId))!;
      expect(copyBal.payments).toHaveLength(2);
      expect(copyBal.fund.contributedEur).toEqual(originalBal.fund.contributedEur);
      expect(copyBal.fund.spentEur).toEqual(originalBal.fund.spentEur);
      expect(copyBal.settlement.balances.reduce((s, b) => s + b.net.amountMinor, 0)).toBe(0);

      const copyZoe = copyTrip.members.find((m) => m.name === 'Zoe')!;
      expect(copyZoe.status).toBe('inactive');
      expect(await env.memberRefs.execute(copyId, copyZoe.id)).toBe(true);

      const origNets = originalBal.members.map((m, i) => ({
        name: m.name,
        net: originalBal.settlement.balances[i]!.net.amountMinor,
      }));
      const copyNets = copyBal.members.map((m, i) => ({
        name: m.name,
        net: copyBal.settlement.balances[i]!.net.amountMinor,
      }));
      expect(copyNets).toEqual(origNets);

      const copyHotel = copyBal.expenses.find((e) => e.title === 'Hotel Madrid')!;
      const copyBea = copyTrip.members.find((m) => m.name === 'Bea')!;
      const copyCris = copyTrip.members.find((m) => m.name === 'Cris')!;
      const copyAna = copyTrip.members.find((m) => m.name === 'Ana')!;
      expect(copyHotel.participants).toEqual([copyAna.id, copyCris.id, copyZoe.id]);
      expect(copyHotel.participants).not.toContain(copyBea.id);
      const copyCena = copyBal.expenses.find((e) => e.title === 'Cena manual Zoe')!;
      expect(copyCena.payer).toEqual({ kind: 'member', memberId: copyZoe.id });
      expect(copyCena.participants).toEqual([copyAna.id, copyZoe.id]);
    } finally {
      await env.db.delete();
    }
  });
});
