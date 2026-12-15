import fixture from '../../../../../../docs/testing/fixtures/legacy/localstorage-multitrip-v4.json';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type {
  GroupId,
  MemberId,
  OriginId,
  StopId,
  TravelerProfileId,
  TripId,
} from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, type Money } from '@/shared/kernel/domain/money';
import type { Result } from '@/shared/kernel/domain/result';
import { parseLocalDate, type Instant } from '@/shared/kernel/domain/time';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { autoOriginGroups } from './auto-origin-groups';
import type { GroupType } from './group';
import { balanceHeadcount, effectiveHeadcount } from './headcount-policy';
import {
  isAssignable,
  LIVES_AT_DESTINATION,
  MEMBER_PALETTE,
  withoutPersonalData,
  type MemberFieldsConfig,
  type MemberRole,
} from './member';
import {
  addMember,
  addOrigin,
  configureMemberFields,
  copyTrip,
  createTrip,
  deactivateMember,
  removeGroup,
  removeMember,
  removeOrigin,
  renameLinkedMembers,
  saveGroup,
  setMemberStatus,
  updateMember,
  updateOrigin,
  updateTripDefinition,
  validateTrip,
  type Trip,
} from './trip';
import { toDefinitionInput, type TripDefinitionInput } from './trip-definition';

const AT = '2026-11-25T10:00:00.000Z' as Instant;
const PROFILE = '00000000-0000-4000-8000-0000000000ff' as TravelerProfileId;

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}
function errorCode<T>(result: Result<T>): string | null {
  return result.ok ? null : result.error.code;
}
const eur = (amount: number): Money => unwrap(moneyFromDecimal(amount, 'EUR'));

// ACL mínima solo para la prueba: el migrador real (TV1-022) vive en data-portability.
const ROLE: Record<string, MemberRole> = {
  Organizador: 'organizer',
  Viajero: 'traveler',
  Pareja: 'partner',
  Invitado: 'guest',
};
const GROUP_TYPE: Record<string, GroupType> = {
  Pareja: 'couple',
  Familia: 'family',
  Habitación: 'room',
  Amigos: 'friends',
  Grupo: 'group',
};

type LegacyTrip = (typeof fixture.trips)[number];

/** Construye un `Trip` con los comandos del dominio a partir de un viaje del fixture v4. */
function tripFromFixture(legacy: LegacyTrip): { trip: Trip; idOf: Map<string, string> } {
  const ids = new SequentialIdGenerator();
  const idOf = new Map<string, string>();
  const meta = legacy.tripMeta;
  let trip = unwrap(
    createTrip({
      id: ids.next() as TripId,
      meta: newMetadata(AT),
      definition: {
        title: meta.title,
        startDate: parseLocalDate(meta.startDate),
        endDate: parseLocalDate(meta.endDate),
        membersMin: meta.membersMin,
        membersMax: meta.membersMax,
        baseCurrency: meta.baseCurrency as 'EUR',
        budgetGoal: {
          scope: meta.estimatedBudget.scope as 'person',
          amount: unwrap(
            moneyFromDecimal(meta.estimatedBudget.amount, meta.estimatedBudget.currency as 'EUR'),
          ),
        },
      },
    }),
  );
  for (const o of meta.origins) {
    const id = ids.next();
    idOf.set(o.id, id);
    trip = unwrap(
      addOrigin(trip, {
        id: id as OriginId,
        name: o.name,
        countryName: o.countryEs,
        point: { lat: o.lat, lon: o.lon },
      }),
    );
  }
  for (const t of meta.travelers) {
    const id = ids.next();
    idOf.set(t.id, id);
    trip = unwrap(
      addMember(trip, {
        id: id as MemberId,
        name: t.name,
        role: ROLE[t.role],
        status: t.status as 'confirmed' | 'pending',
        travelerProfileId: t.viajeroId ? PROFILE : null,
        livesIn:
          t.livesIn === '__dest__'
            ? LIVES_AT_DESTINATION
            : t.livesIn
              ? (idOf.get(t.livesIn) as OriginId)
              : null,
        personalData: {
          birthDate: parseLocalDate(t.birthDate) ?? undefined,
          document: t.document,
          city: t.city,
          country: t.country,
          phone: t.phone,
          email: t.email,
        },
      }),
    );
  }
  for (const g of legacy.booking.subgroups) {
    const id = ids.next();
    idOf.set(g.id, id);
    trip = unwrap(
      saveGroup(trip, {
        id: id as GroupId,
        name: g.name,
        types: g.types.map((t) => GROUP_TYPE[t]),
        memberIds: g.memberIds.map((m) => idOf.get(m) as MemberId),
      }),
    ).trip;
  }
  // RN-11 no es retroactiva: el legacy guarda integrantes sin los campos que luego se exigen.
  trip = configureMemberFields(trip, meta.memberFieldsConfig as MemberFieldsConfig);
  return { trip, idOf };
}

const [legacyA, legacyB] = fixture.trips;

