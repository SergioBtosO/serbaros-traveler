import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Clock } from '@/shared/kernel/application/clock';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { TravelerProfileRepository } from '../application/traveler-profile-repository';
import { provideProfileFeature } from '../profile.providers';
import { InMemoryTravelerProfileRepository } from '../testing/in-memory-traveler-profile-repository';
import { provideNoAccountDoubles } from '../testing/account-doubles';
import { SAMPLE_PROFILE } from '../testing/traveler-profile-repository.contract';
import { OnboardingPage } from './onboarding.page';
import { ProfileStore } from './profile.store';

/** Portada con el perfil en memoria; `failReads` simula IndexedDB no disponible. */
async function render(repository: InMemoryTravelerProfileRepository) {
  localStorage.clear();
  TestBed.configureTestingModule({
    imports: [OnboardingPage],
    providers: [
      provideRouter([]),
      provideProfileFeature(),
      provideNoAccountDoubles(),
      { provide: TravelerProfileRepository, useValue: repository },
      { provide: Clock, useClass: FixedClock },
      { provide: IdGenerator, useClass: SequentialIdGenerator },
    ],
  });
  const fixture = TestBed.createComponent(OnboardingPage);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const submit = async (name: string) => {
    const input = root.querySelector('input') as HTMLInputElement;
    input.value = name;
    input.dispatchEvent(new Event('input'));
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return { root, submit };
}

describe('OnboardingPage', () => {
  it('si IndexedDB no se puede leer, avisa y no deja el botón bloqueado (segunda opinión S02, M2)', async () => {
    const { root, submit } = await render(new InMemoryTravelerProfileRepository(null, false, true));
    await submit('Ana');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('modo privado');
    const button = root.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(button.disabled).toBe(false);
  });

  it('con un nombre vacío muestra el error del dominio', async () => {
    const { root, submit } = await render(new InMemoryTravelerProfileRepository());
    await submit('   ');
    expect(root.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'Escribe tu nombre para empezar.',
    );
  });

  it('el enlace «Empezar» enfoca el campo inferior del formulario (m2)', async () => {
    const { root } = await render(new InMemoryTravelerProfileRepository());
    const inputs = root.querySelectorAll('input');
    const bottomInput = inputs[1] as HTMLInputElement;
    const focusSpy = vi.spyOn(bottomInput, 'focus');
    const link = root.querySelector('a[href="bienvenida#land-start"]') as HTMLAnchorElement;
    link.click();
    expect(focusSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['bienvenida#land-features', 'land-features-title'],
    ['bienvenida#land-how', 'land-how-title'],
    ['bienvenida#land-groups', 'land-groups-title'],
    ['bienvenida#onb-title', 'onb-title'],
  ])(
    'el enlace %s salta a su sección sin navegar (no resuelve contra <base href="/">)',
    async (href, headingId) => {
      const { root } = await render(new InMemoryTravelerProfileRepository());
      const heading = root.querySelector(`#${headingId}`) as HTMLElement;
      const scroll = vi.fn();
      heading.scrollIntoView = scroll;
      const link = root.querySelector(`a[href="${href}"]`) as HTMLAnchorElement;
      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      link.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }));
      expect(document.activeElement).toBe(heading);
    },
  );

  it('si el dispositivo ya tiene Viajero, entra en la app sin error y sin sobrescribirlo', async () => {
    const repo = new InMemoryTravelerProfileRepository(SAMPLE_PROFILE);
    const { root, submit } = await render(repo);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await submit('Otra Persona');
    expect(navigate).toHaveBeenCalledWith('/');
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(repo.profile?.name).toBe(SAMPLE_PROFILE.name);
    expect(TestBed.inject(ProfileStore).hasProfile()).toBe(true);
  });

  it('al empezar navega a / con estado de bienvenida (m1)', async () => {
    const { submit } = await render(new InMemoryTravelerProfileRepository());
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await submit('Viajera');
    expect(navigate).toHaveBeenCalledWith('/', { state: { welcomed: true } });
  });
});
