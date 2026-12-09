import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import type { OriginId, StopId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { GetTripQuery } from '../../application/get-trip.query';
import { RemoveGroup, SaveGroup } from '../../application/group.use-cases';
import { RouteStopsReader } from '../../application/route-stops-reader';
import { TripEditor } from '../../application/trip-editor';
import { addMember, addOrigin, type Trip } from '../../domain/trip';
import { InMemoryTripRepository } from '../../testing/in-memory-trip-repository';
import { memberId, sampleTrip, tripId } from '../../testing/trip-fixtures';
import { GroupsPage } from './groups.page';

const STOPS = [
  { id: '00000000-0000-4000-8000-000000040001' as StopId, name: 'Madrid' },
  { id: '00000000-0000-4000-8000-000000040002' as StopId, name: 'Valencia' },
  { id: '00000000-0000-4000-8000-000000040003' as StopId, name: 'Roma' },
];
const ORIGIN = '00000000-0000-4000-8000-000000080001' as OriginId;

class FixedStops extends RouteStopsReader {
  async agendaStops() {
    return STOPS;
  }
}

/** Viaje con un origen (Bogotá, se unen en Valencia), Ana viviendo allí y el organizador sin origen. */
function tripWithOrigin(): Trip {
  const withOrigin = addOrigin(sampleTrip(1), {
    id: ORIGIN,
    name: 'Bogotá',
    preferences: {
      joinStopId: STOPS[1].id,
      leaveStopId: null,
      arrivalMode: 'bus',
      departureMode: null,
    },
  });
  if (!withOrigin.ok) throw new Error(withOrigin.error.code);
  const withAna = addMember(withOrigin.value, {
    id: memberId(2),
    name: 'Ana',
    livesIn: ORIGIN,
  });
  if (!withAna.ok) throw new Error(withAna.error.code);
  return withAna.value;
}

async function setup(trip: Trip = tripWithOrigin()) {
  const trips = new InMemoryTripRepository([trip]);
  const editor = new TripEditor(trips, new FixedClock());
  const id = tripId(1);
  const parent = { snapshot: { paramMap: convertToParamMap({ tripId: id }) } };
  const self = {
    snapshot: { paramMap: convertToParamMap({}) },
    paramMap: new BehaviorSubject(convertToParamMap({})),
  };
  TestBed.configureTestingModule({
    imports: [GroupsPage],
    providers: [
      provideRouter([]),
      { provide: GetTripQuery, useValue: new GetTripQuery(trips) },
      { provide: RouteStopsReader, useValue: new FixedStops() },
      { provide: SaveGroup, useValue: new SaveGroup(editor, new SequentialIdGenerator()) },
      { provide: RemoveGroup, useValue: new RemoveGroup(editor) },
      { provide: ActivatedRoute, useValue: { ...self, pathFromRoot: [parent, self] } },
    ],
  });
  const fixture = TestBed.createComponent(GroupsPage);
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    for (let i = 0; i < 8; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  const button = (text: string) =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    )!;
  return {
    el,
    settle,
    button,
    saved: async () => (await trips.get(id))!,
    status: () => el.querySelector('[data-testid=groups-status]')?.textContent?.trim(),
  };
}

describe('GroupsPage (TV1-029, P12)', () => {
  it('«Por origen»: cada origen con su gente y su tramo de ruta, el destino y «Sin origen»', async () => {
    const { el } = await setup();
    const cards = Array.from(el.querySelectorAll('[data-testid=groups-origin-list] > li'));
    expect(cards.map((c) => c.querySelector('h4')?.textContent?.trim())).toEqual([
      'Bogotá',
      'Madrid',
      'Sin origen',
    ]);
    expect(cards[0].textContent).toContain('Ana');
    expect(cards[0].querySelector('[data-testid=group-route]')?.textContent).toContain(
      'Valencia → Roma · 2 de 3 paradas',
    );
    expect(cards[1].textContent).toContain('no necesitan viaje de llegada');
    expect(cards[2].textContent).toContain('Integrante de prueba');
  });

  it('no muestra orígenes huérfanos ni los cuenta en el resumen', async () => {
    const withOrphan = addOrigin(tripWithOrigin(), {
      id: '00000000-0000-4000-8000-000000080002' as OriginId,
      name: 'Lima',
    });
    if (!withOrphan.ok) throw new Error(withOrphan.error.code);
    const { el } = await setup(withOrphan.value);
    const cards = Array.from(el.querySelectorAll('[data-testid=groups-origin-list] > li'));
    expect(cards.map((c) => c.querySelector('h4')?.textContent?.trim())).toEqual([
      'Bogotá',
      'Madrid',
      'Sin origen',
    ]);
    expect(el.querySelector('[data-testid=groups-summary]')?.textContent).toContain('1 origen');
  });

  it('crea un grupo personalizado, lo edita y lo elimina con confirmación', async () => {
    const { el, settle, button, saved, status } = await setup();
    button('Nuevo grupo').click();
    await settle();
    const name = document.querySelector<HTMLInputElement>('#group-name')!;
    name.value = 'Habitación 1';
    name.dispatchEvent(new Event('input'));
    const check = (text: string) =>
      Array.from(document.querySelectorAll('#group-form label'))
        .find((l) => l.textContent?.includes(text))!
        .querySelector('input')!
        .click();
    check('Habitación');
    check('Ana');
    check('Integrante de prueba');
    button('Guardar grupo').click();
    await settle();
    expect(status()).toBe('Grupo Habitación 1 guardado');
    expect((await saved()).groups).toMatchObject([{ name: 'Habitación 1', types: ['room'] }]);
    expect(el.querySelector('[data-testid=groups-custom-list]')?.textContent).toContain(
      '2 personas',
    );

    el.querySelector<HTMLButtonElement>('[aria-label="Eliminar grupo Habitación 1"]')!.click();
    await settle();
    expect(document.body.textContent).toContain('Las personas siguen en el viaje');
    document.querySelector<HTMLButtonElement>('[data-testid=confirm-dialog-ok]')!.click();
    await settle();
    expect((await saved()).groups).toEqual([]);
  });

  it('sin nombre, el grupo no se guarda y el error sale en la ventana', async () => {
    const { settle, button, saved } = await setup();
    button('Nuevo grupo').click();
    await settle();
    button('Guardar grupo').click();
    await settle();
    expect(document.querySelector('#group-form [role=alert]')?.textContent).toContain(
      'Escribe un nombre',
    );
    expect((await saved()).groups).toEqual([]);
  });
});