function baseInput(overrides: Partial<TripDefinitionInput> = {}): TripDefinitionInput {
  return {
    title: 'Viaje de prueba',
    startDate: parseLocalDate('2027-05-10'),
    endDate: parseLocalDate('2027-05-24'),
    membersMin: 2,
    membersMax: 2,
    baseCurrency: 'EUR',
    ...overrides,
  };
}
const emptyTrip = (overrides: Partial<TripDefinitionInput> = {}): Trip =>
  unwrap(
    createTrip({
      id: '00000000-0000-4000-8000-0000000000a1' as TripId,
      meta: newMetadata(AT),
      definition: baseInput(overrides),
    }),
  );
const mid = (n: number) =>
  `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}` as MemberId;
const gid = (n: number) =>
  `00000000-0000-4000-8000-0000000003${String(n).padStart(2, '0')}` as GroupId;
const withMembers = (count: number, trip = emptyTrip()): Trip => {
  let t = trip;
  for (let i = 1; i <= count; i += 1)
    t = unwrap(addMember(t, { id: mid(i), name: `Integrante ${i}` }));
  return t;
};

describe('Trip: contraste con el fixture v4 (viaje A, sintético)', () => {
  const { trip, idOf } = tripFromFixture(legacyA);

  it('reproduce definición, integrantes, orígenes y grupos sin perder datos', () => {
    expect(trip.definition.title).toBe('Viaje Ejemplo Italia 2027');
    expect(trip.definition.dates).toEqual({ start: '2027-05-10', end: '2027-05-24' });
    expect([trip.definition.membersMin, trip.definition.membersMax]).toEqual([2, 6]);
    expect(trip.definition.budgetGoal).toEqual({ scope: 'person', amount: eur(2500) });
    expect(trip.members.map((m) => m.role)).toEqual(['organizer', 'traveler', 'partner', 'guest']);
    expect(trip.origins.map((o) => o.name)).toEqual(['Ciudad de México', 'Viena']);
    expect(trip.groups).toHaveLength(1);
    expect(trip.groups[0].types).toEqual(['couple', 'room']);
    expect(validateTrip(trip).ok).toBe(true);
  });

  it('RN-14: los colores coinciden con los del legacy (paleta rotativa por posición)', () => {
    expect(trip.members.map((m) => m.color)).toEqual(
      legacyA.tripMeta.travelers.map((t) => t.color),
    );
  });

  it('RN-11 no es retroactiva: el viaje A exige documento y dos integrantes no lo tienen', () => {
    expect(trip.fieldsConfig).toMatchObject({ document: 'required', email: 'required' });
    expect(trip.members.filter((m) => !m.personalData.document)).toHaveLength(2);
    expect(validateTrip(trip).ok).toBe(true);
  });

  it('RN-11: la configuración del viaje A se aplica a los integrantes nuevos', () => {
    const result = addMember(trip, { id: mid(90), name: 'Sin datos' });
    expect(errorCode(result)).toBe('MEMBER_FIELD_REQUIRED');
    const okResult = addMember(trip, {
      id: mid(90),
      name: 'Con datos',
      personalData: { document: 'X000000NT', email: 'nuevo@example.com' },
    });
    expect(okResult.ok).toBe(true);
  });

  it('RN-15: no admite un origen repetido aunque cambien tildes y mayúsculas', () => {
    const result = addOrigin(trip, {
      id: '00000000-0000-4000-8000-0000000002aa' as OriginId,
      name: '  ciudad de MEXICO ',
    });
    expect(errorCode(result)).toBe('ORIGIN_DUPLICATED');
  });

  it('D-01: personas efectivas = confirmados (3); el Balance reparte entre registrados (4)', () => {
    expect(effectiveHeadcount(trip.members, trip.definition.membersMin)).toBe(3);
    expect(balanceHeadcount(trip.members)).toBe(4);
  });

  it('AutoOriginGroups: por origen, destino y sin origen (omite orígenes huérfanos)', () => {
    const groups = autoOriginGroups(trip, 'Roma');
    const [t1, t2, t3, t4] = legacyA.tripMeta.travelers.map((t) => idOf.get(t.id));
    expect(groups).toEqual([
      {
        kind: 'origin',
        originId: idOf.get('org_1801000500000_oa11'),
        name: 'Ciudad de México',
        memberIds: [t1, t2],
      },
      {
        kind: 'origin',
        originId: idOf.get('org_1801000600000_ob22'),
        name: 'Viena',
        memberIds: [t4],
      },
      { kind: 'destination', name: 'Roma', memberIds: [t3] },
    ]);

    const withOrphan = addOrigin(trip, {
      id: '00000000-0000-4000-8000-000000080099' as OriginId,
      name: 'Berlín',
    });
    if (!withOrphan.ok) throw new Error(withOrphan.error.code);
    expect(autoOriginGroups(withOrphan.value, 'Roma')).toEqual(groups);
  });

  it('D-07: withoutPersonalData quita la PII del integrante', () => {
    expect(trip.members[0].personalData).not.toEqual({});
    expect(withoutPersonalData(trip.members[0]).personalData).toEqual({});
  });
});

