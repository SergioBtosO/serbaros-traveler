import type { Provider } from '@angular/core';
import { AccountTrips, NoAccountTrips } from '@/shared/kernel/application/account-trips';
import {
  GetMemberPersonalDataQuery,
  type MemberPersonalData,
} from '../../application/get-member-personal-data.query';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { TripCitySearch, type CitySearchResponse } from '../../application/city-search';
import { GetTripQuery } from '../../application/get-trip.query';
import { MemberReferences } from '../../application/member-references';
import { AddOrigin } from '../../application/origin.use-cases';
import {
  AddMember,
  ConfigureMemberFields,
  DeactivateMember,
  RemoveMember,
  SetMemberStatus,
  UpdateMember,
} from '../../application/member.use-cases';
import { TripEditor } from '../../application/trip-editor';
import { RouteStopsReader } from '../../application/route-stops-reader';
import type { OriginId, StopId } from '@/shared/kernel/domain/ids';
import { addOrigin, updateMember, type Trip } from '../../domain/trip';
import { InMemoryTripRepository } from '../../testing/in-memory-trip-repository';
import { sampleTrip, tripId } from '../../testing/trip-fixtures';
import { MembersPage } from './members.page';

const STOPS = [
  { id: '00000000-0000-4000-8000-000000040001' as StopId, name: 'Tokio' },
  { id: '00000000-0000-4000-8000-000000040002' as StopId, name: 'Kioto' },
];

class FixedStops extends RouteStopsReader {
  async agendaStops() {
    return STOPS;
  }
}

class NoReferences extends MemberReferences {
  async hasReferences(): Promise<boolean> {
    return false;
  }
}

class FakeCitySearch extends TripCitySearch {
  async search(query: string, scope: 'popular' | 'world'): Promise<CitySearchResponse> {
    const q = query.trim().toLowerCase();
    const cities = [
      { name: 'Tokio', countryNameEs: 'Japón', point: { lat: 35.68, lon: 139.69 } },
      { name: 'Madrid', countryNameEs: 'España', point: { lat: 40.42, lon: -3.7 } },
    ].filter((c) => c.name.toLowerCase().includes(q));
    return { scope, status: 'done', results: cities };
  }
}

