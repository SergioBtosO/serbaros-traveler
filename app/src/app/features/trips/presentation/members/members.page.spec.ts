import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { GetTripQuery } from '../../application/get-trip.query';
import { MemberReferences } from '../../application/member-references';
import {
  AddMember,
  ConfigureMemberFields,
  DeactivateMember,
  RemoveMember,
  SetMemberStatus,
  UpdateMember,
} from '../../application/member.use-cases';
import { TripEditor } from '../../application/trip-editor';
import { InMemoryTripRepository } from '../../testing/in-memory-trip-repository';
import { sampleTrip, tripId } from '../../testing/trip-fixtures';
import { MembersPage } from './members.page';

class NoReferences extends MemberReferences {
  async hasReferences(): Promise<boolean> {
    return false;
  }
}

async function setup() {
  const trips = new InMemoryTripRepository([sampleTrip(1)]);
  const editor = new TripEditor(trips, new FixedClock());
  const id = tripId(1);
  // `:tripId` es de un antecesor (viajes/:tripId/planificador/integrantes).
  const parent = { snapshot: { paramMap: convertToParamMap({ tripId: id }) } };
  const self = {
    snapshot: { paramMap: convertToParamMap({}) },
    paramMap: new BehaviorSubject(convertToParamMap({})),
  };
  TestBed.configureTestingModule({
    imports: [MembersPage],
    providers: [
      { provide: GetTripQuery, useValue: new GetTripQuery(trips) },
      { provide: AddMember, useValue: new AddMember(editor, new SequentialIdGenerator()) },
      { provide: UpdateMember, useValue: new UpdateMember(editor) },
      { provide: SetMemberStatus, useValue: new SetMemberStatus(editor) },
      { provide: DeactivateMember, useValue: new DeactivateMember(editor) },
      { provide: RemoveMember, useValue: new RemoveMember(editor, new NoReferences()) },
      { provide: ConfigureMemberFields, useValue: new ConfigureMemberFields(editor) },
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
});