describe('Trip: contraste con el fixture v4 (viaje B, mínimo)', () => {
  const { trip } = tripFromFixture(legacyB);
  it('meta de importe 0 = sin meta, y personas efectivas = 1 confirmado', () => {
    expect(trip.definition.budgetGoal).toBeNull();
    expect(trip.definition.baseCurrency).toBe('USD');
    expect(effectiveHeadcount(trip.members, trip.definition.membersMin)).toBe(1);
    expect(autoOriginGroups(trip, null)).toEqual([
      { kind: 'unassigned', memberIds: [trip.members[0].id] },
    ]);
  });
});

describe('TripDefinition (RN-01, RN-02, RN-03, RN-06, D-25)', () => {
  it('RN-01: el título es obligatorio y se limpia', () => {
    expect(emptyTrip({ title: '  Japón   2027 ' }).definition.title).toBe('Japón 2027');
    expect(
      errorCode(
        createTrip({
          id: 'x' as TripId,
          meta: newMetadata(AT),
          definition: baseInput({ title: '   ' }),
        }),
      ),
    ).toBe('TRIP_TITLE_REQUIRED');
  });

  it('RN-02 y RN-08: fechas opcionales, pero el regreso no puede ir antes del inicio', () => {
    expect(emptyTrip({ startDate: null, endDate: null }).definition.dates).toEqual({
      start: null,
      end: null,
    });
    expect(emptyTrip({ endDate: null }).definition.dates.end).toBeNull();
    const bad = createTrip({
      id: 'x' as TripId,
      meta: newMetadata(AT),
      definition: baseInput({ endDate: parseLocalDate('2027-05-01') }),
    });
    expect(errorCode(bad)).toBe('TRIP_END_BEFORE_START');
  });

  it('RN-03: mínimo ≥ 1, máximo ≥ mínimo y ≤ 99', () => {
    const make = (membersMin: number, membersMax: number) =>
      errorCode(
        createTrip({
          id: 'x' as TripId,
          meta: newMetadata(AT),
          definition: baseInput({ membersMin, membersMax }),
        }),
      );
    expect(make(0, 2)).toBe('TRIP_MEMBERS_MIN_INVALID');
    expect(make(1.5, 2)).toBe('TRIP_MEMBERS_MIN_INVALID');
    expect(make(3, 2)).toBe('TRIP_MEMBERS_MAX_BELOW_MIN');
    expect(make(1, 100)).toBe('TRIP_MEMBERS_MAX_TOO_HIGH');
    expect(make(1, 99)).toBeNull();
  });

  it('RN-06: la meta es opcional, no negativa, y la de importe 0 equivale a no tenerla', () => {
    expect(
      emptyTrip({ budgetGoal: { scope: 'group', amount: eur(0) } }).definition.budgetGoal,
    ).toBeNull();
    expect(
      emptyTrip({ budgetGoal: { scope: 'group', amount: eur(1200) } }).definition.budgetGoal?.scope,
    ).toBe('group');
    const negative = createTrip({
      id: 'x' as TripId,
      meta: newMetadata(AT),
      definition: baseInput({ budgetGoal: { scope: 'person', amount: eur(-1) } }),
    });
    expect(errorCode(negative)).toBe('TRIP_BUDGET_GOAL_NEGATIVE');
  });

  it('D-25: la moneda base se puede cambiar y se avisa del cambio', () => {
    const trip = emptyTrip();
    const changed = unwrap(
      updateTripDefinition(trip, { ...toDefinitionInput(trip.definition), baseCurrency: 'COP' }),
    );
    expect(changed.baseCurrencyChanged).toBe(true);
    expect(changed.trip.definition.baseCurrency).toBe('COP');
    expect(changed.goalConversion).toBeNull();
    const same = unwrap(updateTripDefinition(trip, toDefinitionInput(trip.definition)));
    expect(same.baseCurrencyChanged).toBe(false);
  });

  it('D-33: la meta en la moneda base anterior se convierte con legacy-2026-11 (half-even)', () => {
    const trip = emptyTrip({ budgetGoal: { scope: 'person', amount: eur(2500) } });
    const toCop = unwrap(
      updateTripDefinition(trip, { ...toDefinitionInput(trip.definition), baseCurrency: 'COP' }),
    );
    const cop = unwrap(moneyFromDecimal(2500 * 4650, 'COP'));
    expect(toCop.trip.definition.budgetGoal).toEqual({ scope: 'person', amount: cop });
    expect(toCop.goalConversion).toEqual({
      from: eur(2500),
      to: cop,
      ratesVersion: 'legacy-2026-11',
    });

    // PRE-03: 3000 € de meta de grupo son 3240 $.
    const group = emptyTrip({ budgetGoal: { scope: 'group', amount: eur(3000) } });
    const toUsd = unwrap(
      updateTripDefinition(group, { ...toDefinitionInput(group.definition), baseCurrency: 'USD' }),
    );
    expect(toUsd.trip.definition.budgetGoal?.amount).toEqual(unwrap(moneyFromDecimal(3240, 'USD')));

    // Ida y vuelta: 10,06 $ → 9,31 € (9,3148) → 10,05 $ (10,0548). El redondeo puede mover algún
    // céntimo, y la UI lo avisa.
    const usd = (amount: number) => unwrap(moneyFromDecimal(amount, 'USD'));
    const small = emptyTrip({
      baseCurrency: 'USD',
      budgetGoal: { scope: 'person', amount: usd(10.06) },
    });
    const there = unwrap(
      updateTripDefinition(small, { ...toDefinitionInput(small.definition), baseCurrency: 'EUR' }),
    );
    expect(there.trip.definition.budgetGoal?.amount).toEqual(eur(9.31));
    const back = unwrap(
      updateTripDefinition(there.trip, {
        ...toDefinitionInput(there.trip.definition),
        baseCurrency: 'USD',
      }),
    );
    expect(back.trip.definition.budgetGoal?.amount).toEqual(usd(10.05));
  });

  it('D-33: una meta que se redondea a 0 al convertirla se quita, y se informa (4b)', () => {
    // 0,01 COP son 0,0000021 €: half-even a céntimos da 0.
    const trip = emptyTrip({
      baseCurrency: 'COP',
      budgetGoal: { scope: 'person', amount: { amountMinor: 1, currency: 'COP' } },
    });
    const changed = unwrap(
      updateTripDefinition(trip, { ...toDefinitionInput(trip.definition), baseCurrency: 'EUR' }),
    );
    expect(changed.trip.definition.budgetGoal).toBeNull();
    expect(changed.goalConversion?.to).toEqual({ amountMinor: 0, currency: 'EUR' });
  });

  it('D-33: una meta en otra moneda, elegida a propósito, se conserva', () => {
    const trip = emptyTrip({
      budgetGoal: { scope: 'group', amount: unwrap(moneyFromDecimal(3240, 'USD')) },
    });
    const changed = unwrap(
      updateTripDefinition(trip, { ...toDefinitionInput(trip.definition), baseCurrency: 'COP' }),
    );
    expect(changed.goalConversion).toBeNull();
    expect(changed.trip.definition.budgetGoal?.amount).toEqual(
      unwrap(moneyFromDecimal(3240, 'USD')),
    );
  });
});