async function setup(trip: Trip = sampleTrip(1), extra: Provider[] = []) {
  const trips = new InMemoryTripRepository([trip]);
  const editor = new TripEditor(trips, new FixedClock());
  const id = tripId(1);
  // `:tripId` es de un antecesor (viajes/:tripId/planificador/integrantes).
  const parent = { snapshot: { paramMap: convertToParamMap({ tripId: id }) } };
  const self = {
    snapshot: { paramMap: convertToParamMap({}) },
    paramMap: new BehaviorSubject(convertToParamMap({})),
  };
  const ids = new SequentialIdGenerator();
  TestBed.configureTestingModule({
    imports: [MembersPage],
    providers: [
      { provide: GetTripQuery, useValue: new GetTripQuery(trips) },
      { provide: AddMember, useValue: new AddMember(editor, ids) },
      { provide: AddOrigin, useValue: new AddOrigin(editor, ids) },
      { provide: TripCitySearch, useValue: new FakeCitySearch() },
      { provide: UpdateMember, useValue: new UpdateMember(editor) },
      { provide: SetMemberStatus, useValue: new SetMemberStatus(editor) },
      { provide: DeactivateMember, useValue: new DeactivateMember(editor) },
      { provide: RemoveMember, useValue: new RemoveMember(editor, new NoReferences()) },
      { provide: ConfigureMemberFields, useValue: new ConfigureMemberFields(editor) },
      { provide: RouteStopsReader, useValue: new FixedStops() },
      ...extra,
      { provide: ActivatedRoute, useValue: { ...self, pathFromRoot: [parent, self] } },
    ],
  });
  const fixture = TestBed.createComponent(MembersPage);
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    for (let i = 0; i < 8; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  const button = (text: string, root: ParentNode = document) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    )!;
  const byLabel = (label: string) =>
    document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
  const type = (selector: string, value: string) => {
    const input = document.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  return {
    el,
    settle,
    button,
    byLabel,
    type,
    saved: async () => (await trips.get(id))!,
    status: () => el.querySelector('[data-testid=members-status]')?.textContent?.trim(),
    names: () =>
      Array.from(el.querySelectorAll('[data-testid=members-list] h3')).map((h) =>
        h.textContent?.trim(),
      ),
  };
}

describe('MembersPage (TV1-029, P11)', () => {
  it('muestra los integrantes con contador, resumen y el texto honesto de D-23', async () => {
    const { el, names } = await setup();
    expect(names()).toEqual(['Integrante de prueba']);
    expect(el.querySelector('[data-testid=members-counter]')?.textContent).toContain('1 / 8');
    expect(el.querySelector('[data-testid=members-summary]')?.textContent).toContain(
      '1 confirmados • 0 pendientes',
    );
    expect(el.textContent).toContain('Estos datos se guardan solo en este dispositivo');
    expect(el.textContent).not.toContain('Solo el Líder');
  });

  it('añade un integrante con sus datos y edita su rol', async () => {
    const { button, type, settle, status, names, saved, byLabel } = await setup();
    button('Añadir').click();
    await settle();
    type('#member-name', 'Ana Viajera');
    type('#member-city', 'Bogotá');
    button('Guardar integrante').click();
    await settle();
    expect(status()).toBe('Ana Viajera añadido al viaje');
    expect(names()).toEqual(['Integrante de prueba', 'Ana Viajera']);
    expect((await saved()).members[1].personalData).toEqual({ city: 'Bogotá' });

    byLabel('Editar a Ana Viajera').click();
    await settle();
    expect(document.querySelector<HTMLInputElement>('#member-name')!.value).toBe('Ana Viajera');
    const role = document.querySelector<HTMLSelectElement>('#member-role')!;
    role.value = 'partner';
    role.dispatchEvent(new Event('change'));
    button('Guardar integrante').click();
    await settle();
    expect((await saved()).members[1].role).toBe('partner');
  });

  it('sin nombre, el formulario muestra el error y no guarda', async () => {
    const { button, settle, saved } = await setup();
    button('Añadir').click();
    await settle();
    button('Guardar integrante').click();
    await settle();
    expect(document.querySelector('#member-form [role=alert]')?.textContent).toContain(
      'Escribe el nombre del integrante',
    );
    expect((await saved()).members).toHaveLength(1);
  });

  it('los campos marcados como obligatorios se piden al añadir (RN-11)', async () => {
    const { button, type, settle, saved } = await setup();
    button('Campos').click();
    await settle();
    const email = document.querySelector<HTMLSelectElement>(
      '[aria-label="Correo electrónico: se pide como"]',
    )!;
    email.value = 'required';
    email.dispatchEvent(new Event('change'));
    button('Guardar campos').click();
    await settle();
    expect((await saved()).fieldsConfig.email).toBe('required');

    button('Añadir').click();
    await settle();
    expect(document.querySelector('label[for=member-email]')?.textContent).toContain('obligatorio');
    type('#member-name', 'Bea');
    button('Guardar integrante').click();
    await settle();
    expect(document.querySelector('#member-form [role=alert]')?.textContent).toContain(
      'obligatorios',
    );
  });

  it('alterna confirmado y pendiente, da de baja y reactiva (D-16, D-32)', async () => {
    const { byLabel, settle, status, saved, el } = await setup();
    byLabel('Integrante de prueba: Confirmado. Cambiar a Pendiente').click();
    await settle();
    expect((await saved()).members[0].status).toBe('pending');

    byLabel('Dar de baja a Integrante de prueba').click();
    await settle();
    expect(status()).toBe('Integrante de prueba dado de baja: conserva su historial y sus grupos');
    expect(el.querySelector('[data-testid=members-counter]')?.textContent).toContain('0 / 8');

    byLabel('Reactivar a Integrante de prueba').click();
    await settle();
    expect((await saved()).members[0].status).toBe('pending');
    expect(status()).toBe('Integrante de prueba reactivado como Pendiente');
  });

  it('eliminar pide confirmación (D-21)', async () => {
    const { byLabel, settle, names, saved } = await setup();
    byLabel('Eliminar a Integrante de prueba').click();
    await settle();
    expect(document.body.textContent).toContain('¿Eliminar a Integrante de prueba?');
    document.querySelector<HTMLButtonElement>('[data-testid=confirm-dialog-ok]')!.click();
    await settle();
    expect(names()).toEqual([]);
    expect((await saved()).members).toEqual([]);
  });

  it('guarda el recorrido de la persona: vive en el destino, se une en Kioto y llega en tren', async () => {
    const { byLabel, settle, button, saved, el } = await setup();
    byLabel('Editar a Integrante de prueba').click();
    await settle();
    const select = (id: string, value: string) => {
      const s = document.querySelector<HTMLSelectElement>(id)!;
      s.value = value;
      s.dispatchEvent(new Event('change'));
    };
    button('Vive en Tokio').click();
    await settle();
    const toggle = document.querySelector<HTMLInputElement>('input[role="switch"]')!;
    toggle.click();
    await settle();
    select('#member-join', STOPS[1].id);
    await settle();
    select('#member-arrival', 'train');
    button('Guardar integrante').click();
    await settle();
    const member = (await saved()).members[0];
    expect(member.livesIn).toBe('destination');
    expect(member.itinerary).toMatchObject({ joinStopId: STOPS[1].id, arrivalMode: 'train' });
    expect(el.querySelector('[data-testid=member-home]')?.textContent).toContain('Tokio · Local');
  });

  it('muestra el recorrido de cada persona y avisa si deja la ruta antes de unirse (RN-18)', async () => {
    const { byLabel, settle, button, el } = await setup();
    const route = () => el.querySelector('[data-testid=member-route]')?.textContent ?? '';
    expect(route()).toContain('Tokio → Kioto');
    expect(route()).toContain('Ruta completa');

    byLabel('Editar a Integrante de prueba').click();
    await settle();
    const toggle = document.querySelector<HTMLInputElement>('input[role="switch"]')!;
    toggle.click();
    await settle();
    const select = (id: string, value: string) => {
      const s = document.querySelector<HTMLSelectElement>(id)!;
      s.value = value;
      s.dispatchEvent(new Event('change'));
    };
    select('#member-join', STOPS[1].id);
    select('#member-leave', STOPS[0].id);
    button('Guardar integrante').click();
    await settle();
    expect(route()).toContain('Kioto');
    expect(route()).toContain('1 de 2 paradas');
    expect(route()).toContain('La parada donde deja la ruta no está después de Kioto');

    // Al quitar la personalización y guardar, se limpian las paradas personalizadas y desaparece el aviso.
    byLabel('Editar a Integrante de prueba').click();
    await settle();
    document.querySelector<HTMLInputElement>('input[role="switch"]')!.click();
    await settle();
    button('Guardar integrante').click();
    await settle();
    expect(route()).toContain('Ruta completa');
    expect(route()).not.toContain('La parada donde deja la ruta no está después de');
  });

  it('quita el transporte previo si vive en el inicio de la ruta y muestra Local en su tarjeta', async () => {
    const base = sampleTrip(1);
    const originId = '00000000-0000-4000-8000-000000080001' as OriginId;
    const withOrigin = addOrigin(base, { id: originId, name: 'Tokio' });
    if (!withOrigin.ok) throw new Error(withOrigin.error.code);
    const withMode = updateMember(withOrigin.value, base.members[0].id, {
      name: base.members[0].name,
      role: base.members[0].role,
      livesIn: originId,
      itinerary: {
        joinStopId: null,
        leaveStopId: STOPS[0].id,
        arrivalMode: 'plane',
        departureMode: 'plane',
        returnTo: '',
      },
    });
    if (!withMode.ok) throw new Error(withMode.error.code);

    const { byLabel, settle, button, saved, el } = await setup(withMode.value);
    expect(el.querySelector('[data-testid=member-home]')?.textContent).toContain('Tokio · Local');

    byLabel('Editar a Integrante de prueba').click();
    await settle();
    expect(document.querySelector('#member-arrival')).toBeNull();
    expect(document.querySelector('#member-departure')).toBeNull();
    button('Guardar integrante').click();
    await settle();
    const member = (await saved()).members[0];
    expect(member.itinerary.arrivalMode).toBeNull();
    expect(member.itinerary.departureMode).toBeNull();
  });

  it('al añadir integrante sugiere por grupo el origen mayoritario y muestra los orígenes existentes', async () => {
    const base = sampleTrip(1);
    const madridId = '00000000-0000-4000-8000-000000080001' as OriginId;
    const withMadrid = addOrigin(base, { id: madridId, name: 'Madrid' });
    if (!withMadrid.ok) throw new Error(withMadrid.error.code);
    const assigned = updateMember(withMadrid.value, base.members[0].id, {
      name: base.members[0].name,
      role: base.members[0].role,
      livesIn: madridId,
      itinerary: base.members[0].itinerary,
    });
    if (!assigned.ok) throw new Error(assigned.error.code);

    const { settle, button, saved } = await setup(assigned.value);
    button('Añadir').click();
    await settle();
    const suggestions = document.querySelector('[data-testid=member-origin-suggestions]');
    expect(suggestions?.textContent).toContain('Sugerido por grupo: + Madrid');
    suggestions?.querySelector('button')?.click();
    await settle();

    const name = document.querySelector<HTMLInputElement>('#member-name')!;
    name.value = 'Lucía';
    name.dispatchEvent(new Event('input'));
    button('Guardar integrante').click();
    await settle();
    const created = (await saved()).members.find((m) => m.name === 'Lucía');
    expect(created?.livesIn).toBe(madridId);
  });

  it('en itinerario personalizado, elegir la ciudad de destino en «Sale desde» marca destino sin duplicar origen', async () => {
    const { settle, button, type, saved } = await setup();
    button('Añadir').click();
    await settle();
    type('#member-name', 'Sofía');
    document.querySelector<HTMLInputElement>('input[role="switch"]')!.click();
    await settle();

    type('#member-depart-from', 'Tok');
    await settle();
    document
      .querySelector<HTMLButtonElement>('[data-testid=member-depart-results] button')!
      .click();
    await settle();

    expect(document.querySelector('#member-arrival')).toBeNull();
    button('Guardar integrante').click();
    await settle();

    const trip = await saved();
    const sofia = trip.members.find((m) => m.name === 'Sofía');
    expect(sofia?.livesIn).toBe('destination');
    expect(trip.origins).toEqual([]);
  });

  it('en itinerario personalizado, elegir otra ciudad en «Sale desde» crea el origen y asigna su id', async () => {
    const { settle, button, type, saved } = await setup();
    button('Añadir').click();
    await settle();
    type('#member-name', 'Marco');
    document.querySelector<HTMLInputElement>('input[role="switch"]')!.click();
    await settle();

    type('#member-depart-from', 'Mad');
    await settle();
    document
      .querySelector<HTMLButtonElement>('[data-testid=member-depart-results] button')!
      .click();
    await settle();

    button('Guardar integrante').click();
    await settle();

    const trip = await saved();
    const marco = trip.members.find((m) => m.name === 'Marco');
    expect(trip.origins.map((o) => o.name)).toEqual(['Madrid']);
    expect(marco?.livesIn).toBe(trip.origins[0]!.id);
  });

  it('en la cuenta, una ficha cuyos datos personales no se leen se guarda sin tocarlos', async () => {
    class InAccount extends NoAccountTrips {
      override has = () => true;
    }
    const answers: MemberPersonalData[] = [
      { kind: 'failed' },
      { kind: 'read', data: { city: 'Lima' } },
    ];
    const { settle, byLabel, button } = await setup(sampleTrip(1), [
      { provide: AccountTrips, useValue: new InAccount() },
      { provide: GetMemberPersonalDataQuery, useValue: { execute: async () => answers.shift() } },
    ]);
    const update = vi.spyOn(TestBed.inject(UpdateMember), 'execute');
    byLabel('Editar a Integrante de prueba').click();
    await settle();
    expect(document.querySelector('#member-city')).toBeNull();
    button('Guardar integrante').click();
    await settle();
    expect(update.mock.lastCall![0].member).not.toHaveProperty('personalData');

    byLabel('Editar a Integrante de prueba').click();
    await settle();
    expect(document.querySelector<HTMLInputElement>('#member-city')!.value).toBe('Lima');
    button('Guardar integrante').click();
    await settle();
    expect(update.mock.lastCall![0].member.personalData).toMatchObject({ city: 'Lima' });
  });
});
