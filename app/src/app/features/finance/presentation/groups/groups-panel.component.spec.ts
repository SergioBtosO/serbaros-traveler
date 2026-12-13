import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { GroupId, TripId } from '@/shared/kernel/domain/ids';
import { FundTripReader } from '../../application/fund-ports';
import { GetTripGroupsQuery } from '../../application/fund.use-cases';
import { LegacyFinancePayloadReader } from '../../application/legacy-finance-payload-reader';
import {
  fundMember,
  fundUuid,
  StubFundTripReader,
  StubLegacyFinancePayloadReader,
} from '../../testing/in-memory-fund';
import { GroupsPanelComponent } from './groups-panel.component';

const TRIP_1 = fundUuid(1) as TripId;
const ANA = fundMember(10, 'Ana');
const BEA = fundMember(11, 'Bea');

describe('GroupsPanelComponent (P28)', () => {
  it('muestra grupos del viaje y subgrupos legacy de solo lectura con su saldo consolidado', async () => {
    const trips = new StubFundTripReader();
    const legacy = new StubLegacyFinancePayloadReader();
    trips.trips.set(TRIP_1, {
      members: [ANA, BEA],
      groups: [
        {
          id: fundUuid(30) as GroupId,
          name: 'Pareja Norte',
          types: ['room', 'couple'],
          memberIds: [ANA.id, BEA.id],
        },
      ],
    });
    legacy.payloads.set(TRIP_1, {
      tripId: TRIP_1,
      idMap: { [ANA.id]: 'trv_a' },
      payments: [],
      fund: { closed: false, contributions: [] },
      subgroups: [{ id: 'sg_1', name: 'Solo Ana', types: ['Individual'], memberIds: ['trv_a'] }],
    });

    await TestBed.configureTestingModule({
      imports: [GroupsPanelComponent],
      providers: [
        provideRouter([]),
        { provide: FundTripReader, useValue: trips },
        { provide: LegacyFinancePayloadReader, useValue: legacy },
        { provide: GetTripGroupsQuery, useValue: new GetTripGroupsQuery(trips, legacy) },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(GroupsPanelComponent);
    fixture.componentRef.setInput('tripId', TRIP_1);
    fixture.componentRef.setInput('memberBalances', [
      {
        memberId: ANA.id,
        paid: { amountMinor: 10_000, currency: 'EUR' },
        share: { amountMinor: 5_000, currency: 'EUR' },
        net: { amountMinor: 5_000, currency: 'EUR' },
      },
      {
        memberId: BEA.id,
        paid: { amountMinor: 0, currency: 'EUR' },
        share: { amountMinor: 5_000, currency: 'EUR' },
        net: { amountMinor: -5_000, currency: 'EUR' },
      },
    ]);
    for (let i = 0; i < 6; i++) {
      fixture.detectChanges();
      await new Promise((r) => setTimeout(r, 0));
      await fixture.whenStable();
    }

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid="balance-group-card"]')).toHaveLength(2);
    expect(el.querySelector('[data-testid="groups-legacy-note"]')).not.toBeNull();
    const pills = Array.from(el.querySelectorAll('[data-testid="group-standing-pill"]')).map((n) =>
      n.textContent?.trim(),
    );
    // L05: los tipos se muestran traducidos; uno libre del legacy se deja tal cual.
    const types = Array.from(el.querySelectorAll('[data-testid="group-type"]')).map((n) =>
      n.textContent?.trim(),
    );
    expect(types).toEqual(['Habitación', 'Pareja', 'Individual']);
    expect(pills[0]).toBe('Saldado');
    expect(pills[1]).toContain('A favor 50,00');
  });
});