describe('Integrantes (RN-03, RN-11, RN-13, D-16)', () => {
  it('RN-03: addMember sube el máximo al superarlo', () => {
    const trip = withMembers(3);
    expect(trip.definition.membersMax).toBe(3);
    expect(withMembers(1).definition.membersMax).toBe(2);
  });

  it('RN-03: no se superan los 99 integrantes activos', () => {
    const full = withMembers(99, emptyTrip({ membersMax: 99 }));
    expect(full.definition.membersMax).toBe(99);
    expect(errorCode(addMember(full, { id: mid(0), name: 'Uno más' }))).toBe('TRIP_MEMBERS_LIMIT');
  });

  it('valida nombre, id único y que el origen exista', () => {
    const trip = withMembers(1);
    expect(errorCode(addMember(trip, { id: mid(2), name: '  ' }))).toBe('MEMBER_NAME_REQUIRED');
    expect(errorCode(addMember(trip, { id: mid(1), name: 'Repetido' }))).toBe(
      'MEMBER_ID_DUPLICATED',
    );
    expect(
      errorCode(addMember(trip, { id: mid(2), name: 'B', livesIn: 'no-existe' as OriginId })),
    ).toBe('MEMBER_ORIGIN_NOT_FOUND');
  });

  it('valores por defecto: Viajero, confirmado, sin origen y color de paleta', () => {
    const member = withMembers(1).members[0];
    expect(member).toMatchObject({
      role: 'traveler',
      status: 'confirmed',
      livesIn: null,
      color: MEMBER_PALETTE[0],
      personalData: {},
    });
  });

  it('updateMember edita y vuelve a aplicar RN-11', () => {
    let trip = withMembers(1);
    trip = unwrap(
      updateMember(trip, mid(1), {
        name: 'Nuevo nombre',
        role: 'partner',
        personalData: { phone: ' +00 000 000 000 ' },
      }),
    );
    expect(trip.members[0]).toMatchObject({
      name: 'Nuevo nombre',
      role: 'partner',
      personalData: { phone: '+00 000 000 000' },
    });
    trip = configureMemberFields(trip, { ...trip.fieldsConfig, email: 'required' });
    expect(errorCode(updateMember(trip, mid(1), { name: 'Nuevo nombre' }))).toBe(
      'MEMBER_FIELD_REQUIRED',
    );
    expect(errorCode(updateMember(trip, mid(9), { name: 'X' }))).toBe('MEMBER_NOT_FOUND');
  });

  it('RN-13: confirmado ↔ pendiente', () => {
    const trip = unwrap(setMemberStatus(withMembers(2), mid(1), 'pending'));
    expect(trip.members[0].status).toBe('pending');
    expect(effectiveHeadcount(trip.members, 2)).toBe(1);
  });

  it('D-16: la baja conserva grupos e historial y saca de nuevas asignaciones', () => {
    let trip = withMembers(3);
    trip = unwrap(
      saveGroup(trip, {
        id: gid(1),
        name: 'Pareja',
        types: ['couple'],
        memberIds: [mid(1), mid(2)],
      }),
    ).trip;
    trip = unwrap(deactivateMember(trip, mid(2)));
    const member = trip.members[1];
    expect(member.status).toBe('inactive');
    expect(isAssignable(member)).toBe(false);
    expect(trip.groups[0].memberIds).toEqual([mid(1), mid(2)]);
    expect(balanceHeadcount(trip.members)).toBe(2);
    expect(effectiveHeadcount(trip.members, 2)).toBe(2);
    expect(deactivateMember(trip, mid(2))).toEqual({ ok: true, value: trip });
    expect(validateTrip(trip).ok).toBe(true);
  });

  it('D-32: reactivar a un integrante dado de baja conserva grupos y datos, y aplica RN-03', () => {
    let trip = withMembers(2, emptyTrip({ membersMin: 1, membersMax: 2 }));
    trip = unwrap(
      updateMember(trip, mid(2), {
        name: 'Ana',
        travelerProfileId: PROFILE,
        personalData: { email: 'ana@example.com' },
      }),
    );
    trip = unwrap(
      saveGroup(trip, {
        id: gid(1),
        name: 'Pareja',
        types: ['couple'],
        memberIds: [mid(1), mid(2)],
      }),
    ).trip;
    trip = unwrap(deactivateMember(trip, mid(2)));
    // Con mid(2) de baja, añadir otro integrante mantiene membersMax en 2 (2 activos).
    trip = unwrap(addMember(trip, { id: mid(3), name: 'Luis' }));
    expect(trip.definition.membersMax).toBe(2);

    // Reactivar a 'pending' conserva grupos/datos y sube membersMax a 3 (RN-03).
    const asPending = unwrap(setMemberStatus(trip, mid(2), 'pending'));
    expect(asPending.members[1]).toMatchObject({
      name: 'Ana',
      status: 'pending',
      travelerProfileId: PROFILE,
      personalData: { email: 'ana@example.com' },
    });
    expect(isAssignable(asPending.members[1])).toBe(true);
    expect(asPending.groups[0].memberIds).toEqual([mid(1), mid(2)]);
    expect(asPending.definition.membersMax).toBe(3);
    expect(balanceHeadcount(asPending.members)).toBe(3);
    expect(effectiveHeadcount(asPending.members, 1)).toBe(2);

    // Reactivar directamente a 'confirmed' también funciona.
    const asConfirmed = unwrap(setMemberStatus(trip, mid(2), 'confirmed'));
    expect(asConfirmed.members[1].status).toBe('confirmed');
    expect(effectiveHeadcount(asConfirmed.members, 1)).toBe(3);
    expect(validateTrip(asConfirmed).ok).toBe(true);
  });

  it('D-32 + RN-03: no deja reactivar si ya hay 99 integrantes activos, pero permite confirmar ↔ pendiente', () => {
    let trip = withMembers(99, emptyTrip({ membersMax: 99 }));
    trip = unwrap(deactivateMember(trip, mid(1)));
    // Vuelve a llenar hasta 99 activos añadiendo el 100.º integrante.
    trip = unwrap(addMember(trip, { id: mid(0), name: 'Activo 99' }));

    expect(errorCode(setMemberStatus(trip, mid(1), 'confirmed'))).toBe('TRIP_MEMBERS_LIMIT');
    expect(errorCode(setMemberStatus(trip, mid(1), 'pending'))).toBe('TRIP_MEMBERS_LIMIT');
    expect(trip.members[0].status).toBe('inactive');

    // Cambiar estado entre activos con 99 activos sigue permitido.
    const toggled = unwrap(setMemberStatus(trip, mid(2), 'pending'));
    expect(toggled.members[1].status).toBe('pending');
  });

  it('D-16: no se borra un integrante con referencias; sin ellas se borra limpiando grupos (RN-19)', () => {
    let trip = withMembers(3);
    trip = unwrap(
      saveGroup(trip, {
        id: gid(1),
        name: 'A',
        types: ['couple'],
        memberIds: [mid(1), mid(2)],
      }),
    ).trip;
    trip = unwrap(
      saveGroup(trip, { id: gid(2), name: 'B', types: ['room'], memberIds: [mid(1)] }),
    ).trip;
    trip = unwrap(saveGroup(trip, { id: gid(3), name: 'C', types: [], memberIds: [mid(3)] })).trip;
    expect(errorCode(removeMember(trip, mid(2), { hasExternalReferences: true }))).toBe(
      'MEMBER_HAS_REFERENCES',
    );

    const without2 = unwrap(removeMember(trip, mid(2), { hasExternalReferences: false }));
    expect(without2.members.map((m) => m.id)).toEqual([mid(1), mid(3)]);
    // A se queda con las mismas personas que B: se fusionan en A.
    expect(without2.groups.map((g) => [g.id, g.types, g.memberIds])).toEqual([
      [gid(1), ['couple', 'room'], [mid(1)]],
      [gid(3), ['group'], [mid(3)]],
    ]);
    const without3 = unwrap(removeMember(without2, mid(3), { hasExternalReferences: false }));
    expect(without3.groups.map((g) => g.id)).toEqual([gid(1)]);
  });

  it('RN-65: renombrar el perfil propaga el nombre a los integrantes enlazados', () => {
    let trip = withMembers(2);
    trip = unwrap(updateMember(trip, mid(1), { name: 'Viajera', travelerProfileId: PROFILE }));
    const renamed = renameLinkedMembers(trip, PROFILE, ' Viajera Nueva ');
    expect(renamed.members.map((m) => m.name)).toEqual(['Viajera Nueva', 'Integrante 2']);
    expect(
      renameLinkedMembers(trip, '00000000-0000-4000-8000-0000000000fe' as TravelerProfileId, 'X'),
    ).toBe(trip);
  });
});

describe('Orígenes (RN-15, RN-16)', () => {
  const o1 = '00000000-0000-4000-8000-000000000201' as OriginId;
  const o2 = '00000000-0000-4000-8000-000000000202' as OriginId;
  const withOrigins = (): Trip => {
    let trip = unwrap(addOrigin(emptyTrip(), { id: o1, name: 'Viena', countryName: 'Austria' }));
    trip = unwrap(addOrigin(trip, { id: o2, name: 'Ciudad de México' }));
    trip = unwrap(addMember(trip, { id: mid(1), name: 'A', livesIn: o1 }));
    return unwrap(addMember(trip, { id: mid(2), name: 'B', livesIn: o2 }));
  };

  it('RN-15: el nombre es obligatorio y único, también al renombrar', () => {
    const trip = withOrigins();
    expect(errorCode(addOrigin(trip, { id: 'o3' as OriginId, name: ' ' }))).toBe(
      'ORIGIN_NAME_REQUIRED',
    );
    expect(errorCode(addOrigin(trip, { id: o1, name: 'Otra' }))).toBe('ORIGIN_ID_DUPLICATED');
    expect(errorCode(updateOrigin(trip, o2, { name: 'VIENA' }))).toBe('ORIGIN_DUPLICATED');
    const renamed = unwrap(updateOrigin(trip, o1, { name: 'Viena ' }));
    expect(renamed.origins[0]).toMatchObject({ name: 'Viena', countryName: 'Austria' });
  });

  it('RN-16: quitar un origen deja a sus habitantes sin origen', () => {
    const trip = unwrap(removeOrigin(withOrigins(), o1));
    expect(trip.origins.map((o) => o.id)).toEqual([o2]);
    expect(trip.members.map((m) => m.livesIn)).toEqual([null, o2]);
    expect(errorCode(removeOrigin(trip, o1))).toBe('ORIGIN_NOT_FOUND');
    expect(validateTrip(trip).ok).toBe(true);
  });
});

describe('Grupos (RN-19)', () => {
  it('exige nombre e integrantes existentes, y sin tipo asigna «Grupo»', () => {
    const trip = withMembers(2);
    expect(
      errorCode(saveGroup(trip, { id: gid(1), name: ' ', types: [], memberIds: [mid(1)] })),
    ).toBe('GROUP_INCOMPLETE');
    expect(errorCode(saveGroup(trip, { id: gid(1), name: 'G', types: [], memberIds: [] }))).toBe(
      'GROUP_INCOMPLETE',
    );
    expect(
      errorCode(saveGroup(trip, { id: gid(1), name: 'G', types: [], memberIds: [mid(7)] })),
    ).toBe('GROUP_MEMBER_NOT_FOUND');
    const saved = unwrap(
      saveGroup(trip, { id: gid(1), name: 'G', types: [], memberIds: [mid(1), mid(1)] }),
    );
    expect(saved.trip.groups[0]).toMatchObject({ types: ['group'], memberIds: [mid(1)] });
  });

  it('el mismo conjunto de personas fusiona los tipos en lugar de duplicar', () => {
    let trip = withMembers(3);
    trip = unwrap(
      saveGroup(trip, {
        id: gid(1),
        name: 'Pareja',
        types: ['couple'],
        memberIds: [mid(1), mid(2)],
      }),
    ).trip;
    const merged = unwrap(
      saveGroup(trip, {
        id: gid(2),
        name: 'Habitación 1',
        types: ['room', 'couple'],
        memberIds: [mid(2), mid(1)],
      }),
    );
    expect(merged).toMatchObject({ groupId: gid(1), merged: true });
    expect(merged.trip.groups).toHaveLength(1);
    expect(merged.trip.groups[0].types).toEqual(['couple', 'room']);
  });

  it('editar un grupo hasta igualar otro lo fusiona y elimina el editado', () => {
    let trip = withMembers(3);
    trip = unwrap(
      saveGroup(trip, {
        id: gid(1),
        name: 'A',
        types: ['family'],
        memberIds: [mid(1), mid(2)],
      }),
    ).trip;
    trip = unwrap(
      saveGroup(trip, { id: gid(2), name: 'B', types: ['friends'], memberIds: [mid(3)] }),
    ).trip;
    const edited = unwrap(
      saveGroup(trip, {
        id: gid(2),
        name: 'B',
        types: ['friends'],
        memberIds: [mid(1), mid(2)],
      }),
    );
    expect(edited.trip.groups.map((g) => [g.id, g.types])).toEqual([
      [gid(1), ['family', 'friends']],
    ]);
    // Editar sin conflicto conserva el id.
    const renamed = unwrap(
      saveGroup(trip, { id: gid(2), name: 'B2', types: ['friends'], memberIds: [mid(3)] }),
    );
    expect(renamed.trip.groups.map((g) => g.name)).toEqual(['A', 'B2']);
    expect(unwrap(removeGroup(trip, gid(1))).groups.map((g) => g.id)).toEqual([gid(2)]);
    expect(errorCode(removeGroup(trip, gid(9)))).toBe('GROUP_NOT_FOUND');
  });
});

describe('validateTrip (rehidratación)', () => {
  it('detecta datos externos que rompen invariantes', () => {
    const trip = withMembers(2);
    const dupMember = { ...trip, members: [trip.members[0], trip.members[0]] };
    expect(errorCode(validateTrip(dupMember))).toBe('MEMBER_ID_DUPLICATED');
    const orphanOrigin = { ...trip, members: [{ ...trip.members[0], livesIn: 'x' as OriginId }] };
    expect(errorCode(validateTrip(orphanOrigin))).toBe('MEMBER_ORIGIN_NOT_FOUND');
    const orphanGroup = {
      ...trip,
      groups: [{ id: gid(0), name: 'G', types: ['group' as const], memberIds: [mid(9)] }],
    };
    expect(errorCode(validateTrip(orphanGroup))).toBe('GROUP_MEMBER_NOT_FOUND');
    const twins = {
      ...trip,
      groups: [
        { id: gid(1), name: 'A', types: ['group' as const], memberIds: [mid(1)] },
        { id: gid(2), name: 'B', types: ['room' as const], memberIds: [mid(1)] },
      ],
    };
    expect(errorCode(validateTrip(twins))).toBe('GROUP_DUPLICATED');
    const badMeta = { ...trip, meta: { ...trip.meta, version: 0 } };
    expect(errorCode(validateTrip(badMeta))).toBe('TRIP_METADATA_INVALID');
    expect(
      errorCode(validateTrip({ ...trip, definition: { ...trip.definition, title: '' } })),
    ).toBe('TRIP_TITLE_REQUIRED');
  });
});

describe('copyTrip (DuplicateTrip, ADR-019)', () => {
  it('regenera ids, remapea origen, grupos e itinerario y conserva perfil y PII', () => {
    const { trip: base } = tripFromFixture(legacyA);
    const oldStop = '00000000-0000-4000-8000-000000000a01' as StopId;
    const newStop = '00000000-0000-4000-8000-000000000b01' as StopId;
    const lost = '00000000-0000-4000-8000-000000000a02' as StopId;
    const m0 = base.members[0];
    const trip = unwrap(
      updateMember(base, m0.id, {
        name: m0.name,
        personalData: m0.personalData,
        itinerary: { ...m0.itinerary, joinStopId: oldStop, leaveStopId: lost },
      }),
    );
    const ids = new SequentialIdGenerator();
    const newId = () => `00000000-0000-4000-b000-${ids.next().slice(-12)}`;
    const meta = newMetadata('2026-11-26T09:00:00.000Z' as Instant);
    const copy = unwrap(
      copyTrip(trip, {
        id: '00000000-0000-4000-a000-000000000001' as TripId,
        title: `${trip.definition.title} (Copia)`,
        meta,
        newId,
        stopIdMap: new Map([[oldStop, newStop]]),
      }),
    );
    expect(copy.definition.title).toBe('Viaje Ejemplo Italia 2027 (Copia)');
    expect(copy.meta).toBe(meta);
    const before = new Set(
      [...trip.members, ...trip.origins, ...trip.groups].map((e) => e.id as string),
    );
    expect([...copy.members, ...copy.origins, ...copy.groups].some((e) => before.has(e.id))).toBe(
      false,
    );
    expect(copy.members.map((m) => m.name)).toEqual(trip.members.map((m) => m.name));
    expect(copy.members.map((m) => m.personalData)).toEqual(
      trip.members.map((m) => m.personalData),
    );
    expect(copy.members[0].travelerProfileId).toBe(PROFILE);
    expect(copy.members[0].itinerary).toMatchObject({ joinStopId: newStop, leaveStopId: null });
    expect(copy.members.map((m) => m.livesIn)).toEqual([
      copy.origins[0].id,
      copy.origins[0].id,
      'destination',
      copy.origins[1].id,
    ]);
    expect(copy.groups[0].memberIds).toEqual([copy.members[0].id, copy.members[2].id]);
    expect(copy.fieldsConfig).toEqual(trip.fieldsConfig);
    expect(copy.members.some((m) => m.legacyId)).toBe(false);
    expect(validateTrip(copy).ok).toBe(true);
  });

  it('si recibe memberIdMap, usa esos ids para los integrantes y remapea los grupos', () => {
    const trip = withMembers(2);
    const withGroup = unwrap(
      saveGroup(trip, {
        id: gid(1),
        name: 'G',
        types: ['couple'],
        memberIds: [trip.members[0].id, trip.members[1].id],
      }),
    ).trip;
    const m0 = '00000000-0000-4000-b000-000000000101' as MemberId;
    const m1 = '00000000-0000-4000-b000-000000000102' as MemberId;
    const ids = new SequentialIdGenerator();
    const copy = unwrap(
      copyTrip(withGroup, {
        id: '00000000-0000-4000-a000-000000000001' as TripId,
        title: 'Copia',
        meta: newMetadata(AT),
        newId: () => `00000000-0000-4000-b000-${ids.next().slice(-12)}`,
        stopIdMap: new Map(),
        memberIdMap: new Map([
          [trip.members[0].id, m0],
          [trip.members[1].id, m1],
        ]),
      }),
    );
    expect(copy.members.map((m) => m.id)).toEqual([m0, m1]);
    expect(copy.groups[0].memberIds).toEqual([m0, m1]);
  });

  it('valida el título de la copia', () => {
    const trip = withMembers(1);
    const result = copyTrip(trip, {
      id: 'c' as TripId,
      title: ' ',
      meta: newMetadata(AT),
      newId: () => 'x',
      stopIdMap: new Map(),
    });
    expect(errorCode(result)).toBe('TRIP_TITLE_REQUIRED');
  });
});

describe('validateTrip: forma de los datos externos (M4)', () => {
  const base = (): Trip => {
    let trip = withMembers(2);
    trip = unwrap(
      addOrigin(trip, { id: '00000000-0000-4000-8000-000000000201' as OriginId, name: 'Viena' }),
    );
    return unwrap(
      saveGroup(trip, { id: gid(1), name: 'G', types: ['couple'], memberIds: [mid(1), mid(2)] }),
    ).trip;
  };
  const withMember = (trip: Trip, patch: Record<string, unknown>): Trip =>
    ({ ...trip, members: [{ ...trip.members[0], ...patch }, ...trip.members.slice(1)] }) as Trip;
  const code = (trip: Trip): string | null => errorCode(validateTrip(trip));

  it('acepta el viaje base', () => {
    expect(code(base())).toBeNull();
  });

  it('rechaza la sonda de la segunda opinión: estado, rol e id no válidos', () => {
    expect(code(withMember(base(), { status: 'zzz' }))).toBe('MEMBER_STATUS_INVALID');
    expect(code(withMember(base(), { role: 'admin' }))).toBe('MEMBER_ROLE_INVALID');
    expect(code(withMember(base(), { id: 'not-a-uuid' }))).toBe('MEMBER_ID_INVALID');
    expect(code({ ...base(), id: 'trip_1801000000000_qa7x' as TripId })).toBe('TRIP_ID_INVALID');
  });

  it('exige UUID en perfil enlazado, paradas del itinerario, orígenes y grupos', () => {
    const trip = base();
    expect(code(withMember(trip, { travelerProfileId: 'vjr_1800900000000_ab12' }))).toBe(
      'MEMBER_PROFILE_ID_INVALID',
    );
    expect(
      code(withMember(trip, { itinerary: { ...trip.members[0].itinerary, joinStopId: 'stop_1' } })),
    ).toBe('MEMBER_STOP_REF_INVALID');
    expect(
      code(
        withMember(trip, { itinerary: { ...trip.members[0].itinerary, leaveStopId: 'Florencia' } }),
      ),
    ).toBe('MEMBER_STOP_REF_INVALID');
    expect(code({ ...trip, origins: [{ ...trip.origins[0], id: 'org_1' as OriginId }] })).toBe(
      'ORIGIN_ID_INVALID',
    );
    const badPref = {
      ...trip.origins[0],
      preferences: { ...trip.origins[0].preferences, joinStopId: 'x' as StopId },
    };
    expect(code({ ...trip, origins: [badPref] })).toBe('ORIGIN_STOP_REF_INVALID');
    expect(code({ ...trip, groups: [{ ...trip.groups[0], id: 'sg_1' as GroupId }] })).toBe(
      'GROUP_ID_INVALID',
    );
  });

  it('exige enumerados, colores, fechas y monedas conocidos', () => {
    const trip = base();
    expect(code({ ...trip, groups: [{ ...trip.groups[0], types: ['Pareja' as GroupType] }] })).toBe(
      'GROUP_TYPE_INVALID',
    );
    expect(code(withMember(trip, { color: 'rojo' }))).toBe('MEMBER_COLOR_INVALID');
    expect(
      code(
        withMember(trip, { itinerary: { ...trip.members[0].itinerary, arrivalMode: 'rocket' } }),
      ),
    ).toBe('TRANSPORT_MODE_INVALID');
    expect(code(withMember(trip, { personalData: { birthDate: '1990-02-30' } }))).toBe(
      'MEMBER_BIRTHDATE_INVALID',
    );
    const def = trip.definition;
    expect(
      code({ ...trip, definition: { ...def, dates: { start: '2027-13-01', end: null } } } as Trip),
    ).toBe('TRIP_DATE_INVALID');
    expect(code({ ...trip, definition: { ...def, baseCurrency: 'XYZ' } } as unknown as Trip)).toBe(
      'CURRENCY_INVALID',
    );
    expect(
      code({ ...trip, fieldsConfig: { ...trip.fieldsConfig, email: 'maybe' } } as unknown as Trip),
    ).toBe('FIELDS_CONFIG_INVALID');
    const badPoint = { ...trip.origins[0], point: { lat: 120, lon: 0 } };
    expect(code({ ...trip, origins: [badPoint] })).toBe('GEO_LAT_OUT_OF_RANGE');
  });
});
